import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { useMutation } from '@tanstack/react-query';
import { BadgeCheck, Loader2, Send, X } from 'lucide-react';
import { clientsApi } from '../../services/api/clients.api';
import { useToast } from '../../components/ui/Toast';

// Onboarded Clients: confirm the client's WhatsApp number, then send the "onboarding completed" message

export interface OnboardingSent { whatsappNumber: string; onboardedAt: string; onboardedBy: string | null }

interface Props {
  clientId: string;
  clientName: string;
  initialNumber: string;
  alreadySentAt: string | null;
  onClose: () => void;
  onSent: (clientId: string, result: OnboardingSent) => void;
}

const MESSAGE = `🎉 Greetings from Waau👋
Your WhatsApp Business verification and onboarding process has been completed successfully ✅ Your WhatsApp panel is now active and ready for use.

📌 Login credentials and access details have been shared with you separately. For any support or assistance, feel free to contact our team anytime.

Thank you for choosing Waau 🙏`;

const OnboardingCompletedModal: React.FC<Props> = ({ clientId, clientName, initialNumber, alreadySentAt, onClose, onSent }) => {
  const { toast } = useToast();
  const [phone, setPhone] = useState(initialNumber);
  const digits = phone.replace(/\D/g, '').replace(/^0+/, '');
  const valid = digits.length === 10 || (digits.length >= 11 && digits.length <= 15);
  const send = useMutation({
    mutationFn: () => clientsApi.sendOnboardingCompleted(clientId, phone, Boolean(alreadySentAt)),
    onSuccess: (r) => { toast.success(`Onboarding message sent to ${clientName}.`); onSent(clientId, r); },
    onError: (err) => toast.error((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Could not send the message.'),
  });

  return createPortal(
    <>
      <div className="fixed inset-0 z-[9998] bg-slate-950/50 backdrop-blur-[2px]" onClick={onClose} />
      <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 overflow-y-auto">
        <form
          onSubmit={(e) => { e.preventDefault(); if (valid) send.mutate(); }}
          className="relative w-full max-w-md bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] my-auto"
        >
          <div className="flex items-center justify-between p-5 border-b border-slate-200 dark:border-zinc-800 bg-slate-50/80 dark:bg-zinc-900/80">
            <div className="flex items-center space-x-2.5">
              <span className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600 border border-emerald-500/20"><BadgeCheck className="w-4 h-4" /></span>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">Onboarding Completed</h3>
                <p className="text-[11px] text-muted-foreground">Client: <strong className="font-bold text-slate-800 dark:text-zinc-200">{clientName}</strong></p>
              </div>
            </div>
            <button type="button" onClick={onClose} aria-label="Close" className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-500 cursor-pointer"><X className="w-4 h-4" /></button>
          </div>
          <div className="p-6 space-y-4 overflow-y-auto">
            {alreadySentAt && (
              <p className="text-[11px] rounded-xl p-3 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-900">
                Already sent on {new Date(alreadySentAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}. Sending again will message the client a second time.
              </p>
            )}
            <div className="space-y-1.5">
              <label htmlFor="onb-phone" className="text-xs font-bold text-slate-800 dark:text-zinc-200">Client's WhatsApp number</label>
              <input
                id="onb-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="10-digit number, e.g. 9876543210"
                inputMode="tel"
                className="w-full p-3 rounded-xl bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-sm text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-emerald-500"
                autoFocus
              />
              <p className="text-[11px] text-muted-foreground">Check the number before sending. It is saved for next time.</p>
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-bold text-slate-800 dark:text-zinc-200">This message will be sent on WhatsApp</p>
              <div className="whitespace-pre-line text-[12px] leading-relaxed rounded-xl p-3 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900 text-slate-800 dark:text-zinc-200">
                {MESSAGE}
                <span className="block mt-2 text-[11px] text-slate-500">Leadsndeals Intelligent Automations</span>
              </div>
            </div>
          </div>
          <div className="flex items-center justify-end gap-3 p-5 border-t border-slate-200 dark:border-zinc-800">
            <button type="button" onClick={onClose} className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-xs font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer">Cancel</button>
            <button type="submit" disabled={send.isPending || !valid} className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer">
              {send.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />} {alreadySentAt ? 'Send again' : 'Send'}
            </button>
          </div>
        </form>
      </div>
    </>,
    document.body,
  );
};

export default OnboardingCompletedModal;
