import { unstable_cache } from 'next/cache';
import { db } from './db';
import { COMPANY } from './company';

export const AGENCY_TAG = 'agency';
export const AGENCY_KEYS = ['name', 'address', 'gstin', 'phone'] as const;
export type Agency = { name: string; short: string; address: string; gstin: string; phone: string; voucherType: string };

/** Agency name/address/GSTIN/phone: values saved in the Setting table (keys agency.name ...), falling back to lib/company.ts. */
export const getCompany = unstable_cache(async (): Promise<Agency> => {
  const rows = await db.setting.findMany({ where: { key: { startsWith: 'agency.' } } });
  const v = (k: string, d: string) => rows.find(r => r.key === `agency.${k}`)?.value?.trim() || d;
  const name = v('name', COMPANY.name);
  return { name, short: rows.some(r => r.key === 'agency.name' && r.value.trim()) ? name.split(' - ')[0] : COMPANY.short, address: v('address', COMPANY.address), gstin: v('gstin', COMPANY.gstin), phone: v('phone', COMPANY.phone), voucherType: COMPANY.voucherType };
}, ['agency'], { tags: [AGENCY_TAG], revalidate: 3600 });
