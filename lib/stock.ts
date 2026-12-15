/** The three product groups used by Purchase and by stock. Each group adds up all its bag sizes (50 / 60 kg here). */
export const PRODUCTS = ['Pre Starter', 'Starter', 'Finisher'] as const;
export type Product = (typeof PRODUCTS)[number];

/** "Pre Starter 60 kg" -> "Pre Starter"; "Damaged Feed" or anything else -> null. */
export function productOf(itemName: string): Product | null {
  const n = itemName.trim().toLowerCase().replace(/\s+/g, ' ');
  if (n.startsWith('pre starter') || n.startsWith('pre-starter')) return 'Pre Starter';
  if (n.startsWith('starter')) return 'Starter';
  if (n.startsWith('finisher')) return 'Finisher';
  return null;
}
export const openingKey = (p: Product) => `openingStock.${p}`;
