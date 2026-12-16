import { unstable_cache } from 'next/cache';
import { db } from './db';

/**
 * Master lists (customers, branches, feed items) change rarely, so they are cached on the server and
 * only re-read after an admin save/delete (which calls revalidateTag(MASTERS_TAG)) or after an hour.
 */
export const MASTERS_TAG = 'masters';
const opt = { tags: [MASTERS_TAG], revalidate: 3600 };

// two separate customer lists: credit-bill customers (all the existing ones) and cash-bill customers
export const getCustomers = unstable_cache(() => db.customer.findMany({ where: { kind: 'credit' }, orderBy: { name: 'asc' } }), ['customers-by-name'], opt);
export const getCashCustomers = unstable_cache(() => db.customer.findMany({ where: { kind: 'cash' }, orderBy: { name: 'asc' } }), ['cash-customers-by-name'], opt);
export const getBranchesByName = unstable_cache(() => db.branch.findMany({ orderBy: { name: 'asc' } }), ['branches-by-name'], opt);
export const getBranchesByCode = unstable_cache(() => db.branch.findMany({ orderBy: { code: 'asc' } }), ['branches-by-code'], opt);
export const getFeeds = unstable_cache(() => db.feedItem.findMany({ orderBy: { sortOrder: 'asc' } }), ['feeds'], opt);
export const getCustomerNames = unstable_cache(
  () => db.customer.findMany({ where: { kind: 'credit' }, orderBy: { name: 'asc' }, select: { id: true, name: true } }), ['customer-names'], opt);

// suppliers (Purchase screen); addSupplier clears the masters tag
export const getSuppliers = unstable_cache(() => db.supplier.findMany({ orderBy: { name: 'asc' } }), ['suppliers-by-name'], opt);

// dated rates (Rates & Bags); saving rates clears the masters tag
export const getRateTable = unstable_cache(async () => (await db.itemRate.findMany()).map(r => ({ feedItemId: r.feedItemId, date: r.date.toISOString().slice(0, 10), rate: r.rate })), ['item-rates'], opt);
