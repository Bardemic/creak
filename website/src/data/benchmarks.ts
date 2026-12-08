export interface AbRow {
  model: string;
  app: string;
  withoutCreak: number;
  withCreak: number;
}

export const AB_ROWS: AbRow[] = [
  { model: "Claude Haiku 5.5", app: "PulseCheck", withoutCreak: 9, withCreak: 0 },
  { model: "Gemini 4 Hydrogen", app: "HookForge", withoutCreak: 64, withCreak: 0 },
  { model: "GPT-6 Luna", app: "TickGrid", withoutCreak: 105, withCreak: 0 },
];
