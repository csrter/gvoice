import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Braces,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  Info,
  Layers,
  MessageSquare,
  Rocket,
  Save,
  Send,
  Smartphone,
  Sparkles,
  Users,
  Wand2,
  Zap,
} from 'lucide-react';
import { useApp } from '../lib/app';
import { appendSignature, renderMessage, TOKENS, unknownTokens, variationCount } from '../lib/message';
import { Avatar, Badge, Checkbox, EmptyState, Field, Modal, ProgressBar, Select, Segmented, Spinner, Toggle } from '../components/ui';
import { cn, estimateDuration, formatPhone, formatPercent, initials, isValidPhone } from '../lib/utils';

const STEPS = [
  { id: 0, label: 'Audience', icon: Users },
  { id: 1, label: 'Message', icon: Wand2 },
  { id: 2, label: 'Review', icon: Rocket },
];

export default function Composer() {
  const { state, actions, notify, navigate, route, engine } = useApp();
  const settings = state.settings || {};
  const leads = state.leads || [];
  const templates = state.templates || [];

  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [selected, setSelected] = useState(() => new Set(route.params?.leadIds || []));
  const [body, setBody] = useState(templates[0]?.body || '');
  const [signature, setSignature] = useState(settings.signature || '');
  const [delayMin, setDelayMin] = useState(settings.delayMin ?? 15);
  const [delayMax, setDelayMax] = useState(settings.delayMax ?? 35);
  const [sampleId, setSampleId] = useState(route.params?.leadIds?.[0] || null);
  const [search, setSearch] = useState('');
  const [tagFilter, setTagFilter] = useState('all');
  const [excludeUnsub, setExcludeUnsub] = useState(true);
  const [busy, setBusy] = useState(false);
  const [saveTplOpen, setSaveTplOpen] = useState(false);
  const [tplName, setTplName] = useState('');
  const bodyRef = useRef(null);

  // Only leads with a valid phone number can join a campaign. Drop anything
  // else that arrived via a bulk selection (e.g. imported listings).
  useEffect(() => {
    setSelected((prev) => {
      let changed = false;
      const next = new Set();
      for (const id of prev) {
        const lead = leads.find((l) => l.id === id);
        if (lead && isValidPhone(lead.phone)) next.add(id);
        else changed = true;
      }
      return changed ? next : prev;
    });
  }, [leads]);

  const allTags = useMemo(() => {
    const s = new Set();
    leads.forEach((l) => (l.tags || []).forEach((t) => s.add(t)));
    return [...s].sort();
  }, [leads]);

  const available = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads.filter((l) => {
      if (excludeUnsub && l.unsubscribed) return false;
      if (tagFilter !== 'all' && !(l.tags || []).includes(tagFilter)) return false;
      if (!q) return true;
      return [
        l.name,
        l.phone,
        l.email,
        l.company,
        l.broker,
        l.address,
        l.city,
        l.zip,
        l.openHouse,
        (l.tags || []).join(' '),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [leads, search, tagFilter, excludeUnsub]);

  const selectedLeads = useMemo(() => leads.filter((l) => selected.has(l.id)), [leads, selected]);
  const sampleLead = useMemo(
    () => selectedLeads.find((l) => l.id === sampleId) || selectedLeads[0] || leads.find((l) => l.id === sampleId) || null,
    [selectedLeads, leads, sampleId]
  );

  const tokens = unknownTokens(body);
  const variations = variationCount(body);

  const rendered = useMemo(() => {
    if (!sampleLead) return body;
    return appendSignature(renderMessage(body, sampleLead, { ...settings, signature }), signature);
  }, [body, sampleLead, settings, signature]);

  const segments = useMemo(() => {
    const text = rendered || body || '';
    const isUnicode = /[^\x00-\x7F]/.test(text);
    const per = isUnicode ? 70 : 160;
    return { chars: text.length, segments: Math.max(1, Math.ceil(text.length / per)) };
  }, [rendered, body]);

  const canNext0 = name.trim().length > 0 && selected.size > 0;
  const canNext1 = body.trim().length > 0;

  const toggleLead = (id) => {
    const lead = leads.find((l) => l.id === id);
    if (!lead || !isValidPhone(lead.phone)) return;
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      if (!sampleId && !next.has(id) === false) setSampleId(id);
      return next;
    });
  };

  const selectable = available.filter((l) => isValidPhone(l.phone));
  const noPhoneVisible = available.length - selectable.length;
  const allVisibleSelected = selectable.length > 0 && selectable.every((l) => selected.has(l.id));
  const toggleAllVisible = () => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) selectable.forEach((l) => next.delete(l.id));
      else selectable.forEach((l) => next.add(l.id));
      return next;
    });
  };

  const onExcludeChange = (v) => {
    setExcludeUnsub(v);
    if (v) {
      setSelected((prev) => {
        const next = new Set(prev);
        leads.forEach((l) => {
          if (l.unsubscribed) next.delete(l.id);
        });
        return next;
      });
    }
  };

  const insertToken = (token) => {
    const text = `{{${token}}}`;
    const el = bodyRef.current;
    const start = el?.selectionStart ?? body.length;
    const end = el?.selectionEnd ?? start;
    const next = body.slice(0, start) + text + body.slice(end);
    setBody(next);
    requestAnimationFrame(() => {
      if (el) {
        el.focus();
        el.selectionStart = el.selectionEnd = start + text.length;
      }
    });
  };

  const applyTemplate = (tpl) => {
    setBody(tpl.body || '');
    notify(`Loaded “${tpl.name}”`, 'info');
  };

  const saveTemplate = async () => {
    if (!tplName.trim()) return;
    await actions.saveTemplate({ name: tplName.trim(), body });
    setSaveTplOpen(false);
    setTplName('');
    notify('Template saved', 'success');
  };

  const buildPayload = () => ({
    name: name.trim(),
    body,
    signature,
    leadIds: [...selected],
    sendDelayMin: Number(delayMin) || 0,
    sendDelayMax: Number(delayMax) || Number(delayMin) || 0,
  });

  const createDraft = async () => {
    if (!canNext0 || !canNext1) {
      notify('Add a campaign name, audience and message first.', 'warning');
      return;
    }
    setBusy(true);
    try {
      const c = await actions.createCampaign(buildPayload());
      notify('Draft saved', 'success');
      navigate('campaign', { id: c.id });
    } finally {
      setBusy(false);
    }
  };

  const launch = async () => {
    if (!canNext0 || !canNext1) return;
    if (engine.running) {
      notify('Another campaign is already sending. Stop it first.', 'warning');
      return;
    }
    setBusy(true);
    try {
      const c = await actions.createCampaign(buildPayload());
      const res = await actions.startCampaign(c.id);
      if (res?.ok) {
        notify('Campaign launched', 'success');
        navigate('campaign', { id: c.id });
      } else {
        notify(res?.error || 'Could not start the campaign', 'error');
        navigate('campaign', { id: c.id });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5 pb-2">
      {/* Stepper */}
      <div className="card flex items-center gap-2 px-3 py-2.5 animate-fade-up">
        {STEPS.map((s, i) => {
          const Icon = s.icon;
          const done = step > s.id;
          const active = step === s.id;
          return (
            <React.Fragment key={s.id}>
              <button
                onClick={() => {
                  if (s.id < step || (s.id === 1 && canNext0) || (s.id === 2 && canNext0 && canNext1)) setStep(s.id);
                }}
                className={cn(
                  'flex flex-1 items-center gap-2.5 rounded-xl px-3 py-2 text-left transition-all',
                  active ? 'bg-brand-500/12' : 'hover:bg-white/[0.03]'
                )}
              >
                <div
                  className={cn(
                    'flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold transition',
                    done && 'border-mint-400/40 bg-mint-400/15 text-mint-400',
                    active && 'border-brand-400/50 bg-brand-500/20 text-brand-200',
                    !done && !active && 'border-white/10 bg-white/[0.03] text-slate-500'
                  )}
                >
                  {done ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : <Icon className="h-3.5 w-3.5" />}
                </div>
                <div className="min-w-0">
                  <div className={cn('text-[10px] font-semibold uppercase tracking-wider', active ? 'text-brand-300' : 'text-slate-600')}>
                    Step {i + 1}
                  </div>
                  <div className={cn('truncate text-sm font-semibold', active ? 'text-white' : done ? 'text-slate-300' : 'text-slate-500')}>
                    {s.label}
                  </div>
                </div>
              </button>
              {i < STEPS.length - 1 && <div className="h-px w-4 shrink-0 bg-white/[0.08]" />}
            </React.Fragment>
          );
        })}
      </div>

      {/* STEP 0: audience */}
      {step === 0 && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3 animate-fade-up">
          <div className="card overflow-hidden xl:col-span-2">
            <div className="border-b border-white/[0.06] p-5">
              <Field label="Campaign name" required>
                <input
                  className="input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. March re-engagement blast"
                  autoFocus
                />
              </Field>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-b border-white/[0.06] px-4 py-3">
              <div className="relative min-w-[180px] flex-1">
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search leads…"
                  className="input h-9 py-0"
                />
              </div>
              <Select value={tagFilter} onChange={(e) => setTagFilter(e.target.value)} className="h-9 w-[140px] py-0">
                <option value="all">All tags</option>
                {allTags.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </Select>
              <button className="btn-ghost btn-sm" onClick={toggleAllVisible} disabled={selectable.length === 0}>
                {allVisibleSelected ? 'Deselect all' : 'Select all'}
              </button>
            </div>

            {noPhoneVisible > 0 && (
              <div className="flex items-start gap-2 border-b border-amber-400/10 bg-amber-500/[0.04] px-4 py-2.5 text-xs leading-relaxed text-amber-200/80">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
                <span>
                  {noPhoneVisible} lead{noPhoneVisible === 1 ? '' : 's'} here have no phone number and can’t be added to
                  a campaign yet. Add a number from the Leads page to include them.
                </span>
              </div>
            )}

            {leads.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No leads to send to"
                description="Import your contacts first, then come back to build a campaign."
                action={
                  <button className="btn-primary" onClick={() => navigate('leads', { openImport: true })}>
                    Import leads
                  </button>
                }
              />
            ) : (
              <div className="max-h-[420px] overflow-y-auto">
                {available.length === 0 ? (
                  <div className="px-4 py-12 text-center text-sm text-slate-500">No leads match your filters.</div>
                ) : (
                  available.map((lead) => {
                    const isSel = selected.has(lead.id);
                    const canText = isValidPhone(lead.phone);
                    return (
                      <button
                        key={lead.id}
                        onClick={() => toggleLead(lead.id)}
                        disabled={!canText}
                        title={canText ? undefined : 'Add a phone number to this lead before texting it'}
                        className={cn(
                          'flex w-full items-center gap-3 border-b border-white/[0.03] px-4 py-2.5 text-left transition last:border-0',
                          isSel ? 'bg-brand-500/[0.07]' : canText ? 'hover:bg-white/[0.025]' : 'cursor-not-allowed opacity-55'
                        )}
                      >
                        <Checkbox checked={isSel} onChange={() => toggleLead(lead.id)} />
                        <Avatar name={lead.name} size="sm" />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-medium text-slate-200">{lead.name}</div>
                          <div className="truncate text-xs text-slate-500">
                            {lead.company || lead.email || lead.address || '—'}
                          </div>
                        </div>
                        <div className="hidden shrink-0 font-mono text-xs sm:block">
                          {canText ? (
                            <span className="text-slate-400">{formatPhone(lead.phone)}</span>
                          ) : (
                            <span className="font-sans text-amber-300/90">No phone</span>
                          )}
                        </div>
                        {(lead.tags || []).slice(0, 1).map((t) => (
                          <span key={t} className="chip hidden py-0.5 text-[10px] lg:inline-flex">
                            {t}
                          </span>
                        ))}
                      </button>
                    );
                  })
                )}
              </div>
            )}

            <div className="flex items-center justify-between border-t border-white/[0.06] px-4 py-3">
              <div className="text-xs text-slate-500">
                {available.length} available · {selected.size} selected
                {noPhoneVisible > 0 && ` · ${noPhoneVisible} without a phone`}
              </div>
              <button className="btn-primary btn-sm" disabled={!canNext0} onClick={() => setStep(1)}>
                Compose message <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Right summary */}
          <div className="space-y-4">
            <div className="card p-5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">Audience</h3>
                <Badge variant="brand">{selected.size} selected</Badge>
              </div>
              <div className="mt-4 rounded-xl bg-gradient-to-br from-brand-500/12 to-transparent p-4">
                <div className="text-3xl font-bold text-white">{selected.size}</div>
                <div className="text-xs text-slate-400">recipients will receive this campaign</div>
              </div>
              <div className="mt-4 space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Total leads</span>
                  <span className="font-medium text-slate-300">{leads.length}</span>
                </div>
                {leads.some((l) => !isValidPhone(l.phone)) && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Needs a phone</span>
                    <span className="font-medium text-amber-300">
                      {leads.filter((l) => !isValidPhone(l.phone)).length}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Est. send time</span>
                  <span className="font-medium text-slate-300">
                    {estimateDuration(selected.size, delayMin, delayMax)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Avg. delay</span>
                  <span className="font-medium text-slate-300">
                    {Math.round((Number(delayMin) + Number(delayMax)) / 2)}s
                  </span>
                </div>
              </div>
              <div className="mt-4 border-t border-white/[0.06] pt-4">
                <Toggle
                  checked={excludeUnsub}
                  onChange={onExcludeChange}
                  label="Exclude unsubscribed"
                  description="Skip leads who opted out."
                />
              </div>
            </div>

            <div className="card flex gap-3 p-4">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand-300" />
              <p className="text-xs leading-relaxed text-slate-400">
                Already have a list? Import a CSV from the Leads page and it will appear here instantly.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* STEP 1: message */}
      {step === 1 && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-5 animate-fade-up">
          <div className="space-y-4 xl:col-span-3">
            {templates.length > 0 && (
              <div className="card p-4">
                <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  <Layers className="h-3.5 w-3.5" /> Templates
                </div>
                <div className="flex flex-wrap gap-2">
                  {templates.map((t) => (
                    <button key={t.id} onClick={() => applyTemplate(t)} className="chip hover:border-brand-400/40 hover:bg-brand-500/10 hover:text-brand-200">
                      <FileText className="h-3 w-3" /> {t.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="card p-5">
              <div className="mb-2 flex items-center justify-between">
                <label className="text-sm font-semibold text-white">Message</label>
                <div className="flex items-center gap-2 text-[11px] text-slate-500">
                  <span>{segments.chars} chars</span>
                  <span className="h-1 w-1 rounded-full bg-slate-600" />
                  <span>{segments.segments} SMS segment{segments.segments === 1 ? '' : 's'}</span>
                </div>
              </div>
              <textarea
                ref={bodyRef}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                rows={9}
                className="textarea min-h-[190px] font-[450]"
                placeholder={`Hi {{first_name}}! 👋\n\nWrite your message here. Use personalization tokens and spintax to keep it human.`}
              />

              <div className="mt-3">
                <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <Braces className="h-3 w-3" /> Insert personalization
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {TOKENS.map((t) => (
                    <button
                      key={t.token}
                      onClick={() => insertToken(t.token)}
                      className="chip font-mono text-[11px] transition hover:border-brand-400/40 hover:bg-brand-500/10 hover:text-brand-200"
                      title={`Sample: ${t.sample}`}
                    >
                      {`{{${t.token}}}`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5">
                <Sparkles className="h-3.5 w-3.5 text-brand-300" />
                <span className="text-xs text-slate-400">
                  Spintax is on — use{' '}
                  <code className="rounded bg-white/[0.06] px-1 py-0.5 font-mono text-[11px] text-brand-200">{'{hey|hi|hello}'}</code>{' '}
                  for variations.
                </span>
                <span className="ml-auto rounded-md bg-brand-500/12 px-2 py-0.5 text-[11px] font-semibold text-brand-200">
                  {variations.toLocaleString()} variant{variations === 1 ? '' : 's'}
                </span>
              </div>

              {tokens.length > 0 && (
                <div className="mt-2 flex items-start gap-2 text-xs text-amber-300">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  Unknown token{tokens.length > 1 ? 's' : ''}: {tokens.map((t) => `{{${t}}}`).join(', ')} — they’ll be sent as-is.
                </div>
              )}

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Signature" hint="Appended automatically when the message has no {{signature}} token.">
                  <textarea
                    className="textarea"
                    rows={2}
                    value={signature}
                    onChange={(e) => setSignature(e.target.value)}
                    placeholder="— Alex"
                  />
                </Field>
                <div className="flex items-end">
                  <button className="btn-ghost w-full" onClick={() => setSaveTplOpen(true)} disabled={!body.trim()}>
                    <Save className="h-4 w-4" /> Save as template
                  </button>
                </div>
              </div>
            </div>

            <div className="card p-5">
              <div className="mb-3 flex items-center gap-2">
                <Clock className="h-4 w-4 text-slate-500" />
                <h3 className="text-sm font-semibold text-white">Sending pace</h3>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Min delay (sec)">
                  <input type="number" min="0" className="input" value={delayMin} onChange={(e) => setDelayMin(e.target.value)} />
                </Field>
                <Field label="Max delay (sec)">
                  <input type="number" min="0" className="input" value={delayMax} onChange={(e) => setDelayMax(e.target.value)} />
                </Field>
              </div>
              <p className="mt-2 text-xs text-slate-500">
                Random delay between each message keeps sending natural. Estimated total:{' '}
                <span className="font-medium text-slate-300">{estimateDuration(selected.size, delayMin, delayMax)}</span>.
              </p>
            </div>
          </div>

          {/* Live preview */}
          <div className="xl:col-span-2">
            <div className="sticky top-2 space-y-4">
              <div className="card p-4">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <Eye className="h-4 w-4 text-brand-300" /> Live preview
                  </div>
                  {selectedLeads.length > 0 && (
                    <select
                      value={sampleLead?.id || ''}
                      onChange={(e) => setSampleId(e.target.value)}
                      className="rounded-lg border border-white/[0.08] bg-ink-900 px-2 py-1 text-xs text-slate-300 outline-none"
                    >
                      {selectedLeads.slice(0, 50).map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="overflow-hidden rounded-[22px] border border-white/[0.08] bg-ink-950 shadow-2xl">
                  <div className="flex items-center justify-between border-b border-white/[0.06] bg-ink-900/80 px-4 py-2.5">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
                      <Smartphone className="h-3.5 w-3.5" /> Messages
                    </div>
                    <div className="flex gap-1">
                      <span className="h-2 w-2 rounded-full bg-white/20" />
                      <span className="h-2 w-2 rounded-full bg-white/20" />
                      <span className="h-2 w-2 rounded-full bg-white/20" />
                    </div>
                  </div>
                  <div className="surface-grid px-4 py-5" style={{ minHeight: 300 }}>
                    {sampleLead ? (
                      <div className="flex flex-col items-start">
                        <div className="mb-2 flex items-center gap-2">
                          <Avatar name={sampleLead.name} size="xs" />
                          <div className="text-[11px] text-slate-500">
                            To {sampleLead.name} · {formatPhone(sampleLead.phone)}
                          </div>
                        </div>
                        <div className="max-w-[90%] whitespace-pre-wrap break-words rounded-2xl rounded-tl-md bg-gradient-to-br from-brand-500 to-brand-700 px-3.5 py-2.5 text-[13px] leading-relaxed text-white shadow-lg">
                          {rendered || 'Your message will appear here…'}
                        </div>
                        <div className="mt-2 flex items-center gap-1 text-[10px] text-slate-500">
                          <CheckCircle2 className="h-3 w-3" /> Delivered preview · {rendered.length} chars
                        </div>
                      </div>
                    ) : (
                      <div className="flex h-full flex-col items-center justify-center text-center text-slate-600">
                        <MessageSquare className="mb-2 h-8 w-8" />
                        <span className="text-xs">Select at least one lead to preview</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-500">
                  <Info className="h-3 w-3" /> Personalization is filled per recipient at send time.
                </div>
              </div>

              <div className="card p-4">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">Recipients</div>
                <div className="mt-2 flex items-center gap-2">
                  <div className="flex -space-x-2">
                    {selectedLeads.slice(0, 6).map((l) => (
                      <Avatar key={l.id} name={l.name} size="xs" ring />
                    ))}
                  </div>
                  <span className="text-sm font-semibold text-white">{selected.size}</span>
                  <span className="text-xs text-slate-500">selected</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STEP 2: review */}
      {step === 2 && (
        <div className="space-y-4 animate-fade-up">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="card p-5">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Campaign</div>
              <div className="mt-2 text-lg font-bold text-white">{name}</div>
              <div className="mt-1 text-xs text-slate-500">Created just now</div>
            </div>
            <div className="card p-5">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Audience</div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-3xl font-bold text-white">{selected.size}</span>
                <span className="text-sm text-slate-400">recipients</span>
              </div>
              <div className="mt-1 text-xs text-slate-500">
                Est. {estimateDuration(selected.size, delayMin, delayMax)} at {delayMin}–{delayMax}s delay
              </div>
            </div>
            <div className="card p-5">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Delivery</div>
              <div className="mt-2 flex items-center gap-2">
                {settings.simulation ? (
                  <Badge variant="warning" dot>Simulation mode</Badge>
                ) : (
                  <Badge variant="success" dot>Live via Google Voice</Badge>
                )}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {settings.simulation
                  ? 'Messages are simulated — no texts are sent.'
                  : 'Chrome will open. Sign in if prompted.'}
              </div>
            </div>
          </div>

          <div className="card p-5">
            <div className="mb-3 flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-brand-300" />
              <h3 className="text-sm font-semibold text-white">Sample messages</h3>
              <span className="ml-auto text-[11px] text-slate-500">{variations.toLocaleString()} variant{variations === 1 ? '' : 's'}</span>
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {selectedLeads.slice(0, 2).map((l) => {
                const text = appendSignature(renderMessage(body, l, { ...settings, signature }), signature);
                return (
                  <div key={l.id} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                    <div className="mb-2 flex items-center gap-2">
                      <Avatar name={l.name} size="xs" />
                      <span className="text-xs font-medium text-slate-300">{l.name}</span>
                      <span className="ml-auto font-mono text-[10px] text-slate-600">{formatPhone(l.phone)}</span>
                    </div>
                    <p className="whitespace-pre-wrap break-words text-[13px] leading-relaxed text-slate-300">{text}</p>
                  </div>
                );
              })}
            </div>
          </div>

          {!settings.simulation && (
            <div className="flex items-start gap-3 rounded-xl border border-amber-400/20 bg-amber-500/[0.06] p-4">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
              <div className="text-xs leading-relaxed text-amber-200/80">
                <span className="font-semibold text-amber-200">Heads up:</span> live sending opens Chrome and drives Google Voice.
                If you aren’t signed in, complete the login in the browser window — the campaign will start automatically once
                you’re in. Start with a small test audience first.
              </div>
            </div>
          )}

          {settings.simulation && (
            <div className="flex items-start gap-3 rounded-xl border border-amber-400/20 bg-amber-500/[0.06] p-4">
              <Zap className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
              <div className="text-xs leading-relaxed text-amber-200/80">
                You’re in <span className="font-semibold text-amber-200">simulation mode</span>, so this campaign won’t text
                anyone. Flip it off in Settings when you’re ready to send for real.
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-gradient-to-r from-brand-500/10 to-transparent p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-500/15 text-brand-200">
                <Send className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-semibold text-white">Ready to launch</div>
                <div className="text-xs text-slate-500">
                  {selected.size} personalized message{selected.size === 1 ? '' : 's'} queued
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button className="btn-ghost" onClick={createDraft} disabled={busy}>
                <Save className="h-4 w-4" /> Save draft
              </button>
              <button className="btn-primary" onClick={launch} disabled={busy || engine.running}>
                {busy ? <Spinner /> : <Rocket className="h-4 w-4" />}
                Launch campaign
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Footer nav */}
      {step < 2 && (
        <div className="flex items-center justify-between">
          <button className="btn-ghost" onClick={() => (step === 0 ? navigate('campaigns') : setStep(step - 1))}>
            <ArrowLeft className="h-4 w-4" /> {step === 0 ? 'Cancel' : 'Back'}
          </button>
          {step === 0 ? (
            <button className="btn-primary" disabled={!canNext0} onClick={() => setStep(1)}>
              Continue <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <button className="btn-primary" disabled={!canNext1} onClick={() => setStep(2)}>
              Review <ArrowRight className="h-4 w-4" />
            </button>
          )}
        </div>
      )}

      <Modal
        open={saveTplOpen}
        onClose={() => setSaveTplOpen(false)}
        title="Save as template"
        subtitle="Reuse this message across future campaigns."
        icon={Save}
        size="sm"
        footer={
          <>
            <button className="btn-ghost" onClick={() => setSaveTplOpen(false)}>
              Cancel
            </button>
            <button className="btn-primary" onClick={saveTemplate} disabled={!tplName.trim()}>
              Save template
            </button>
          </>
        }
      >
        <Field label="Template name" required>
          <input
            className="input"
            value={tplName}
            onChange={(e) => setTplName(e.target.value)}
            placeholder="e.g. Warm follow-up"
            autoFocus
            onKeyDown={(e) => e.key === 'Enter' && saveTemplate()}
          />
        </Field>
      </Modal>
    </div>
  );
}
