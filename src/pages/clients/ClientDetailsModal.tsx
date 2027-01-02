import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useQuery } from '@tanstack/react-query';
import { motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle, BatteryFull, CalendarClock, Check, ChevronRight, Edit2, FileText, Loader2, Mic, Paperclip, Phone, RefreshCw, Signal, Wifi, X,
} from 'lucide-react';
import { clientsApi, type ClientChatMessage, type ClientReplyKind, type ClientUser, type TaskBalance } from '../../services/api/clients.api';
import { useToast } from '../../components/ui/Toast';
import { PaymentDueCell } from './PaymentDueCell';

// Onboarded Clients: everything Work OS knows about one client, and beside it the WhatsApp chat of their expiry alerts

const IST = 'Asia/Kolkata';
const date = (v?: string | number | null) => {
  const d = v ? new Date(v) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: IST }) : null;
};
const promised = (day: string) => new Date(`${day}T00:00:00+05:30`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', timeZone: IST });
const money = (n: number, currency = 'INR') => `${currency === 'INR' ? '₹' : `${currency} `}${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

const LABELS: Record<ClientReplyKind, { text: string; tone: string }> = {
  will_pay: { text: 'Will pay', tone: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300' },
  paid: { text: 'Says paid', tone: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' },
  call: { text: 'Wants a call', tone: 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300' },
  stop: { text: 'Wants to stop', tone: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300' },
  question: { text: 'Asked a question', tone: 'bg-violet-100 text-violet-800 dark:bg-violet-950/60 dark:text-violet-300' },
  other: { text: 'Replied', tone: 'bg-slate-200 text-slate-700 dark:bg-zinc-800 dark:text-zinc-300' },
  media: { text: 'Sent a voice note or file', tone: 'bg-slate-200 text-slate-700 dark:bg-zinc-800 dark:text-zinc-300' },
};

export const ReplyBadge: React.FC<{ kind: ClientReplyKind | null; promisedDate?: string | null }> = ({ kind, promisedDate }) => {
  const l = LABELS[kind ?? 'other'];
  return <span className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${l.tone}`}>{l.text}{promisedDate ? ` on ${promised(promisedDate)}` : ''}</span>;
};

// ── The phone ──

const Bubble: React.FC<{ m: ClientChatMessage; delay: number; still: boolean }> = ({ m, delay, still }) => {
  const ours = m.from === 'us';
  const time = new Date(m.at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: IST });
  const MediaIcon = m.mediaType === 'voice' ? Mic : FileText;
  return (
    <motion.li
      initial={still ? false : { opacity: 0, y: 14, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 320, damping: 28, delay }}
      className={`flex flex-col ${ours ? 'items-start' : 'items-end'}`}
    >
      <div className={`max-w-[86%] rounded-2xl px-3 pt-2 pb-1.5 text-[12.5px] leading-[1.45] shadow-sm ${ours ? 'rounded-tl-sm bg-white text-slate-800 dark:bg-[#202c33] dark:text-zinc-100' : 'rounded-tr-sm bg-[#d9fdd3] text-slate-900 dark:bg-[#005c4b] dark:text-zinc-50'}`}>
        {m.mediaType && (m.mediaUrl
          ? <a href={m.mediaUrl} target="_blank" rel="noopener noreferrer" className="mb-1 flex items-center gap-1.5 font-semibold underline"><MediaIcon className="h-3.5 w-3.5" />Open the {m.mediaType === 'voice' ? 'voice note' : m.mediaType}</a>
          : <p className="mb-1 flex items-center gap-1.5 font-semibold"><MediaIcon className="h-3.5 w-3.5" />Sent a {m.mediaType === 'voice' ? 'voice note' : m.mediaType}</p>)}
        {m.text && <p className="whitespace-pre-wrap break-words">{m.text}</p>}
        {m.footer && <p className="mt-1.5 text-[11px] text-slate-500 dark:text-zinc-400">{m.footer}</p>}
        <p className="mt-0.5 flex items-center justify-end gap-1 text-[10px] text-slate-500 dark:text-zinc-300/70">{time}{ours && !m.error && <Check className="h-3 w-3" aria-label="Sent" />}</p>
        {m.button && <p className="-mx-3 mt-1 flex items-center justify-center gap-1.5 border-t border-slate-200 pb-0.5 pt-1.5 text-[12.5px] font-semibold text-sky-600 dark:border-white/10 dark:text-sky-400"><Phone className="h-3.5 w-3.5" />{m.button}</p>}
      </div>
      {m.error && <p className="mt-1 flex max-w-[86%] items-start gap-1 text-[10px] font-semibold text-rose-700 dark:text-rose-400"><AlertCircle className="mt-px h-3 w-3 shrink-0" />Not sent: {m.error}</p>}
      {!ours && m.kind && <div className="mt-1"><ReplyBadge kind={m.kind} promisedDate={m.promisedDate} /></div>}
    </motion.li>
  );
};

