import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  CirclePause,
  CirclePlay,
  MessageSquare,
  MoreVertical,
  Pause,
  Play,
  Plus,
  Rocket,
  Square,
  Trash2,
  Users,
} from 'lucide-react';
import { useApp } from '../lib/app';
import { campaignStats } from '../lib/stats';
import { ConfirmDialog } from '../components/modals';
import { Badge, EmptyState, ProgressBar, StatusBadge } from '../components/ui';
import { cn, formatDate, formatPercent, relativeTime } from '../lib/utils';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'draft', label: 'Drafts' },
  { id: 'running', label: 'Sending' },
  { id: 'paused', label: 'Paused' },
  { id: 'completed', label: 'Completed' },
];

export default function Campaigns() {
  const { state, navigate, actions, notify, engine } = useApp();
  const campaigns = state.campaigns || [];
  const [filter, setFilter] = useState('all');
  const [confirm, setConfirm] = useState(null);

  const counts = useMemo(() => {
    const c = { all: campaigns.length, draft: 0, running: 0, paused: 0, completed: 0 };
    campaigns.forEach((x) => {
      if (c[x.status] != null) c[x.status] += 1;
    });
    return c;
  }, [campaigns]);

  const filtered = useMemo(() => {
    const list = filter === 'all' ? campaigns : campaigns.filter((c) => c.status === filter);
    return [...list].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }, [campaigns, filter]);

  const start = async (c) => {
    const res = await actions.startCampaign(c.id);
    if (res?.ok) {
      notify('Campaign started', 'success');
      navigate('campaign', { id: c.id });
    } else if (res?.error) {
      notify(res.error, 'error');
    }
  };

  const stop = async () => {
    await actions.stopCampaign();
    notify('Stopping campaign…', 'warning');
  };

  const remove = async () => {
    const c = confirm;
    await actions.deleteCampaign(c.id);
    setConfirm(null);
    notify('Campaign deleted', 'success');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 animate-fade-up">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 rounded-xl border border-white/[0.07] bg-white/[0.03] p-1">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                onClick={() => setFilter(f.id)}
                className={cn(
                  'flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition',
                  filter === f.id ? 'bg-white/[0.09] text-white shadow-sm' : 'text-slate-400 hover:text-slate-200'
                )}
              >
                {f.label}
                <span className={cn('text-[10px] font-semibold', filter === f.id ? 'text-brand-300' : 'text-slate-600')}>
                  {counts[f.id]}
                </span>
              </button>
            ))}
          </div>
        </div>
        <button className="btn-primary btn-sm" onClick={() => navigate('composer')}>
          <Plus className="h-3.5 w-3.5" /> New campaign
        </button>
      </div>

      {campaigns.length === 0 ? (
        <div className="card animate-fade-up">
          <EmptyState
            icon={Rocket}
            title="No campaigns yet"
            description="Build a campaign, personalize your message and start sending to your leads in minutes."
            action={
              <button className="btn-primary" onClick={() => navigate('composer')}>
                <Plus className="h-4 w-4" /> Create your first campaign
              </button>
            }
          />
        </div>
      ) : filtered.length === 0 ? (
        <div className="card animate-fade-up">
          <EmptyState
            icon={MessageSquare}
            title="Nothing here"
            description="No campaigns match this filter yet."
            action={
              <button className="btn-ghost" onClick={() => setFilter('all')}>
                Show all campaigns
              </button>
            }
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((c, idx) => {
            const s = campaignStats(c);
            const isRunning = c.status === 'running';
            const canSend = s.pending + s.failed > 0;
            const canStart = c.status !== 'running' && c.recipients.length > 0;
            return (
              <div
                key={c.id}
                className={cn(
                  'card card-hover group relative flex flex-col overflow-hidden p-5 animate-fade-up',
                  isRunning && 'border-brand-400/30 shadow-[0_0_40px_-16px_rgba(124,92,255,0.6)]'
                )}
                style={{ animationDelay: `${Math.min(idx * 40, 240)}ms` }}
              >
                {isRunning && (
                  <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-brand-400 to-transparent" />
                )}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500/20 to-transparent text-brand-300">
                      <MessageSquare className="h-5 w-5" />
                    </div>
                    <div>
                      <StatusBadge status={c.status} />
                      <div className="mt-1 flex items-center gap-1 text-[11px] text-slate-500">
                        <CalendarDays className="h-3 w-3" />
                        {relativeTime(c.createdAt)}
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={() => setConfirm(c)}
                    className="rounded-lg p-1.5 text-slate-600 opacity-0 transition hover:bg-rose-500/10 hover:text-rose-300 group-hover:opacity-100"
                    title="Delete campaign"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <button onClick={() => navigate('campaign', { id: c.id })} className="mt-3 text-left">
                  <h3 className="line-clamp-1 text-[15px] font-semibold text-white transition group-hover:text-brand-200">
                    {c.name}
                  </h3>
                  <p className="mt-1 line-clamp-2 min-h-[34px] text-xs leading-relaxed text-slate-500">
                    {c.body || 'No message content yet.'}
                  </p>
                </button>

                <div className="mt-3">
                  <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-slate-500">
                    <span className="flex items-center gap-1">
                      <Users className="h-3 w-3" /> {s.total} recipients
                    </span>
                    <span>
                      {s.sent}/{s.total} sent
                    </span>
                  </div>
                  <ProgressBar value={s.progress} height="h-1.5" />
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2">
                  <MiniStat label="Sent" value={s.sent} />
                  <MiniStat label="Replied" value={s.replied} tone="mint" />
                  <MiniStat label="Reply rate" value={formatPercent(s.replyRate)} tone="brand" />
                </div>

                <div className="mt-4 flex items-center gap-2 border-t border-white/[0.06] pt-3.5">
                  <button className="btn-ghost btn-sm flex-1" onClick={() => navigate('campaign', { id: c.id })}>
                    Open
                  </button>
                  {isRunning ? (
                    <button className="btn-ghost btn-sm flex-1" onClick={stop}>
                      <Square className="h-3 w-3" /> Stop
                    </button>
                  ) : c.status === 'paused' ? (
                    <button
                      className="btn-primary btn-sm flex-1"
                      onClick={() => actions.resumeCampaign().then(() => notify('Campaign resumed', 'success'))}
                    >
                      <Play className="h-3 w-3" /> Resume
                    </button>
                  ) : canSend ? (
                    <button
                      className="btn-primary btn-sm flex-1"
                      disabled={!canStart || engine.running}
                      onClick={() => start(c)}
                    >
                      <Play className="h-3 w-3" /> {s.sent > 0 ? 'Continue' : 'Start'}
                    </button>
                  ) : (
                    <button className="btn-ghost btn-sm flex-1" disabled>
                      <CheckCircle2 className="h-3 w-3" /> {s.total === 0 ? 'No recipients' : 'All sent'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={!!confirm}
        onClose={() => setConfirm(null)}
        onConfirm={remove}
        danger
        title="Delete campaign?"
        description={`Delete "${confirm?.name}" and its delivery history? This can't be undone.`}
        confirmLabel="Delete campaign"
      />
    </div>
  );
}

function MiniStat({ label, value, tone = 'neutral' }) {
  const tones = { neutral: 'text-slate-200', mint: 'text-mint-400', brand: 'text-brand-300' };
  return (
    <div className="rounded-lg border border-white/[0.05] bg-white/[0.02] px-2 py-1.5 text-center">
      <div className={cn('text-sm font-bold', tones[tone])}>{value}</div>
      <div className="text-[10px] font-medium text-slate-500">{label}</div>
    </div>
  );
}
