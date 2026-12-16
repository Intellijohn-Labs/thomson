import { sessionUser } from '../../lib/password';
import PasswordForm from './PasswordForm';

export const dynamic = 'force-dynamic';

export default async function PasswordPage() {
  return <PasswordForm user={await sessionUser()} />;
}
