import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  FileUp,
  Sparkles,
  UploadCloud,
  UserPlus,
} from 'lucide-react';
import { Modal, Field, Toggle, Avatar, Badge, Spinner } from './ui';
import { useApp } from '../lib/app';
import { parseLeads } from '../lib/csv';
import { formatPhone, isValidPhone, cn } from '../lib/utils';

/* ------------------------- Lead import modal ------------------------ */
export function LeadImportModal({ open, onClose }) {
  const { actions, notify } = useApp();
  const [parsed, setParsed] = useState(null);
  const [fileName, setFileName] = useState('');
  const [source, setSource] = useState('CSV Import');
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef(null);

  const reset = () => {
    setParsed(null);
    setFileName('');
    setBusy(false);
    setDragging(false);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleContent = (content, name) => {
    const result = parseLeads(content, name);
    setFileName(name);
    setParsed(result);
    if (!result.leads.length) {
      notify('No importable rows found. Include a phone, email, address or listing URL column.', 'error');
    }
  };

  const onBrowse = async () => {
    try {
      const res = await actions.importFile();
      if (res && !res.canceled) handleContent(res.content, res.name);
    } catch (_) {
      /* handled by toast */
    }
  };

  const onDrop = async (e) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    const text = await file.text();
    handleContent(text, file.name);
  };

  const onInputChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    handleContent(text, file.name);
    e.target.value = '';
  };

  const doImport = async () => {
    if (!parsed?.leads?.length) return;
    setBusy(true);
    try {
      const added = await actions.addLeads(parsed.leads, source || 'CSV Import');
      const count = Array.isArray(added) ? added.length : parsed.leads.length;
      const withoutPhone = Array.isArray(added) ? added.filter((l) => !isValidPhone(l.phone)).length : 0;
      notify(
        `Imported ${count} lead${count === 1 ? '' : 's'}` +
          (withoutPhone ? ` · ${withoutPhone} without a phone` : '') +
          (parsed.skipped ? ` · ${parsed.skipped} skipped` : ''),
        'success'
      );
      handleClose();
    } catch (_) {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Import leads"
      subtitle="Upload a CSV, TSV, TXT or JSON file. We'll detect the columns automatically."
      icon={FileSpreadsheet}
      size="lg"
      footer={
        <>
          <button className="btn-ghost" onClick={handleClose}>
            Cancel
          </button>
          <button className="btn-primary" disabled={!parsed?.leads?.length || busy} onClick={doImport}>
            {busy ? <Spinner /> : <UploadCloud className="h-4 w-4" />}
            Import {parsed?.leads?.length ? `${parsed.leads.length} leads` : 'leads'}
          </button>
        </>
      }
    >
      {!parsed ? (
        <div>
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            onClick={onBrowse}
            className={cn(
              'flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-12 text-center transition-all',
              dragging
                ? 'border-brand-400/60 bg-brand-500/10'
                : 'border-white/[0.1] bg-white/[0.02] hover:border-brand-400/40 hover:bg-white/[0.04]'
            )}
          >
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500/25 to-brand-700/10 text-brand-200">
              <FileUp className="h-6 w-6" />
            </div>
            <p className="text-sm font-semibold text-white">Drop your file here, or click to browse</p>
            <p className="mt-1 text-xs text-slate-500">CSV · TSV · TXT · JSON · up to a few thousand rows</p>
            <input ref={inputRef} type="file" accept=".csv,.tsv,.txt,.json" className="hidden" onChange={onInputChange} />
          </div>

          <div className="mt-5 rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
              <Sparkles className="h-3.5 w-3.5 text-brand-300" />
              Supported columns
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {[
                'name / agent_name',
                'title / business_name',
                'first_name',
                'last_name',
                'phone / agent_number',
                'email',
                'company / broker_name',
                'address',
                'city',
                'state',
                'zip',
                'open_house',
                'url',
                'category / tags',
                'notes',
              ].map((c) => (
                <span key={c} className="chip font-mono text-[11px]">
                  {c}
                </span>
              ))}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-500">
              Phone numbers are optional — address and listing columns are preserved so you can import Zillow or
              open-house exports, then add phone numbers before sending.
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-white/[0.02] px-4 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-500/12 text-brand-300">
                <FileSpreadsheet className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-white">{fileName}</div>
                <div className="text-xs text-slate-500">
                  {parsed.total} rows parsed · {parsed.leads.length} valid · {parsed.skipped} skipped
                </div>
              </div>
            </div>
            <button className="btn-ghost btn-sm" onClick={reset}>
              Change file
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Ready to import" value={parsed.leads.length} tone="success" />
            <Stat
              label="Without phone"
              value={parsed.withoutPhone || 0}
              tone={parsed.withoutPhone ? 'warning' : 'neutral'}
            />
            <Stat label="Skipped" value={parsed.skipped} tone={parsed.skipped ? 'warning' : 'neutral'} />
            <Stat label="Columns" value={parsed.fields?.length || 0} tone="neutral" />
          </div>

          {parsed.withoutPhone > 0 && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-400/20 bg-amber-500/[0.06] px-3.5 py-2.5 text-xs leading-relaxed text-amber-200/80">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
              <span>
                {parsed.withoutPhone === parsed.leads.length && parsed.mapping?.phone
                  ? `The “${parsed.mapping.phone}” column is empty for every row, so this file doesn’t contain phone numbers. The rows will be imported with their listing details — add a number to each lead before sending.`
                  : parsed.withoutPhone === parsed.leads.length
                  ? 'No phone column was detected. If your file has phone numbers under a different header, rename that column to Phone (or Agent Number) and re-import.'
                  : `${parsed.withoutPhone} row${parsed.withoutPhone === 1 ? '' : 's'} have no phone number. They’ll be imported with their address and listing details, but can’t be texted until you add a number.`}
              </span>
            </div>
          )}

          {parsed.leads.length > 0 && (
            <div className="overflow-hidden rounded-xl border border-white/[0.06]">
              <div className="border-b border-white/[0.06] bg-white/[0.02] px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Preview
              </div>
              <div className="max-h-56 overflow-y-auto">
                <table className="w-full text-sm">
                  <tbody>
                    {parsed.preview.map((lead, i) => (
                      <tr key={i} className="border-b border-white/[0.04] last:border-0">
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <Avatar name={lead.name || lead.firstName} size="xs" />
                            <div className="min-w-0">
                              <div className="max-w-[260px] truncate text-slate-200">
                                {lead.name || [lead.firstName, lead.lastName].filter(Boolean).join(' ') || '—'}
                              </div>
                              {(lead.address || lead.city) && (
                                <div className="max-w-[260px] truncate text-[11px] text-slate-500">
                                  {[
                                    lead.address && lead.address !== lead.name ? lead.address : '',
                                    [lead.city, lead.state, lead.zip].filter(Boolean).join(' '),
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs">
                          {validPhone(lead.phone) ? (
                            <span className="text-slate-400">{formatPhone(lead.phone)}</span>
                          ) : (
                            <span className="font-sans text-amber-300/90">no phone</span>
                          )}
                        </td>
                        <td className="max-w-[150px] truncate px-4 py-2.5 text-xs text-slate-500">
                          {lead.company || lead.broker || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <Field label="Source label" hint="Used to group this batch in your lead list.">
            <input className="input" value={source} onChange={(e) => setSource(e.target.value)} placeholder="e.g. Facebook Leads" />
          </Field>
        </div>
      )}
    </Modal>
  );
}

function validPhone(p) {
  return isValidPhone(p);
}

function Stat({ label, value, tone = 'neutral' }) {
  const tones = {
    success: 'text-emerald-300',
    warning: 'text-amber-300',
    neutral: 'text-white',
  };
  return (
    <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5">
      <div className={cn('text-xl font-bold', tones[tone])}>{value}</div>
      <div className="text-[11px] font-medium text-slate-500">{label}</div>
    </div>
  );
}

/* -------------------------- Lead editor modal ----------------------- */
const EMPTY_LEAD = {
  firstName: '',
  lastName: '',
  phone: '',
  email: '',
  company: '',
  address: '',
  city: '',
  state: '',
  zip: '',
  openHouse: '',
  url: '',
  tags: '',
  notes: '',
  unsubscribed: false,
};

export function LeadEditorModal({ open, onClose, lead }) {
  const { actions, notify } = useApp();
  const [form, setForm] = useState(() => toForm(lead));
  const [busy, setBusy] = useState(false);
  const [touched, setTouched] = useState(false);

  // Re-sync when the modal opens for a different lead.
  const key = `${open}-${lead?.id || 'new'}`;
  const [lastKey, setLastKey] = useState(key);
  if (key !== lastKey) {
    setLastKey(key);
    setForm(toForm(lead));
    setTouched(false);
  }

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const isEdit = !!lead?.id;
  const phoneOk = isValidPhone(form.phone);
  const phoneInvalid = Boolean(form.phone.trim()) && !phoneOk;
  const hasIdentity = Boolean(
    form.firstName.trim() ||
      form.lastName.trim() ||
      form.email.trim() ||
      form.address.trim() ||
      form.url.trim() ||
      form.company.trim()
  );
  const canSave = hasIdentity && !phoneInvalid;

  const save = async () => {
    setTouched(true);
    if (!canSave) return;
    setBusy(true);
    try {
      const payload = {
        ...form,
        broker: form.company,
        tags: form.tags.split(',').map((t) => t.trim()).filter(Boolean),
      };
      if (isEdit) {
        await actions.updateLead(lead.id, payload);
        notify('Lead updated', 'success');
      } else {
        const added = await actions.addLeads([payload], 'Manual');
        const count = Array.isArray(added) ? added.length : 1;
        if (!count) {
          notify('That lead is already in your list (matching phone, email, address or listing).', 'warning');
          setBusy(false);
          return;
        }
        notify('Lead added', 'success');
      }
      onClose();
    } catch (_) {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? 'Edit lead' : 'Add a lead'}
      subtitle={isEdit ? 'Update this contact’s details.' : 'Add a single contact or listing to your workspace.'}
      icon={UserPlus}
      size="lg"
      footer={
        <>
          <button className="btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn-primary" onClick={save} disabled={busy}>
            {busy ? <Spinner /> : <CheckCircle2 className="h-4 w-4" />}
            {isEdit ? 'Save changes' : 'Add lead'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="First name">
            <input className="input" value={form.firstName} onChange={(e) => set('firstName', e.target.value)} placeholder="Sarah" autoFocus />
          </Field>
          <Field label="Last name">
            <input className="input" value={form.lastName} onChange={(e) => set('lastName', e.target.value)} placeholder="Jones" />
          </Field>
        </div>
        <Field
          label="Phone number"
          hint={
            touched && phoneInvalid
              ? 'Enter a valid phone number with at least 10 digits, or leave it blank.'
              : 'Optional. Leads without a phone can be saved, but need a number before they can be texted.'
          }
        >
          <input
            className={cn('input font-mono', touched && phoneInvalid && 'border-rose-400/60 focus:ring-rose-500/10')}
            value={form.phone}
            onChange={(e) => set('phone', e.target.value)}
            placeholder="(555) 123-4567"
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Email">
            <input className="input" value={form.email} onChange={(e) => set('email', e.target.value)} placeholder="sarah@acme.com" />
          </Field>
          <Field label="Company / brokerage">
            <input className="input" value={form.company} onChange={(e) => set('company', e.target.value)} placeholder="Acme Inc." />
          </Field>
        </div>

        <div className="space-y-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Listing / property details
          </div>
          <Field label="Address">
            <input className="input" value={form.address} onChange={(e) => set('address', e.target.value)} placeholder="123 Main St, Scottsdale, AZ 85251" />
          </Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label="City">
              <input className="input" value={form.city} onChange={(e) => set('city', e.target.value)} placeholder="Scottsdale" />
            </Field>
            <Field label="State">
              <input className="input" value={form.state} onChange={(e) => set('state', e.target.value)} placeholder="AZ" />
            </Field>
            <Field label="ZIP">
              <input className="input" value={form.zip} onChange={(e) => set('zip', e.target.value)} placeholder="85251" />
            </Field>
          </div>
          <Field label="Open house">
            <input className="input" value={form.openHouse} onChange={(e) => set('openHouse', e.target.value)} placeholder="Sat. 3-5pm" />
          </Field>
          <Field label="Listing URL">
            <input className="input" value={form.url} onChange={(e) => set('url', e.target.value)} placeholder="https://www.zillow.com/homedetails/…" />
          </Field>
        </div>

        <Field label="Tags" hint="Comma separated, e.g. vip, warm-lead, event-2026">
          <input className="input" value={form.tags} onChange={(e) => set('tags', e.target.value)} placeholder="vip, warm-lead" />
        </Field>
        <Field label="Notes">
          <textarea className="textarea" rows={2} value={form.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Anything useful to remember…" />
        </Field>
        {touched && !hasIdentity && (
          <div className="flex items-start gap-2 text-xs text-rose-300">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Add a name, email, address, listing URL or phone number to save this lead.
          </div>
        )}
        <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5">
          <Toggle
            checked={form.unsubscribed}
            onChange={(v) => set('unsubscribed', v)}
            label="Mark as unsubscribed"
            description="Unsubscribed leads are excluded from campaign audiences by default."
          />
        </div>
      </div>
    </Modal>
  );
}

function toForm(lead) {
  if (!lead) return { ...EMPTY_LEAD };
  return {
    firstName: lead.firstName || '',
    lastName: lead.lastName || '',
    phone: lead.phone || '',
    email: lead.email || '',
    company: lead.company || lead.broker || '',
    address: lead.address || '',
    city: lead.city || '',
    state: lead.state || '',
    zip: lead.zip || lead.zipCode || '',
    openHouse: lead.openHouse || lead.open_house || '',
    url: lead.url || lead.link || '',
    tags: Array.isArray(lead.tags) ? lead.tags.join(', ') : lead.tags || '',
    notes: lead.notes || '',
    unsubscribed: !!lead.unsubscribed,
  };
}

/* --------------------------- Confirm dialog ------------------------- */
export function ConfirmDialog({ open, onClose, onConfirm, title, description, confirmLabel = 'Confirm', danger = false, busy = false }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      icon={AlertCircle}
      size="sm"
      footer={
        <>
          <button className="btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button
            className={danger ? 'btn-danger' : 'btn-primary'}
            onClick={onConfirm}
            disabled={busy}
          >
            {confirmLabel}
          </button>
        </>
      }
    >
      <p className="text-sm leading-relaxed text-slate-400">{description}</p>
    </Modal>
  );
}
