import Link from 'next/link';

export default async function Soon({ searchParams }: { searchParams: Promise<{ name?: string }> }) {
  const { name } = await searchParams;
  return (
    <main className="flex min-h-[calc(100vh-57px)] items-start justify-center bg-slate-50 px-4 py-10">
      <section className="w-full max-w-md rounded-lg border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-800">{name || 'This screen'}</div>
        <div className="p-4 text-sm text-slate-700">
          <p className="mb-4">This screen has not been built yet.</p>
          <Link href="/billing" className="btn btn-primary">Back to Credit Sales</Link>
        </div>
      </section>
    </main>
  );
}
