import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bot, Brain, Download, FileText, Loader2, MessageSquarePlus, Paperclip, Save, Send, Square, Trash2, Upload, X } from 'lucide-react';
import * as XLSX from 'xlsx';
import { useToast } from '../../components/ui/Toast';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { agentApi, rupees, type AgentChat, type CompanyProfile } from '../../services/api/agent';
import ProposalDocument from './ProposalDocument';

// ─── Agent ─────────────────────────────────────────────────────────────────────
// Ask anything about the business (answered from the Work OS database) and create proposals in the company template.

const apiError = (err: unknown, fallback: string) => (err as { response?: { data?: { error?: string } } })?.response?.data?.error || fallback;
const inputClass = 'w-full px-3 py-2 rounded-xl bg-background border border-border text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500/40';
const primaryButton = 'flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold disabled:opacity-50 cursor-pointer';
const secondaryButton = 'flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted disabled:opacity-50 cursor-pointer';
const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
const bold = (text: string) => text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
  part.startsWith('**') && part.endsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong> : <React.Fragment key={i}>{part}</React.Fragment>);

type Tab = 'chat' | 'proposals' | 'memory';
const SHEET_TYPES = /\.(xlsx|xls|xlsm|csv|ods)$/i;
const DIRECT_TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'image/gif'];
/** A spreadsheet as CSV text, one entry per sheet (read here, so the server needs no Excel library) */
const readSheet = async (file: File) => {
  const wb = XLSX.read(await file.arrayBuffer());
  return wb.SheetNames.map((n) => ({ name: wb.SheetNames.length > 1 ? `${file.name} – ${n}` : file.name, text: XLSX.utils.sheet_to_csv(wb.Sheets[n], { blankrows: false }) }))
    .filter((sh) => sh.text.trim());
};
const EXAMPLES = [
  'How many leads did we get this month, by source?',
  'Who was late or absent this week?',
  'Which DirectSMS clients have less than 20,000 credits?',
  'Create a proposal for Mr. Thomas: VPS hosting ₹1,500/month for 12 months + control panel ₹3,000 one time',
];

// ── Claude-style "thinking" indicator: a turning star, a shimmering status word and the seconds so far ──
const THINKING_WORDS = ['Thinking', 'Reading your request', 'Looking things up', 'Checking the database', 'Working it out', 'Putting it together', 'Writing'];
const ThinkingIndicator: React.FC = () => {
  const [secs, setSecs] = useState(0);
  useEffect(() => { const t = setInterval(() => setSecs((s) => s + 1), 1000); return () => clearInterval(t); }, []);
  const word = THINKING_WORDS[Math.min(Math.floor(secs / 4), THINKING_WORDS.length - 1)];
  return (
    <div className="flex items-center gap-2.5 text-sm" role="status" aria-live="polite">
      <style>{`
        @keyframes agent-star { 0% { transform: rotate(0deg) scale(1); } 50% { transform: rotate(180deg) scale(1.18); } 100% { transform: rotate(360deg) scale(1); } }
        @keyframes agent-shimmer { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }
        .agent-star { display: inline-block; color: #d97757; font-size: 18px; line-height: 1; animation: agent-star 2.4s ease-in-out infinite; }
        .agent-shimmer { background: linear-gradient(90deg, #9ca3af 0%, #d97757 40%, #f3c3ad 50%, #d97757 60%, #9ca3af 100%); background-size: 200% 100%; -webkit-background-clip: text; background-clip: text; color: transparent; animation: agent-shimmer 2.2s linear infinite; font-weight: 600; }
        @media (prefers-reduced-motion: reduce) { .agent-star, .agent-shimmer { animation: none; } .agent-shimmer { color: #d97757; } }
      `}</style>
      <span className="agent-star" aria-hidden>✻</span>
      <span className="agent-shimmer">{word}…</span>
      <span className="text-xs text-muted-foreground tabular-nums">{secs}s</span>
    </div>
  );
};

