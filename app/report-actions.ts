'use server';
import { buildReport, reportDef, type Params, type ReportTable } from '../lib/reports';

export async function runReport(slug: string, p: Params): Promise<ReportTable | null> {
  if (!reportDef(slug)) return null;
  return buildReport(slug, p);
}
