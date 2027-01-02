import React, { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useToast } from '../../components/ui/Toast';
import { clientsApi, type ClientUser } from '../../services/api/clients.api';

// The date the client has to pay us next; the client gets the WhatsApp the day before it

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
const daysTo = (day: string) => Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${today()}T00:00:00Z`)) / 86_400_000);

export const PaymentDueCell: React.FC<{ client: ClientUser; name: string }> = ({ client, name }) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const saved = client.paymentDueDate ?? '';
  const [value, setValue] = useState(saved);
  useEffect(() => setValue(saved), [saved]);

  const save = useMutation({
    mutationFn: () => clientsApi.setPaymentDate(client.id, value || null, name),
    onSuccess: () => {
      toast.success(value ? 'Payment date saved.' : 'Payment date removed.', name);
      queryClient.invalidateQueries({ queryKey: ['clients-list'] });
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || 'Could not save the payment date. Please try again.', name),
  });

  const left = saved ? daysTo(saved) : null;
  const small = 'text-[10px] font-semibold';
  return (
    <div className="space-y-1">
      <input
        type="date"
        value={value}
        min="2026-01-01"
        max="2099-12-31"
        disabled={save.isPending}
        onChange={(e) => setValue(e.target.value)}
        aria-label={`Payment due date of ${name}`}
        className="px-2 py-1 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-bold text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30 disabled:opacity-50"
      />
      {value !== saved ? (
        <div className="flex gap-2">
          <button type="button" onClick={() => save.mutate()} disabled={save.isPending} className="text-[11px] font-bold text-blue-600 dark:text-blue-400 cursor-pointer disabled:opacity-50">{save.isPending ? 'Saving…' : value ? 'Save' : 'Remove date'}</button>
          <button type="button" onClick={() => setValue(saved)} disabled={save.isPending} className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 cursor-pointer">Cancel</button>
        </div>
      ) : left === null ? (
        <p className={`${small} text-slate-400`}>Follows panel expiry</p>
      ) : left < 0 ? (
        <p className={`${small} text-rose-600 dark:text-rose-400`}>Passed {-left}d ago. Set the next date.</p>
      ) : (
        <p className={`${small} ${left <= 7 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>{left === 0 ? 'Due today' : `In ${left} day${left === 1 ? '' : 's'}`}</p>
      )}
      {saved && !client.whatsappNumber && <p className={`${small} text-amber-600 dark:text-amber-400`}>No WhatsApp number: only the team is told</p>}
    </div>
  );
};
