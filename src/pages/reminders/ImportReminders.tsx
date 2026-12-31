import React, { useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { AlertTriangle, Download, Loader2, Upload, X } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { useToast } from '../../components/ui/Toast';
import { usersApi } from '../../services/api/users';
import { CATEGORY_LABELS, remindersApi, type ReminderCategory } from '../../services/api/reminders';
import { downloadSample, readSheet, SheetError, type SheetRow } from './reminderSheet';

// Upload an Excel/CSV bill list, check it, and add all of it as monthly reminders at once

type Row = Omit<SheetRow, 'shared' | 'ownerName'> & { ownerId: string; shared: boolean; duplicate: boolean };
type Person = { id: string; firstName: string; lastName: string };

const todayKey = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
const nameOf = (p: Person) => `${p.firstName} ${p.lastName}`.trim();
const same = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

const field = 'w-full px-2.5 py-1.5 rounded-lg border border-border bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 disabled:opacity-50 [&>option]:bg-background';
const label = 'text-[11px] font-semibold text-muted-foreground';
const primary = 'flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed';
const secondary = 'flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted disabled:opacity-50 cursor-pointer';

const problemOf = (r: Row) =>
  r.title.trim().length < 2 ? 'Enter a name.'
    : !r.dueDate ? 'Choose the payment date.'
      : r.lastDate && r.lastDate < r.dueDate ? 'The last date must be on or after the payment date.'
        : r.amount && !(Number(r.amount) >= 0) ? 'Enter the amount in rupees.' : '';

export const ImportReminders: React.FC<{ onClose: () => void; onDone: () => void }> = ({ onClose, onDone }) => {
  const { toast } = useToast();
  const me = useAuthStore((s) => s.user);
  const input = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [fileName, setFileName] = useState('');
  const [error, setError] = useState('');
  const [reading, setReading] = useState(false);
  const { data: people, isLoading: loadingPeople } = useQuery({ queryKey: ['users', 'all-members'], queryFn: () => usersApi.list({ limit: 200 }), staleTime: 60_000 });
  const members = (people ?? []) as unknown as Person[];

  const open = async (file: File | undefined) => {
    if (input.current) input.current.value = '';
    if (!file) return;
    setReading(true);
    setError('');
    try {
      const found = await readSheet(file, todayKey());
      // What is already there, as far as this person may see it
      const [mine, shared] = await Promise.all([remindersApi.list('mine'), remindersApi.list('all')]);
      const taken = new Set([...mine.reminders, ...shared.reminders].filter((r) => r.status === 'active').map((r) => same(r.title)));
      setRows(found.map(({ ownerName, shared: visible, ...r }) => {
        const wanted = same(ownerName);
        const hits = wanted ? members.filter((p) => same(nameOf(p)) === wanted || same(p.firstName) === wanted) : [];
        const duplicate = taken.has(same(r.title));
        taken.add(same(r.title));
        return {
          ...r, duplicate, include: !duplicate, ownerId: hits.length === 1 ? hits[0].id : me?.id ?? '', shared: visible ?? false,
          notes: wanted && hits.length !== 1 ? [...r.notes, `"${ownerName}" was not found. Choose who is responsible.`] : r.notes,
        };
      }));
      setFileName(file.name);
    } catch (err: any) {
      setError(err instanceof SheetError ? err.message : err?.response?.data?.error || 'The file could not be read. Please try again.');
    } finally {
      setReading(false);
    }
  };

  const change = (key: string, patch: Partial<Row>) => setRows((all) => all.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const changeAll = (patch: Partial<Row>) => setRows((all) => all.map((r) => ({ ...r, ...patch })));
  const chosen = rows.filter((r) => r.include);
  const blocked = chosen.filter((r) => problemOf(r)).length;

  const create = useMutation({
    mutationFn: () => remindersApi.createMany(chosen.map((r) => ({
      title: r.title.trim(), category: r.category, amount: r.amount ? Number(r.amount) : null, notes: null, repeat: 'monthly' as const, everyN: null, everyUnit: null,
      dueDate: r.dueDate, lastDate: r.lastDate || null, ownerId: r.ownerId || null, shared: r.shared,
    }))),
    onSuccess: ({ created }) => { toast.success(`${created} reminder${created === 1 ? '' : 's'} added.`, 'Reminders'); onDone(); },
    onError: (err: any) => toast.error(err?.response?.data?.error || 'Could not add the reminders. Nothing was saved.', 'Reminders'),
  });

  const personOptions = (
    <>
      {me && <option value={me.id}>Me</option>}
      {members.filter((p) => p.id !== me?.id).map((p) => <option key={p.id} value={p.id}>{nameOf(p)}</option>)}
    </>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-4 bg-background/70 backdrop-blur-sm overflow-y-auto" role="dialog" aria-modal="true" aria-label="Upload a list of reminders">
      <div className="w-full max-w-4xl rounded-2xl border border-border bg-card shadow-2xl my-8">
        <div className="flex items-center justify-between gap-3 p-5 border-b border-border">
          <h2 className="text-base font-bold text-foreground truncate">Upload a list</h2>
          <button type="button" onClick={onClose} disabled={create.isPending} aria-label="Close" className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted cursor-pointer"><X className="w-4 h-4" /></button>
        </div>
        <div className="p-5 space-y-4">
          <input ref={input} id="rem-sheet" type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => open(e.target.files?.[0])} />
          {!rows.length ? (
            <>
              <p className="text-sm text-muted-foreground">
                Choose an Excel or CSV file with your monthly bills. It needs a name and a payment date, like &quot;4th of every month&quot;. You can check everything before it is saved.
              </p>
              {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400 flex items-start gap-2"><AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" /> {error}</p>}
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => input.current?.click()} disabled={reading || loadingPeople} className={primary}>
                  {reading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />} Choose file
                </button>
                <button type="button" onClick={downloadSample} className={secondary}><Download className="w-4 h-4" /> Sample file</button>
              </div>
            </>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">
                {rows.length} found in {fileName}. Check them, then add them. Each one repeats every month, and nothing is saved until you press Add.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-muted/50 p-3">
                <div className="space-y-1">
                  <label htmlFor="rem-all-owner" className={label}>Responsible for all</label>
                  <select id="rem-all-owner" value={rows.every((r) => r.ownerId === rows[0].ownerId) ? rows[0].ownerId : ''} onChange={(e) => e.target.value && changeAll({ ownerId: e.target.value })} className={field}>
                    <option value="" disabled>Different people</option>
                    {personOptions}
                  </select>
                </div>
                <div className="space-y-1">
                  <label htmlFor="rem-all-shared" className={label}>Who can see all of them</label>
                  <select id="rem-all-shared" value={rows.every((r) => r.shared === rows[0].shared) ? String(rows[0].shared) : ''} onChange={(e) => e.target.value && changeAll({ shared: e.target.value === 'true' })} className={field}>
                    <option value="" disabled>Different choices</option>
                    <option value="false">Private</option>
                    <option value="true">Shared with Admins</option>
                  </select>
                </div>
              </div>
              <ul className="rounded-2xl border border-border divide-y divide-border">
                {rows.map((r) => {
                  const problem = r.include ? problemOf(r) : '';
                  return (
                    <li key={r.key} className={`p-3 space-y-2 ${r.include ? '' : 'opacity-60'}`}>
                      <div className="flex items-center gap-2">
                        <input type="checkbox" checked={r.include} onChange={(e) => change(r.key, { include: e.target.checked })} aria-label={`Add ${r.title}`} className="w-4 h-4 accent-blue-600 cursor-pointer" />
                        <input value={r.title} maxLength={200} disabled={!r.include} onChange={(e) => change(r.key, { title: e.target.value })} aria-label="Name" className={`${field} font-semibold`} />
                      </div>
                      <div className="grid grid-cols-2 lg:grid-cols-6 gap-2 pl-6">
                        <label className="space-y-1"><span className={label}>Payment date</span>
                          <input type="date" value={r.dueDate} disabled={!r.include} onChange={(e) => change(r.key, { dueDate: e.target.value })} className={field} /></label>
                        <label className="space-y-1"><span className={label}>Last date</span>
                          <input type="date" value={r.lastDate} min={r.dueDate || undefined} disabled={!r.include} onChange={(e) => change(r.key, { lastDate: e.target.value })} className={field} /></label>
                        <label className="space-y-1"><span className={label}>Amount (₹)</span>
                          <input inputMode="decimal" value={r.amount} placeholder="Optional" disabled={!r.include} onChange={(e) => change(r.key, { amount: e.target.value.replace(/[^\d.]/g, '') })} className={field} /></label>
                        <label className="space-y-1"><span className={label}>Category</span>
                          <select value={r.category} disabled={!r.include} onChange={(e) => change(r.key, { category: e.target.value as ReminderCategory })} className={field}>
                            {(Object.keys(CATEGORY_LABELS) as ReminderCategory[]).map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
                          </select></label>
                        <label className="space-y-1"><span className={label}>Responsible</span>
                          <select value={r.ownerId} disabled={!r.include} onChange={(e) => change(r.key, { ownerId: e.target.value })} className={field}>{personOptions}</select></label>
                        <label className="space-y-1"><span className={label}>Who can see it</span>
                          <select value={String(r.shared)} disabled={!r.include} onChange={(e) => change(r.key, { shared: e.target.value === 'true' })} className={field}>
                            <option value="false">Private</option>
                            <option value="true">Shared with Admins</option>
                          </select></label>
                      </div>
                      {(r.duplicate || r.notes.length > 0 || problem) && (
                        <div className="pl-6 space-y-0.5 text-[11px]">
                          {r.duplicate && <p className="text-amber-700 dark:text-amber-400">You already have a reminder with this name. Tick it only if you want a second one.</p>}
                          {r.notes.map((n) => <p key={n} className="text-amber-700 dark:text-amber-400">{n}</p>)}
                          {problem && <p className="text-red-600 dark:text-red-400">{problem}</p>}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
              <p className="text-[11px] text-muted-foreground">
                Private reminders are seen only by you and the responsible person. WhatsApp reminds the responsible person a day before the payment date, then twice a day until it is marked done.
              </p>
              <div className="flex flex-wrap items-center justify-end gap-2">
                {blocked > 0 && <span className="text-xs text-red-600 dark:text-red-400">{blocked} need{blocked === 1 ? 's' : ''} fixing first</span>}
                <button type="button" onClick={() => { setRows([]); setFileName(''); }} disabled={create.isPending} className={secondary}>Choose another file</button>
                <button type="button" onClick={() => create.mutate()} disabled={!chosen.length || blocked > 0 || create.isPending} className={primary}>
                  {create.isPending && <Loader2 className="w-4 h-4 animate-spin" />} Add {chosen.length} reminder{chosen.length === 1 ? '' : 's'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
