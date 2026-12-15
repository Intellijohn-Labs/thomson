'use server';
import { revalidatePath, revalidateTag } from 'next/cache';
import { db } from '../lib/db';
import { AGENCY_KEYS, AGENCY_TAG } from '../lib/agency';

export async function saveAgency(v: Record<string, string>): Promise<{ ok: boolean; error?: string }> {
  const name = String(v.name ?? '').trim();
  if (!name) return { ok: false, error: 'Agency name is required.' };
  try {
    for (const k of AGENCY_KEYS) {
      const value = String(v[k] ?? '').trim();
      await db.setting.upsert({ where: { key: `agency.${k}` }, update: { value }, create: { key: `agency.${k}`, value } });
    }
    revalidateTag(AGENCY_TAG); revalidatePath('/', 'layout');
    return { ok: true };
  } catch (e: any) { return { ok: false, error: e?.message ?? 'Failed' }; }
}
