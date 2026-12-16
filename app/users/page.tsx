import { listUserNames, sessionUser } from '../../lib/password';
import { db } from '../../lib/db';
import UsersClient from './UsersClient';

export const dynamic = 'force-dynamic';

export default async function UsersPage() {
  const [users, me, stored] = await Promise.all([listUserNames(), sessionUser(), db.setting.findUnique({ where: { key: 'auth.regCode' } })]);
  const regSource = process.env.ADMIN_REG_CODE ? 'server setting (ADMIN_REG_CODE)' : stored?.value ? 'saved here (THOMSON-ADMIN also works)' : 'THOMSON-ADMIN only';
  return <UsersClient users={users} me={me} regSource={regSource} />;
}
