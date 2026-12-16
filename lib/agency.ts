import { unstable_cache } from 'next/cache';
import { db } from './db';
import { COMPANY } from './company';

export const AGENCY_TAG = 'agency';
/** Optional heading details kept in the Setting table (rows agency.<key>). Edited in Tally Settings, used ONLY for printed headings and reports; never sent to Tally. */
export const HEADING_KEYS = ['address', 'place', 'pin', 'phone', 'gstin'] as const;
export type Agency = {
  name: string; short: string; outlet: string; address: string; gstin: string; phone: string; voucherType: string;
  fromTally: boolean; // false = Tally name is still empty, so the built-in name/address (lib/company.ts) are shown
};

/**
 * The agency name and outlet names come from Tally Settings (Tally name, Godown, Branch), so the app always shows what is in Tally.
 * Address, place, PIN, phone and GSTIN are optional extra Tally Settings fields used only for headings.
 * Anything still empty falls back to lib/company.ts.
 */
export const getCompany = unstable_cache(async (): Promise<Agency> => {
  const rows = await db.setting.findMany({ where: { OR: [{ key: { in: ['tallyName', 'godown', 'branch'] } }, { key: { startsWith: 'agency.' } }] } });
  const get = (k: string) => rows.find(r => r.key === k)?.value?.trim() ?? '';
  const tallyName = get('tallyName');
  const name = tallyName || COMPANY.name;
  const outlet = [...new Set([get('branch'), get('godown')].filter(Boolean))].join(' / ');
  const h = (k: string) => get(`agency.${k}`);
  const parts = [h('address'), h('place'), h('pin')].filter(Boolean);
  const address = parts.length ? parts.join(', ') : COMPANY.address;
  return {
    name, short: name.split(/\s+-\s+/)[0].trim() || name, outlet, address,
    gstin: h('gstin') || COMPANY.gstin, phone: h('phone') || COMPANY.phone, voucherType: COMPANY.voucherType, fromTally: !!tallyName,
  };
}, ['agency-from-tally'], { tags: [AGENCY_TAG], revalidate: 3600 });