const ChatPhone: React.FC<{ clientId: string; name: string }> = ({ clientId, name }) => {
  const still = Boolean(useReducedMotion());
  const list = useRef<HTMLDivElement>(null);
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['client-chat', clientId], queryFn: () => clientsApi.getChat(clientId), refetchInterval: 30_000,
  });
  const messages = data ?? [];
  const shown = useRef(0);
  useLayoutEffect(() => { if (list.current) list.current.scrollTop = list.current.scrollHeight; }, [messages.length]);
  useEffect(() => { shown.current = messages.length; }, [messages.length]);
  const replied = messages.some((m) => m.from === 'client');

  return (
    <motion.div
      initial={still ? false : { opacity: 0, x: 40, rotate: 1.5 }} animate={{ opacity: 1, x: 0, rotate: 0 }} transition={{ type: 'spring', stiffness: 170, damping: 22, delay: 0.08 }}
      className="relative mx-auto flex h-[620px] max-h-[calc(100dvh-9rem)] min-h-[440px] w-full max-w-[310px] flex-col rounded-[2.9rem] bg-zinc-900 p-[9px] shadow-2xl ring-1 ring-zinc-700"
      aria-label={`WhatsApp chat with ${name}`} role="region"
    >
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-[2.35rem] bg-[#efeae2] dark:bg-[#0b141a]">
        <div className="absolute left-1/2 top-2 z-10 h-[22px] w-[86px] -translate-x-1/2 rounded-full bg-black" aria-hidden />
        <div className="bg-[#075e54] text-white dark:bg-[#1f2c34]">
          <div className="flex items-center justify-between px-6 pt-2.5 text-[11px] font-semibold" aria-hidden>
            <span>{new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: IST })}</span>
            <span className="flex items-center gap-1"><Signal className="h-3 w-3" /><Wifi className="h-3 w-3" /><BatteryFull className="h-3.5 w-3.5" /></span>
          </div>
          <div className="flex items-center gap-2.5 px-3.5 pb-2.5 pt-3">
            <img src="/leadsndeals-chat-logo.png" alt="LeadsNDeals" width={42} height={42} className="h-[42px] w-[42px] shrink-0 rounded-full" />
            <div className="min-w-0">
              <p className="text-[12.5px] font-bold leading-tight">Leadsndeals Intelligent Automations</p>
              <p className="text-[10.5px] text-white/75">+91 90483 38111 · Business account</p>
            </div>
          </div>
        </div>

        <div ref={list} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3" tabIndex={0} aria-label="Messages">
          {isLoading ? (
            <div className="flex h-full items-center justify-center"><Loader2 className="h-5 w-5 animate-spin text-slate-500" aria-label="Loading the chat" /></div>
          ) : isError ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center text-xs text-slate-600 dark:text-zinc-300">
              The chat could not be loaded.
              <button type="button" onClick={() => refetch()} className="flex cursor-pointer items-center gap-1 font-bold text-[#075e54] dark:text-emerald-400"><RefreshCw className="h-3.5 w-3.5" />Try again</button>
            </div>
          ) : !messages.length ? (
            <p className="mx-auto mt-16 max-w-[210px] rounded-xl bg-white/80 p-3 text-center text-xs text-slate-600 dark:bg-white/5 dark:text-zinc-300">No expiry alert has gone to this client yet. It will appear here with their replies.</p>
          ) : (
            <ul className="space-y-2.5">
              {messages.map((m, i) => {
                const day = date(m.at);
                return (
                  <React.Fragment key={m.id}>
                    {day !== date(messages[i - 1]?.at) && <li className="flex justify-center py-1"><span className="rounded-lg bg-white/90 px-2.5 py-1 text-[10px] font-semibold text-slate-600 shadow-sm dark:bg-[#182229] dark:text-zinc-300">{day}</span></li>}
                    <Bubble m={m} still={still} delay={Math.max(0, i - Math.max(shown.current, messages.length - 5)) * 0.09} />
                  </React.Fragment>
                );
              })}
            </ul>
          )}
        </div>
        <p className="bg-[#f0f2f5] px-4 pb-4 pt-2 text-center text-[10.5px] leading-snug text-slate-500 dark:bg-[#1f2c34] dark:text-zinc-400">
          {messages.length > 0 && !replied ? 'No reply yet. ' : ''}Shows expiry alerts and replies within 7 days. Full chat is in the WAAU panel.
        </p>
      </div>
    </motion.div>
  );
};

