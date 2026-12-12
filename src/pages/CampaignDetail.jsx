import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  CircleCheck,
  CirclePause,
  CirclePlay,
  Download,
  MessageCircle,
  MessageSquare,
  Pause,
  Play,
  Search,
  Send,
  Sparkles,
  Square,
  Trash2,
  Users,
} from 'lucide-react';
import { useApp } from '../lib/app';
import { campaignStats } from '../lib/stats';
import { ConfirmDialog } from '../components/modals';
import { Avatar, EmptyState, ProgressBar, Segmented, StatusBadge } from '../components/ui';
import LiveConsole from '../components/LiveConsole';
import { appendSignature, renderMessage } from '../lib/message';
import { cn, formatDateTime, formatPercent, formatPhone, relativeTime } from '../lib/utils';

export default function CampaignDetail() {
  const { state, route, navigate, actions, notify, engine } = useApp();
  const campaign = (state.campaigns || []).find((c) => c.id === route.params?.id);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  const stats = useMemo(() => (campaign ? campaignStats(campaign) : null), [campaign]);

  const recipients = useMemo(() => {
    if (!campaign) return [];
    let list = campaign.recipients || [];
    if (filter !== 'all') {
      if (filter === 'sent') list = list.filter((r) => r.status === 'sent');
      else list = list.filter((r) => r.status === filter);
    }
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter((r) =>
        [r.name, r.phone, r.email, r.company].filter(Boolean).join(' ').toLowerCase().includes(q)
      );
    }
    return list;
  }, [campaign, filter, search]);

  if (!campaign || !stats) {
    return (
      <div className="card">
        <EmptyState
          icon={MessageSquare}
          title="Campaign not found"
          description="This campaign may have been deleted."
          action={
            <button className="btn-primary" onClick={() => navigate('campaigns')}>
              Back to campaigns
            </button>
          }
        />
      </div>
    );
  }

  const isThisCampaignActive = engine.running && engine.campaignId === campaign.id;
  const isRunning = campaign.status === 'running';
  const isPaused = campaign.status === 'paused';
  const canSend = stats.pending + stats.failed > 0;
  const actionable = stats.sent > 0;

  const withBusy = async (fn) => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  const start = () =>
    withBusy(async () => {
      const res = await actions.startCampaign(campaign.id);
      if (res?.ok) notify(stats.sent > 0 ? 'Continuing campaign' : 'Campaign started', 'success');
      else if (res?.error) notify(res.error, 'error');
    });

  const pause = () =>
    withBusy(async () => {
      await actions.pauseCampaign();
      await actions.updateCampaign(campaign.id, { status: 'paused' });
      notify('Campaign paused', 'warning');
    });

  const resume = () =>
    withBusy(async () => {
      await actions.resumeCampaign();
      await actions.updateCampaign(campaign.id, { status: 'running' });
      notify('Campaign resumed', 'success');
    });

  const stop = () =>
    withBusy(async () => {
      await actions.stopCampaign();
      await actions.updateCampaign(campaign.id, { status: 'stopped' });
      notify('Stopping campaign…', 'warning');
    });

  const exportReport = async () => {
    const res = await actions.exportCampaign(campaign.id);
    if (res && !res.canceled) notify('Report exported', 'success');
  };

  const remove = async () => {
    await actions.deleteCampaign(campaign.id);
    notify('Campaign deleted', 'success');
    navigate('campaigns');
  };

  const simulate = async () => {
    const count = await actions.simulateReplies(campaign.id, 0.3);
    notify(count ? `${count} simulated repl${count === 1 ? 'y' : 'ies'} added` : 'No sent messages to simulate replies for', count ? 'success' : 'warning');
  };

  const toggleReplied = async (r) => {
    await actions.markReplied(campaign.id, r.id, r.status !== 'replied');
  };

  const openProgress = isThisCampaignActive && engine.progress ? engine.progress : null;
  const progressValue = openProgress ? openProgress.sent / Math.max(1, openProgress.total) : stats.progress;
  const progressLabel = openProgress
    ? `${openProgress.sent} of ${openProgress.total} this run`
    : `${stats.sent} of ${stats.total} sent`;

  return (
    <div className="space-y-5">
      <button
        onClick={() => navigate('campaigns')}
        className="flex items-center gap-1.5 text-sm font-medium text-slate-400 transition hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" /> All campaigns
      </button>

      {/* Header */}
      <div className="card relative overflow-hidden p-6 animate-fade-up">
        <div className="pointer-events-none absolute -right-10 -top-16 h-48 w-48 rounded-full bg-brand-500/10 blur-3xl" />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500/25 to-brand-700/10 text-brand-200">
              <MessageSquare className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-xl font-bold tracking-tight text-white">{campaign.name}</h2>
                <StatusBadge status={campaign.status} />
              </div>
              <p className="mt-1 text-sm text-slate-500">
                Created {formatDateTime(campaign.createdAt)} · {stats.total} recipient{stats.total === 1 ? '' : 's'}
                {campaign.completedAt ? ` · completed ${relativeTime(campaign.completedAt)}` : ''}
              </p>
              <p className="mt-2 line-clamp-1 max-w-2xl text-sm text-slate-400">{campaign.body}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isRunning ? (
              <>
                <button className="btn-ghost" disabled={busy} onClick={pause}>
                  <Pause className="h-4 w-4" /> Pause
                </button>
                <button className="btn-danger" disabled={busy} onClick={stop}>
                  <Square className="h-4 w-4" /> Stop
                </button>
              </>
            ) : isPaused ? (
              <>
                <button className="btn-primary" disabled={busy} onClick={resume}>
                  <Play className="h-4 w-4" /> Resume
                </button>
                <button className="btn-danger" disabled={busy} onClick={stop}>
                  <Square className="h-4 w-4" /> Stop
                </button>
              </>
            ) : (
              <button className="btn-primary" disabled={!canSend || busy || engine.running} onClick={start}>
                <Play className="h-4 w-4" /> {actionable ? 'Continue sending' : 'Start campaign'}
              </button>
            )}
            <button className="btn-ghost" onClick={exportReport}>
              <Download className="h-4 w-4" /> Export
            </button>
            <button className="btn-ghost px-2.5" onClick={() => setConfirmDelete(true)} title="Delete campaign">
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Metric icon={Send} label="Sent" value={stats.sent} tone="brand" />
        <Metric icon={MessageCircle} label="Replied" value={stats.replied} tone="mint" />
        <Metric icon={CheckCircle2} label="Reply rate" value={formatPercent(stats.replyRate)} tone="amber" />
        <Metric
          icon={CirclePause}
          label={stats.failed ? 'Pending / failed' : 'Pending'}
          value={stats.failed ? `${stats.pending} / ${stats.failed}` : stats.pending}
          tone={stats.failed ? 'rose' : 'slate'}
        />
      </div>

      {/* Progress + live console */}
      <div className={cn('grid gap-4', isThisCampaignActive ? 'lg:grid-cols-2' : 'grid-cols-1')}>
        <div className="card p-6">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">Delivery progress</h3>
            <span className="text-xs font-medium text-slate-400">{Math.round(progressValue * 100)}%</span>
          </div>
          <ProgressBar value={progressValue} height="h-2.5" />
          <div className="mt-2 text-xs text-slate-500">{progressLabel}</div>

          <div className="mt-5 space-y-2.5">
            <Bar label="Sent" value={stats.sent} total={stats.total} color="brand" />
            <Bar label="Replied" value={stats.replied} total={stats.total} color="success" />
            <Bar label="Failed" value={stats.failed} total={stats.total} color="danger" />
            <Bar label="Pending" value={stats.pending} total={stats.total} color="muted" />
          </div>

          {state.settings?.simulation && stats.sent > 0 && (
            <button className="btn-ghost btn-sm mt-5 w-full" onClick={simulate}>
              <Sparkles className="h-3.5 w-3.5" /> Simulate incoming replies
            </button>
          )}
        </div>

        {isThisCampaignActive && (
          <div className="card p-4">
            <LiveConsole logs={engine.logs} height={252} emptyText="Connecting…" />
          </div>
        )}
      </div>

      {/* Recipients */}
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-4">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-slate-500" />
            <h3 className="text-sm font-semibold text-white">Recipients</h3>
            <span className="rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-semibold text-slate-400">
              {campaign.recipients.length}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Segmented
              size="sm"
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'all', label: `All` },
                { value: 'pending', label: `Pending` },
                { value: 'sent', label: `Sent` },
                { value: 'replied', label: `Replied` },
                { value: 'failed', label: `Failed` },
              ]}
            />
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search"
                className="input h-8 w-[150px] py-0 pl-8 text-xs"
              />
            </div>
          </div>
        </div>

        {recipients.length === 0 ? (
          <EmptyState icon={Users} title="No recipients" description="No recipients match this filter." />
        ) : (
          <div className="max-h-[520px] overflow-y-auto">
            <table className="w-full min-w-[720px]">
              <thead className="sticky top-0 z-10 bg-ink-850/95 backdrop-blur">
                <tr className="border-b border-white/[0.06]">
                  <th className="table-head px-5 py-2.5">Recipient</th>
                  <th className="table-head px-3 py-2.5">Phone</th>
                  <th className="table-head px-3 py-2.5">Status</th>
                  <th className="table-head px-3 py-2.5">Sent</th>
                  <th className="table-head px-3 py-2.5 text-right">Reply</th>
                </tr>
              </thead>
              <tbody>
                {recipients.map((r) => {
                  const isOpen = expanded === r.id;
                  const replied = r.status === 'replied';
                  return (
                    <React.Fragment key={r.id}>
                      <tr
                        onClick={() => setExpanded(isOpen ? null : r.id)}
                        className="row-hover cursor-pointer border-b border-white/[0.03] last:border-0"
                      >
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-3">
                            <Avatar name={r.name} size="sm" />
                            <div className="min-w-0">
                              <div className="truncate text-sm font-medium text-slate-200">{r.name}</div>
                              <div className="truncate text-xs text-slate-500">{r.company || r.email || '—'}</div>
                            </div>
                            <ChevronDown
                              className={cn('ml-1 h-3.5 w-3.5 text-slate-600 transition-transform', isOpen && 'rotate-180')}
                            />
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 font-mono text-xs text-slate-400">
                          {formatPhone(r.phone)}
                        </td>
                        <td className="px-3 py-3">
                          <StatusBadge status={r.status} />
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-xs text-slate-500">
                          {r.sentAt ? relativeTime(r.sentAt) : '—'}
                        </td>
                        <td className="px-3 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                          <button
                            onClick={() => toggleReplied(r)}
                            className={cn(
                              'inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-semibold transition',
                              replied
                                ? 'bg-emerald-500/12 text-emerald-300 hover:bg-emerald-500/20'
                                : 'bg-white/[0.04] text-slate-400 hover:bg-white/[0.08] hover:text-white'
                            )}
                            title={replied ? 'Mark as not replied' : 'Mark as replied'}
                          >
                            {replied ? <CheckCircle2 className="h-3.5 w-3.5" /> : <CircleCheck className="h-3.5 w-3.5" />}
                            {replied ? 'Replied' : 'Mark replied'}
                          </button>
                        </td>
                      </tr>
                      {isOpen && (
                        <tr className="border-b border-white/[0.03] bg-white/[0.015]">
                          <td colSpan={5} className="px-5 py-3">
                            <div className="flex items-start gap-3">
                              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-500/12 text-brand-300">
                                <MessageCircle className="h-3.5 w-3.5" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                                  {r.message ? 'Message sent' : 'Message preview'}
                                </div>
                                <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-300">
                                  {r.message ||
                                    appendSignature(
                                      renderMessage(campaign.body, r, state.settings || {}),
                                      campaign.signature != null ? campaign.signature : state.settings?.signature
                                    )}
                                </p>
                                {r.error && (
                                  <p className="mt-1.5 text-xs text-rose-400">Error: {r.error}</p>
                                )}
                                {r.repliedAt && (
                                  <p className="mt-1.5 text-xs text-emerald-400">
                                    Replied {relativeTime(r.repliedAt)}
                                  </p>
                                )}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={remove}
        danger
        title="Delete campaign?"
        description={`Delete "${campaign.name}" and its delivery history? This can't be undone.`}
        confirmLabel="Delete campaign"
      />
    </div>
  );
}

function Metric({ icon: Icon, label, value, tone = 'brand' }) {
  const tones = {
    brand: 'from-brand-500/20 text-brand-300',
    mint: 'from-emerald-500/20 text-emerald-300',
    amber: 'from-amber-500/20 text-amber-300',
    rose: 'from-rose-500/20 text-rose-300',
    slate: 'from-slate-500/20 text-slate-300',
  };
  return (
    <div className="card animate-fade-up p-4">
      <div className="flex items-center gap-2">
        <div className={cn('flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br to-transparent', tones[tone])}>
          <Icon className="h-4 w-4" />
        </div>
        <span className="text-xs font-medium text-slate-400">{label}</span>
      </div>
      <div className="mt-2.5 text-2xl font-bold text-white">{value}</div>
    </div>
  );
}

function Bar({ label, value, total, color }) {
  const pct = total ? value / total : 0;
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-[11px]">
        <span className="text-slate-500">{label}</span>
        <span className="font-semibold text-slate-300">{value}</span>
      </div>
      <ProgressBar value={pct} height="h-1.5" color={color} />
    </div>
  );
}
