import ExcelJS from 'exceljs';
import { STOP_LABELS, type CampaignReport, type CampaignReportContact, type StopReason } from '../../services/api/campaigns';
import { formatPhone } from '../../services/api/workspaceClients';

// The Excel report of one campaign: a summary, then one formatted contact list per result

const NAVY = 'FF1E3A8A', LINE = 'FFD9E0EA', BAND = 'FFF6F8FC', INK = 'FF1F2937', SOFT = 'FF6B7280';
const COLOURS = { green: ['FFDCFCE7', 'FF166534'], blue: ['FFDBEAFE', 'FF1E40AF'], red: ['FFFEE2E2', 'FF991B1B'], amber: ['FFFEF3C7', 'FF92400E'], grey: ['FFF1F5F9', 'FF475569'] } as const;
type Colour = keyof typeof COLOURS;
const TABS: Record<Colour, string> = { green: 'FF16A34A', blue: 'FF2563EB', red: 'FFDC2626', amber: 'FFD97706', grey: 'FF64748B' };

const fill = (argb: string): ExcelJS.Fill => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
const line = { style: 'thin' as const, color: { argb: LINE } };
const border = { top: line, bottom: line, left: line, right: line };
const at = (iso: string | null) => (iso ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }) : '');

const result = (c: CampaignReportContact): [string, Colour] => {
  if (c.stopReason === 'interested') return ['Interested', 'green'];
  if (c.stopReason === 'demo') return ['Book a demo', 'blue'];
  if (c.stopReason === 'not_interested') return ['Not interested', 'red'];
  if (c.stopReason && c.stopReason !== 'finished') return [STOP_LABELS[c.stopReason] ?? c.stopReason, c.stopReason === 'opted_out' ? 'red' : 'grey'];
  return c.messagesSent ? ['No answer yet', 'grey'] : ['Not sent yet', 'grey'];
};
const delivery = (c: CampaignReportContact): [string, Colour] => (c.delivery === 'delivered' ? ['Delivered', 'green']
  : c.delivery === 'failed' ? [c.error ? `Failed: ${c.error}` : 'Failed', 'red']
    : c.delivery === 'unknown' ? ['Sent, not confirmed', 'amber'] : ['Not sent yet', 'grey']);

type Column = { title: string; width: number; value: (c: CampaignReportContact) => string | number; colour?: (c: CampaignReportContact) => Colour; centre?: boolean };
const columnsFor = (all: CampaignReportContact[]): Column[] => [
  { title: 'Name', width: 40, value: (c) => c.name ?? '' },
  // Only when somebody has it
  ...(all.some((c) => c.company && c.company !== c.name) ? [{ title: 'Company', width: 28, value: (c: CampaignReportContact) => c.company ?? '' }] : []),
  { title: 'Phone', width: 20, value: (c) => formatPhone(c.phone) },
  ...(all.some((c) => c.subcategory) ? [{ title: 'Subcategory', width: 24, value: (c: CampaignReportContact) => c.subcategory ?? '' }] : []),
  { title: 'Result', width: 18, value: (c) => result(c)[0], colour: (c) => result(c)[1], centre: true },
  ...(all.some((c) => c.stopReason === 'replied' && c.answer) ? [{ title: 'What they wrote', width: 40, value: (c: CampaignReportContact) => (c.stopReason === 'replied' ? c.answer ?? '' : '') }] : []),
  { title: 'Answered on', width: 25, value: (c) => at(c.answeredAt) },
  { title: 'Delivery', width: 22, value: (c) => delivery(c)[0], colour: (c) => delivery(c)[1], centre: true },
  { title: 'Messages sent', width: 16, value: (c) => c.messagesSent, centre: true },
  { title: 'Last sent on', width: 25, value: (c) => at(c.lastSentAt) },
];

