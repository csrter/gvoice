import React, { useMemo, useState } from 'react';
import {
  Activity as ActivityIcon,
  ArrowRight,
  CalendarDays,
  MessageCircle,
  MessageSquare,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { useApp } from '../lib/app';
import { ConfirmDialog } from '../components/modals';
import { EmptyState, SectionHeader, Segmented } from '../components/ui';
import { cn, formatTime, relativeTime } from '../lib/utils';

const TYPE_META = {
  import: { icon: Users, color: 'text-sky-300', bg: 'bg-sky-500/12', label: 'Import' },
  campaign: { icon: MessageSquare, color: 'text-brand-300', bg: 'bg-brand-500/12', label: 'Campaign' },
  reply: { icon: MessageCircle, color: 'text-emerald-300', bg: 'bg-emerald-500/12', label: 'Reply' },
  delete: { icon: Trash2, color: 'text-rose-300', bg: 'bg-rose-500/12', label: 'Cleanup' },
};

function dayLabel(iso) {
  const d = new Date(iso);
  const today = new Date();
  const yest = new Date();
  yest.setDate(today.getDate() - 1);
  const same = (a, b) => a.toDateString() === b.toDateString();
  if (same(d, today)) return 'Today';
  if (same(d, yest)) return 'Yesterday';
  return d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: d.getFullYear() !== today.getFullYear() ? 'numeric' : undefined });
}

export default function ActivityPage() {
  const { state, actions, notify, navigate } = useApp();
  const [filter, setFilter] = useState('all');
  const [confirmClear, setConfirmClear] = useState(false);
  const activity = state.activity || [];

  const filtered = useMemo(() => {
    const list = filter === 'all' ? activity : activity.filter((a) => a.type === filter);
    return [...list].sort((a, b) => new Date(b.ts) - new Date(a.ts));
  }, [activity, filter]);

  const groups = useMemo(() => {
    const map = new Map();
    for (const item of filtered) {
      const key = dayLabel(item.ts);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(item);
    }
    return [...map.entries()];
  }, [filtered]);

  const clear = async () => {
    await actions.clearData('activity');
    setConfirmClear(false);
    notify('Activity cleared', 'success');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 animate-fade-up">
        <div className="flex items-center gap-2 text-sm text-slate-400">
          <CalendarDays className="h-4 w-4 text-brand-300" />
          {activity.length} event{activity.length === 1 ? '' : 's'} recorded
        </div>
        <div className="flex items-center gap-2">
          <Segmented
            size="sm"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: 'All' },
              { value: 'import', label: 'Imports' },
              { value: 'campaign', label: 'Campaigns' },
              { value: 'reply', label: 'Replies' },
            ]}
          />
          {activity.length > 0 && (
            <button className="btn-ghost btn-sm" onClick={() => setConfirmClear(true)}>
              <Trash2 className="h-3.5 w-3.5" /> Clear
            </button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={ActivityIcon}
            title="No activity yet"
            description="Imports, campaigns, replies and cleanups will appear here as you work."
            action={
              <button className="btn-primary" onClick={() => navigate('composer')}>
                Start a campaign
              </button>
            }
          />
        </div>
      ) : (
        <div className="space-y-6">
          {groups.map(([label, items], gi) => (
            <div key={label} className="animate-fade-up" style={{ animationDelay: `${Math.min(gi * 50, 200)}ms` }}>
              <div className="mb-2.5 flex items-center gap-2 px-1">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</span>
                <span className="h-px flex-1 bg-white/[0.06]" />
                <span className="text-[11px] text-slate-600">{items.length}</span>
              </div>
              <div className="card overflow-hidden">
                {items.map((item, i) => {
                  const meta = TYPE_META[item.type] || TYPE_META.campaign;
                  const Icon = meta.icon;
                  return (
                    <div
                      key={item.id}
                      className={cn(
                        'flex items-center gap-3.5 px-5 py-3.5 transition-colors hover:bg-white/[0.02]',
                        i !== items.length - 1 && 'border-b border-white/[0.04]'
                      )}
                    >
                      <div className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', meta.bg, meta.color)}>
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm text-slate-200">{item.message}</p>
                        <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-500">
                          <span className="font-medium text-slate-600">{meta.label}</span>
                          <span className="h-1 w-1 rounded-full bg-slate-700" />
                          <span>{formatTime(item.ts)}</span>
                          <span className="h-1 w-1 rounded-full bg-slate-700" />
                          <span>{relativeTime(item.ts)}</span>
                        </div>
                      </div>
                      {item.meta?.campaignId && (
                        <button
                          onClick={() => navigate('campaign', { id: item.meta.campaignId })}
                          className="flex shrink-0 items-center gap-1 text-xs font-semibold text-brand-300 transition hover:text-brand-200"
                        >
                          Open <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        onConfirm={clear}
        danger
        title="Clear activity?"
        description="This removes your activity history. Leads, campaigns and settings are kept."
        confirmLabel="Clear activity"
      />
    </div>
  );
}
