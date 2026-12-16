import LoginForm from './LoginForm';
import { getCompany } from '../../lib/agency';
import { cachedUserNames, registrationOpen } from '../../lib/password';

export const dynamic = 'force-dynamic';

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return <LoginForm next={next ?? ''} company={(await getCompany()).short} canRegister={await registrationOpen()} noAccounts={(await cachedUserNames()).length === 0} />;
}
