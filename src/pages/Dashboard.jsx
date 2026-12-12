import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  FileUp,
  MessageCircle,
  MessageSquare,
  Percent,
  Plus,
  Rocket,
  Send,
  Sparkles,
  Users,
} from 'lucide-react';
import { useApp } from '../lib/app';
import { activitySeries, campaignStats, globalStats, statusDistribution, trendFor } from '../lib/stats';
import { formatPercent, formatNumber, relativeTime } from '../lib/utils';
import { ActivityChart, ReplyDonut } from '../components/charts';
import { Avatar, Badge, EmptyState, ProgressBar, SectionHeader, Segmented, StatCard, StatusBadge } from '../components/ui';
import LiveConsole from '../components/LiveConsole';

const TYPE_ICON = {
  import: Users,
  campaign: MessageSquare,
  reply: MessageCircle,
  delete: Users,
};

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

export default function Dashboard() {
  const { state, navigate, engine } = useApp();
  const [range, setRange] = useState(14);
  const campaigns = state.campaigns || [];
  const settings = state.settings || {};

  const g = useMemo(() => globalStats(state), [state]);
  const series = useMemo(() => activitySeries(campaigns, range), [campaigns, range]);
  const donut = useMemo(() => statusDistribution(state), [state]);
  const trend = useMemo(() => trendFor(campaigns, 7), [campaigns]);

  const recentCampaigns = useMemo(
    () =>
      [...campaigns]
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .slice(0, 4)
        .map((c) => ({ campaign: c, stats: campaignStats(c) })),
    [campaigns]
  );

  const activity = [...(state.activity || [])].sort((a, b) => new Date(b.ts) - new Date(a.ts)).slice(0, 7);
  const dateLabel = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  return (
    <div className="space-y-6">
      {/* Greeting */}
      <div className="flex flex-wrap items-end justify-between gap-4 animate-fade-up">
        <div>
          <p className="text-sm text-slate-500">{dateLabel}</p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-white">
            {greeting()}
            {settings.senderName ? `, ${settings.senderName}` : ''} <span className="inline-block">👋</span>
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            {g.sent > 0 ? (
              <>
                You've sent <span className="font-semibold text-slate-200">{formatNumber(g.sent)}</span> messages with a{' '}
                <span className="font-semibold text-mint-400">{formatPercent(g.replyRate)}</span> reply rate.
              </>
            ) : (
              'Let’s get your first campaign off the ground.'
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button className="btn-ghost" onClick={() => navigate('leads', { openImport: true })}>
            <FileUp className="h-4 w-4" />
            Import leads
          </button>
          <button className="btn-primary" onClick={() => navigate('composer')}>
            <Plus className="h-4 w-4" />
            New campaign
          </button>
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard
          label="Total leads"
          value={formatNumber(g.leads)}
          icon={Users}
          accent="brand"
          sub={`${g.unsubscribed} unsubscribed`}
          onClick={() => navigate('leads')}
          delay={0}
        />
        <StatCard
          label="Messages sent"
          value={formatNumber(g.sent)}
          icon={Send}
          accent="info"
          sub={`${formatNumber(g.pending)} pending`}
          trend={g.sent > 0 ? trend.pct : null}
          onClick={() => navigate('analytics')}
          delay={60}
        />
        <StatCard
          label="Replies"
          value={formatNumber(g.replied)}
          icon={MessageCircle}
          accent="success"
          sub={`across ${g.campaigns} campaign${g.campaigns === 1 ? '' : 's'}`}
          onClick={() => navigate('analytics')}
          delay={120}
        />
        <StatCard
          label="Reply rate"
          value={formatPercent(g.replyRate)}
          icon={Percent}
          accent="warning"
          sub={g.sent ? `${g.replied} of ${g.sent} replied` : 'No messages yet'}
          onClick={() => navigate('analytics')}
          delay={180}
        />
      </div>

      {/* Chart + donut */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="card animate-fade-up p-6 xl:col-span-2" style={{ animationDelay: '120ms' }}>
          <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-white">Message activity</h2>
              <p className="mt-0.5 text-sm text-slate-500">Sends and replies over the last {range} days</p>
            </div>
            <Segmented
              size="sm"
              value={range}
              onChange={setRange}
              options={[
                { value: 7, label: '7d' },
                { value: 14, label: '14d' },
                { value: 30, label: '30d' },
              ]}
            />
          </div>
          <ActivityChart data={series} height={272} />
          <div className="mt-3 flex items-center gap-5 text-xs text-slate-500">
            <span className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-brand-400" /> Sent
            </span>
            <span className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-mint-400" /> Replied
            </span>
          </div>
        </div>

        <div className="card animate-fade-up p-6" style={{ animationDelay: '180ms' }}>
          <h2 className="text-base font-semibold text-white">Delivery breakdown</h2>
          <p className="mt-0.5 text-sm text-slate-500">Status of every recipient</p>
          <ReplyDonut data={donut} total={formatNumber(g.recipients)} centerLabel="recipients" height={196} />
          <div className="mt-1 space-y-2">
            {donut.length === 0 && (
              <p className="py-2 text-center text-xs text-slate-600">No messages sent yet</p>
            )}
            {donut.map((d) => (
              <div key={d.name} className="flex items-center gap-2.5 text-sm">
                <span className="h-2 w-2 rounded-full" style={{ background: d.color }} />
                <span className="text-slate-400">{d.name}</span>
                <span className="ml-auto font-semibold text-slate-200">{formatNumber(d.value)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent campaigns + activity */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="card animate-fade-up xl:col-span-2" style={{ animationDelay: '220ms' }}>
          <div className="flex items-center justify-between border-b border-white/[0.06] px-6 py-4">
            <h2 className="text-base font-semibold text-white">Recent campaigns</h2>
            <button
              className="flex items-center gap-1 text-xs font-semibold text-brand-300 transition hover:text-brand-200"
              onClick={() => navigate('campaigns')}
            >
              View all <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          {recentCampaigns.length === 0 ? (
            <EmptyState
              icon={Rocket}
              title="No campaigns yet"
              description="Create your first campaign to start reaching your leads with personalized SMS."
              action={
                <button className="btn-primary" onClick={() => navigate('composer')}>
                  <Plus className="h-4 w-4" /> New campaign
                </button>
              }
            />
          ) : (
            <div className="divide-y divide-white/[0.04]">
              {recentCampaigns.map(({ campaign, stats }) => (
                <button
                  key={campaign.id}
                  onClick={() => navigate('campaign', { id: campaign.id })}
                  className="row-hover group flex w-full items-center gap-4 px-6 py-3.5 text-left"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500/20 to-transparent text-brand-300">
                    <MessageSquare className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-semibold text-slate-200">{campaign.name}</span>
                      <StatusBadge status={campaign.status} />
                    </div>
                    <div className="mt-1.5 flex items-center gap-3">
                      <ProgressBar value={stats.progress} height="h-1.5" />
                      <span className="shrink-0 text-[11px] font-medium text-slate-500">
                        {stats.sent}/{stats.total}
                      </span>
                    </div>
                  </div>
                  <div className="hidden shrink-0 text-right sm:block">
                    <div className="text-sm font-semibold text-mint-400">{formatPercent(stats.replyRate)}</div>
                    <div className="text-[11px] text-slate-500">{stats.replied} replies</div>
                  </div>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-600 transition group-hover:text-slate-300" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="card animate-fade-up p-6" style={{ animationDelay: '260ms' }}>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">{engine.running ? 'Live sending' : 'Recent activity'}</h2>
            {!engine.running && (
              <button
                onClick={() => navigate('activity')}
                className="text-xs font-semibold text-brand-300 transition hover:text-brand-200"
              >
                View all
              </button>
            )}
          </div>
          {engine.running ? (
            <LiveConsole logs={engine.logs} height={250} emptyText="Starting campaign…" />
          ) : activity.length === 0 ? (
            <div className="flex h-[250px] flex-col items-center justify-center text-center">
              <Sparkles className="mb-3 h-7 w-7 text-slate-600" />
              <p className="text-sm font-medium text-slate-400">Nothing here yet</p>
              <p className="mt-1 max-w-[200px] text-xs text-slate-600">
                Imports, campaigns and replies will show up here.
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              {activity.map((item) => {
                const Icon = TYPE_ICON[item.type] || Sparkles;
                return (
                  <div key={item.id} className="flex items-start gap-3 rounded-lg px-1 py-2">
                    <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/[0.04] text-slate-400">
                      <Icon className="h-3.5 w-3.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] leading-snug text-slate-300">{item.message}</p>
                      <p className="mt-0.5 text-[11px] text-slate-600">{relativeTime(item.ts)}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
