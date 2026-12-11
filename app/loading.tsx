export default function Loading() {
  return (
    <main className="min-h-[calc(100vh-57px)] bg-slate-50 px-4 py-4" aria-busy="true">
      <div className="mx-auto max-w-[1280px] animate-pulse">
        <div className="mb-4 h-7 w-40 rounded bg-slate-200" />
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="h-72 rounded-lg border border-slate-200 bg-white" />
          <div className="h-72 rounded-lg border border-slate-200 bg-white" />
        </div>
        <div className="mt-4 h-40 rounded-lg border border-slate-200 bg-white" />
      </div>
    </main>
  );
}
