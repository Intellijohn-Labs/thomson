import { listClosedDays } from '../day-actions';
import DayWindow from './DayWindow';

export const dynamic = 'force-dynamic';

export default async function DayPage({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const { mode } = await searchParams;
  return <DayWindow mode={mode === 'open' ? 'open' : 'close'} closed={await listClosedDays()} />;
}
