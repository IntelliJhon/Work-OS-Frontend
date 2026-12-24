import * as XLSX from 'xlsx';
import { STOP_LABELS, type CampaignReport, type CampaignReportContact, type StopReason } from '../../services/api/campaigns';
import { formatPhone } from '../../services/api/workspaceClients';

// The Excel report of one campaign: a summary, then one sheet per result

const at = (iso: string | null) => (iso ? new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }) : '');
const DELIVERY = { delivered: 'Delivered', failed: 'Failed', unknown: 'Sent, delivery not confirmed', not_sent: 'Not sent yet' } as const;
const result = (c: CampaignReportContact) => (c.stopReason && c.stopReason !== 'finished' ? STOP_LABELS[c.stopReason] ?? c.stopReason : c.status === 'paused' ? 'Paused' : c.messagesSent ? 'No answer yet' : '');

const COLUMNS: [string, number, (c: CampaignReportContact) => string | number][] = [
  ['Name', 38, (c) => c.name ?? ''],
  ['Company', 26, (c) => c.company ?? ''],
  ['Phone', 20, (c) => formatPhone(c.phone)],
  ['Category', 20, (c) => c.category ?? ''],
  ['Subcategory', 20, (c) => c.subcategory ?? ''],
  ['Result', 18, result],
  ['Their answer', 30, (c) => c.answer ?? ''],
  ['Answered on', 24, (c) => at(c.answeredAt)],
  ['Delivery', 28, (c) => (c.error ? `Failed: ${c.error}` : DELIVERY[c.delivery])],
  ['Messages sent', 14, (c) => c.messagesSent],
  ['Last message', 24, (c) => c.lastTemplate ?? ''],
  ['Last sent on', 24, (c) => at(c.lastSentAt)],
];

export function campaignReportSheets(r: CampaignReport) {
  const by = (...reasons: StopReason[]) => r.contacts.filter((c) => c.stopReason && reasons.includes(c.stopReason));
  const failed = r.contacts.filter((c) => c.delivery === 'failed');
  return {
    Interested: by('interested'),
    'Book a demo': by('demo'),
    'Not interested': by('not_interested', 'opted_out'),
    'Successfully sent': r.contacts.filter((c) => c.messagesSent > 0 && c.delivery !== 'failed'),
    Failed: failed,
    'All contacts': r.contacts,
  };
}

export function campaignReportBook(r: CampaignReport) {
  const sheets = campaignReportSheets(r);
  const { sent, delivered, read, failed } = r.messages;
  const waiting = Math.max(0, sent - delivered - failed);
  const unsure = r.contacts.some((c) => c.delivery === 'unknown');
  const summary = XLSX.utils.aoa_to_sheet([
    [`${r.category} campaign report`],
    ['Downloaded on', at(r.createdAt)],
    ['Campaign', r.active ? 'On' : 'Off'],
    [],
    ['Contacts', 'Count'],
    ['In the campaign', r.contacts.length],
    ['Interested', sheets.Interested.length],
    ['Book a demo', sheets['Book a demo'].length],
    ['Not interested (or sent STOP)', sheets['Not interested'].length],
    ['Wrote something else', r.contacts.filter((c) => c.stopReason === 'replied').length],
    [],
    ['Messages (WhatsApp counts)', 'Count'],
    ['Sent', sent],
    ['Delivered', delivered],
    ['Read', read],
    ['Failed', failed],
    ['Not confirmed yet', waiting],
    ...(unsure ? [[], ['Note'], ['WhatsApp tells us how many messages failed in each send, not always which numbers.'], ['Those contacts are listed as "Sent, delivery not confirmed", so the Failed sheet can have fewer rows than the Failed count above.']] : []),
  ]);
  summary['!cols'] = [{ wch: 34 }, { wch: 26 }];
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, summary, 'Summary');
  for (const [name, contacts] of Object.entries(sheets)) {
    const ws = XLSX.utils.aoa_to_sheet([COLUMNS.map(([h]) => h), ...contacts.map((c) => COLUMNS.map(([, , value]) => value(c)))]);
    ws['!cols'] = COLUMNS.map(([, wch]) => ({ wch }));
    ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: contacts.length, c: COLUMNS.length - 1 } }) };
    XLSX.utils.book_append_sheet(book, ws, name);
  }
  return book;
}

export function downloadCampaignReport(r: CampaignReport) {
  const day = new Date(r.createdAt).toLocaleDateString('en-CA');
  const name = r.category.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'campaign';
  XLSX.writeFile(campaignReportBook(r), `${name}-campaign-report-${day}.xlsx`);
}
