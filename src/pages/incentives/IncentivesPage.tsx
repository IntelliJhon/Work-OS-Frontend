import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Award, ChevronDown, ChevronRight, Loader2, RefreshCw } from 'lucide-react';
import { useToast } from '../../components/ui/Toast';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { incentivesApi, type IncentiveRow } from '../../services/api/incentives';

// Incentives: Claude scores every working day's report 0–10 (no report = 0). The month's average, rounded down,
// pays ₹100 a point from 5 (₹500) to 10 (₹1,000); below 5 nothing. Justin approves, then marks paid.

const thisMonth = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 7);
const shiftMonth = (m: string, n: number) => { const [y, mo] = m.split('-').map(Number); const d = new Date(Date.UTC(y, mo - 1 + n, 1)); return d.toISOString().slice(0, 7); };
const monthLabel = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const dayLabel = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', timeZone: 'UTC' });
const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;
const tone = (s: number) => (s >= 8 ? 'text-emerald-600' : s >= 5 ? 'text-amber-600' : 'text-red-600');
const errorText = (e: unknown) => (e as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Something went wrong.';

const Decision: React.FC<{ row: IncentiveRow; month: string; canApprove: boolean }> = ({ row, month, canApprove }) => {
  const { toast } = useToast();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const [amount, setAmount] = useState(String(row.decision?.amount ?? row.suggested));
  const [note, setNote] = useState(row.decision?.note ?? '');
  const refresh = () => qc.invalidateQueries({ queryKey: ['incentives', month] });
  const approve = useMutation({ mutationFn: () => incentivesApi.approve(row.userId, month, Number(amount) || 0, note.trim()), onSuccess: () => { toast.success(`Approved ${rupees(Number(amount) || 0)} for ${row.name}.`); refresh(); }, onError: (e) => toast.error(errorText(e)) });
  const paid = useMutation({ mutationFn: () => incentivesApi.markPaid(row.userId, month), onSuccess: () => { toast.success(`Marked paid for ${row.name}.`); refresh(); }, onError: (e) => toast.error(errorText(e)) });
  const reopen = useMutation({ mutationFn: () => incentivesApi.reopen(row.userId, month), onSuccess: () => { toast.success('Approval undone.'); refresh(); }, onError: (e) => toast.error(errorText(e)) });

  if (row.decision?.status === 'paid') {
    return <p className="text-sm"><span className="font-semibold text-emerald-600">✅ Paid {rupees(row.decision.amount)}</span> on {new Date(row.decision.paidAt!).toLocaleDateString('en-IN')}{row.decision.note && <span className="text-muted-foreground"> · {row.decision.note}</span>}</p>;
  }
  if (row.decision?.status === 'approved') {
    return (
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="font-semibold text-blue-600">Approved {rupees(row.decision.amount)}</span>
        {row.decision.note && <span className="text-muted-foreground">· {row.decision.note}</span>}
        {canApprove && (
          <>
            <button type="button" disabled={paid.isPending} onClick={async () => { if (await confirm({ title: 'Mark as paid', message: `Mark ${rupees(row.decision!.amount)} as paid to ${row.name} for ${monthLabel(month)}? This locks the month for them.`, confirmLabel: 'Mark paid' })) paid.mutate(); }} className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-50">Mark paid</button>
            <button type="button" disabled={reopen.isPending} onClick={() => reopen.mutate()} className="px-3 py-1.5 rounded-lg bg-muted hover:bg-muted/70 text-xs font-semibold cursor-pointer">Undo approval</button>
          </>
        )}
      </div>
    );
  }
  if (!canApprove) return <p className="text-sm text-muted-foreground">Waiting for Justin's approval.</p>;
  const changed = (Number(amount) || 0) !== row.suggested;
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (changed && !note.trim()) { toast.error('Add a note saying why the amount was changed.'); return; } approve.mutate(); }} className="flex flex-wrap items-end gap-2 text-sm">
      <label className="flex flex-col gap-1"><span className="text-xs text-muted-foreground">Amount (₹)</span>
        <input value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))} inputMode="numeric" className="w-28 px-3 py-1.5 rounded-lg border border-border bg-background" />
      </label>
      <label className="flex flex-col gap-1 flex-1 min-w-[12rem]"><span className="text-xs text-muted-foreground">Note {changed ? '(required: why the amount changed)' : '(optional)'}</span>
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} className="px-3 py-1.5 rounded-lg border border-border bg-background" />
      </label>
      <button type="submit" disabled={approve.isPending} className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-50">Approve</button>
    </form>
  );
};

