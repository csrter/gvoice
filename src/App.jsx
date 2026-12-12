import React from 'react';
import { MessageSquare } from 'lucide-react';
import { AppProvider, useApp } from './lib/app';
import Sidebar from './components/Sidebar';
import TopBar from './components/TopBar';
import Toasts from './components/Toasts';
import Dashboard from './pages/Dashboard';
import Leads from './pages/Leads';
import Campaigns from './pages/Campaigns';
import CampaignDetail from './pages/CampaignDetail';
import Composer from './pages/Composer';
import Analytics from './pages/Analytics';
import ActivityPage from './pages/Activity';
import Settings from './pages/Settings';
import { Spinner } from './components/ui';

function Splash() {
  return (
    <div className="flex h-screen flex-col items-center justify-center gap-5 bg-ink-950">
      <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-400 via-brand-500 to-brand-700 shadow-glow">
        <MessageSquare className="h-7 w-7 text-white" strokeWidth={2.4} />
      </div>
      <div className="flex items-center gap-2 text-sm text-slate-500">
        <Spinner className="h-4 w-4" /> Loading AutoGVoice Studio…
      </div>
    </div>
  );
}

function Page() {
  const { route } = useApp();
  switch (route.name) {
    case 'leads':
      return <Leads />;
    case 'campaigns':
      return <Campaigns />;
    case 'campaign':
      return <CampaignDetail />;
    case 'composer':
      return <Composer />;
    case 'analytics':
      return <Analytics />;
    case 'activity':
      return <ActivityPage />;
    case 'settings':
      return <Settings />;
    case 'dashboard':
    default:
      return <Dashboard />;
  }
}

function Shell() {
  const { ready } = useApp();
  if (!ready) return <Splash />;

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-ink-950">
      <div className="pointer-events-none fixed inset-0 glow-hero opacity-60" />
      <Sidebar />
      <div className="relative flex min-w-0 flex-1 flex-col">
        <TopBar />
        <main className="relative flex-1 overflow-y-auto px-8 py-6">
          <div className="mx-auto max-w-[1400px]">
            <Page />
          </div>
        </main>
      </div>
      <Toasts />
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  );
}
