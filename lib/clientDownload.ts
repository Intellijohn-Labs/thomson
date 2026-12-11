/** Fetch a Tally JSON export; on a blocked export show the server's message instead of saving an error file. */
export async function downloadTallyJson(type: 'sales' | 'receipt', ids: number[]): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch(`/api/tally/json?type=${type}&ids=${ids.join(',')}`);
  if (!res.ok) {
    const j = await res.json().catch(() => null);
    return { ok: false, error: j?.error ?? `Export failed (${res.status})` };
  }
  const blob = await res.blob();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = type === 'receipt' ? 'receipt.json' : 'Sales.json';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  return { ok: true };
}
