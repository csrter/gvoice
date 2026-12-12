import React from 'react';
import {
  Activity,
  BarChart3,
  LayoutDashboard,
  MessageSquare,
  PenSquare,
  Settings,
  Users,
  Zap,
} from 'lucide-react';
import { cn } from '../lib/utils';
import { useApp } from '../lib/app';
import { Badge } from './ui';

const NAV = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'leads', label: 'Leads', icon: Users },
  { id: 'campaigns', label: 'Campaigns', icon: MessageSquare },
  { id: 'composer', label: 'Composer', icon: PenSquare },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'activity', label: 'Activity', icon: Activity },
];

export default function Sidebar() {
  const { route, navigate, state, engine } = useApp();
  const settings = state?.settings || {};
  const running = state?.campaigns?.filter((c) => c.status === 'running').length || 0;
  const active = route.name === 'campaign' ? 'campaigns' : route.name;

  return (
    <aside className="relative flex h-full w-[248px] shrink-0 flex-col border-r border-white/[0.06] bg-ink-900/80">
      {/* Brand */}
      <div className="flex items-center gap-3 px-5 pb-6 pt-6">
        <div className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-brand-400 via-brand-500 to-brand-700 shadow-glow">
          <MessageSquare className="h-5 w-5 text-white" strokeWidth={2.4} />
          <span className="absolute -right-1 -top-1 flex h-3 w-3 items-center justify-center rounded-full bg-ink-900">
            <span className="h-2 w-2 rounded-full bg-mint-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]" />
          </span>
        </div>
        <div className="leading-tight">
          <div className="text-[15px] font-bold tracking-tight text-white">
            AutoGVoice
          </div>
          <div className="text-[10px] font-semibold uppercase tracking-[0.28em] text-brand-300/80">Studio</div>
        </div>
      </div>

      <nav className="flex-1 space-y-1 px-3">
        <div className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-600">Workspace</div>
        {NAV.map((item) => {
          const Icon = item.icon;
          const isActive = active === item.id;
          return (
            <button
              key={item.id}
              onClick={() => navigate(item.id)}
              className={cn('nav-item group w-full', isActive && 'nav-item-active')}
            >
              {isActive && (
                <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-gradient-to-b from-brand-300 to-brand-500" />
              )}
              <Icon
                className={cn('h-[18px] w-[18px] transition-colors', isActive ? 'text-brand-300' : 'text-slate-500 group-hover:text-slate-300')}
              />
              <span className="flex-1 text-left">{item.label}</span>
              {item.id === 'leads' && state?.leads?.length > 0 && (
                <span className="rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-semibold text-slate-400">
                  {state.leads.length}
                </span>
              )}
              {item.id === 'campaigns' && running > 0 && (
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-pulse-ring rounded-full bg-brand-400" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-brand-400" />
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="space-y-1 px-3 pb-3">
        <button
          onClick={() => navigate('settings')}
          className={cn('nav-item group w-full', active === 'settings' && 'nav-item-active')}
        >
          {active === 'settings' && (
            <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-gradient-to-b from-brand-300 to-brand-500" />
          )}
          <Settings className="h-[18px] w-[18px] text-slate-500 group-hover:text-slate-300" />
          <span className="flex-1 text-left">Settings</span>
        </button>
      </div>

      {/* Account / status card */}
      <div className="px-3 pb-4">
        <div className="rounded-xl border border-white/[0.07] bg-gradient-to-br from-white/[0.04] to-transparent p-3">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-brand-500/30 to-brand-700/20 text-brand-200">
              <Zap className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-semibold text-slate-200">
                {settings.senderName || 'Your account'}
              </div>
              <div className="truncate text-[10px] text-slate-500">
                {settings.googleEmail || 'Not connected'}
              </div>
            </div>
          </div>
          <div className="mt-2.5 flex items-center justify-between">
            {settings.simulation ? (
              <Badge variant="warning" dot>
                Simulation
              </Badge>
            ) : (
              <Badge variant="success" dot>
                Live
              </Badge>
            )}
            {engine.running && (
              <span className="text-[10px] font-semibold text-brand-300">
                {engine.progress ? `${engine.progress.sent}/${engine.progress.total}` : 'Sending'}
              </span>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}
