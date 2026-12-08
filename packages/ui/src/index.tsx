import {
  forwardRef, useEffect, useId, useLayoutEffect, useRef, useState,
} from "react";
import type { ComponentPropsWithoutRef, KeyboardEvent, ReactNode } from "react";
import "./styles.css";

function classes(base: string, extra?: string) {
  return extra ? base + " " + extra : base;
}

type DivProps = ComponentPropsWithoutRef<"div">;

export function Row({ className, ...props }: DivProps) {
  return <div {...props} className={classes("bend-row", className)} />;
}

export function Cluster({ className, ...props }: DivProps) {
  return <div {...props} className={classes("bend-cluster", className)} />;
}

export function Icon({ className, ...props }: ComponentPropsWithoutRef<"span">) {
  return <span {...props} aria-hidden="true" className={classes("bend-icon", className)} />;
}

export function FieldGrid({ className, ...props }: ComponentPropsWithoutRef<"dl">) {
  return <dl {...props} className={classes("bend-field-grid", className)} />;
}

export function FieldRow({ label, children, actions }: {
  label: ReactNode;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="bend-field-row">
      <dt>{label}</dt>
      <dd>{children}</dd>
      {actions != null && <dd>{actions}</dd>}
    </div>
  );
}

type LinkProps = ComponentPropsWithoutRef<"a"> & { href: string };

export const NavLink = forwardRef<HTMLAnchorElement, LinkProps>(function NavLink(
  { className, ...props }, ref,
) {
  return <a {...props} ref={ref} className={classes("bend-target", className)} />;
});

type ButtonProps = Omit<ComponentPropsWithoutRef<"button">, "type">;

export const ActionButton = forwardRef<HTMLButtonElement, ButtonProps>(function ActionButton(
  { className, ...props }, ref,
) {
  return <button {...props} ref={ref} type="button" className={classes("bend-target", className)} />;
});

type TabsProps = Omit<DivProps, "role" | "aria-label"> & { label: string };

export function ScrollTabs({ label, className, onKeyDown, ...props }: TabsProps) {
  function moveFocus(event: KeyboardEvent<HTMLDivElement>) {
    onKeyDown?.(event);
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;

    const list = event.currentTarget;
    const tabs = [...list.querySelectorAll<HTMLButtonElement>("[data-bend-tab]:enabled")]
      .filter(tab => tab.closest('[role="tablist"]') === list);
    const current = tabs.findIndex(tab => tab === event.target);
    if (current === -1) return;

    const direction = getComputedStyle(list).direction === "rtl" ? -1 : 1;
    const step = event.key === "ArrowRight" ? direction : -direction;
    let next = (current + step + tabs.length) % tabs.length;
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = tabs.length - 1;
    event.preventDefault();
    const nextTab = tabs[next];
    if (nextTab) {
      nextTab.focus();
      nextTab.click();
    }
  }

  return (
    <div {...props} role="tablist" aria-label={label} aria-orientation="horizontal"
      className={classes("bend-tabs", className)} onKeyDown={moveFocus} />
  );
}

type TabProps = Omit<ButtonProps, "role" | "tabIndex" | "aria-selected" | "aria-controls"> & {
  id: string;
  panelId: string;
  selected: boolean;
};

export function Tab({ panelId, selected, className, ...props }: TabProps) {
  return (
    <ActionButton {...props} role="tab" aria-selected={selected} aria-controls={panelId}
      tabIndex={selected ? 0 : -1} className={classes("bend-tab", className)} data-bend-tab="" />
  );
}

type TextProps = Omit<ComponentPropsWithoutRef<"span">, "children" | "title"> & (
  | { kind: "identifier"; children: string }
  | { kind: "teaser" | "prose" | "metric"; children: ReactNode }
);

export function Text({ kind, children, className, ...props }: TextProps) {
  if (kind === "identifier") {
    return <Identifier {...props} className={className} value={children} />;
  }
  return (
    <span {...props} data-bend-text={kind} className={classes("bend-text", className)}>
      {children}
    </span>
  );
}

function Identifier({ value, className, ...props }: Omit<ComponentPropsWithoutRef<"span">, "children" | "title"> & {
  value: string;
}) {
  const id = useId();
  const text = useRef<HTMLSpanElement>(null);
  const [clipped, setClipped] = useState(false);

  useEffect(() => {
    const label = text.current!;
    const measure = () => setClipped(label.scrollWidth > label.clientWidth);
    const observer = new ResizeObserver(measure);
    observer.observe(label);
    document.fonts.addEventListener("loadingdone", measure);
    measure();
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener("loadingdone", measure);
    };
  }, [value]);

  return (
    <span {...props} data-bend-text="identifier" className={classes("bend-identifier", className)}>
      <span ref={text} data-bend-value="" aria-hidden={clipped || undefined}>{value}</span>
      {clipped && (
        <>
          <ActionButton className="bend-identifier-toggle" aria-controls={id}
            ref={button => { button?.setAttribute("popovertarget", id); }}>
            {value}
          </ActionButton>
          <span id={id} className="bend-identifier-full" tabIndex={0}
            ref={panel => {
              if (panel) {
                panel.popover = "auto";
                panel.autofocus = true;
              }
            }}>
            {value}
          </span>
        </>
      )}
    </span>
  );
}

type DialogProps = {
  open: boolean;
  label: string;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
};

export function Dialog({ open, label, onOpenChange, children }: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const onBackdrop = useRef(false);

  useLayoutEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current!;
    const opener = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, [open]);

  return (
    <dialog ref={dialogRef} className="bend-dialog" aria-label={label}
      onCancel={event => {
        event.preventDefault();
        onOpenChange(false);
      }}
      onClose={event => {
        if (open && !event.currentTarget.open) onOpenChange(false);
      }}
      onPointerDown={event => { onBackdrop.current = event.target === event.currentTarget; }}
      onClick={event => {
        if (onBackdrop.current && event.target === event.currentTarget) onOpenChange(false);
        onBackdrop.current = false;
      }}>
      <div className="bend-dialog-content">{children}</div>
    </dialog>
  );
}