export function campaignReportLists(r: CampaignReport): { name: string; colour: Colour; contacts: CampaignReportContact[] }[] {
  const by = (...reasons: StopReason[]) => r.contacts.filter((c) => c.stopReason && reasons.includes(c.stopReason));
  return [
    { name: 'Interested', colour: 'green', contacts: by('interested') },
    { name: 'Book a demo', colour: 'blue', contacts: by('demo') },
    { name: 'Not interested', colour: 'red', contacts: by('not_interested', 'opted_out') },
    { name: 'Successfully sent', colour: 'green', contacts: r.contacts.filter((c) => c.messagesSent > 0 && c.delivery !== 'failed') },
    { name: 'Failed', colour: 'red', contacts: r.contacts.filter((c) => c.delivery === 'failed') },
    { name: 'All contacts', colour: 'grey', contacts: r.contacts },
  ];
}

function titleBar(ws: ExcelJS.Worksheet, from: number, to: number, title: string, sub: string) {
  ws.mergeCells(1, from, 1, to); ws.mergeCells(2, from, 2, to);
  const t = ws.getCell(1, from); const s = ws.getCell(2, from);
  t.value = title; t.font = { name: 'Calibri', size: 18, bold: true, color: { argb: 'FFFFFFFF' } };
  s.value = sub; s.font = { name: 'Calibri', size: 11, color: { argb: 'FFDBEAFE' } };
  for (const c of [t, s]) { c.fill = fill(NAVY); c.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }; }
  ws.getRow(1).height = 34; ws.getRow(2).height = 22;
}
function headerRow(ws: ExcelJS.Worksheet, row: number, from: number, titles: string[], centred: boolean[]) {
  titles.forEach((title, i) => {
    const c = ws.getCell(row, from + i);
    c.value = title; c.font = { name: 'Calibri', size: 11, bold: true, color: { argb: INK } };
    c.fill = fill('FFE2E8F0'); c.border = border; c.alignment = { vertical: 'middle', horizontal: centred[i] ? 'center' : 'left', indent: centred[i] ? 0 : 1 };
  });
  ws.getRow(row).height = 24;
}

