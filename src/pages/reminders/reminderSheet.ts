import * as XLSX from 'xlsx';
import type { ReminderCategory } from '../../services/api/reminders';

// ─── Reading a bill list from Excel / CSV ───────────────────────────────────────
// The first sheet with a name column and a date column is used. Dates may be real dates ("20-01-2027") or just the
// day of the month ("4th of every month", 4): then the next such day from today is taken.

export interface SheetRow {
  key: string;
  include: boolean;
  title: string;
  category: ReminderCategory;
  amount: string;
  dueDate: string;
  lastDate: string;
  /** Name as written in the sheet, matched to a person by the page */
  ownerName: string;
  /** null = not given in the sheet */
  shared: boolean | null;
  /** What the user should look at before creating */
  notes: string[];
}

export class SheetError extends Error {}

export const MAX_ROWS = 200;
const pad = (n: number) => String(n).padStart(2, '0');
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const isReal = (y: number, m: number, d: number) => y >= 2000 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= daysIn(y, m);

type Cell = string | number | boolean | Date | null | undefined;
type ReadDate = { kind: 'date'; day: string } | { kind: 'dayOfMonth'; days: number[]; fixed: boolean } | null;

/** "4th of every month", "3rd and 4th", "2Oth" (letter O), 4, 20-01-2027, 2027-01-20 or a real Excel date */
export function readDate(cell: Cell): ReadDate {
  if (cell === null || cell === undefined || cell === '') return null;
  if (cell instanceof Date) {
    // The library can give midnight some seconds early in India time, which would be the day before
    const at = new Date(cell.getTime() + 3600_000);
    return { kind: 'date', day: iso(at.getFullYear(), at.getMonth() + 1, at.getDate()) };
  }
  if (typeof cell === 'number') {
    if (Number.isInteger(cell) && cell >= 1 && cell <= 31) return { kind: 'dayOfMonth', days: [cell], fixed: false };
    return null;
  }
  const raw = String(cell).trim();
  const text = raw.replace(/(?<=\d)[oO](?=\d|st|nd|rd|th|\b)/g, '0');
  const fixed = text !== raw;
  let m = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return isReal(+m[1], +m[2], +m[3]) ? { kind: 'date', day: iso(+m[1], +m[2], +m[3]) } : null;
  m = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/); // day first, as in India
  if (m) return isReal(+m[3], +m[2], +m[1]) ? { kind: 'date', day: iso(+m[3], +m[2], +m[1]) } : null;
  const days = [...text.matchAll(/(?<!\d)(\d{1,2})(?:st|nd|rd|th)?(?![\d])/gi)].map((x) => Number(x[1])).filter((d) => d >= 1 && d <= 31);
  if (!days.length || /\d{3,}/.test(text) || /jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec/i.test(text)) return null;
  return { kind: 'dayOfMonth', days, fixed };
}

/** The next time this day of the month comes, today included (the 31st falls back to the month's last day) */
export function nextDayOfMonth(day: number, from: string): string {
  let [y, m] = from.split('-').map(Number);
  for (let i = 0; i < 2; i++) {
    const at = iso(y, m, Math.min(day, daysIn(y, m)));
    if (at >= from) return at;
    m += 1;
    if (m > 12) { m = 1; y += 1; }
  }
  return iso(y, m, Math.min(day, daysIn(y, m)));
}

const HEADERS: Record<'title' | 'due' | 'dueText' | 'last' | 'amount' | 'category' | 'owner' | 'shared', RegExp> = {
  last: /last\s*date|last\s*day|final\s*date|deadline/i,
  due: /^(payment|pay|reminder)\s*date|^date$/i,
  dueText: /due/i,
  amount: /amount|₹|\brs\b/i,
  category: /category|type/i,
  owner: /responsible|owner|person|assigned/i,
  shared: /who can see|private|shared|visib/i,
  title: /service|name|title|particular|bill|item|description/i,
};
type Field = keyof typeof HEADERS;

function columnsOf(row: Cell[]): Partial<Record<Field, number>> {
  const out: Partial<Record<Field, number>> = {};
  row.forEach((c, i) => {
    const h = String(c ?? '').trim();
    if (!h || h.length > 60) return;
    const field = (Object.keys(HEADERS) as Field[]).find((f) => out[f] === undefined && HEADERS[f].test(h));
    if (field) out[field] = i;
  });
  return out;
}

function categoryOf(text: string, title: string): ReminderCategory {
  const t = text.trim().toLowerCase();
  const known = (['bill', 'renewal', 'subscription', 'tax', 'other'] as ReminderCategory[]).find((c) => t.startsWith(c));
  if (known) return known;
  return /\bgst|\bgstr|^3b$|\btds\b|\btax\b/i.test(title) ? 'tax' : 'bill';
}

