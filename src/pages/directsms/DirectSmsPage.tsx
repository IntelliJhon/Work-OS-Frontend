import React, { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as XLSX from 'xlsx';
import { AlertTriangle, BarChart3, Edit2, FileSpreadsheet, Loader2, MessageSquareText, Plus, RefreshCw, Search, Trash2, X } from 'lucide-react';
import { useToast } from '../../components/ui/Toast';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import {
  NOTIFY_LABELS, daysLeft, directsmsApi, health,
  type DirectSmsClient, type DirectSmsInput, type Health, type NotifyVia,
} from '../../services/api/directsms';

// ─── DirectSMS ─────────────────────────────────────────────────────────────────
// DirectSMS client accounts (crm.directsms.in): validity, SMS balances (checked every hour) and daily reports.

const apiError = (err: unknown, fallback: string) => (err as { response?: { data?: { error?: string } } })?.response?.data?.error || fallback;
const inputClass = 'w-full px-3 py-2 rounded-xl bg-background border border-border text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500/40';
const primaryButton = 'flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold disabled:opacity-50 cursor-pointer';
const secondaryButton = 'flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted disabled:opacity-50 cursor-pointer';
const credits = (n: number | null) => (n == null ? '—' : Math.round(n).toLocaleString('en-IN'));
const date = (iso: string | null) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true }) : 'never');
const yesterday = () => { const d = new Date(Date.now() - 86_400_000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

const HEALTH_STYLE: Record<Health, { dot: string; chip: string; label: string }> = {
  red: { dot: 'bg-red-500', chip: 'bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/20', label: 'Needs action' },
  yellow: { dot: 'bg-amber-500', chip: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20', label: 'Watch' },
  green: { dot: 'bg-emerald-500', chip: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20', label: 'All OK' },
  unknown: { dot: 'bg-slate-400', chip: 'bg-muted text-muted-foreground border-border', label: 'Not checked' },
};

// ── Sheet import (the "DirectSMS – All Clients" sheet) ──
const excelDate = (v: unknown): string | null => {
  if (v == null || v === '') return null;
  if (typeof v === 'number') {
    const d = XLSX.SSF.parse_date_code(v);
    return d ? `${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}` : null;
  }
  const s = String(v).trim();
  const m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(s);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
};
const parseSheet = async (file: File): Promise<DirectSmsInput[]> => {
  const wb = XLSX.read(await file.arrayBuffer());
  const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });
  const headerAt = rows.findIndex((r) => r.some((c) => /client name/i.test(String(c))));
  if (headerAt < 0) throw new Error('Could not find the "Client Name" column in the first sheet.');
  const head = rows[headerAt].map((c) => String(c).toLowerCase().trim());
  const col = (re: RegExp) => head.findIndex((h) => re.test(h));
  const c = {
    name: col(/client name/), company: col(/^company/), mobile: col(/^mobile/), otp: col(/otp mobile/), email: col(/e-?mail/),
    status: col(/account status/), act: col(/activation/), exp: col(/expiry date/), recharge: col(/last recharge/),
    user: col(/api user/), key: col(/api key/), ccode: col(/client code|ccode/),
  };
  const get = (r: unknown[], i: number) => (i < 0 ? '' : String(r[i] ?? '').trim());
  // Skip summary rows under the table (TOTAL, Expired accounts…): a client has a mobile or an API user
  return rows.slice(headerAt + 1).filter((r) => get(r, c.name) && (get(r, c.mobile) || get(r, c.user))).map((r) => ({
    name: get(r, c.name), company: get(r, c.company) || null, mobile: get(r, c.mobile) || null, otpMobile: get(r, c.otp) || null,
    email: get(r, c.email) || null, accountStatus: get(r, c.status) || null,
    activationDate: excelDate(c.act < 0 ? '' : r[c.act]), expiryDate: excelDate(c.exp < 0 ? '' : r[c.exp]), lastRecharge: excelDate(c.recharge < 0 ? '' : r[c.recharge]),
    apiUser: get(r, c.user) || null, apiKey: get(r, c.key) || null, ccode: get(r, c.ccode) || null,
  }));
};

// ── Add / edit a client ──
const ClientForm: React.FC<{ initial: DirectSmsClient | null; onClose: () => void; onSaved: () => void }> = ({ initial, onClose, onSaved }) => {
  const { toast } = useToast();
  const [f, setF] = useState<DirectSmsInput>({
    name: initial?.name ?? '', company: initial?.company ?? '', mobile: initial?.mobile ?? '', otpMobile: initial?.otpMobile ?? '',
    email: initial?.email ?? '', accountStatus: initial?.accountStatus ?? 'Active', activationDate: initial?.activationDate ?? '',
    expiryDate: initial?.expiryDate ?? '', lastRecharge: initial?.lastRecharge ?? '', apiUser: initial?.apiUser ?? '', apiKey: '',
    ccode: initial?.ccode ?? '', notifyVia: initial?.notifyVia ?? 'both', notes: initial?.notes ?? '',
  });
  const set = (k: keyof DirectSmsInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((p) => ({ ...p, [k]: e.target.value }));
  const save = useMutation({
    mutationFn: () => {
      const body = { ...f, apiKey: f.apiKey?.trim() || undefined };
      return initial ? directsmsApi.update(initial.id, body) : directsmsApi.create(body);
    },
    onSuccess: () => { toast.success(initial ? 'Client updated.' : 'Client added.', 'DirectSMS'); onSaved(); },
    onError: (err) => toast.error(apiError(err, 'Could not save the client.'), 'DirectSMS'),
  });
  const field = (label: string, k: keyof DirectSmsInput, type = 'text', placeholder = '') => (
    <label className="text-xs font-semibold text-foreground">{label}
      <input type={type} value={String(f[k] ?? '')} onChange={set(k)} placeholder={placeholder} className={`${inputClass} mt-1 font-normal`} />
    </label>
  );
  return createPortal(
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
      <form onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); save.mutate(); }}
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-card border border-border shadow-xl">
        <div className="sticky top-0 bg-card border-b border-border px-5 py-4 flex items-center justify-between">
          <h2 className="text-base font-bold text-foreground">{initial ? `Edit ${initial.name}` : 'Add DirectSMS client'}</h2>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-muted" aria-label="Close"><X className="w-4 h-4" /></button>
        </div>
        <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {field('Client name *', 'name')}
          {field('Company', 'company')}
          {field('Mobile (WhatsApp)', 'mobile', 'tel', '+91…')}
          {field('OTP mobile', 'otpMobile', 'tel')}
          {field('Email', 'email', 'email')}
          {field('Account status', 'accountStatus')}
          {field('Activation date', 'activationDate', 'date')}
          {field('Expiry date', 'expiryDate', 'date')}
          {field('Last recharge', 'lastRecharge', 'date')}
          <label className="text-xs font-semibold text-foreground">Send updates by
            <select value={f.notifyVia} onChange={set('notifyVia')} className={`${inputClass} mt-1 font-normal`}>
              {(Object.keys(NOTIFY_LABELS) as NotifyVia[]).map((k) => <option key={k} value={k}>{NOTIFY_LABELS[k]}</option>)}
            </select>
          </label>
          <p className="sm:col-span-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground pt-2">DirectSMS API</p>
          {field('API user', 'apiUser')}
          {field('Client code (ccode)', 'ccode')}
          <label className="text-xs font-semibold text-foreground sm:col-span-2">API key {initial?.hasKey && <span className="font-normal text-muted-foreground">(saved: {initial.keyHint}; leave empty to keep it)</span>}
            <input type="password" autoComplete="off" value={f.apiKey ?? ''} onChange={set('apiKey')} placeholder={initial?.hasKey ? 'Unchanged' : 'Full API key'} className={`${inputClass} mt-1 font-normal font-mono`} />
          </label>
          <label className="text-xs font-semibold text-foreground sm:col-span-2">Notes
            <textarea value={f.notes ?? ''} onChange={set('notes')} rows={2} className={`${inputClass} mt-1 font-normal`} />
          </label>
        </div>
        <div className="sticky bottom-0 bg-card border-t border-border px-5 py-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} className={secondaryButton}>Cancel</button>
          <button type="submit" disabled={save.isPending || !f.name.trim()} className={primaryButton}>{save.isPending && <Loader2 className="w-4 h-4 animate-spin" />} Save</button>
        </div>
      </form>
    </div>,
    document.body,
  );
};

