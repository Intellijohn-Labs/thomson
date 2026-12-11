// Pure definitions (no database) so serializers and tests can use them.
export type SettingKey = 'integrationId' | 'tallyName' | 'godown' | 'branch' | 'salesEndpoint' | 'receiptEndpoint';
export type TallySettings = Record<SettingKey, string>;
export type ExportType = 'sales' | 'receipt';

export const SETTING_DEFS: { key: SettingKey; label: string; help: string; needed: 'sales' | 'receipt' | 'push-sales' | 'push-receipt' }[] = [
  { key: 'integrationId', label: 'Integration ID', help: 'A number given to you by the Tally team.', needed: 'receipt' },
  { key: 'tallyName', label: 'Tally name', help: 'The name the Tally team gave for your company.', needed: 'receipt' },
  { key: 'godown', label: 'Godown', help: 'The godown name used in Tally for these sales.', needed: 'sales' },
  { key: 'branch', label: 'Branch', help: 'The branch name used in Tally for these sales.', needed: 'sales' },
  { key: 'salesEndpoint', label: 'Sales push URL', help: 'Web address for sending bills straight to Tally. Only needed for “Send to Tally”.', needed: 'push-sales' },
  { key: 'receiptEndpoint', label: 'Receipt push URL', help: 'Web address for sending receipts straight to Tally. Only needed for “Send to Tally”.', needed: 'push-receipt' },
];

export const EMPTY_SETTINGS: TallySettings = { integrationId: '', tallyName: '', godown: '', branch: '', salesEndpoint: '', receiptEndpoint: '' };

/** Thrown when an export must be blocked; `details` lists every problem. */
export class TallyExportError extends Error {
  constructor(message: string, public details: string[] = []) { super(message); this.name = 'TallyExportError'; }
}

/** Settings that are required (and still empty) for this export. */
export function missingSettings(type: ExportType, s: TallySettings, push = false): string[] {
  const need = new Set<string>([type, ...(push ? [`push-${type}`] : [])]);
  return SETTING_DEFS.filter(d => need.has(d.needed) && !s[d.key].trim()).map(d => d.label);
}

export function assertSettings(type: ExportType, s: TallySettings, push = false) {
  const m = missingSettings(type, s, push);
  if (m.length) throw new TallyExportError(`Tally settings missing: ${m.join(', ')}. Fill them in under Admin → Tally Settings.`, m);
  if (type === 'receipt' && !Number.isFinite(Number(s.integrationId))) {
    throw new TallyExportError('Tally setting "Integration ID" must be a number.', ['Integration ID']);
  }
}
