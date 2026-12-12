import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Clock3,
  MessageCircle,
  MessageSquare,
  Percent,
  Send,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import { useApp } from '../lib/app';
import { activitySeries, campaignStats, formatDuration } from '../lib/stats';
import { formatNumber, formatPercent, formatDate, cn } from '../lib/utils';
import { ActivityChart, CampaignBars, ReplyDonut } from '../components/charts';
import { Badge, EmptyState, ProgressBar, Segmented, StatCard, StatusBadge } from '../components/ui';

const RANGES = [
  { value: 7, label: '7 days' },
  { value: 30, label: '30 days' },
  { value: 90, label: '90 days' },
  { value: 'all', label: 'All time' },
];

export default function Analytics() {
  const { state, navigate } = useApp();
  const campaigns = state.campaigns || [];
  const [range, setRange] = useState(30);

  const data = useMemo(() => {
    const cutoff = range === 'all' ? 0 : Date.now() - range * 24 * 60 * 60 * 1000;
    const recipients = [];
    for (const c of campaigns) {
      for (const r of c.recipients || []) {
        if (!r.sentAt) continue;
        if (range !== 'all' && new Date(r.sentAt).getTime() < cutoff) continue;
        recipients.push(r);
      }
    }
    const sent = recipients.length;
    const replied = recipients.filter((r) => r.status === 'replied').length;
    const failed = recipients.filter((r) => r.status === 'failed').length;
    const replyTimes = recipients
      .filter((r) => r.status === 'replied' && r.repliedAt && r.sentAt)
      .map((r) => new Date(r.repliedAt).getTime() - new Date(r.sentAt).getTime())
      .filter((x) => x > 0);
    const avgReply = replyTimes.length ? replyTimes.reduce((a, b) => a + b, 0) / replyTimes.length : null;

    return {
      sent,
      replied,
      failed,
      replyRate: sent ? replied / sent : 0,
      avgReply,
      awaiting: Math.max(0, sent - replied),
    };
  }, [campaigns, range]);

  const chartDays = range === 'all' ? 30 : range;
  const series = useMemo(() => activitySeries(campaigns, chartDays), [campaigns, chartDays]);

  const donut = useMemo(
    () =>
      [
        { name: 'Replied', value: data.replied, color: '#34d399' },
        { name: 'Awaiting reply', value: data.awaiting, color: '#7c5cff' },
        { name: 'Failed', value: data.failed, color: '#f87171' },
      ].filter((d) => d.value > 0),
    [data]
  );

  const barData = useMemo(() => {
    const colors = ['#7c5cff', '#8b80ff', '#a5a8ff', '#34d399', '#22d3ee', '#f59e0b'];
    return campaigns
      .map((c) => {
        const s = campaignStats(c);
        return { name: c.name.length > 16 ? `${c.name.slice(0, 15)}…` : c.name, rate: Math.round(s.replyRate * 100), sent: s.sent, raw: c };
      })
      .filter((c) => c.sent > 0)
      .sort((a, b) => b.rate - a.rate)
      .slice(0, 6)
      .map((d, i) => ({ ...d, color: colors[i % colors.length] }));
  }, [campaigns]);

  const tableRows = useMemo(
    () =>
      campaigns
        .map((c) => ({ campaign: c, stats: campaignStats(c) }))
        .sort((a, b) => b.stats.sent - a.stats.sent),
    [campaigns]
  );

  const bestCampaign = useMemo(() => {
    let best = null;
    for (const c of campaigns) {
      const s = campaignStats(c);
      if (s.sent < 1) continue;
      if (!best || s.replyRate > best.stats.replyRate) best = { campaign: c, stats: s };
    }
    return best;
  }, [campaigns]);

  if (campaigns.length === 0) {
    return (
      <div className="card">
        <EmptyState
          icon={BarChart3}
          title="No data yet"
          description="Analytics will light up once you send your first campaign."
          action={
            <button className="btn-primary" onClick={() => navigate('composer')}>
              Create a campaign
            </button>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 animate-fade-up">
        <div className="flex items-center gap-2 text-sm text-slate-400">
          <TrendingUp className="h-4 w-4 text-brand-300" />
          Performance for the selected period
        </div>
        <Segmented value={range} onChange={setRange} options={RANGES} />
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Messages sent" value={formatNumber(data.sent)} icon={Send} accent="brand" sub={`${formatNumber(data.awaiting)} awaiting reply`} />
        <StatCard label="Replies" value={formatNumber(data.replied)} icon={MessageCircle} accent="success" sub={`${data.sent ? formatPercent(data.replied / data.sent) : '0%'} response`} />
        <StatCard label="Reply rate" value={formatPercent(data.replyRate)} icon={Percent} accent="info" sub="replies ÷ sent" />
        <StatCard label="Avg. reply time" value={data.avgReply ? formatDuration(data.avgReply) : '—'} icon={Clock3} accent="warning" sub="from send to reply" />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="card p-6 xl:col-span-2">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-white">Sends & replies</h2>
            <p className="mt-0.5 text-sm text-slate-500">Daily volume over the last {chartDays} days</p>
          </div>
          <ActivityChart data={series} height={280} />
        </div>

        <div className="card p-6">
          <h2 className="text-base font-semibold text-white">Outcome mix</h2>
          <p className="mt-0.5 text-sm text-slate-500">Based on messages in range</p>
          <ReplyDonut data={donut} total={formatNumber(data.sent)} centerLabel="sent" height={200} />
          <div className="mt-2 space-y-2">
            {donut.length === 0 && <p className="py-3 text-center text-xs text-slate-600">No messages in this period</p>}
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

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="card p-6 xl:col-span-2">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-white">Reply rate by campaign</h2>
            <p className="mt-0.5 text-sm text-slate-500">Top performing campaigns</p>
          </div>
          {barData.length ? (
            <CampaignBars data={barData} height={250} />
          ) : (
            <div className="flex h-[250px] items-center justify-center text-sm text-slate-600">No sent campaigns yet</div>
          )}
        </div>

        <div className="space-y-4">
          <div className="card p-5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <Trophy className="h-3.5 w-3.5 text-amber-300" /> Best performer
            </div>
            {bestCampaign ? (
              <button onClick={() => navigate('campaign', { id: bestCampaign.campaign.id })} className="mt-3 block w-full text-left">
                <div className="text-sm font-semibold text-white">{bestCampaign.campaign.name}</div>
                <div className="mt-1 flex items-center gap-3 text-xs text-slate-500">
                  <span className="font-semibold text-mint-400">{formatPercent(bestCampaign.stats.replyRate)}</span>
                  <span>{bestCampaign.stats.replied} replies</span>
                  <span className="ml-auto text-brand-300">View →</span>
                </div>
                <ProgressBar className="mt-3" value={bestCampaign.stats.replyRate} color="success" height="h-1.5" />
              </button>
            ) : (
              <p className="mt-3 text-sm text-slate-500">No replies recorded yet.</p>
            )}
          </div>

          <div className="card p-5">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Quick stats</div>
            <div className="mt-3 space-y-3 text-sm">
              <Row label="Campaigns" value={campaigns.length} />
              <Row label="Completed" value={campaigns.filter((c) => c.status === 'completed').length} />
              <Row label="Active" value={campaigns.filter((c) => c.status === 'running').length} />
              <Row label="Failed sends" value={data.failed} tone={data.failed ? 'rose' : undefined} />
            </div>
          </div>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="border-b border-white/[0.06] px-6 py-4">
          <h2 className="text-base font-semibold text-white">All campaigns</h2>
          <p className="mt-0.5 text-sm text-slate-500">Lifetime performance per campaign</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px]">
            <thead>
              <tr className="border-b border-white/[0.06]">
                <th className="table-head px-6 py-3">Campaign</th>
                <th className="table-head px-3 py-3">Status</th>
                <th className="table-head px-3 py-3">Recipients</th>
                <th className="table-head px-3 py-3">Sent</th>
                <th className="table-head px-3 py-3">Replied</th>
                <th className="table-head px-3 py-3">Reply rate</th>
                <th className="table-head px-3 py-3">Created</th>
                <th className="w-8 px-3 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {tableRows.map(({ campaign, stats }) => (
                <tr
                  key={campaign.id}
                  onClick={() => navigate('campaign', { id: campaign.id })}
                  className="row-hover cursor-pointer border-b border-white/[0.03] last:border-0"
                >
                  <td className="px-6 py-3">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-500/10 text-brand-300">
                        <MessageSquare className="h-4 w-4" />
                      </div>
                      <span className="max-w-[220px] truncate text-sm font-medium text-slate-200">{campaign.name}</span>
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <StatusBadge status={campaign.status} />
                  </td>
                  <td className="px-3 py-3 text-sm text-slate-400">{stats.total}</td>
                  <td className="px-3 py-3 text-sm text-slate-400">{stats.sent}</td>
                  <td className="px-3 py-3 text-sm text-slate-400">{stats.replied}</td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-2">
                      <span className={cn('text-sm font-semibold', stats.replyRate > 0 ? 'text-mint-400' : 'text-slate-500')}>
                        {formatPercent(stats.replyRate)}
                      </span>
                      <div className="w-14">
                        <ProgressBar value={stats.replyRate} height="h-1" color="success" />
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3 text-xs text-slate-500">{formatDate(campaign.createdAt, { year: true })}</td>
                  <td className="px-3 py-3">
                    <ArrowRight className="h-3.5 w-3.5 text-slate-600" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value, tone }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-slate-500">{label}</span>
      <span className={cn('font-semibold', tone === 'rose' ? 'text-rose-300' : 'text-slate-200')}>{value}</span>
    </div>
  );
}
