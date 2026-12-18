import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, KeyRound, Loader2, Plus, Trash2 } from 'lucide-react';
import { ClaudeIcon } from '../../components/icons/ClaudeIcon';
import { apiClient } from '../../services/api/client';
import { useToast } from '../../components/ui/Toast';
import { useConfirm } from '../../components/ui/ConfirmDialog';

// Connect Claude: anyone makes a personal key so Claude (Claude Code, Claude Desktop…) can send their daily report

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const MCP_URL = `${API_URL.replace(/\/api\/?$/, '')}/mcp`;

interface MyKey { id: string; name: string; prefix: string; createdAt: string; lastUsedAt: string | null; useCount: number }

const errorText = (e: unknown) => (e as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Something went wrong.';

const CopyBox: React.FC<{ label: string; value: string; multiline?: boolean }> = ({ label, value, multiline }) => {
  const [done, setDone] = useState(false);
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-muted-foreground">{label}</span>
        <button type="button" onClick={() => { void navigator.clipboard.writeText(value); setDone(true); setTimeout(() => setDone(false), 1500); }}
          className="flex items-center gap-1 text-xs font-semibold text-blue-600 cursor-pointer">
          {done ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}{done ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className={`rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs font-mono ${multiline ? 'whitespace-pre-wrap' : 'whitespace-nowrap overflow-x-auto'} break-all`}>{value}</pre>
    </div>
  );
};

const ConnectClaudePage: React.FC = () => {
  const { toast } = useToast();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const [newKey, setNewKey] = useState<string | null>(null);
  const { data: keys = [], isLoading } = useQuery({
    queryKey: ['mcp-keys', 'mine'],
    queryFn: async () => (await apiClient.get<{ data: MyKey[] }>('/mcp-keys/mine')).data.data,
  });
  const create = useMutation({
    mutationFn: async () => (await apiClient.post<{ data: { key: string } }>('/mcp-keys/mine', { name: 'Claude' })).data.data,
    onSuccess: (d) => { setNewKey(d.key); qc.invalidateQueries({ queryKey: ['mcp-keys', 'mine'] }); },
    onError: (e) => toast.error(errorText(e)),
  });
  const remove = useMutation({
    mutationFn: (id: string) => apiClient.delete(`/mcp-keys/mine/${id}`),
    onSuccess: () => { toast.success('Key removed. Claude can no longer use it.'); qc.invalidateQueries({ queryKey: ['mcp-keys', 'mine'] }); },
    onError: (e) => toast.error(errorText(e)),
  });

  const key = newKey ?? 'YOUR_KEY';
  const command = `claude mcp add --transport http --scope user work-os ${MCP_URL} --header "Authorization: Bearer ${key}"`;

  return (
    <div className="space-y-5 max-w-3xl">
      <div className="flex items-start gap-3">
        <span className="p-2 rounded-xl bg-orange-500/10 text-orange-600 border border-orange-500/20"><ClaudeIcon className="w-5 h-5" /></span>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Connect Claude</h1>
          <p className="text-xs text-muted-foreground mt-1">
            Let Claude send your daily work report for you. At the end of the day, ask Claude something like
            <em> "write my daily report from today's commits and submit it to Work OS"</em>. It is saved under your name, just like a report you type here.
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
        <h2 className="font-semibold text-foreground">1. Make your key</h2>
        {newKey ? (
          <div className="space-y-2">
            <p className="text-sm text-amber-700 dark:text-amber-400 font-medium">Copy this key now. It is shown only once. Keep it private: anyone with it can send reports as you.</p>
            <CopyBox label="Your key" value={newKey} />
          </div>
        ) : (
          <button type="button" disabled={create.isPending} onClick={() => create.mutate()}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold cursor-pointer disabled:opacity-50">
            {create.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} Make a key
          </button>
        )}
      </div>

      <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
        <h2 className="font-semibold text-foreground">2. Add it to Claude</h2>
        <p className="text-sm text-muted-foreground"><strong>Claude Code:</strong> run this once in your terminal{newKey ? '' : ' (make a key first, it fills in here)'}:</p>
        <CopyBox label="Command" value={command} multiline />
        <p className="text-sm text-muted-foreground"><strong>Other apps</strong> (Claude Desktop, Cursor…): add a remote MCP server with this URL and the header <code className="text-xs">Authorization: Bearer &lt;your key&gt;</code>.</p>
        <CopyBox label="Server URL" value={MCP_URL} />
      </div>

      <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
        <h2 className="font-semibold text-foreground">3. Send your report</h2>
        <p className="text-sm text-muted-foreground">Ask Claude: <em>"Submit my daily report to Work OS: summarise what I did today from the git log, by client and project, with what is pending."</em> You can also send yesterday's report if you forgot (up to 2 days back).</p>
      </div>

      <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
        <h2 className="font-semibold text-foreground flex items-center gap-2"><KeyRound className="w-4 h-4" /> Your keys</h2>
        {isLoading ? <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
          : keys.length === 0 ? <p className="text-sm text-muted-foreground">No keys yet.</p>
            : (
              <ul className="divide-y divide-border">
                {keys.map((k) => (
                  <li key={k.id} className="flex items-center justify-between py-2 text-sm">
                    <span><span className="font-mono">{k.prefix}…</span> <span className="text-muted-foreground">· made {new Date(k.createdAt).toLocaleDateString('en-IN')} · {k.lastUsedAt ? `last used ${new Date(k.lastUsedAt).toLocaleString('en-IN')}` : 'not used yet'}</span></span>
                    <button type="button" title="Remove key" disabled={remove.isPending}
                      onClick={async () => { if (await confirm({ title: 'Remove key', message: 'Claude will stop being able to send reports with this key. Remove it?', confirmLabel: 'Remove' })) remove.mutate(k.id); }}
                      className="p-1.5 rounded-lg text-red-600 hover:bg-red-500/10 cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                  </li>
                ))}
              </ul>
            )}
      </div>
    </div>
  );
};

export default ConnectClaudePage;
