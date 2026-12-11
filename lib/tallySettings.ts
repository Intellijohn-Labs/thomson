import { db } from './db';
import { EMPTY_SETTINGS, type SettingKey, type TallySettings } from './tallySettingsDefs';

export async function loadTallySettings(): Promise<TallySettings> {
  const rows = await db.setting.findMany();
  const out: TallySettings = { ...EMPTY_SETTINGS };
  for (const r of rows) if (r.key in out) out[r.key as SettingKey] = r.value;
  return out;
}
