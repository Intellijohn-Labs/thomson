import { getCompany } from '../../lib/agency';
import AgencyView from './AgencyForm';

export const dynamic = 'force-dynamic';

export default async function AgencyPage() {
  const c = await getCompany();
  return <AgencyView c={{ name: c.name, outlet: c.outlet, address: c.address, gstin: c.gstin, phone: c.phone, fromTally: c.fromTally }} />;
}
