import path from "node:path";
import ts from "typescript";

export type PropTypeSchema =
  | { kind: "string" }
  | { kind: "number" }
  | { kind: "boolean" }
  | { kind: "literal"; value: string | number | boolean }
  | { kind: "union"; members: PropTypeSchema[] }
  | { kind: "array"; element: PropTypeSchema }
  | { kind: "object"; properties: PropFieldSchema[] }
  | { kind: "function" }
  | { kind: "reactNode" }
  | { kind: "unknown" };

export interface PropFieldSchema {
  name: string;
  optional: boolean;
  type: PropTypeSchema;
}

export interface ComponentSchema {
  name: string;
  isDefaultExport: boolean;
  filePath: string;
  props: PropFieldSchema[];
}

function typeToSchema(
  checker: ts.TypeChecker,
  type: ts.Type,
  depth = 0,
): PropTypeSchema {
  if (depth > 3) return { kind: "unknown" };

  if (type.isStringLiteral()) return { kind: "literal", value: type.value };
  if (type.isNumberLiteral()) return { kind: "literal", value: type.value };

  const flags = type.getFlags();
  if (flags & ts.TypeFlags.BooleanLiteral) {
    const str = checker.typeToString(type);
    return { kind: "literal", value: str === "true" };
  }
  if (flags & ts.TypeFlags.String) return { kind: "string" };
  if (flags & ts.TypeFlags.Number) return { kind: "number" };
  if (flags & ts.TypeFlags.Boolean) return { kind: "boolean" };

  const typeStr = checker.typeToString(type);
  if (typeStr === "ReactNode" || typeStr === "React.ReactNode" || typeStr === "JSX.Element") {
    return { kind: "reactNode" };
  }

  if (type.isUnion()) {
    const nonNullish = type.types.filter(
      (t) => !(t.getFlags() & (ts.TypeFlags.Undefined | ts.TypeFlags.Null | ts.TypeFlags.Void)),
    );
    // Detect `boolean` represented as `false | true`
    if (
      nonNullish.length === 2 &&
      nonNullish.every((t) => Boolean(t.getFlags() & ts.TypeFlags.BooleanLiteral))
    ) {
      return { kind: "boolean" };
    }
    if (nonNullish.length === 1) {
      return typeToSchema(checker, nonNullish[0]!, depth + 1);
    }
    return {
      kind: "union",
      members: nonNullish.slice(0, 8).map((m) => typeToSchema(checker, m, depth + 1)),
    };
  }

  if (type.getCallSignatures().length > 0) {
    return { kind: "function" };
  }

  if (checker.isArrayType(type)) {
    const typeArgs = checker.getTypeArguments(type as ts.TypeReference);
    const elem = typeArgs[0] ? typeToSchema(checker, typeArgs[0], depth + 1) : { kind: "string" as const };
    return { kind: "array", element: elem };
  }

  const props = type.getProperties();
  if (props.length > 0) {
    // When a component extends React.ButtonHTMLAttributes / HTMLAttributes (>20 props),
    // skip inherited standard DOM/ARIA event handlers while keeping custom props + children/disabled/placeholder!
    const isLargeDomProps = props.length > 20;
    const KEEP_DOM_PROPS = new Set(["children", "disabled", "placeholder", "title", "href", "label", "value"]);
    const fields: PropFieldSchema[] = [];

    for (const sym of props) {
      const name = sym.getName();
      if (name.startsWith("__") || name === "ref" || name === "key" || name === "dangerouslySetInnerHTML") continue;
      if (isLargeDomProps) {
        const declFile = sym.declarations?.[0]?.getSourceFile().fileName ?? "";
        const isFromReactTypes = declFile.includes("node_modules/@types/react");
        if (isFromReactTypes && !KEEP_DOM_PROPS.has(name)) continue;
      }
      const decl = sym.valueDeclaration ?? sym.declarations?.[0];
      const propType = decl
        ? checker.getTypeOfSymbolAtLocation(sym, decl)
        : checker.getDeclaredTypeOfSymbol(sym);
      const optional = Boolean(sym.flags & ts.SymbolFlags.Optional);
      fields.push({
        name,
        optional,
        type: typeToSchema(checker, propType, depth + 1),
      });
      if (fields.length >= 20) break;
    }
    if (fields.length > 0) {
      return { kind: "object", properties: fields };
    }
  }

  return { kind: "unknown" };
}

/**
 * Uses the TypeScript Compiler API to discover exported React components and
 * extract structured schemas for their Props interfaces.
 */
export function analyzeReactComponents(filePath: string): ComponentSchema[] {
  const absPath = path.resolve(filePath);
  const configPath = ts.findConfigFile(path.dirname(absPath), ts.sys.fileExists, "tsconfig.json");
  let compilerOptions: ts.CompilerOptions = {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    jsx: ts.JsxEmit.ReactJSX,
    allowJs: true,
    skipLibCheck: true,
    noEmit: true,
  };

  if (configPath) {
    const read = ts.readConfigFile(configPath, ts.sys.readFile);
    if (!read.error) {
      const parsed = ts.parseJsonConfigFileContent(
        read.config,
        ts.sys,
        path.dirname(configPath),
      );
      compilerOptions = { ...compilerOptions, ...parsed.options, noEmit: true };
    }
  }

  const program = ts.createProgram([absPath], compilerOptions);
  const checker = program.getTypeChecker();
  const sf = program.getSourceFile(absPath);
  if (!sf) {
    throw new Error(`Could not load TypeScript source file: ${absPath}`);
  }

  const moduleSym = checker.getSymbolAtLocation(sf);
  if (!moduleSym) return [];

  const exports = checker.getExportsOfModule(moduleSym);
  const components: ComponentSchema[] = [];

  for (const exp of exports) {
    const exportName = exp.getName();
    const isDefaultExport = exportName === "default";
    const resolvedSym =
      exp.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(exp) : exp;
    const decl = resolvedSym.valueDeclaration ?? resolvedSym.declarations?.[0];
    if (!decl) continue;

    const symName = resolvedSym.getName();
    const compName = isDefaultExport
      ? symName !== "default"
        ? symName
        : path.basename(absPath, path.extname(absPath))
      : exportName;

    // Must look like a PascalCase React component
    if (!/^[A-Z]/.test(compName)) continue;

    const type = checker.getTypeOfSymbolAtLocation(resolvedSym, decl);
    const sigs = type.getCallSignatures();
    if (sigs.length === 0) continue;

    const sig = sigs[0]!;
    const firstParam = sig.getParameters()[0];
    let props: PropFieldSchema[] = [];

    if (firstParam) {
      const pDecl = firstParam.valueDeclaration ?? firstParam.declarations?.[0];
      const pType = pDecl
        ? checker.getTypeOfSymbolAtLocation(firstParam, pDecl)
        : checker.getDeclaredTypeOfSymbol(firstParam);
      const schema = typeToSchema(checker, pType, 0);
      if (schema.kind === "object") {
        props = schema.properties;
      }
    }

    components.push({
      name: compName,
      isDefaultExport,
      filePath: absPath,
      props,
    });
  }

  return components;
}
