import { addDays, dayKey, shortDay, startOfDay } from './utils';

export function campaignStats(campaign) {
  const recipients = campaign?.recipients || [];
  const total = recipients.length;
  const sent = recipients.filter((r) => r.sentAt || r.status === 'sent' || r.status === 'replied').length;
  const replied = recipients.filter((r) => r.status === 'replied').length;
  const failed = recipients.filter((r) => r.status === 'failed').length;
  const pending = recipients.filter((r) => r.status === 'pending').length;
  const replyRate = sent ? replied / sent : 0;
  const progress = total ? sent / total : 0;

  const replyTimes = recipients
    .filter((r) => r.status === 'replied' && r.repliedAt && r.sentAt)
    .map((r) => new Date(r.repliedAt).getTime() - new Date(r.sentAt).getTime())
    .filter((x) => x > 0);
  const avgReplyMs = replyTimes.length
    ? replyTimes.reduce((a, b) => a + b, 0) / replyTimes.length
    : null;

  return { total, sent, replied, failed, pending, replyRate, progress, avgReplyMs };
}

export function globalStats(state) {
  const campaigns = state?.campaigns || [];
  let sent = 0;
  let replied = 0;
  let failed = 0;
  let pending = 0;
  let recipients = 0;

  for (const c of campaigns) {
    const s = campaignStats(c);
    sent += s.sent;
    replied += s.replied;
    failed += s.failed;
    pending += s.pending;
    recipients += s.total;
  }

  const active = campaigns.filter((c) => c.status === 'running').length;
  const drafts = campaigns.filter((c) => c.status === 'draft').length;
  const completed = campaigns.filter((c) => c.status === 'completed').length;
  const leads = state?.leads || [];

  return {
    leads: leads.length,
    unsubscribed: leads.filter((l) => l.unsubscribed).length,
    campaigns: campaigns.length,
    active,
    drafts,
    completed,
    recipients,
    sent,
    replied,
    failed,
    pending,
    replyRate: sent ? replied / sent : 0,
    deliveryRate: recipients ? sent / recipients : 0,
  };
}

export function activitySeries(campaigns, days = 14) {
  const today = startOfDay(new Date());
  const buckets = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = addDays(today, -i);
    buckets.push({
      date: dayKey(d.toISOString()),
      label: shortDay(d.toISOString()),
      sent: 0,
      replied: 0,
    });
  }
  const map = new Map(buckets.map((b) => [b.date, b]));
  for (const c of campaigns) {
    for (const r of c.recipients || []) {
      if (r.sentAt) {
        const k = dayKey(r.sentAt);
        if (map.has(k)) map.get(k).sent += 1;
      }
      if (r.status === 'replied' && r.repliedAt) {
        const k = dayKey(r.repliedAt);
        if (map.has(k)) map.get(k).replied += 1;
      }
    }
  }
  return buckets;
}

export function trendFor(campaigns, days = 7) {
  const now = Date.now();
  const windowMs = days * 24 * 60 * 60 * 1000;
  let current = 0;
  let previous = 0;
  for (const c of campaigns) {
    for (const r of c.recipients || []) {
      if (!r.sentAt) continue;
      const t = new Date(r.sentAt).getTime();
      if (now - t <= windowMs) current += 1;
      else if (now - t <= windowMs * 2) previous += 1;
    }
  }
  let pct = 0;
  if (previous === 0) pct = current > 0 ? 100 : 0;
  else pct = ((current - previous) / previous) * 100;
  return { current, previous, pct };
}

export function statusDistribution(state) {
  const g = globalStats(state);
  return [
    { name: 'Replied', value: g.replied, color: '#34d399' },
    { name: 'Awaiting reply', value: Math.max(0, g.sent - g.replied), color: '#7c5cff' },
    { name: 'Pending', value: g.pending, color: '#f59e0b' },
    { name: 'Failed', value: g.failed, color: '#f87171' },
  ].filter((d) => d.value > 0);
}

export function campaignPerformance(campaigns) {
  return campaigns
    .map((c) => ({ campaign: c, stats: campaignStats(c) }))
    .sort((a, b) => b.stats.sent - a.stats.sent);
}

export function formatDuration(ms) {
  if (!ms || ms < 0) return '—';
  const mins = Math.round(ms / 60000);
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  const rem = mins % 60;
  if (hours < 24) return `${hours}h ${rem}m`;
  const days = Math.floor(hours / 24);
  return `${days}d ${hours % 24}h`;
}
