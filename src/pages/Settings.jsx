import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Database,
  Eye,
  EyeOff,
  FolderOpen,
  Info,
  KeyRound,
  Link2,
  Save,
  Send,
  ShieldAlert,
  SlidersHorizontal,
  Trash2,
  User,
  Zap,
} from 'lucide-react';
import { useApp } from '../lib/app';
import { ConfirmDialog } from '../components/modals';
import { Badge, Field, Toggle } from '../components/ui';
import { cn } from '../lib/utils';

export default function Settings() {
  const { state, actions, notify } = useApp();
  const settings = state.settings || {};
  const [form, setForm] = useState(() => ({ ...settings }));
  const [showPass, setShowPass] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [info, setInfo] = useState(null);

  useEffect(() => {
    actions.info().then(setInfo).catch(() => {});
  }, [actions]);

  const dirty = useMemo(() => {
    try {
      return JSON.stringify(form) !== JSON.stringify(settings);
    } catch (_) {
      return false;
    }
  }, [form, settings]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const save = async () => {
    const min = Number(form.delayMin) || 0;
    const max = Number(form.delayMax) || 0;
    if (max < min) {
      notify('Max delay must be greater than or equal to min delay.', 'error');
      return;
    }
    setSaving(true);
    try {
      await actions.saveSettings({
        ...form,
        delayMin: min,
        delayMax: max,
        dailyLimit: Number(form.dailyLimit) || 0,
      });
      notify('Settings saved', 'success');
    } finally {
      setSaving(false);
    }
  };

  const clear = async () => {
    const scope = confirm;
    const res = await actions.clearData(scope);
    setConfirm(null);
    notify('Data cleared', 'success');
    return res;
  };

  return (
    <div className="space-y-5 pb-16">
      <div className="flex flex-wrap items-center justify-between gap-3 animate-fade-up">
        <div className="flex items-center gap-2 text-sm text-slate-400">
          <SlidersHorizontal className="h-4 w-4 text-brand-300" />
          Tune your workspace
          {dirty && <Badge variant="warning">Unsaved changes</Badge>}
        </div>
        <button className="btn-primary" onClick={save} disabled={!dirty || saving}>
          <Save className="h-4 w-4" />
          {saving ? 'Saving…' : 'Save changes'}
        </button>
      </div>

      {/* Simulation banner */}
      <div
        className={cn(
          'flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4',
          form.simulation ? 'border-amber-400/20 bg-amber-500/[0.06]' : 'border-emerald-400/20 bg-emerald-500/[0.06]'
        )}
      >
        <div className="flex items-start gap-3">
          <div className={cn('flex h-9 w-9 items-center justify-center rounded-lg', form.simulation ? 'bg-amber-500/15 text-amber-300' : 'bg-emerald-500/15 text-emerald-300')}>
            {form.simulation ? <Zap className="h-4 w-4" /> : <Send className="h-4 w-4" />}
          </div>
          <div>
            <div className="text-sm font-semibold text-white">
              {form.simulation ? 'Simulation mode is on' : 'Live sending is enabled'}
            </div>
            <div className="text-xs text-slate-400">
              {form.simulation
                ? 'Campaigns run end-to-end without sending any real SMS.'
                : 'Campaigns will send real messages through your Google Voice account.'}
            </div>
          </div>
        </div>
        <Toggle checked={!!form.simulation} onChange={(v) => set('simulation', v)} />
      </div>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
        {/* Profile */}
        <Section icon={User} title="Profile & signature" description="How you appear in outgoing messages.">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Your name" hint="Used by the {{sender_name}} token.">
              <input className="input" value={form.senderName || ''} onChange={(e) => set('senderName', e.target.value)} placeholder="Alex Rivera" />
            </Field>
            <Field label="Company">
              <input className="input" value={form.company || ''} onChange={(e) => set('company', e.target.value)} placeholder="Acme Inc." />
            </Field>
          </div>
          <Field label="Default signature" hint="Appended to campaigns that don't include a {{signature}} token." className="mt-4">
            <textarea className="textarea" rows={3} value={form.signature || ''} onChange={(e) => set('signature', e.target.value)} placeholder="— Alex, Acme Inc." />
          </Field>
        </Section>

        {/* Google Voice */}
        <Section icon={Link2} title="Google Voice connection" description="Credentials used to drive Google Voice.">
          <div className="space-y-4">
            <Field label="Google account email">
              <input className="input" value={form.googleEmail || ''} onChange={(e) => set('googleEmail', e.target.value)} placeholder="you@gmail.com" />
            </Field>
            <Field label="Password" hint="Stored locally on this device only. Prefer completing sign-in manually in Chrome if you use 2FA.">
              <div className="relative">
                <input
                  type={showPass ? 'text' : 'password'}
                  className="input pr-10"
                  value={form.googlePassword || ''}
                  onChange={(e) => set('googlePassword', e.target.value)}
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                >
                  {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </Field>
            <Field label="ChromeDriver path (optional)" hint="Leave blank to auto-detect the matching driver. Advanced users only.">
              <input className="input font-mono text-xs" value={form.chromedriverPath || ''} onChange={(e) => set('chromedriverPath', e.target.value)} placeholder="C:\\path\\to\\chromedriver.exe" />
            </Field>
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5">
              <Toggle
                checked={!!form.useBundledDriver}
                onChange={(v) => set('useBundledDriver', v)}
                label="Use bundled ChromeDriver"
                description="Falls back to auto-detect when unchecked."
              />
            </div>
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5">
              <Toggle
                checked={form.headless !== false}
                onChange={(v) => set('headless', v)}
                label="Run Chrome headless"
                description="Sends in the background with no browser window. A visible window opens once if Google needs you to sign in."
              />
            </div>
            <div className="flex items-start gap-2.5 rounded-xl border border-sky-400/15 bg-sky-500/[0.05] p-3">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-300" />
              <p className="text-xs leading-relaxed text-slate-400">
                The first time you send, Chrome starts with a dedicated profile. If Google asks you to sign in, a visible window
                opens so you can finish (including 2FA), then sending continues headless. Sign-in is remembered for future campaigns.
              </p>
            </div>
          </div>
        </Section>

        {/* Sending */}
        <Section icon={Clock} title="Sending pace & limits" description="Control how fast messages go out.">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Min delay (sec)">
              <input type="number" min="0" className="input" value={form.delayMin ?? 15} onChange={(e) => set('delayMin', e.target.value)} />
            </Field>
            <Field label="Max delay (sec)">
              <input type="number" min="0" className="input" value={form.delayMax ?? 35} onChange={(e) => set('delayMax', e.target.value)} />
            </Field>
          </div>
          <Field label="Daily limit" hint="Campaigns pause once this many messages are sent in a session. 0 = unlimited." className="mt-4">
            <input type="number" min="0" className="input" value={form.dailyLimit ?? 250} onChange={(e) => set('dailyLimit', e.target.value)} />
          </Field>
          <div className="mt-4 space-y-3">
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5">
              <Toggle
                checked={!!form.spintax}
                onChange={(v) => set('spintax', v)}
                label="Spintax variations"
                description="Randomly pick between {option a|option b} to keep messages unique."
              />
            </div>
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5">
              <Toggle
                checked={!!form.sendWindowEnabled}
                onChange={(v) => set('sendWindowEnabled', v)}
                label="Only send during business hours"
                description="Live campaigns pause outside this window."
              />
              {form.sendWindowEnabled && (
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <Field label="Start">
                    <input type="time" className="input" value={form.sendWindowStart || '09:00'} onChange={(e) => set('sendWindowStart', e.target.value)} />
                  </Field>
                  <Field label="End">
                    <input type="time" className="input" value={form.sendWindowEnd || '18:00'} onChange={(e) => set('sendWindowEnd', e.target.value)} />
                  </Field>
                </div>
              )}
            </div>
          </div>
        </Section>

        {/* Data */}
        <Section icon={Database} title="Data & storage" description="Where your workspace lives.">
          <div className="space-y-3">
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-medium text-slate-200">
                  <KeyRound className="h-4 w-4 text-slate-500" /> App version
                </div>
                <span className="font-mono text-xs text-slate-400">v{info?.version || '1.0.0'}</span>
              </div>
              {info?.userData && <p className="mt-2 break-all font-mono text-[10px] leading-relaxed text-slate-600">{info.userData}</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              <button className="btn-ghost btn-sm" onClick={() => actions.openDataFolder()}>
                <FolderOpen className="h-3.5 w-3.5" /> Open data folder
              </button>
              <button className="btn-ghost btn-sm" onClick={() => actions.exportLeads().then((r) => r && !r.canceled && notify('Leads exported', 'success'))}>
                Export leads
              </button>
            </div>

            <div className="rounded-xl border border-rose-400/15 bg-rose-500/[0.04] p-3.5">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-rose-300">
                <ShieldAlert className="h-3.5 w-3.5" /> Danger zone
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                These actions permanently remove data from this device.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button className="btn-danger btn-sm" onClick={() => setConfirm('leads')}>
                  <Trash2 className="h-3.5 w-3.5" /> Clear leads
                </button>
                <button className="btn-danger btn-sm" onClick={() => setConfirm('campaigns')}>
                  <Trash2 className="h-3.5 w-3.5" /> Clear campaigns
                </button>
                <button className="btn-danger btn-sm" onClick={() => setConfirm('all')}>
                  <AlertTriangle className="h-3.5 w-3.5" /> Reset workspace
                </button>
              </div>
            </div>
          </div>
        </Section>
      </div>

      {/* Sticky save bar */}
      {dirty && (
        <div className="fixed bottom-6 left-[calc(50%+124px)] z-30 -translate-x-1/2 animate-fade-up">
          <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-ink-800/95 px-4 py-2.5 shadow-2xl backdrop-blur-xl">
            <span className="text-sm text-slate-300">You have unsaved changes</span>
            <button className="btn-ghost btn-sm" onClick={() => setForm({ ...settings })}>
              Discard
            </button>
            <button className="btn-primary btn-sm" onClick={save} disabled={saving}>
              <Save className="h-3.5 w-3.5" /> Save
            </button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!confirm}
        onClose={() => setConfirm(null)}
        onConfirm={clear}
        danger
        title={confirm === 'all' ? 'Reset workspace?' : confirm === 'leads' ? 'Clear all leads?' : 'Clear all campaigns?'}
        description={
          confirm === 'all'
            ? 'This deletes every lead, campaign and activity entry. Your settings are kept. This cannot be undone.'
            : `This permanently deletes all ${confirm}. This cannot be undone.`
        }
        confirmLabel="Delete permanently"
      />
    </div>
  );
}

function Section({ icon: Icon, title, description, children, className }) {
  return (
    <div className={cn('card p-6', className)}>
      <div className="mb-5 flex items-start gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/[0.04] text-brand-300">
          <Icon className="h-4 w-4" />
        </div>
        <div>
          <h2 className="text-sm font-semibold text-white">{title}</h2>
          <p className="mt-0.5 text-xs text-slate-500">{description}</p>
        </div>
      </div>
      {children}
    </div>
  );
}
