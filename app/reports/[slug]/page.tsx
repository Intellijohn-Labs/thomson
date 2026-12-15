import { notFound } from 'next/navigation';
import { billRange, reportDef } from '../../../lib/reports';
import ReportWindow from './ReportWindow';

export const dynamic = 'force-dynamic';

export default async function ReportPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const def = reportDef(slug);
  if (!def) notFound();
  const range = def.mode === 'bills' ? await billRange(def.kind!) : { min: null, max: null };
  return <ReportWindow slug={slug} form={def.form} title={def.title} mode={def.mode} askType={!!def.type} first={range.min} last={range.max} />;
}