// ── Client profile: Details | Balance | Reports ──
type Tab = 'details' | 'balance' | 'reports';
const ClientPanel: React.FC<{ client: DirectSmsClient; canManage: boolean; onClose: () => void; onEdit: () => void }> = ({ client, canManage, onClose, onEdit }) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>('details');
  const [day, setDay] = useState(yesterday());
  const h = health(client);
  const days = daysLeft(client.expiryDate);
  const refresh = useMutation({
    mutationFn: () => directsmsApi.refresh(client.id),
    onSuccess: (c) => { queryClient.invalidateQueries({ queryKey: ['directsms'] }); if (c.balanceError) toast.error(c.balanceError, 'DirectSMS'); else toast.success('Balance updated.', 'DirectSMS'); },
    onError: (err) => toast.error(apiError(err, 'Could not read the balance.'), 'DirectSMS'),
  });
  const report = useQuery({
    queryKey: ['directsms', 'report', client.id, day], queryFn: () => directsmsApi.report(client.id, day),
    enabled: tab === 'reports' && !!day, retry: false,
  });
  const row = (label: string, value: React.ReactNode) => (
    <div className="flex justify-between gap-4 py-2 border-b border-border last:border-0 text-sm"><span className="text-muted-foreground">{label}</span><span className="text-foreground text-right font-medium break-all">{value || '—'}</span></div>
  );
  return createPortal(
    <div className="fixed inset-0 z-50 bg-black/40 flex justify-end" onClick={onClose}>
      <aside onClick={(e) => e.stopPropagation()} className="w-full max-w-lg h-full overflow-y-auto bg-card border-l border-border shadow-xl">
        <div className="sticky top-0 bg-card border-b border-border px-5 py-4 z-10">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-foreground truncate">{client.name}</h2>
              <p className="text-xs text-muted-foreground truncate">{client.company || '—'}</p>
              <span className={`mt-2 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[11px] font-semibold ${HEALTH_STYLE[h.level].chip}`}>
                <span className={`w-1.5 h-1.5 rounded-full ${HEALTH_STYLE[h.level].dot}`} />{h.reasons.join(' · ') || HEALTH_STYLE[h.level].label}
              </span>
            </div>
            <div className="flex items-center gap-1">
              {canManage && <button type="button" onClick={onEdit} className="p-1.5 rounded-lg hover:bg-muted" title="Edit" aria-label="Edit client"><Edit2 className="w-4 h-4" /></button>}
              <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-muted" aria-label="Close"><X className="w-4 h-4" /></button>
            </div>
          </div>
          <div className="mt-4 flex gap-1 text-sm" role="tablist">
            {(['details', 'balance', 'reports'] as Tab[]).map((t) => (
              <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
                className={`px-3 py-1.5 rounded-lg font-semibold capitalize cursor-pointer ${tab === t ? 'bg-blue-600 text-white' : 'text-muted-foreground hover:bg-muted'}`}>{t}</button>
            ))}
          </div>
        </div>
        <div className="p-5">
          {tab === 'details' && (
            <div>
              {row('Mobile', client.mobile)}
              {row('OTP mobile', client.otpMobile)}
              {row('Email', client.email)}
              {row('Account status', client.accountStatus)}
              {row('Activation date', date(client.activationDate))}
              {row('Expiry date', date(client.expiryDate))}
              {row('Days left', days == null ? '—' : days < 0 ? `Expired ${-days} days ago` : `${days} days`)}
              {row('Last recharge', date(client.lastRecharge))}
              {row('Send updates by', NOTIFY_LABELS[client.notifyVia])}
              {row('API user', client.apiUser)}
              {row('API key', client.hasKey ? client.keyHint : 'Not set')}
              {row('Client code', client.ccode)}
              {client.notes && row('Notes', client.notes)}
            </div>
          )}
          {tab === 'balance' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                {([['Transactional', client.transBal], ['DLT', client.dltBal], ['OTP', client.otpBal], ['Promotional', client.promoBal]] as const).map(([label, v]) => (
                  <div key={label} className="rounded-xl border border-border p-3">
                    <p className="text-[11px] text-muted-foreground font-semibold uppercase tracking-wide">{label}</p>
                    <p className="text-xl font-bold text-foreground mt-1">{credits(v)}</p>
                  </div>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">Checked {when(client.balanceAt)} · checked automatically every hour.</p>
              {client.balanceError && <p className="text-xs text-red-600 flex items-center gap-1.5"><AlertTriangle className="w-3.5 h-3.5" /> {client.balanceError}</p>}
              <button type="button" onClick={() => refresh.mutate()} disabled={refresh.isPending || !client.hasKey} className={secondaryButton}>
                <RefreshCw className={`w-4 h-4 ${refresh.isPending ? 'animate-spin' : ''}`} /> Refresh balance
              </button>
              {!client.hasKey && <p className="text-xs text-amber-700 dark:text-amber-400">Add the API user and key to read the balance.</p>}
            </div>
          )}
          {tab === 'reports' && (
            <div className="space-y-4">
              <label className="text-xs font-semibold text-foreground block">Day
                <input type="date" value={day} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setDay(e.target.value)} className={`${inputClass} mt-1 font-normal`} />
              </label>
              {report.isLoading ? <p className="text-sm text-muted-foreground flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Loading the report…</p>
                : report.isError ? <p className="text-sm text-red-600">{apiError(report.error, 'Could not load the report.')}</p>
                  : report.data && (report.data.sent === 0
                    ? <p className="text-sm text-muted-foreground">No SMS sent on this day.</p>
                    : (
                      <div className="grid grid-cols-2 gap-3">
                        {([['Sent', report.data.sent], ['Delivered', report.data.delivered], ['Failed', report.data.failed + report.data.undelivered], ['Pending', report.data.pending],
                          ['DND / blocked', report.data.ndncDenied + report.data.blocked], ['Delivery %', report.data.deliveryPct == null ? '—' : `${report.data.deliveryPct}%`]] as const).map(([label, v]) => (
                          <div key={label} className="rounded-xl border border-border p-3">
                            <p className="text-[11px] text-muted-foreground font-semibold uppercase tracking-wide">{label}</p>
                            <p className="text-xl font-bold text-foreground mt-1">{typeof v === 'number' ? v.toLocaleString('en-IN') : v}</p>
                          </div>
                        ))}
                      </div>
                    ))}
              <p className="text-[11px] text-muted-foreground">Sending the report to the client by email / WhatsApp comes in the next update.</p>
            </div>
          )}
        </div>
      </aside>
    </div>,
    document.body,
  );
};

