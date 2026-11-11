/** Drobné pomocníky pro klientské skripty administrace. */

export function esc(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

export function num(value: unknown): number {
  const n = parseFloat(String(value ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}

const cache = new Map<number, Intl.NumberFormat>();
export function fmt(n: number, d = 0): string {
  let nf = cache.get(d);
  if (!nf) cache.set(d, (nf = new Intl.NumberFormat('cs-CZ', { minimumFractionDigits: d, maximumFractionDigits: d })));
  return nf.format(n || 0);
}
export const kc = (n: number) => `${fmt(Math.round(n))} Kč`;

export function readJson<T>(id: string): T {
  const el = document.getElementById(id);
  return JSON.parse(el?.textContent || 'null') as T;
}

export function flash(el: HTMLElement | null, text: string, ms = 3000) {
  if (!el) return;
  el.textContent = text;
  window.clearTimeout(Number(el.dataset.t));
  el.dataset.t = String(window.setTimeout(() => (el.textContent = ''), ms));
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }
}

export interface Column<R> {
  key: keyof R & string;
  label: string;
  type?: 'text' | 'num';
  step?: string;
  readonly?: boolean;
  format?: (v: unknown) => string;
}

/** Editovatelná tabulka řádků (barvy, komponenty, zásuvky…). Mění pole `rows` na místě. */
export function editTable<R extends Record<string, unknown>>(
  host: HTMLElement,
  rows: R[],
  cols: Column<R>[],
  opts: { onChange: () => void; newRow?: () => R; fixed?: boolean },
) {
  const render = () => {
    const head = cols.map((c) => `<th class="px-2 py-1.5 ${c.type === 'num' ? 'text-right' : 'text-left'}">${esc(c.label)}</th>`).join('');
    const body = rows
      .map((r, i) => {
        const cells = cols
          .map((c) => {
            if (c.readonly) return `<td class="px-2 py-1 font-semibold whitespace-nowrap">${esc(c.format ? c.format(r[c.key]) : r[c.key])}</td>`;
            const isNum = c.type === 'num';
            return `<td class="px-1 py-1"><input data-i="${i}" data-k="${esc(c.key)}" type="${isNum ? 'number' : 'text'}" ${c.step ? `step="${c.step}"` : ''} ${isNum ? 'inputmode="decimal"' : ''} value="${esc(r[c.key])}" aria-label="${esc(c.label)}" class="w-full rounded border border-slate-300 px-2 py-1 ${isNum ? 'text-right tabular-nums min-w-24' : 'min-w-56'} focus:border-orange-500 focus:outline-none"></td>`;
          })
          .join('');
        const del = opts.fixed ? '' : `<td class="px-1"><button type="button" data-del="${i}" aria-label="Odebrat řádek" class="rounded px-2 text-lg text-slate-400 hover:bg-red-50 hover:text-red-600">×</button></td>`;
        return `<tr class="border-t border-slate-100">${cells}${del}</tr>`;
      })
      .join('');
    host.innerHTML = `<div class="overflow-x-auto rounded border border-slate-200"><table class="w-full text-sm"><thead class="bg-slate-50 text-xs text-slate-500"><tr>${head}${opts.fixed ? '' : '<th></th>'}</tr></thead><tbody>${body}</tbody></table></div>${opts.fixed ? '' : '<button type="button" data-add="1" class="mt-2 rounded border border-slate-300 px-3 py-1 text-sm hover:border-orange-500">+ Přidat řádek</button>'}`;
  };
  host.oninput = (e) => {
    const t = e.target as HTMLInputElement;
    if (!t.dataset.k) return;
    const col = cols.find((c) => c.key === t.dataset.k)!;
    (rows[Number(t.dataset.i)] as Record<string, unknown>)[col.key] = col.type === 'num' ? num(t.value) : t.value;
    opts.onChange();
  };
  host.onclick = (e) => {
    const t = e.target as HTMLElement;
    if (t.dataset.del !== undefined) {
      rows.splice(Number(t.dataset.del), 1);
      render();
      opts.onChange();
    } else if (t.dataset.add && opts.newRow) {
      rows.push(opts.newRow());
      render();
      opts.onChange();
      host.querySelector<HTMLInputElement>('tbody tr:last-child input')?.focus();
    }
  };
  render();
}

export const newId = (prefix: string) => `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