// ── Chat ──
const ChatTab: React.FC<{ onOpenProposal: (id: string) => void }> = ({ onOpenProposal }) => {
  const { toast } = useToast();
  const confirm = useConfirm();
  const queryClient = useQueryClient();
  const [chatId, setChatId] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [pending, setPending] = useState<string | null>(null);
  const [attached, setAttached] = useState<File[]>([]);
  const runRef = useRef<string | null>(null);
  const [stopping, setStopping] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const { data: list } = useQuery({ queryKey: ['agent', 'chats'], queryFn: agentApi.conversations });
  const { data: chat } = useQuery({ queryKey: ['agent', 'chat', chatId], queryFn: () => agentApi.conversation(chatId!), enabled: !!chatId });

  const send = useMutation({
    mutationFn: async ({ msg, files }: { msg: string; files: File[] }) => {
      const direct = files.filter((f) => !SHEET_TYPES.test(f.name));
      const sheets = (await Promise.all(files.filter((f) => SHEET_TYPES.test(f.name)).map(readSheet))).flat();
      const runId = crypto.randomUUID();
      runRef.current = runId;
      return agentApi.send(msg, chatId ?? undefined, direct, sheets, runId);
    },
    onMutate: ({ msg, files }) => { setPending([msg, ...files.map((f) => `📎 ${f.name}`)].filter(Boolean).join('\n')); setText(''); setAttached([]); },
    onSuccess: (c: AgentChat) => {
      queryClient.setQueryData(['agent', 'chat', c.id], c);
      setChatId(c.id);
      queryClient.invalidateQueries({ queryKey: ['agent', 'chats'] });
      queryClient.invalidateQueries({ queryKey: ['agent', 'proposals'] });
    },
    onError: (err, { msg, files }) => { setText(msg); setAttached(files); toast.error(apiError(err, 'The Agent could not answer.'), 'Agent'); },
    onSettled: () => { setPending(null); runRef.current = null; setStopping(false); },
  });
  const remove = useMutation({
    mutationFn: (id: string) => agentApi.removeConversation(id),
    onSuccess: (_r, id) => { if (id === chatId) setChatId(null); queryClient.invalidateQueries({ queryKey: ['agent', 'chats'] }); },
  });
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [chat, pending]);

  const submit = (msg = text) => { const m = msg.trim(); if ((m || attached.length) && !send.isPending) send.mutate({ msg: m, files: attached }); };
  const stop = async () => {
    if (!runRef.current || stopping) return;
    setStopping(true);
    try { await agentApi.stop(runRef.current); } catch { setStopping(false); toast.error('Could not stop it.', 'Agent'); }
  };
  const addFiles = (list: FileList | null) => {
    const picked = Array.from(list ?? []);
    const bad = picked.find((f) => !SHEET_TYPES.test(f.name) && !DIRECT_TYPES.includes(f.type));
    if (bad) { toast.error(`"${bad.name}" can't be read. Share PDF, image, Excel or CSV files.`, 'Agent'); return; }
    const big = picked.find((f) => f.size > 20 * 1024 * 1024);
    if (big) { toast.error(`"${big.name}" is over 20 MB.`, 'Agent'); return; }
    setAttached((a) => [...a, ...picked].slice(0, 5));
  };
  const items = chatId ? chat?.items ?? [] : [];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-4 min-h-[60vh]">
      <aside className="rounded-2xl border border-border bg-card p-3 space-y-2 lg:max-h-[70vh] overflow-y-auto">
        <button type="button" onClick={() => setChatId(null)} className={`${secondaryButton} w-full`}><MessageSquarePlus className="w-4 h-4" /> New chat</button>
        {(list?.data ?? []).map((c) => (
          <div key={c.id} className={`group flex items-center gap-1 rounded-xl px-2 py-1.5 text-sm cursor-pointer ${c.id === chatId ? 'bg-blue-500/10 text-blue-700 dark:text-blue-300' : 'hover:bg-muted'}`} onClick={() => setChatId(c.id)}>
            <span className="flex-1 truncate" title={c.title}>{c.title}</span>
            <button type="button" aria-label={`Delete chat ${c.title}`} className="opacity-0 group-hover:opacity-100 p-1 text-muted-foreground hover:text-red-600"
              onClick={async (e) => { e.stopPropagation(); if (await confirm({ title: 'Delete chat', message: `Delete "${c.title}"?`, confirmLabel: 'Delete', variant: 'danger' })) remove.mutate(c.id); }}>
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </aside>

      <section className="rounded-2xl border border-border bg-card flex flex-col min-h-[60vh] lg:h-[70vh]">
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {items.length === 0 && !pending && (
            <div className="text-center py-10 space-y-4">
              <Bot className="w-10 h-10 mx-auto text-blue-500" />
              <div>
                <p className="font-semibold text-foreground">Ask anything about the business</p>
                <p className="text-xs text-muted-foreground mt-1">Answers come from the Work OS database (read-only). Attach a PDF, image or Excel sheet to pull data out of it, or ask it to create a proposal.</p>
              </div>
              <div className="flex flex-wrap justify-center gap-2 max-w-2xl mx-auto">
                {EXAMPLES.map((e) => <button key={e} type="button" onClick={() => submit(e)} className="text-xs px-3 py-1.5 rounded-full border border-border hover:bg-muted text-left cursor-pointer">{e}</button>)}
              </div>
            </div>
          )}
          {items.map((m) => (
            <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${m.role === 'user' ? 'bg-blue-600 text-white' : 'bg-muted text-foreground'}`}>
                {m.steps.length > 0 && (
                  <ul className="mb-2 space-y-0.5 text-[11px] text-muted-foreground">
                    {m.steps.map((s, i) => <li key={i}>✓ {s}</li>)}
                  </ul>
                )}
                {m.files.length > 0 && <div className="flex flex-wrap gap-1 mb-1">{m.files.map((f, i) => <span key={i} className="text-[11px] px-2 py-0.5 rounded-md bg-white/20 border border-white/30">📎 {f}</span>)}</div>}
                {m.text && <div className="whitespace-pre-wrap leading-relaxed">{bold(m.text)}</div>}
                {m.proposals.map((pid) => (
                  <button key={pid} type="button" onClick={() => onOpenProposal(pid)} className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-border text-blue-700 dark:text-blue-300 hover:bg-blue-50 cursor-pointer">
                    <FileText className="w-3.5 h-3.5" /> Open proposal (preview / PDF)
                  </button>
                ))}
              </div>
            </div>
          ))}
          {pending && (
            <>
              <div className="flex justify-end"><div className="max-w-[85%] rounded-2xl px-4 py-2.5 text-sm bg-blue-600 text-white whitespace-pre-wrap">{pending}</div></div>
              <div className="flex justify-start">
                <div className="rounded-2xl px-4 py-2.5 bg-muted flex items-center gap-4">
                  {stopping ? <span className="text-sm text-muted-foreground flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Stopping…</span> : <ThinkingIndicator />}
                </div>
              </div>
            </>
          )}
          <div ref={endRef} />
        </div>
        {attached.length > 0 && (
          <div className="border-t border-border px-3 pt-2 flex flex-wrap gap-1.5">
            {attached.map((f, i) => (
              <span key={i} className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-lg bg-muted">
                📎 {f.name}
                <button type="button" aria-label={`Remove ${f.name}`} onClick={() => setAttached((a) => a.filter((_x, j) => j !== i))} className="text-muted-foreground hover:text-red-600"><X className="w-3 h-3" /></button>
              </span>
            ))}
          </div>
        )}
        <form className="border-t border-border p-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <input ref={fileRef} type="file" multiple accept=".pdf,.png,.jpg,.jpeg,.webp,.gif,.xlsx,.xls,.xlsm,.csv,.ods" className="hidden" onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
          <button type="button" onClick={() => fileRef.current?.click()} className={secondaryButton} title="Attach PDF, image, Excel or CSV" aria-label="Attach files"><Paperclip className="w-4 h-4" /></button>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} placeholder="Ask a question, attach a PDF / image / Excel to read, or: Create a proposal for … (client, what we offer, prices)"
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } }}
            className={`${inputClass} resize-none`} aria-label="Message to the Agent" />
          {send.isPending
            ? <button type="button" onClick={stop} disabled={stopping} className="flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-semibold disabled:opacity-60 cursor-pointer" aria-label="Stop the Agent" title="Stop"><Square className="w-4 h-4 fill-current" /></button>
            : <button type="submit" disabled={!text.trim() && !attached.length} className={primaryButton} aria-label="Send"><Send className="w-4 h-4" /></button>}
        </form>
      </section>
    </div>
  );
};

// ── Proposals: list + preview + PDF ──
const ProposalsTab: React.FC<{ openId: string | null; setOpenId: (id: string | null) => void }> = ({ openId, setOpenId }) => {
  const confirm = useConfirm();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: list = [], isLoading } = useQuery({ queryKey: ['agent', 'proposals'], queryFn: agentApi.proposals });
  const { data: proposal, isLoading: loadingOne } = useQuery({ queryKey: ['agent', 'proposal', openId], queryFn: () => agentApi.proposal(openId!), enabled: !!openId });
  const { data: profile } = useQuery({ queryKey: ['agent', 'memory'], queryFn: agentApi.memory });
  const remove = useMutation({
    mutationFn: (id: string) => agentApi.removeProposal(id),
    onSuccess: (_r, id) => { if (id === openId) setOpenId(null); queryClient.invalidateQueries({ queryKey: ['agent', 'proposals'] }); toast.success('Proposal deleted.', 'Agent'); },
  });

  const download = () => {
    if (!proposal) return;
    const title = document.title;
    document.title = `Proposal - ${proposal.clientName}`;
    document.body.classList.add('print-proposal');
    const done = () => { document.body.classList.remove('print-proposal'); document.title = title; window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    window.print();
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[280px_1fr] gap-4">
      <aside className="rounded-2xl border border-border bg-card p-3 space-y-1 xl:max-h-[80vh] overflow-y-auto">
        {isLoading ? <p className="text-sm text-muted-foreground p-2">Loading…</p>
          : list.length === 0 ? <p className="text-sm text-muted-foreground p-2">No proposals yet. Ask the Agent in Chat: “Create a proposal for …”.</p>
            : list.map((p) => (
              <div key={p.id} onClick={() => setOpenId(p.id)} className={`group rounded-xl px-3 py-2 cursor-pointer ${p.id === openId ? 'bg-blue-500/10' : 'hover:bg-muted'}`}>
                <div className="flex items-center gap-1">
                  <span className="flex-1 text-sm font-semibold text-foreground truncate">{p.clientName}</span>
                  <button type="button" aria-label={`Delete proposal for ${p.clientName}`} className="opacity-0 group-hover:opacity-100 p-1 text-muted-foreground hover:text-red-600"
                    onClick={async (e) => { e.stopPropagation(); if (await confirm({ title: 'Delete proposal', message: `Delete the proposal for "${p.clientName}"?`, confirmLabel: 'Delete', variant: 'danger' })) remove.mutate(p.id); }}>
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-xs text-muted-foreground truncate">{p.title}</p>
                <p className="text-[11px] text-muted-foreground">{when(p.updatedAt)}</p>
              </div>
            ))}
      </aside>
      <section className="rounded-2xl border border-border bg-muted/40 p-4 overflow-x-auto">
        {!openId ? <p className="text-sm text-muted-foreground">Pick a proposal to preview it.</p>
          : loadingOne || !proposal || !profile ? <p className="text-sm text-muted-foreground flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Loading…</p>
            : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                  <div>
                    <p className="font-semibold text-foreground">{proposal.clientName}</p>
                    <p className="text-xs text-muted-foreground">Total payable ₹{rupees(proposal.totals.total)} · to change it, ask the Agent in Chat</p>
                  </div>
                  <button type="button" onClick={download} className={primaryButton}><Download className="w-4 h-4" /> Download PDF</button>
                </div>
                <ProposalDocument proposal={proposal} profile={profile} />
                {createPortal(<div id="proposal-print-root"><ProposalDocument proposal={proposal} profile={profile} /></div>, document.body)}
              </>
            )}
      </section>
    </div>
  );
};

// ── Memory: company profile used on every proposal ──
const fileToDataUrl = (file: File) => new Promise<string>((resolve, reject) => {
  const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.onerror = reject; r.readAsDataURL(file);
});
const MemoryTab: React.FC = () => {
  const { data } = useQuery({ queryKey: ['agent', 'memory'], queryFn: agentApi.memory });
  if (!data) return <p className="text-sm text-muted-foreground flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Loading…</p>;
  return <MemoryForm initial={data} />;
};
const MemoryForm: React.FC<{ initial: CompanyProfile }> = ({ initial }) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [f, setF] = useState<CompanyProfile>(initial);
  const save = useMutation({
    mutationFn: (p: CompanyProfile) => agentApi.saveMemory(p),
    onSuccess: (p) => { queryClient.setQueryData(['agent', 'memory'], p); toast.success('Agent memory saved.', 'Agent'); },
    onError: (err) => toast.error(apiError(err, 'Could not save.'), 'Agent'),
  });
  const set = (patch: Partial<CompanyProfile>) => setF({ ...f, ...patch });
  const text = (label: string, value: string, onChange: (v: string) => void) => (
    <label className="text-xs font-semibold text-foreground">{label}<input value={value} onChange={(e) => onChange(e.target.value)} className={`${inputClass} mt-1 font-normal`} /></label>
  );
  const image = (label: string, key: 'logo' | 'signature') => (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-foreground">{label}</p>
      <div className="h-24 rounded-xl border border-dashed border-border bg-white flex items-center justify-center overflow-hidden">
        {f[key] ? <img src={f[key]!} alt={label} className="max-h-20 object-contain" /> : <span className="text-xs text-muted-foreground">None</span>}
      </div>
      <label className={`${secondaryButton} w-full`}>
        <Upload className="w-4 h-4" /> Upload image
        <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={async (e) => {
          const file = e.target.files?.[0]; e.target.value = '';
          if (!file) return;
          if (file.size > 1_000_000) { toast.error('Use an image under 1 MB.', 'Agent'); return; }
          set({ [key]: await fileToDataUrl(file) } as Partial<CompanyProfile>);
        }} />
      </label>
    </div>
  );
  return (
    <form className="space-y-5 max-w-4xl" onSubmit={(e) => { e.preventDefault(); save.mutate(f); }}>
      <p className="text-xs text-muted-foreground">Everything here goes on every proposal the Agent creates (header logo, footer, bank details, signature) and guides how it writes them.</p>
      <div className="rounded-2xl border border-border bg-card p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
        {text('Company name', f.companyName, (v) => set({ companyName: v }))}
        {text('Brands (footer)', f.brands, (v) => set({ brands: v }))}
        <div className="sm:col-span-2">{text('Address', f.address, (v) => set({ address: v }))}</div>
        {text('Phone', f.phone, (v) => set({ phone: v }))}
        {text('Email', f.email, (v) => set({ email: v }))}
        {text('Website', f.website, (v) => set({ website: v }))}
        <label className="text-xs font-semibold text-foreground">GST %<input type="number" min={0} max={40} value={f.gstPercent} onChange={(e) => set({ gstPercent: Number(e.target.value) })} className={`${inputClass} mt-1 font-normal`} /></label>
      </div>
      <div className="rounded-2xl border border-border bg-card p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
        <p className="sm:col-span-2 text-sm font-semibold">Bank details</p>
        {text("A/c holder's name", f.bank.holder, (v) => set({ bank: { ...f.bank, holder: v } }))}
        {text('Bank name', f.bank.bankName, (v) => set({ bank: { ...f.bank, bankName: v } }))}
        {text('A/c No.', f.bank.accountNo, (v) => set({ bank: { ...f.bank, accountNo: v } }))}
        {text('IFS Code', f.bank.ifsc, (v) => set({ bank: { ...f.bank, ifsc: v } }))}
        {text('Branch (optional)', f.bank.branch, (v) => set({ bank: { ...f.bank, branch: v } }))}
        {text('Payment note', f.paymentNote, (v) => set({ paymentNote: v }))}
      </div>
      <div className="rounded-2xl border border-border bg-card p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
        <p className="sm:col-span-2 text-sm font-semibold">Signatory, logo and signature</p>
        {text('Signatory name', f.signatory.name, (v) => set({ signatory: { ...f.signatory, name: v } }))}
        {text('Designation', f.signatory.designation, (v) => set({ signatory: { ...f.signatory, designation: v } }))}
        {image('Logo (header)', 'logo')}
        {image('Signature / seal', 'signature')}
      </div>
      <div className="rounded-2xl border border-border bg-card p-4 space-y-3">
        <label className="text-xs font-semibold text-foreground block">Default terms (one per line; added to every proposal)
          <textarea rows={4} value={f.defaultTerms.join('\n')} onChange={(e) => set({ defaultTerms: e.target.value.split('\n').map((l) => l.trim()).filter(Boolean) })} className={`${inputClass} mt-1 font-normal`} />
        </label>
        <label className="text-xs font-semibold text-foreground block">Notes for the Agent (prices, wording, anything to remember when writing proposals)
          <textarea rows={4} value={f.notes} onChange={(e) => set({ notes: e.target.value })} className={`${inputClass} mt-1 font-normal`} />
        </label>
      </div>
      <button type="submit" disabled={save.isPending} className={primaryButton}>{save.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save memory</button>
    </form>
  );
};

// ── Page ──
const AgentPage: React.FC = () => {
  const [tab, setTab] = useState<Tab>('chat');
  const [proposalId, setProposalId] = useState<string | null>(null);
  const tabs = useMemo(() => [
    { key: 'chat' as const, label: 'Chat', icon: Bot },
    { key: 'proposals' as const, label: 'Proposals', icon: FileText },
    { key: 'memory' as const, label: 'Memory', icon: Brain },
  ], []);
  return (
    <div className="space-y-5">
      <style>{`
        #proposal-print-root { display: none; }
        @media print {
          @page { size: A4; margin: 0; }
          body.print-proposal > *:not(#proposal-print-root) { display: none !important; }
          body.print-proposal #proposal-print-root { display: block !important; }
          body.print-proposal { background: #fff !important; }
          #proposal-print-root * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          #proposal-print-root .proposal-sheet thead { display: table-header-group; }
          #proposal-print-root .proposal-sheet tfoot { display: table-footer-group; }
        }
      `}</style>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="p-2 rounded-xl bg-blue-500/10 text-blue-500 border border-blue-500/20"><Bot className="w-5 h-5" /></span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Agent</h1>
            <p className="text-xs text-muted-foreground mt-1">Ask anything about the business (it reads the Work OS database, never changes it) and create proposals in the company template.</p>
          </div>
        </div>
        <div className="flex gap-1 rounded-xl border border-border bg-card p-1" role="tablist">
          {tabs.map((t) => (
            <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold cursor-pointer ${tab === t.key ? 'bg-blue-600 text-white' : 'text-muted-foreground hover:bg-muted'}`}>
              <t.icon className="w-4 h-4" /> {t.label}
            </button>
          ))}
        </div>
      </div>
      {tab === 'chat' && <ChatTab onOpenProposal={(id) => { setProposalId(id); setTab('proposals'); }} />}
      {tab === 'proposals' && <ProposalsTab openId={proposalId} setOpenId={setProposalId} />}
      {tab === 'memory' && <MemoryTab />}
    </div>
  );
};

export default AgentPage;