// ── Page ──
const DirectSmsPage: React.FC = () => {
  const { toast } = useToast();
  const confirm = useConfirm();
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Health | 'all'>('all');
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<DirectSmsClient | null | 'new'>(null);
  const { data, isLoading, isError, error } = useQuery({ queryKey: ['directsms', 'list'], queryFn: directsmsApi.list });
  const clients = useMemo(() => data?.data ?? [], [data]);
  const canManage = !!data?.canManage;
  const refreshList = () => queryClient.invalidateQueries({ queryKey: ['directsms'] });

  const withHealth = useMemo(() => clients.map((c) => ({ c, h: health(c) })), [clients]);
  const counts = useMemo(() => withHealth.reduce((acc, { h }) => ({ ...acc, [h.level]: (acc[h.level] ?? 0) + 1 }), {} as Record<Health, number>), [withHealth]);
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    const order: Record<Health, number> = { red: 0, yellow: 1, unknown: 2, green: 3 };
    return withHealth
      .filter(({ c, h }) => (filter === 'all' || h.level === filter) && (!q || [c.name, c.company, c.mobile, c.apiUser].some((v) => v?.toLowerCase().includes(q))))
      .sort((a, b) => order[a.h.level] - order[b.h.level] || a.c.name.localeCompare(b.c.name));
  }, [withHealth, search, filter]);
  const open = clients.find((c) => c.id === openId) ?? null;

  const refreshAll = useMutation({
    mutationFn: directsmsApi.refreshAll,
    onSuccess: (r) => { refreshList(); toast.success(`Balances checked for ${r.ok} of ${r.checked} clients.${r.failed ? ` ${r.failed} failed.` : ''}`, 'DirectSMS'); },
    onError: (err) => toast.error(apiError(err, 'Could not check the balances.'), 'DirectSMS'),
  });
  const importSheet = useMutation({
    mutationFn: async (file: File) => directsmsApi.importMany(await parseSheet(file)),
    onSuccess: (r) => { refreshList(); toast.success(`${r.added} added, ${r.updated} updated. Balances are being checked.`, 'DirectSMS'); setTimeout(refreshList, 20_000); },
    onError: (err) => toast.error(err instanceof Error && !('response' in err) ? err.message : apiError(err, 'Could not import the sheet.'), 'DirectSMS'),
  });
  const remove = useMutation({
    mutationFn: (c: DirectSmsClient) => directsmsApi.remove(c.id),
    onSuccess: () => { setOpenId(null); refreshList(); toast.success('Client removed.', 'DirectSMS'); },
    onError: (err) => toast.error(apiError(err, 'Could not remove the client.'), 'DirectSMS'),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="p-2 rounded-xl bg-blue-500/10 text-blue-500 border border-blue-500/20"><MessageSquareText className="w-5 h-5" /></span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">DirectSMS</h1>
            <p className="text-xs text-muted-foreground mt-1">DirectSMS client accounts: validity, SMS balance (checked every hour) and daily reports.</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => refreshAll.mutate()} disabled={refreshAll.isPending || clients.length === 0} className={secondaryButton}>
            <RefreshCw className={`w-4 h-4 ${refreshAll.isPending ? 'animate-spin' : ''}`} /> Refresh balances
          </button>
          {canManage && (
            <>
              <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; if (file) importSheet.mutate(file); e.target.value = ''; }} />
              <button type="button" onClick={() => fileRef.current?.click()} disabled={importSheet.isPending} className={secondaryButton}>
                {importSheet.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSpreadsheet className="w-4 h-4" />} Import sheet
              </button>
              <button type="button" onClick={() => setEditing('new')} className={primaryButton}><Plus className="w-4 h-4" /> Add client</button>
            </>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {(['all', 'red', 'yellow', 'green'] as const).map((k) => (
          <button key={k} type="button" onClick={() => setFilter(k)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold cursor-pointer ${filter === k ? 'ring-2 ring-blue-500/40' : ''} ${k === 'all' ? 'bg-card border-border text-foreground' : HEALTH_STYLE[k].chip}`}>
            {k !== 'all' && <span className={`w-1.5 h-1.5 rounded-full ${HEALTH_STYLE[k].dot}`} />}
            {k === 'all' ? `All ${clients.length}` : `${HEALTH_STYLE[k].label} ${counts[k] ?? 0}`}
          </button>
        ))}
        <div className="relative ml-auto w-full sm:w-64">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search client, company, mobile" className={`${inputClass} pl-9`} aria-label="Search clients" />
        </div>
      </div>

      {isLoading ? <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin" /> Loading clients…</div>
        : isError ? <div className="rounded-2xl border border-red-500/20 bg-red-500/5 p-4 text-sm text-red-600 flex items-center gap-2"><AlertTriangle className="w-4 h-4" /> {apiError(error, 'Could not load the clients.')}</div>
          : clients.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
              <MessageSquareText className="w-6 h-6 mx-auto mb-2 opacity-60" />
              No DirectSMS clients yet. {canManage ? 'Import your client sheet or add one.' : 'Admins add them.'}
            </div>
          ) : (
            <div className="rounded-2xl border border-border bg-card overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-[11px] uppercase tracking-wide text-muted-foreground border-b border-border">
                  <tr>
                    <th className="text-left px-4 py-3">Client</th>
                    <th className="text-left px-4 py-3">Mobile</th>
                    <th className="text-left px-4 py-3">Activated</th>
                    <th className="text-left px-4 py-3">Expiry</th>
                    <th className="text-right px-4 py-3">Days left</th>
                    <th className="text-right px-4 py-3">SMS balance</th>
                    <th className="text-left px-4 py-3">Status</th>
                    <th className="px-4 py-3"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {shown.map(({ c, h }) => {
                    const days = daysLeft(c.expiryDate);
                    return (
                      <tr key={c.id} onClick={() => setOpenId(c.id)} className="hover:bg-muted/50 cursor-pointer">
                        <td className="px-4 py-3 max-w-[16rem]">
                          <p className="font-semibold text-foreground truncate">{c.name}</p>
                          <p className="text-xs text-muted-foreground truncate">{c.company || '—'}</p>
                        </td>
                        <td className="px-4 py-3 text-xs whitespace-nowrap">{c.mobile || '—'}</td>
                        <td className="px-4 py-3 text-xs whitespace-nowrap">{date(c.activationDate)}</td>
                        <td className="px-4 py-3 text-xs whitespace-nowrap">{date(c.expiryDate)}</td>
                        <td className={`px-4 py-3 text-right text-xs font-semibold ${days != null && days < 0 ? 'text-red-600' : days != null && days <= 30 ? 'text-amber-600' : 'text-foreground'}`}>{days == null ? '—' : days < 0 ? 'Expired' : days}</td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <p className="font-semibold text-foreground">{credits(c.transBal)}</p>
                          <p className="text-[11px] text-muted-foreground" title={c.balanceError ?? undefined}>{c.balanceError ? 'Check failed' : `DLT ${credits(c.dltBal)}`}</p>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[11px] font-semibold whitespace-nowrap ${HEALTH_STYLE[h.level].chip}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${HEALTH_STYLE[h.level].dot}`} />{h.reasons[0] ?? HEALTH_STYLE[h.level].label}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                          <button type="button" onClick={() => setOpenId(c.id)} className="p-1.5 rounded-lg text-muted-foreground hover:text-blue-600 hover:bg-muted" title="Reports" aria-label={`Open ${c.name}`}><BarChart3 className="w-3.5 h-3.5" /></button>
                          {canManage && (
                            <>
                              <button type="button" onClick={() => setEditing(c)} className="p-1.5 rounded-lg text-muted-foreground hover:text-blue-600 hover:bg-muted" title="Edit" aria-label={`Edit ${c.name}`}><Edit2 className="w-3.5 h-3.5" /></button>
                              <button type="button" onClick={async () => { if (await confirm({ title: 'Remove client', message: `Remove "${c.name}" from DirectSMS in Work OS? Their DirectSMS account is not touched.`, confirmLabel: 'Remove', variant: 'danger' })) remove.mutate(c); }}
                                className="p-1.5 rounded-lg text-muted-foreground hover:text-red-600 hover:bg-red-500/10" title="Remove" aria-label={`Remove ${c.name}`}><Trash2 className="w-3.5 h-3.5" /></button>
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {shown.length === 0 && <tr><td colSpan={8} className="px-4 py-6 text-center text-sm text-muted-foreground">No clients match.</td></tr>}
                </tbody>
              </table>
            </div>
          )}

      {open && <ClientPanel client={open} canManage={canManage} onClose={() => setOpenId(null)} onEdit={() => setEditing(open)} />}
      {editing && <ClientForm initial={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); refreshList(); }} />}
    </div>
  );
};

export default DirectSmsPage;
