import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Download,
  MailX,
  Pencil,
  Plus,
  Search,
  Send,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../lib/app';
import { LeadEditorModal, LeadImportModal, ConfirmDialog } from '../components/modals';
import { Avatar, Badge, Checkbox, EmptyState, Select, StatusBadge } from '../components/ui';
import { cn, formatDate, formatPhone, isValidPhone, relativeTime } from '../lib/utils';

const PAGE_SIZE = 12;

export default function Leads() {
  const { state, actions, notify, navigate, route } = useApp();
  const leads = state.leads || [];

  const [importOpen, setImportOpen] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [search, setSearch] = useState('');
  const [tagFilter, setTagFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState(new Set());

  useEffect(() => {
    if (route.params?.openImport) setImportOpen(true);
  }, [route.params?.openImport]);

  useEffect(() => {
    setPage(0);
  }, [search, tagFilter, statusFilter, sort]);

  const allTags = useMemo(() => {
    const set = new Set();
    leads.forEach((l) => (l.tags || []).forEach((t) => set.add(t)));
    return [...set].sort();
  }, [leads]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = leads.filter((l) => {
      if (statusFilter === 'subscribed' && l.unsubscribed) return false;
      if (statusFilter === 'unsubscribed' && !l.unsubscribed) return false;
      if (statusFilter === 'nophone' && isValidPhone(l.phone)) return false;
      if (tagFilter !== 'all' && !(l.tags || []).includes(tagFilter)) return false;
      if (!q) return true;
      return [
        l.name,
        l.firstName,
        l.lastName,
        l.phone,
        l.email,
        l.company,
        l.broker,
        l.address,
        l.city,
        l.state,
        l.zip,
        l.openHouse,
        l.url,
        (l.tags || []).join(' '),
        l.source,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
    if (sort === 'name') list = [...list].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    else if (sort === 'oldest') list = [...list].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
    else list = [...list].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    return list;
  }, [leads, search, tagFilter, statusFilter, sort]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const pageItems = filtered.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);

  const allOnPageSelected = pageItems.length > 0 && pageItems.every((l) => selected.has(l.id));

  const toggleSelect = (id) => {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const toggleAllOnPage = () => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allOnPageSelected) pageItems.forEach((l) => next.delete(l.id));
      else pageItems.forEach((l) => next.add(l.id));
      return next;
    });
  };

  const openAdd = () => {
    setEditing(null);
    setEditorOpen(true);
  };
  const openEdit = (lead) => {
    setEditing(lead);
    setEditorOpen(true);
  };

  const deleteSelected = async () => {
    const ids = [...selected];
    await actions.deleteLeads(ids);
    setSelected(new Set());
    setConfirmDelete(null);
    notify(`${ids.length} lead${ids.length === 1 ? '' : 's'} removed`, 'success');
  };

  const deleteOne = async () => {
    const lead = confirmDelete;
    await actions.deleteLeads([lead.id]);
    setSelected((prev) => {
      const next = new Set(prev);
      next.delete(lead.id);
      return next;
    });
    setConfirmDelete(null);
    notify('Lead removed', 'success');
  };

  const startCampaign = () => {
    navigate('composer', { leadIds: [...selected] });
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 animate-fade-up">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/[0.04] text-brand-300">
            <Users className="h-[18px] w-[18px]" />
          </div>
          <div>
            <div className="text-sm font-semibold text-white">
              {filtered.length.toLocaleString()} lead{filtered.length === 1 ? '' : 's'}
              {filtered.length !== leads.length && (
                <span className="ml-2 text-xs font-normal text-slate-500">of {leads.length} total</span>
              )}
            </div>
            <div className="text-xs text-slate-500">Search, segment and manage your audience</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button className="btn-ghost btn-sm" onClick={() => actions.exportLeads().then((r) => r && !r.canceled && notify('Leads exported', 'success'))}>
            <Download className="h-3.5 w-3.5" />
            Export
          </button>
          <button className="btn-ghost btn-sm" onClick={() => setImportOpen(true)}>
            <Upload className="h-3.5 w-3.5" />
            Import
          </button>
          <button className="btn-primary btn-sm" onClick={openAdd}>
            <Plus className="h-3.5 w-3.5" />
            Add lead
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="card flex flex-wrap items-center gap-2 p-2.5">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, phone, email, company…"
            className="input border-transparent bg-transparent py-2 pl-9 focus:bg-ink-900/60"
          />
        </div>
        <div className="h-6 w-px bg-white/[0.06]" />
        <Select value={tagFilter} onChange={(e) => setTagFilter(e.target.value)} className="h-9 w-[150px] border-transparent bg-transparent py-0 focus:bg-ink-900/60">
          <option value="all">All tags</option>
          {allTags.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </Select>
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-9 w-[150px] border-transparent bg-transparent py-0 focus:bg-ink-900/60">
          <option value="all">All statuses</option>
          <option value="subscribed">Subscribed</option>
          <option value="unsubscribed">Unsubscribed</option>
          <option value="nophone">Missing phone</option>
        </Select>
        <Select value={sort} onChange={(e) => setSort(e.target.value)} className="h-9 w-[140px] border-transparent bg-transparent py-0 focus:bg-ink-900/60">
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="name">Name A–Z</option>
        </Select>
      </div>

      {/* Table */}
      <div className="card overflow-hidden animate-fade-up" style={{ animationDelay: '80ms' }}>
        {leads.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No leads yet"
            description="Import a CSV of contacts or add your first lead manually to start building campaigns."
            action={
              <div className="flex gap-2">
                <button className="btn-primary" onClick={() => setImportOpen(true)}>
                  <Upload className="h-4 w-4" /> Import leads
                </button>
                <button className="btn-ghost" onClick={openAdd}>
                  <Plus className="h-4 w-4" /> Add manually
                </button>
              </div>
            }
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Search}
            title="No matches"
            description="Try a different search term or clear your filters."
            action={
              <button
                className="btn-ghost"
                onClick={() => {
                  setSearch('');
                  setTagFilter('all');
                  setStatusFilter('all');
                }}
              >
                Clear filters
              </button>
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px]">
                <thead>
                  <tr className="border-b border-white/[0.06]">
                    <th className="w-10 px-4 py-3">
                      <Checkbox checked={allOnPageSelected} onChange={toggleAllOnPage} />
                    </th>
                    <th className="table-head px-3 py-3">Lead</th>
                    <th className="table-head px-3 py-3">Phone</th>
                    <th className="table-head px-3 py-3">Company</th>
                    <th className="table-head px-3 py-3">Tags</th>
                    <th className="table-head px-3 py-3">Source</th>
                    <th className="table-head px-3 py-3">Added</th>
                    <th className="w-20 px-3 py-3"></th>
                  </tr>
                </thead>
                <tbody>
                  {pageItems.map((lead) => {
                    const isSelected = selected.has(lead.id);
                    return (
                      <tr
                        key={lead.id}
                        onClick={() => openEdit(lead)}
                        className={cn('row-hover cursor-pointer border-b border-white/[0.03] last:border-0', isSelected && 'bg-brand-500/[0.06]')}
                      >
                        <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                          <Checkbox checked={isSelected} onChange={() => toggleSelect(lead.id)} />
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex items-center gap-3">
                            <Avatar name={lead.name} size="sm" />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate text-sm font-medium text-slate-200">{lead.name}</span>
                                {lead.unsubscribed && <MailX className="h-3.5 w-3.5 text-rose-400" title="Unsubscribed" />}
                              </div>
                              <div className="truncate text-xs text-slate-500">
                                {lead.email ||
                                  (lead.address && lead.address !== lead.name
                                    ? lead.address
                                    : [lead.city, lead.state, lead.zip].filter(Boolean).join(', ')) ||
                                  '—'}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 font-mono text-xs">
                          {isValidPhone(lead.phone) ? (
                            <span className="text-slate-400">{formatPhone(lead.phone)}</span>
                          ) : (
                            <span className="font-sans text-amber-300/90">No phone</span>
                          )}
                        </td>
                        <td className="max-w-[140px] truncate px-3 py-3 text-sm text-slate-400">
                          {lead.company || lead.broker || '—'}
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex max-w-[170px] flex-wrap gap-1">
                            {(lead.tags || []).slice(0, 2).map((t) => (
                              <span key={t} className="chip py-0.5 text-[10px]">
                                {t}
                              </span>
                            ))}
                            {(lead.tags || []).length > 2 && (
                              <span className="chip py-0.5 text-[10px]">+{lead.tags.length - 2}</span>
                            )}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-xs text-slate-500">{lead.source}</td>
                        <td className="whitespace-nowrap px-3 py-3 text-xs text-slate-500" title={formatDate(lead.createdAt, { year: true })}>
                          {relativeTime(lead.createdAt)}
                        </td>
                        <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={() => openEdit(lead)}
                              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-white/[0.06] hover:text-white"
                              title="Edit"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => setConfirmDelete(lead)}
                              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-rose-500/10 hover:text-rose-300"
                              title="Delete"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="flex items-center justify-between border-t border-white/[0.06] px-4 py-3">
              <div className="text-xs text-slate-500">
                Showing {safePage * PAGE_SIZE + 1}–{Math.min(filtered.length, (safePage + 1) * PAGE_SIZE)} of{' '}
                {filtered.length}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  className="btn-ghost btn-sm disabled:opacity-30"
                  disabled={safePage === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                >
                  Previous
                </button>
                <span className="px-2 text-xs text-slate-500">
                  {safePage + 1} / {pageCount}
                </span>
                <button
                  className="btn-ghost btn-sm disabled:opacity-30"
                  disabled={safePage >= pageCount - 1}
                  onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Bulk action bar */}
      {selected.size > 0 && (
        <div className="fixed bottom-6 left-[calc(50%+124px)] z-30 -translate-x-1/2 animate-fade-up">
          <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-ink-800/95 px-3 py-2 shadow-2xl backdrop-blur-xl">
            <div className="flex items-center gap-2 rounded-xl bg-brand-500/15 px-3 py-1.5 text-sm font-semibold text-brand-200">
              {selected.size} selected
            </div>
            <button className="btn-ghost btn-sm" onClick={() => setSelected(new Set())}>
              <X className="h-3.5 w-3.5" /> Clear
            </button>
            <button className="btn-primary btn-sm" onClick={startCampaign}>
              <Send className="h-3.5 w-3.5" /> Create campaign
            </button>
            <button className="btn-danger btn-sm" onClick={() => setConfirmDelete({ bulk: true })}>
              <Trash2 className="h-3.5 w-3.5" /> Delete
            </button>
          </div>
        </div>
      )}

      <LeadImportModal open={importOpen} onClose={() => setImportOpen(false)} />
      <LeadEditorModal open={editorOpen} onClose={() => setEditorOpen(false)} lead={editing} />

      <ConfirmDialog
        open={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        onConfirm={confirmDelete?.bulk ? deleteSelected : deleteOne}
        danger
        title={confirmDelete?.bulk ? `Delete ${selected.size} leads?` : 'Delete this lead?'}
        description={
          confirmDelete?.bulk
            ? 'This removes the selected contacts from your workspace. Existing campaign history is kept.'
            : `Remove ${confirmDelete?.name || 'this lead'} from your workspace? Existing campaign history is kept.`
        }
        confirmLabel="Delete"
      />
    </div>
  );
}
