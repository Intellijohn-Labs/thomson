import { getCompany } from '../../lib/agency';
import AgencyForm from './AgencyForm';

export const dynamic = 'force-dynamic';

export default async function AgencyPage() {
  const c = await getCompany();
  return <AgencyForm initial={{ name: c.name, address: c.address, gstin: c.gstin, phone: c.phone }} />;
}
