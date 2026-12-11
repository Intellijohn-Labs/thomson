export type PresetKey = 'a4' | 'a5' | 't80' | 't58' | 'dot' | 'custom';
export type Margins = { t: number; r: number; b: number; l: number };
export type PrintSettings = {
  preset: PresetKey; customW: number; customH: number; landscape: boolean; scale: number; margins: Margins;
  showGstin: boolean; showBranches: boolean; showRemarks: boolean; showSignature: boolean;
};

export const PRESETS: Record<PresetKey, { label: string; w: number; h: number | null; margin: number }> = {
  a4: { label: 'A4 (210 × 297 mm)', w: 210, h: 297, margin: 10 },
  a5: { label: 'A5 (148 × 210 mm)', w: 148, h: 210, margin: 8 },
  t80: { label: 'Thermal 3-inch (80 mm)', w: 80, h: null, margin: 3 },
  t58: { label: 'Thermal 2-inch (58 mm)', w: 58, h: null, margin: 2 },
  dot: { label: 'Dot Matrix (Continuous / Half-Page)', w: 241, h: 140, margin: 6 },
  custom: { label: 'Custom Size', w: 148, h: 210, margin: 8 },
};
export const marginsOf = (m: number): Margins => ({ t: m, r: m, b: m, l: m });

export const DEFAULTS: PrintSettings = {
  preset: 'a5', customW: 148, customH: 210, landscape: false, scale: 100, margins: marginsOf(8),
  showGstin: true, showBranches: true, showRemarks: true, showSignature: true,
};

const KEY = 'thomson.printSettings.v1';
export function loadPrintSettings(): PrintSettings {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return DEFAULTS; }
}
export function savePrintSettings(s: PrintSettings) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ }
}

export type Layout = 'wide' | 'thermal' | 'dot';
export function resolve(s: PrintSettings) {
  const p = PRESETS[s.preset];
  let w = s.preset === 'custom' ? s.customW : p.w;
  let h: number | null = s.preset === 'custom' ? s.customH : p.h;
  if (s.landscape && h !== null && s.preset !== 't80' && s.preset !== 't58') [w, h] = [h, w];
  const layout: Layout = s.preset === 'dot' ? 'dot' : s.preset === 't80' || s.preset === 't58' || (s.preset === 'custom' && w < 110) ? 'thermal' : 'wide';
  return { w, h, layout };
}
