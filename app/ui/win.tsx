'use client';
// Shared pieces of the old-software look: desk + window, labels, fields, toolbar, lookup/list box, status bar.
// Every page (Credit Sales, Bills, Receipts, Masters, Tally Settings) is built from these.
import React, { useCallback, useEffect, useRef, useState } from 'react';

export const POS = (left: number, top: number, width?: number, height?: number): React.CSSProperties => ({ left, top, width, height });

/** Scale the 800x600 window up evenly on big screens (1:1 at 1366x768). */
export function useScale() {
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const f = () => setScale(Math.max(1, Math.min(window.innerWidth / 1366, (window.innerHeight - 50) / 630)));
    f(); window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);
  return scale;
}

/** Dotted desk with one window. Enter moves to the next [data-f] field; Esc leaves a field. */
export function Desk({ title, extra, onClose, onLastEnter, children }: {
  title: string; extra?: React.ReactNode; onClose?: () => void; onLastEnter?: () => void; children: React.ReactNode;
}) {
  const scale = useScale();
  const onKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const t = e.target as HTMLElement;
    if (!t.matches?.('[data-f]')) return;
    if (e.key === 'Escape') { t.blur(); return; }
    if (e.key !== 'Enter' || e.defaultPrevented || t.tagName === 'TEXTAREA' || (t as HTMLInputElement).type === 'checkbox') return;
    e.preventDefault();
    const all = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[data-f]')).filter(x => !(x as HTMLInputElement).disabled);
    const i = all.indexOf(t);
    if (i >= 0 && i < all.length - 1) { all[i + 1].focus(); (all[i + 1] as HTMLInputElement).select?.(); }
    else onLastEnter?.();
  };
  return (
    <main className="cs-root" style={{ minHeight: 'calc(100vh - 50px)', paddingTop: 30 * scale }}>
      <div style={{ width: 800 * scale, height: 600 * scale, margin: '0 auto' }}>
        <div className="cs-desk" style={{ transform: `scale(${scale})` }}>
          <div className="cs-win">
            <div className="cs-bar">{title}{extra}
              <div className="cs-x" style={{ right: 73, background: '#dbe9f6', color: '#345' }}>&#8211;</div>
              <div className="cs-x" style={{ right: 39, background: '#dbe9f6', color: '#345' }}>&#9633;</div>
              <div className={`cs-x ${onClose ? 'cs-click' : ''}`} role={onClose ? 'button' : undefined} aria-label={onClose ? 'Close' : undefined} onClick={onClose}>&#10005;</div>
            </div>
            <div className="cs-body" onKeyDown={onKey}>{children}</div>
          </div>
        </div>
      </div>
    </main>
  );
}

export const Lbl = ({ x, y, u, bold, children }: { x: number; y: number; u?: boolean; bold?: boolean; children: React.ReactNode }) =>
  <div className="cs-l" style={{ left: x, top: y }}>{u ? <u>{children}</u> : bold ? <b>{children}</b> : children}</div>;

/** Read-only sunken field. */
export const Fld = ({ x, y, w, h = 22, right, children }: { x: number; y: number; w: number; h?: number; right?: boolean; children?: React.ReactNode }) =>
  <div className={`cs-f ${right ? 'cs-n' : ''}`} style={POS(x, y, w, h)}>{children}</div>;

type InpProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'style'> & { x: number; y: number; w: number; h?: number; right?: boolean };
/** Editable sunken field (part of the Enter-to-next order). */
export function Inp({ x, y, w, h = 22, right, className, ...rest }: InpProps) {
  return <input data-f="" autoComplete="off" className={`cs-f ${right ? 'cs-n' : ''} ${className ?? ''}`} style={POS(x, y, w, h)}
    onFocus={e => e.currentTarget.select()} {...rest} />;
}
export function Sel({ x, y, w, h = 22, children, ...rest }: Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'style'> & { x: number; y: number; w: number; h?: number }) {
  return <select data-f="" className="cs-f" style={POS(x, y, w, h)} {...rest}>{children}</select>;
}
/** Small classic button placed on the form. */
export const Btn = ({ x, y, w, children, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { x: number; y: number; w: number }) =>
  <button type="button" className="cs-btn" style={{ left: x, top: y, width: w }} {...rest}>{children}</button>;

/** dd/mm/yyyy text field; value is an ISO date (yyyy-mm-dd) or ''. */
export const dmy = (iso: string) => { if (!iso) return ''; const [y, m, d] = iso.split('-'); return `${d}/${m}/${y}`; };
export const parseDmy = (t: string) => {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t.trim());
  if (!m) return null;
  const d = +m[1], mo = +m[2], y = +m[3]; const dt = new Date(y, mo - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
};
export function DateInp({ value, onChange, ...pos }: { value: string; onChange: (iso: string) => void; x: number; y: number; w: number; 'aria-label'?: string; onKeyDown?: React.KeyboardEventHandler<HTMLInputElement> }) {
  const [text, setText] = useState(dmy(value));
  useEffect(() => { setText(dmy(value)); }, [value]);
  return <Inp {...pos} placeholder="dd/mm/yyyy" value={text}
    onChange={e => { setText(e.target.value); if (e.target.value.trim() === '') onChange(''); else { const iso = parseDmy(e.target.value); if (iso) onChange(iso); } }}
    onBlur={() => setText(dmy(value))} />;
}

/** Bottom toolbar of classic buttons. */
export const Toolbar = ({ children }: { children: React.ReactNode }) => <div className="cs-tool">{children}</div>;
export const TBtn = ({ w, children, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { w: number }) =>
  <button type="button" style={{ width: w }} {...rest}>{children}</button>;

/** The white lookup / list box with a black header row. */
export const Look = React.forwardRef<HTMLDivElement, { x?: number; y?: number; w?: number; h?: number; list?: boolean; children: React.ReactNode }>(
  function Look({ x, y, w, h, list, children }, ref) {
    const st: React.CSSProperties | undefined = x === undefined ? undefined : { left: x, top: y, width: w, height: h };
    return <div ref={ref} className={`cs-look ${list ? 'cs-list' : ''}`} style={st}>{children}</div>;
  });

/** Black status bar at the bottom of the window. */
export const StatusBar = ({ type, children }: { type?: 'ok' | 'err' | 'warn'; children: React.ReactNode }) =>
  <div className={`cs-status ${type === 'err' ? 'err' : type === 'warn' ? 'warn' : ''}`} title={typeof children === 'string' ? children : undefined}
    style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', padding: '0 8px' }}>{children}</div>;

/** Messages and yes/no questions shown in the status bar (instead of pop-up boxes). */
export function useStatus(hint?: { type: 'ok' | 'err' | 'warn'; text: string } | null) {
  const [msg, setMsgState] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [q, setQ] = useState<{ text: string; done: (v: boolean) => void } | null>(null);
  useEffect(() => {
    if (!msg || msg.type === 'err') return;
    const t = setTimeout(() => setMsgState(null), 6000);
    return () => clearTimeout(t);
  }, [msg]);
  const say = useCallback((type: 'ok' | 'err', text: string) => setMsgState({ type, text }), []);
  const ask = useCallback((text: string) => new Promise<boolean>(res => setQ({ text, done: res })), []);
  const answer = useCallback((v: boolean) => { setQ(cur => { cur?.done(v); return null; }); }, []);
  useEffect(() => {
    if (!q) return;
    const h = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'y' || k === 'enter') { e.preventDefault(); e.stopPropagation(); answer(true); }
      else if (k === 'n' || k === 'escape') { e.preventDefault(); e.stopPropagation(); answer(false); }
    };
    window.addEventListener('keydown', h, true);
    return () => window.removeEventListener('keydown', h, true);
  }, [q, answer]);
  const bar = q
    ? <div className="cs-status" style={{ overflow: 'hidden', whiteSpace: 'nowrap' }}>{q.text}
        <button className="cs-sbtn" autoFocus onClick={() => answer(true)}>Yes (Y)</button>
        <button className="cs-sbtn" onClick={() => answer(false)}>No (N)</button></div>
    : msg ? <StatusBar type={msg.type}>{msg.text}</StatusBar>
    : hint ? <StatusBar type={hint.type}>{hint.text}</StatusBar> : null;
  return { say, ask, bar, clear: () => setMsgState(null) };
}