const cleanTitle = (c: Cell) => String(c ?? '').replace(/\s+/g, ' ').trim();

export function rowsFrom(table: Cell[][], today: string): SheetRow[] {
  const headerAt = table.slice(0, 20).findIndex((r) => {
    const c = columnsOf(r ?? []);
    return c.title !== undefined && (c.due !== undefined || c.dueText !== undefined);
  });
  if (headerAt < 0) throw new SheetError('No heading row found. The sheet needs a name column and a payment or due date column. Try the sample file.');
  const col = columnsOf(table[headerAt]);
  const at = (r: Cell[], f: Field) => (col[f] === undefined ? undefined : r[col[f]!]);
  const rows: SheetRow[] = [];

  table.slice(headerAt + 1).forEach((r, i) => {
    const title = cleanTitle(at(r ?? [], 'title'));
    const cells = (['due', 'dueText', 'last'] as Field[]).map((f) => at(r ?? [], f));
    if (!title || cells.every((c) => c === undefined || c === null || c === '')) return; // empty and total rows
    const notes: string[] = [];
    const due = readDate(cells[0]) ?? readDate(cells[1]);
    const last = readDate(cells[2]);
    let dueDate = '';
    let lastDate = '';
    if (!due) notes.push('The date could not be read. Choose it here.');
    else if (due.kind === 'date') {
      dueDate = due.day;
      if (dueDate < today) notes.push('This date has already passed.');
    } else dueDate = nextDayOfMonth(due.days[0], today);

    if (cells[2] !== undefined && cells[2] !== null && cells[2] !== '' && !last) notes.push('The last date could not be read.');
    if (last && dueDate) {
      const day = last.kind === 'date' ? last.day : nextDayOfMonth(last.days[last.days.length - 1], dueDate);
      if (day > dueDate) lastDate = day;
      else if (day < dueDate) notes.push('The last date in the sheet is before the payment date, so it was left out.');
    }
    const several = [readDate(cells[1]), due, last].some((d) => d?.kind === 'dayOfMonth' && d.days.length > 1);
    if (several) notes.push('The sheet has two days for this one. It becomes one reminder: check the dates.');

    const amountText = String(at(r, 'amount') ?? '').replace(/[₹,\s]|rs\.?/gi, '');
    const amount = amountText && Number.isFinite(Number(amountText)) && Number(amountText) >= 0 ? amountText : '';
    if (amountText && !amount) notes.push('The amount could not be read.');
    const seen = String(at(r, 'shared') ?? '').trim();
    rows.push({
      key: String(i), include: true, title: title.slice(0, 200), category: categoryOf(String(at(r, 'category') ?? ''), title), amount, dueDate, lastDate,
      ownerName: cleanTitle(at(r, 'owner')), shared: /private/i.test(seen) ? false : /shared|admin/i.test(seen) ? true : null, notes,
    });
  });
  if (!rows.length) throw new SheetError('No reminders found under the headings.');
  if (rows.length > MAX_ROWS) throw new SheetError(`The sheet has ${rows.length} rows. Upload at most ${MAX_ROWS} at a time.`);
  return rows;
}

export async function readSheet(file: File, today: string): Promise<SheetRow[]> {
  let book: XLSX.WorkBook;
  try {
    // CSV is kept as text so "05-01-2027" is not read as an American date
    book = XLSX.read(await file.arrayBuffer(), { cellDates: true, raw: /\.csv$/i.test(file.name) });
  } catch {
    throw new SheetError('This file could not be opened. Use an Excel (.xlsx, .xls) or CSV file.');
  }
  let problem: unknown = new SheetError('The file is empty.');
  for (const name of book.SheetNames) {
    try {
      return rowsFrom(XLSX.utils.sheet_to_json<Cell[]>(book.Sheets[name], { header: 1, raw: true, defval: null }), today);
    } catch (err) {
      problem = err;
    }
  }
  throw problem;
}

export function downloadSample() {
  const sheet = XLSX.utils.aoa_to_sheet([
    ['Name', 'Payment date', 'Last date', 'Amount', 'Category', 'Responsible', 'Who can see it'],
    ['Office internet', '5th of every month', '10th', 1499, 'Bill', '', 'Shared with Admins'],
    ['Website hosting', '20th of every month', '', '', 'Subscription', '', 'Private'],
  ]);
  sheet['!cols'] = [28, 22, 12, 12, 14, 18, 20].map((wch) => ({ wch }));
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, 'Reminders');
  XLSX.writeFile(book, 'Reminders sample.xlsx');
}