function summarySheet(book: ExcelJS.Workbook, r: CampaignReport, lists: ReturnType<typeof campaignReportLists>) {
  const ws = book.addWorksheet('Summary', { views: [{ showGridLines: false }], properties: { tabColor: { argb: NAVY } }, pageSetup: { orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
  ws.columns = [{ width: 3 }, { width: 38 }, { width: 16 }, { width: 16 }];
  titleBar(ws, 2, 4, `${r.category} campaign report`, `${at(r.createdAt)}  ·  Campaign is ${r.active ? 'on' : 'off'}`);

  let row = 4;
  const table = (heading: string, unit: string, rows: [string, number, Colour][], totalLabel: string, total: number) => {
    const h = ws.getCell(row, 2);
    h.value = heading; h.font = { name: 'Calibri', size: 14, bold: true, color: { argb: NAVY } }; ws.getRow(row).height = 24; row++;
    headerRow(ws, row, 2, ['Status', unit, 'Share'], [false, true, true]); row++;
    for (const [label, n, colour] of [...rows, [totalLabel, total, 'grey'] as [string, number, Colour]]) {
      const last = label === totalLabel;
      const cells = [ws.getCell(row, 2), ws.getCell(row, 3), ws.getCell(row, 4)];
      cells[0].value = label; cells[1].value = n; cells[2].value = total ? n / total : 0; cells[2].numFmt = '0%';
      cells.forEach((c, i) => {
        c.border = border; c.alignment = { vertical: 'middle', horizontal: i ? 'center' : 'left', indent: i ? 0 : 1 };
        c.font = { name: 'Calibri', size: 12, bold: last || i === 1, color: { argb: INK } };
        if (last) c.fill = fill('FFE2E8F0');
      });
      if (!last) { cells[0].fill = fill(COLOURS[colour][0]); cells[0].font = { name: 'Calibri', size: 12, bold: true, color: { argb: COLOURS[colour][1] } }; }
      ws.getRow(row).height = 22; row++;
    }
    row++;
  };

  const size = (name: string) => lists.find((l) => l.name === name)!.contacts.length;
  const wrote = r.contacts.filter((c) => c.stopReason === 'replied').length;
  const total = r.contacts.length;
  table('Answers', 'Contacts', [
    ['Interested', size('Interested'), 'green'], ['Book a demo', size('Book a demo'), 'blue'], ['Not interested', size('Not interested'), 'red'],
    ['Wrote a message', wrote, 'amber'], ['No answer', total - size('Interested') - size('Book a demo') - size('Not interested') - wrote, 'grey'],
  ], 'Total contacts', total);
  const m = r.messages;
  table('WhatsApp delivery', 'Messages', [
    ['Delivered and read', Math.min(m.read, m.delivered), 'green'], ['Delivered, not read yet', Math.max(0, m.delivered - m.read), 'blue'],
    ['Failed', m.failed, 'red'], ['Not confirmed yet', Math.max(0, m.sent - m.delivered - m.failed), 'amber'],
  ], 'Total messages sent', m.sent);

  if (m.failed > size('Failed')) {
    ws.mergeCells(row, 2, row, 4);
    const n = ws.getCell(row, 2);
    n.value = 'WhatsApp gives the number of failed messages, but not always which contacts they were. Those contacts are marked "Sent, not confirmed" in the lists.';
    n.font = { name: 'Calibri', size: 10, color: { argb: SOFT } }; n.alignment = { wrapText: true, vertical: 'top', horizontal: 'left' }; ws.getRow(row).height = 44;
  }
}

function listSheet(book: ExcelJS.Workbook, r: CampaignReport, list: ReturnType<typeof campaignReportLists>[number], columns: Column[]) {
  const ws = book.addWorksheet(list.name, { views: [{ state: 'frozen', ySplit: 4, showGridLines: false }], properties: { tabColor: { argb: TABS[list.colour] } }, pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '4:4' } });
  ws.columns = [{ width: 7 }, ...columns.map((c) => ({ width: c.width }))];
  const n = list.contacts.length;
  titleBar(ws, 1, columns.length + 1, list.name, `${r.category} campaign  ·  ${n} contact${n === 1 ? '' : 's'}`);
  headerRow(ws, 4, 1, ['No.', ...columns.map((c) => c.title)], [true, ...columns.map((c) => !!c.centre)]);
  if (!n) {
    ws.mergeCells(5, 1, 5, columns.length + 1);
    const c = ws.getCell(5, 1);
    c.value = 'No contacts here yet'; c.font = { name: 'Calibri', size: 11, color: { argb: SOFT } };
    c.alignment = { vertical: 'middle', horizontal: 'center' }; c.border = border; ws.getRow(5).height = 32;
    return;
  }
  list.contacts.forEach((contact, i) => {
    const row = ws.getRow(5 + i);
    row.height = 20;
    [null, ...columns].forEach((col, k) => {
      const c = row.getCell(k + 1);
      c.value = col ? col.value(contact) : i + 1;
      const tone = col?.colour ? COLOURS[col.colour(contact)] : null;
      c.font = { name: 'Calibri', size: 11, bold: k === 1 || !!tone, color: { argb: tone ? tone[1] : col ? INK : SOFT } };
      if (tone) c.fill = fill(tone[0]); else if (i % 2) c.fill = fill(BAND);
      c.border = border;
      c.alignment = { vertical: 'middle', horizontal: !col || col.centre ? 'center' : 'left', indent: !col || col.centre ? 0 : 1 };
    });
  });
  ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4 + n, column: columns.length + 1 } };
}

export function campaignReportBook(r: CampaignReport) {
  const book = new ExcelJS.Workbook();
  book.creator = 'Work OS';
  const lists = campaignReportLists(r);
  const columns = columnsFor(r.contacts);
  summarySheet(book, r, lists);
  for (const l of lists) listSheet(book, r, l, columns);
  return book;
}

export async function downloadCampaignReport(r: CampaignReport) {
  const data = await campaignReportBook(r).xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${r.category.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'campaign'}-campaign-report-${new Date(r.createdAt).toLocaleDateString('en-CA')}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
