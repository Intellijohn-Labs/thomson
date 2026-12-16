// Reads a CSV or .xlsx file in the browser into rows of {header: text}. No libraries.
export type Row = Record<string, string>;

export function parseCsv(text: string): Row[] {
  const t = text.replace(/^\uFEFF/, '');
  const delim = (t.split('\n')[0].match(/\t/g)?.length ?? 0) > (t.split('\n')[0].match(/,/g)?.length ?? 0) ? '\t' : ',';
  const rows: string[][] = []; let cur: string[] = [], f = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === delim) { cur.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; cur.push(f); f = ''; rows.push(cur); cur = []; }
    else f += c;
  }
  if (f !== '' || cur.length) { cur.push(f); rows.push(cur); }
  return toObjects(rows);
}

function toObjects(rows: string[][]): Row[] {
  const clean = rows.filter(r => r.some(c => c.trim() !== ''));
  if (!clean.length) return [];
  const head = clean[0].map(h => h.trim());
  return clean.slice(1).map(r => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()]).filter(([h]) => h)));
}

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const s = new Blob([data as unknown as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

/** First sheet of an .xlsx (a zip of XML files). */
export async function parseXlsx(buf: ArrayBuffer): Promise<Row[]> {
  const u = new Uint8Array(buf), dv = new DataView(buf);
  let e = u.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('This is not a valid .xlsx file.');
  const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true);
  const files = new Map<string, () => Promise<string>>();
  for (let i = 0; i < n; i++) {
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(u.subarray(p + 46, p + 46 + nl));
    files.set(name, async () => {
      const start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true);
      const raw = u.subarray(start, start + csize);
      return new TextDecoder().decode(method === 0 ? raw : await inflate(raw));
    });
    p += 46 + nl + el + cl;
  }
  const sheetName = [...files.keys()].filter(k => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort()[0];
  if (!sheetName) throw new Error('No worksheet found in this file.');
  const dom = (x: string) => new DOMParser().parseFromString(x, 'application/xml');
  const shared: string[] = [];
  if (files.has('xl/sharedStrings.xml')) for (const si of Array.from(dom(await files.get('xl/sharedStrings.xml')!()).getElementsByTagName('si'))) shared.push(Array.from(si.getElementsByTagName('t')).map(t => t.textContent ?? '').join(''));
  const col = (ref: string) => { let c = 0; for (const ch of ref.replace(/\d+/g, '')) c = c * 26 + ch.charCodeAt(0) - 64; return c - 1; };
  const rows: string[][] = [];
  for (const r of Array.from(dom(await files.get(sheetName)!()).getElementsByTagName('row'))) {
    const out: string[] = [];
    for (const c of Array.from(r.getElementsByTagName('c'))) {
      const t = c.getAttribute('t'), v = c.getElementsByTagName('v')[0]?.textContent ?? '';
      out[col(c.getAttribute('r') ?? 'A1')] = t === 's' ? shared[Number(v)] ?? '' : t === 'inlineStr' ? Array.from(c.getElementsByTagName('t')).map(x => x.textContent ?? '').join('') : v;
    }
    rows.push(Array.from(out, x => x ?? ''));
  }
  return toObjects(rows);
}

export async function readTable(file: File): Promise<Row[]> {
  return /\.xlsx$/i.test(file.name) ? parseXlsx(await file.arrayBuffer()) : parseCsv(await file.text());
}
