import { currentUser } from '../../lib/password';
import PasswordForm from './PasswordForm';

export const dynamic = 'force-dynamic';

export default async function PasswordPage({ searchParams }: { searchParams: Promise<{ first?: string }> }) {
  const { first } = await searchParams;
  return <PasswordForm user={await currentUser()} first={first === '1'} />;
}