// ── The details ──

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section className="border-t border-slate-200 pt-4 first:border-t-0 first:pt-0 dark:border-zinc-800">
    <h4 className="mb-2.5 text-xs font-bold text-slate-900 dark:text-zinc-100">{title}</h4>
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">{children}</dl>
  </section>
);
const Item: React.FC<{ label: string; wide?: boolean; children: React.ReactNode }> = ({ label, wide, children }) => (
  <div className={`min-w-0 ${wide ? 'sm:col-span-2' : ''}`}>
    <dt className="text-[11px] text-slate-500 dark:text-zinc-400">{label}</dt>
    <dd className="mt-0.5 break-words text-[13px] font-semibold text-slate-900 dark:text-zinc-100">{children || <span className="font-normal text-slate-400">Not added</span>}</dd>
  </div>
);

interface Props {
  client: ClientUser;
  name: string;
  tasks?: TaskBalance;
  onEditRemark: () => void;
  onEditFacebook: () => void;
  onClose: () => void;
}

const ClientDetailsModal: React.FC<Props> = ({ client, name, tasks, onEditRemark, onEditFacebook, onClose }) => {
  const { toast } = useToast();
  const still = Boolean(useReducedMotion());
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    panel.current?.focus();
    return () => { document.body.style.overflow = overflow; before?.focus?.(); };
  }, []);

  const left = client.expiry ? Math.ceil((new Date(client.expiry).getTime() - Date.now()) / 86_400_000) : null;
  const edit = 'ml-1.5 inline-flex cursor-pointer items-center gap-1 text-[11px] font-bold text-blue-600 dark:text-blue-400';
  return createPortal(
    <motion.div
      initial={still ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.18 }}
      className="fixed inset-0 z-[9990] flex items-center justify-center overflow-y-auto bg-slate-950/55 p-3 backdrop-blur-[2px] sm:p-6"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <motion.div
        ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label={`Details of ${name}`}
        onKeyDown={(e) => {
          if (e.key === 'Escape') { onClose(); return; }
          if (e.key !== 'Tab' || !panel.current) return;
          const all = [...panel.current.querySelectorAll<HTMLElement>('button:not([disabled]),a[href],input:not([disabled]),[tabindex="0"]')];
          const edge = e.shiftKey ? all[0] : all[all.length - 1];
          if (document.activeElement === edge || (e.shiftKey && document.activeElement === panel.current)) { e.preventDefault(); (e.shiftKey ? all[all.length - 1] : all[0])?.focus(); }
        }}
        initial={still ? false : { opacity: 0, y: 18, scale: 0.985 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 28 }}
        className="my-auto flex w-full max-w-[1000px] flex-col overflow-hidden rounded-3xl bg-white shadow-2xl outline-none dark:bg-zinc-950 dark:ring-1 dark:ring-zinc-800 lg:max-h-[calc(100dvh-3rem)]"
      >
        <header className="flex items-center gap-3 border-b border-slate-200 px-5 py-4 dark:border-zinc-800">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-sm font-bold uppercase text-blue-600 dark:bg-blue-950/40 dark:text-blue-400" aria-hidden>{name.charAt(0)}</span>
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-base font-bold text-slate-900 dark:text-white">{name}</h3>
            <p className="truncate text-xs text-slate-500 dark:text-zinc-400">{client.email}</p>
          </div>
          <span className={`hidden rounded-full px-2.5 py-1 text-[11px] font-bold sm:inline ${client.active ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400' : 'bg-slate-100 text-slate-600 dark:bg-zinc-800 dark:text-zinc-400'}`}>{client.active ? 'Active' : 'Inactive'}</span>
          <button type="button" onClick={onClose} aria-label="Close" className="cursor-pointer rounded-lg bg-slate-100 p-2 text-slate-500 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700"><X className="h-4 w-4" /></button>
        </header>

        <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="space-y-5 px-5 py-5 lg:overflow-y-auto">
            <Section title="Subscription">
              <Item label="Payment due"><PaymentDueCell client={client} name={name} /></Item>
              <Item label="Panel expiry">
                {date(client.expiry) && <span className="inline-flex items-center gap-1.5"><CalendarClock className="h-3.5 w-3.5 text-blue-500" />{date(client.expiry)}</span>}
                {left !== null && <span className={`block text-[11px] ${left <= 0 ? 'text-rose-600 dark:text-rose-400' : left <= 7 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-500 dark:text-zinc-400'}`}>{left <= 0 ? 'Expired' : `In ${left} day${left === 1 ? '' : 's'}`}</span>}
              </Item>
              <Item label="Client since">{date(client.created_at)}</Item>
              <Item label="Onboarding">{client.onboardedAt ? `Completed ${date(client.onboardedAt)}${client.onboardedBy ? ` by ${client.onboardedBy}` : ''}` : client.onboardingExisting ? 'Existing client' : 'Not completed yet'}</Item>
            </Section>
            <Section title="Contact">
              <Item label="WhatsApp number">{client.whatsappNumber && <a href={`tel:+${client.whatsappNumber.replace(/\D/g, '').replace(/^(\d{10})$/, '91$1')}`} className="hover:underline">{client.whatsappNumber}</a>}</Item>
              <Item label="Email">{client.email}</Item>
              <Item label="Client ID" wide><span className="font-mono text-xs">{client.id}</span></Item>
            </Section>
            <Section title="Balances">
              <Item label="Main wallet">{money(client.balance ?? 0, client.currency || 'INR')}</Item>
              <Item label="Automation tasks left">{tasks?.remaining != null ? `${tasks.remaining.toLocaleString('en-IN')}${tasks.total != null ? ` of ${tasks.total.toLocaleString('en-IN')}` : ''}` : <span className="font-normal text-slate-400">Not checked</span>}</Item>
              <Item label="WhatsApp channels" wide>
                {client.conversationChannels?.length
                  ? <ul className="space-y-1">{client.conversationChannels.map((c) => <li key={c.id} className="flex flex-wrap justify-between gap-x-3"><span>{c.name} <span className="font-normal text-slate-500 dark:text-zinc-400">{c.number}</span></span><span className={c.balance < 100 ? 'text-rose-600 dark:text-rose-400' : ''}>{money(c.balance, c.currency)}</span></li>)}</ul>
                  : <span className="font-normal text-slate-400">No active channel</span>}
              </Item>
            </Section>
            <Section title="Notes and files">
              <Item label="Important remark" wide>
                <span className="whitespace-pre-wrap font-normal">{client.comment || <span className="text-slate-400">No remark</span>}</span>
                <button type="button" onClick={onEditRemark} className={edit}><Edit2 className="h-3 w-3" />{client.comment ? 'Edit' : 'Add'}</button>
              </Item>
              <Item label="Facebook account" wide>
                {client.facebookDetails ? 'Saved' : <span className="font-normal text-slate-400">Not added</span>}
                <button type="button" onClick={onEditFacebook} className={edit}>{client.facebookDetails ? 'View' : 'Add'}</button>
              </Item>
              <Item label="Files" wide>
                {client.documents?.length
                  ? <ul className="space-y-1">{client.documents.map((d) => (
                    <li key={d.id}><button type="button" onClick={() => clientsApi.openClientDocument(client.id, d, 'view').catch(() => toast.error('Could not open the file.', d.name))} className="flex max-w-full cursor-pointer items-center gap-1.5 text-left hover:underline"><Paperclip className="h-3.5 w-3.5 shrink-0 text-slate-400" /><span className="truncate">{d.name}</span><ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" /></button></li>))}</ul>
                  : <span className="font-normal text-slate-400">No files</span>}
              </Item>
            </Section>
          </div>
          <div className="flex items-center justify-center border-t border-slate-200 bg-slate-100 px-4 py-5 dark:border-zinc-800 dark:bg-zinc-900/60 lg:border-l lg:border-t-0">
            <ChatPhone clientId={client.id} name={name} />
          </div>
        </div>
      </motion.div>
    </motion.div>,
    document.body,
  );
};

export default ClientDetailsModal;
