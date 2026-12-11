import { PrismaClient } from '@prisma/client';
const db = new PrismaClient();

async function main() {
  if ((await db.customer.count()) > 0) { console.log('Already seeded.'); return; }

  const anna = await db.customer.create({ data: {
    name: 'ANNA POULTRY FARM', address: 'P.O. THAZHEKKAD', place: 'KOMBODINJAMMAKKAL',
    gstin: '32AAAAA0000A1Z5', phone: '9847000001', tallyLedger: 'ANNA POULTRY FARM' } });
  const sree = await db.customer.create({ data: {
    name: 'SREE MURUGAN POULTRY', address: 'MALA ROAD', place: 'MALA',
    gstin: '', phone: '9847000002', tallyLedger: 'SREE MURUGAN POULTRY' } });

  const feeds: [string, number, number][] = [
    ['Pre Starter 50 kg', 2150, 50], ['Pre Starter 60 kg', 2580, 60],
    ['Starter 50 kg', 2080, 50], ['Starter 60 kg', 2496, 60],
    ['Finisher 50 kg', 2020, 50], ['Finisher 60 kg', 2424, 60],
  ];
  for (const [i, [name, rate, bagWeight]] of feeds.entries())
    await db.feedItem.create({ data: { name, rate, bagWeight, tallyStockItem: name.toUpperCase(), sortOrder: i } });

  const branches: [string, string, string][] = [
    ['241', 'ABUBAKKAR', 'THALOOPPADAM'], ['223', 'AMEER ALI', 'BALAPALLIPURAM'],
    ['217', 'NARAYANAN', 'KOMBODINJAMMAKKAL'], ['201', 'BABU', 'KOMBODINJAMMAKKAL'],
    ['202', 'CHANDRAN', 'THAZHEKKAD'], ['205', 'DAMODARAN', 'MALA'],
    ['208', 'GEORGE', 'ANNAMANADA'], ['211', 'HAMZA', 'THALOOPPADAM'],
    ['214', 'JOSEPH', 'BALAPALLIPURAM'], ['219', 'KUNHAMMED', 'KOMBODINJAMMAKKAL'],
    ['226', 'MOIDEEN', 'THAZHEKKAD'], ['230', 'RAJAN', 'MALA'],
    ['233', 'SAIDALAVI', 'THALOOPPADAM'], ['237', 'VARGHESE', 'ANNAMANADA'],
  ];
  for (const [code, name, place] of branches)
    await db.branch.create({ data: { code, name, place, tallyLedger: `${name} (${code})`, customerId: anna.id } });

  // One sample bill so the next bill number is 14738
  const [ps50, , st50] = await db.feedItem.findMany({ orderBy: { sortOrder: 'asc' } });
  const bs = await db.branch.findMany({ where: { code: { in: ['241', '223', '217'] } } });
  const lines = [{ f: ps50, qty: 40 }, { f: st50, qty: 60 }];
  const totalAmount = lines.reduce((s, l) => s + l.qty * l.f.rate, 0);
  await db.bill.create({ data: {
    billNo: 14737, date: new Date(), customerId: anna.id, remarks: 'Sample bill',
    totalQty: 100, totalAmount, tcsRate: 0, tcs: 0, grandTotal: Math.round(totalAmount),
    items: { create: lines.map(l => ({ feedItemId: l.f.id, name: l.f.name, tallyStockItem: l.f.tallyStockItem,
      qty: l.qty, rate: l.f.rate, amount: l.qty * l.f.rate })) },
    branches: { create: [40, 30, 30].map((qty, i) => ({ branchId: bs[i].id, code: bs[i].code, name: bs[i].name,
      place: bs[i].place, tallyLedger: bs[i].tallyLedger, qty })) },
  } });
  console.log('Seeded.');
}
main().finally(() => db.$disconnect());