const Person: React.FC<{ row: IncentiveRow; month: string; canApprove: boolean }> = ({ row, month, canApprove }) => {
  const [open, setOpen] = useState(false);
  const { toast } = useToast();
  const qc = useQueryClient();
  const rescore = useMutation({
    mutationFn: (day: string) => incentivesApi.rescore(row.userId, day),
    onSuccess: () => { toast.success('Scored again.'); qc.invalidateQueries({ queryKey: ['incentives', month] }); },
    onError: (e) => toast.error(errorText(e)),
  });
  const amountShown = row.decision?.amount ?? row.suggested;
  return (
    <div className="rounded-2xl border border-border bg-card">
      <button type="button" onClick={() => setOpen((o) => !o)} className="w-full grid grid-cols-[auto_1fr_auto] md:grid-cols-[auto_1.4fr_repeat(4,1fr)] items-center gap-3 p-4 text-left cursor-pointer">
        {open ? <ChevronDown className="w-4 h-4 text-muted-foreground" /> : <ChevronRight className="w-4 h-4 text-muted-foreground" />}
        <span className="font-semibold text-foreground">{row.name}</span>
        <span className="hidden md:block text-sm text-muted-foreground">{row.scoredDays}/{row.workingDays} days scored{row.pendingDays > 0 && ` · ${row.pendingDays} to score`}</span>
        <span className="hidden md:block text-sm"><span className={row.missedDays ? 'text-red-600 font-semibold' : 'text-muted-foreground'}>{row.missedDays} missed</span></span>
        <span className="hidden md:block text-sm">Avg <strong className={row.average == null ? '' : tone(row.average)}>{row.average == null ? '—' : row.average.toFixed(2)}</strong></span>
        <span className="text-right font-bold text-foreground">{rupees(amountShown)}{row.decision && <span className="ml-1 text-xs font-semibold text-muted-foreground">({row.decision.status})</span>}</span>
      </button>
      {open && (
        <div className="border-t border-border p-4 space-y-4">
          <Decision row={row} month={month} canApprove={canApprove} />
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-muted-foreground"><th className="py-2 pr-3">Day</th><th className="py-2 pr-3">Score</th><th className="py-2 pr-3">Output</th><th className="py-2 pr-3">Clarity</th><th className="py-2 pr-3">Why</th><th className="py-2" /></tr></thead>
              <tbody className="divide-y divide-border">
                {row.days.map(({ day, score }) => (
                  <tr key={day} className="align-top">
                    <td className="py-2 pr-3 whitespace-nowrap">{dayLabel(day)}</td>
                    <td className={`py-2 pr-3 font-bold ${score ? tone(score.score) : 'text-muted-foreground'}`}>{score ? score.score.toFixed(1) : '—'}</td>
                    <td className="py-2 pr-3">{score && !score.missed ? score.output : ''}</td>
                    <td className="py-2 pr-3">{score && !score.missed ? score.clarity : ''}</td>
                    <td className="py-2 pr-3 text-muted-foreground max-w-xl">{score ? (score.missed ? <span className="text-red-600">No report: counted as 0</span> : score.reason) : 'Not scored yet (scored automatically after 10 AM the next day)'}</td>
                    <td className="py-2 text-right">
                      {!row.decision && (
                        <button type="button" title="Score this day again (e.g. after a late report)" disabled={rescore.isPending} onClick={() => rescore.mutate(day)} className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted cursor-pointer disabled:opacity-50">
                          {rescore.isPending && rescore.variables === day ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {row.days.length === 0 && <tr><td colSpan={6} className="py-3 text-muted-foreground">No working days to score in this month yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

const IncentivesPage: React.FC = () => {
  const [month, setMonth] = useState(thisMonth());
  const { data, isLoading, error } = useQuery({ queryKey: ['incentives', month], queryFn: () => incentivesApi.month(month) });
  const total = data?.rows.reduce((t, r) => t + (r.decision?.amount ?? r.suggested), 0) ?? 0;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="p-2 rounded-xl bg-amber-500/10 text-amber-600 border border-amber-500/20"><Award className="w-5 h-5" /></span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Incentives</h1>
            <p className="text-xs text-muted-foreground mt-1 max-w-2xl">
              Claude reads each daily report and scores the working day 0–10 (70% work done, 30% how clear the report is). A working day with no report counts as 0.
              The month's average, rounded down, pays ₹100 a point: 5 = ₹500 … 10 = ₹1,000; below 5, nothing. Justin approves each person, then marks it paid.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setMonth((m) => shiftMonth(m, -1))} className="px-3 py-2 rounded-xl border border-border bg-card text-sm cursor-pointer" aria-label="Previous month">‹</button>
          <span className="min-w-[9rem] text-center font-semibold">{monthLabel(month)}</span>
          <button type="button" onClick={() => setMonth((m) => shiftMonth(m, 1))} disabled={month >= thisMonth()} className="px-3 py-2 rounded-xl border border-border bg-card text-sm cursor-pointer disabled:opacity-40" aria-label="Next month">›</button>
        </div>
      </div>
      {isLoading ? <p className="text-sm text-muted-foreground flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Loading…</p>
        : error ? <p className="text-sm text-red-600">{errorText(error)}</p>
          : data && (
            <>
              <div className="rounded-2xl border border-border bg-card p-4 flex flex-wrap gap-6 text-sm">
                <span>Staff: <strong>{data.rows.length}</strong></span>
                <span>Total for {monthLabel(month)}: <strong>{rupees(total)}</strong></span>
                {month === thisMonth() && <span className="text-muted-foreground">Month in progress: amounts change as days are scored.</span>}
                {data.startDay.slice(0, 7) === month && <span className="text-muted-foreground">Scoring started on {dayLabel(data.startDay)}.</span>}
              </div>
              <div className="space-y-3">
                {data.rows.map((row) => <Person key={row.userId} row={row} month={month} canApprove={data.canApprove} />)}
              </div>
            </>
          )}
    </div>
  );
};

export default IncentivesPage;
