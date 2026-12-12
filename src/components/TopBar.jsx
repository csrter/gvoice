import React from 'react';
import { CircleDot, Plus, Radio } from 'lucide-react';
import { cn } from '../lib/utils';
import { useApp } from '../lib/app';
import { Spinner } from './ui';

const META = {
  dashboard: { title: 'Dashboard', subtitle: 'Your outreach at a glance.' },
  leads: { title: 'Leads', subtitle: 'Import, segment and manage your contacts.' },
  campaigns: { title: 'Campaigns', subtitle: 'Create, send and track SMS campaigns.' },
  composer: { title: 'New campaign', subtitle: 'Personalize a message and pick your audience.' },
  campaign: { title: 'Campaign', subtitle: 'Track delivery and replies in real time.' },
  analytics: { title: 'Analytics', subtitle: 'Measure reply rates and performance.' },
  activity: { title: 'Activity', subtitle: 'Everything happening in your workspace.' },
  settings: { title: 'Settings', subtitle: 'Connect Google Voice and tune your sending.' },
};

export default function TopBar() {
  const { route, navigate, engine, state } = useApp();
  const meta = META[route.name] || META.dashboard;
  const settings = state?.settings || {};

  let status = { label: 'Ready', variant: 'idle' };
  if (settings.simulation) status = { label: 'Simulation mode', variant: 'sim' };
  if (engine.login === 'waiting') status = { label: 'Sign-in needed', variant: 'wait' };
  if (engine.running) status = { label: 'Sending', variant: 'live' };

  return (
    <header className="relative z-20 flex h-[72px] shrink-0 items-center justify-between gap-4 border-b border-white/[0.06] bg-ink-950/60 px-8 backdrop-blur-xl">
      <div className="min-w-0">
        <h1 className="truncate text-[19px] font-bold tracking-tight text-white">{meta.title}</h1>
        <p className="truncate text-[13px] text-slate-500">{meta.subtitle}</p>
      </div>

      <div className="flex items-center gap-3">
        <div
          className={cn(
            'flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold',
            status.variant === 'live' && 'border-brand-400/25 bg-brand-500/10 text-brand-200',
            status.variant === 'wait' && 'border-amber-400/25 bg-amber-500/10 text-amber-300',
            status.variant === 'sim' && 'border-white/[0.08] bg-white/[0.04] text-slate-400',
            status.variant === 'idle' && 'border-emerald-400/25 bg-emerald-500/10 text-emerald-300'
          )}
        >
          {status.variant === 'live' ? (
            <>
              <Spinner className="h-3.5 w-3.5" />
              {engine.progress ? `${engine.progress.sent}/${engine.progress.total}` : 'Sending'}
            </>
          ) : status.variant === 'wait' ? (
            <>
              <CircleDot className="h-3.5 w-3.5" />
              Sign-in needed
            </>
          ) : (
            <>
              <Radio className="h-3.5 w-3.5" />
              {status.label}
            </>
          )}
        </div>

        <button onClick={() => navigate('composer')} className="btn-primary h-[38px] px-4">
          <Plus className="h-4 w-4" />
          New campaign
        </button>
      </div>
    </header>
  );
}
