import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { useMutation } from '@tanstack/react-query';
import { KeyRound, Loader2, X } from 'lucide-react';
import { clientsApi } from '../../services/api/clients.api';
import { useToast } from '../../components/ui/Toast';

// Onboarded Clients: edit a client's Facebook account details (stored encrypted in Work OS)

interface Props {
  clientId: string;
  clientName: string;
  initial: string;
  onClose: () => void;
  onSaved: (clientId: string, details: string) => void;
}

const FacebookDetailsModal: React.FC<Props> = ({ clientId, clientName, initial, onClose, onSaved }) => {
  const { toast } = useToast();
  const [details, setDetails] = useState(initial);
  const save = useMutation({
    mutationFn: () => clientsApi.saveFacebookDetails(clientId, details.trim()),
    onSuccess: (r) => { toast.success('Facebook account details saved.'); onSaved(clientId, r.facebookDetails); },
    onError: (err) => toast.error((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Could not save the details.'),
  });

  return createPortal(
    <>
      <div className="fixed inset-0 z-[9998] bg-slate-950/50 backdrop-blur-[2px]" onClick={onClose} />
      <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 overflow-y-auto">
        <form
          onSubmit={(e) => { e.preventDefault(); save.mutate(); }}
          className="relative w-full max-w-md bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] my-auto"
        >
          <div className="flex items-center justify-between p-5 border-b border-slate-200 dark:border-zinc-800 bg-slate-50/80 dark:bg-zinc-900/80">
            <div className="flex items-center space-x-2.5">
              <span className="p-2 rounded-xl bg-blue-500/10 text-blue-600 border border-blue-500/20"><KeyRound className="w-4 h-4" /></span>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">Facebook Account Details</h3>
                <p className="text-[11px] text-muted-foreground">Client: <strong className="font-bold text-slate-800 dark:text-zinc-200">{clientName}</strong></p>
              </div>
            </div>
            <button type="button" onClick={onClose} aria-label="Close" className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-500 cursor-pointer"><X className="w-4 h-4" /></button>
          </div>
          <div className="p-6 space-y-2 overflow-y-auto">
            <label htmlFor="fb-details" className="text-xs font-bold text-slate-800 dark:text-zinc-200">Details</label>
            <textarea
              id="fb-details"
              rows={6}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder={'Page name, page link, Business Manager ID, ad account, login email, admin…'}
              className="w-full p-3 rounded-xl bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-blue-500 resize-y"
              autoFocus
            />
            <p className="text-[11px] text-muted-foreground">Saved securely (encrypted) in Work OS. Leave empty and save to remove.</p>
          </div>
          <div className="flex items-center justify-end gap-3 p-5 border-t border-slate-200 dark:border-zinc-800">
            <button type="button" onClick={onClose} className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-xs font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer">Cancel</button>
            <button type="submit" disabled={save.isPending} className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer">
              {save.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Save
            </button>
          </div>
        </form>
      </div>
    </>,
    document.body,
  );
};

export default FacebookDetailsModal;
