import React, { useState, useEffect, useRef } from 'react';
import {
  Download,
  Upload,
  Plus,
  Search,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Trash2,
  Send,
  Phone,
  Mail,
  MapPin,
  X,
  MessageCircle,
  Flame,
  Sparkles,
} from 'lucide-react';
import { apiFetch, withTokenUrl } from '../services/api';
import { useAuth } from '../context/AuthContext';

const COMPLETENESS_TABS = [
  { key: 'All', label: 'All Leads' },
  { key: 'hot', label: '🔥 Hot / Engaged' },
  { key: 'ready', label: 'Campaign Ready' },
  { key: 'complete', label: '100% Complete' },
  { key: 'missing_email', label: 'Missing Email' },
  { key: 'missing_phone', label: 'Missing Phone' },
  { key: 'needs_update', label: 'Manual Update' },
];

export default function LeadSheetPage({
  globalRegion,
  initialCompleteness = 'All',
  summary,
  onDataChanged,
  onLaunchCampaignWithLeads,
  notify,
}) {
  const { canManageCampaigns, isAdmin } = useAuth();
  const [leads, setLeads] = useState([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [totalLeadsCount, setTotalLeadsCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [completeness, setCompleteness] = useState(initialCompleteness);
  const [category, setCategory] = useState('All');
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);
  const [editingCell, setEditingCell] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newLead, setNewLead] = useState({
    business_name: '',
    contact_name: '',
    category: 'Gym & Fitness',
    region: globalRegion === 'All' ? 'India' : globalRegion,
    city: '',
    phone: '',
    email: '',
    instagram_handle: '',
    notes: '',
  });

  const fileInputRef = useRef(null);

  useEffect(() => {
    setCompleteness(initialCompleteness);
  }, [initialCompleteness]);

  useEffect(() => {
    setPage(1);
  }, [globalRegion, category, completeness, search, pageSize]);

  const loadLeads = async () => {
    const params = new URLSearchParams({
      region: globalRegion,
      category,
      completeness,
      search,
      page: String(page),
      limit: String(pageSize),
    });
    const res = await apiFetch(`/api/leads?${params.toString()}`);
    setLeads(res.leads || []);
    setTotalLeadsCount(res.total ?? res.count ?? (res.leads || []).length);
    setTotalPages(res.totalPages || 1);
  };

  useEffect(() => {
    loadLeads();
  }, [globalRegion, category, completeness, search, page, pageSize]);

  const saveInlineEdit = async () => {
    if (!editingCell) return;
    const { id, field, value } = editingCell;
    const current = leads.find((l) => l.id === id);
    setEditingCell(null);
    if (!current || String(current[field] || '') === String(value)) return;

    try {
      const updated = await apiFetch(`/api/leads/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ [field]: value }),
      });
      setLeads((prev) => prev.map((row) => (row.id === id ? updated : row)));
      onDataChanged?.();
      notify(`Saved ${field.replace('_', ' ')} for ${updated.business_name}`, 'success');
    } catch (err) {
      notify(err.message || 'Update failed', 'error');
    }
  };

  const handlePurgeDemo = async () => {
    try {
      const res = await apiFetch('/api/leads/purge-demo', { method: 'POST' });
      loadLeads();
      onDataChanged?.();
      notify(`Removed ${res.deletedCount} sample rows — 100% live data only!`, 'success');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleExcelUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    fd.append('region', globalRegion === 'All' ? 'India' : globalRegion);

    try {
      const res = await apiFetch('/api/leads/import-excel', { method: 'POST', body: fd });
      notify(`Excel synced: ${res.inserted} new added, ${res.updated} existing updated!`, 'success');
      loadLeads();
      onDataChanged?.();
    } catch (err) {
      notify(err.message || 'Excel import failed', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleAddLead = async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/leads', { method: 'POST', body: JSON.stringify(newLead) });
      setShowAddModal(false);
      setNewLead({
        business_name: '',
        contact_name: '',
        category: 'Gym & Fitness',
        region: globalRegion === 'All' ? 'India' : globalRegion,
        city: '',
        phone: '',
        email: '',
        instagram_handle: '',
        notes: '',
      });
      loadLeads();
      onDataChanged?.();
      notify('Lead saved to MongoDB Atlas', 'success');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleSingleDelete = async (lead) => {
    if (!window.confirm(`Delete "${lead.business_name}"?`)) return;
    try {
      await apiFetch(`/api/leads/${lead.id}`, { method: 'DELETE' });
      setSelectedIds((prev) => prev.filter((id) => id !== lead.id));
      loadLeads();
      onDataChanged?.();
      notify(`Deleted "${lead.business_name}"`, 'success');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    if (!window.confirm(`Delete ${selectedIds.length} selected leads?`)) return;
    try {
      await apiFetch('/api/leads/bulk-delete', {
        method: 'POST',
        body: JSON.stringify({ ids: selectedIds }),
      });
      setSelectedIds([]);
      loadLeads();
      onDataChanged?.();
      notify(`Deleted ${selectedIds.length} leads`, 'success');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const exportUrl = withTokenUrl(
    `/api/leads/export-excel?${new URLSearchParams({
      region: globalRegion,
      category,
      completeness,
      search,
    }).toString()}`
  );

  const st = summary?.leads || {};

  return (
    <div className="space-y-3.5">
      <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
        <div className="bg-white border border-slate-200/90 rounded-xl px-3.5 py-2.5">
          <div className="text-[10.5px] text-slate-500 font-medium">Total Contacts</div>
          <div className="text-[17px] font-bold text-slate-900 font-mono-num mt-0.5">{st.totalLeads || 0}</div>
          <div className="text-[10.5px] text-slate-400 truncate">
            {(summary?.regions || []).map((r) => `${r.name}: ${r.count}`).join(' • ') || 'All Markets'}
          </div>
        </div>

        <div
          onClick={() => setCompleteness('hot')}
          className="bg-orange-50/70 border border-orange-200 rounded-xl px-3.5 py-2.5 cursor-pointer hover:bg-orange-100/60"
        >
          <div className="text-[10.5px] text-orange-800 font-semibold flex items-center gap-1">
            <Flame className="w-3 h-3 text-orange-600" /> Hot / Engaged
          </div>
          <div className="text-[17px] font-bold text-orange-700 font-mono-num mt-0.5">{st.hotLeads || 0}</div>
          <div className="text-[10.5px] text-orange-700 underline">Clicked or Replied</div>
        </div>

        <div className="bg-white border border-emerald-200/90 rounded-xl px-3.5 py-2.5">
          <div className="text-[10.5px] text-emerald-700 font-medium">Campaign Ready</div>
          <div className="text-[17px] font-bold text-emerald-700 font-mono-num mt-0.5">{st.campaignReady || 0}</div>
          <div className="text-[10.5px] text-emerald-600/80">Valid Phone or Email</div>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-xl px-3.5 py-2.5">
          <div className="text-[10.5px] text-slate-600 font-medium flex items-center gap-1">
            <Phone className="w-3 h-3 text-emerald-600" /> Phone / WA
          </div>
          <div className="text-[17px] font-bold text-slate-900 font-mono-num mt-0.5">{st.withPhone || 0}</div>
          <div className="text-[10.5px] text-slate-400">Missing: {(st.totalLeads || 0) - (st.withPhone || 0)}</div>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-xl px-3.5 py-2.5">
          <div className="text-[10.5px] text-slate-600 font-medium flex items-center gap-1">
            <Mail className="w-3 h-3 text-blue-600" /> Email IDs
          </div>
          <div className="text-[17px] font-bold text-slate-900 font-mono-num mt-0.5">{st.withEmail || 0}</div>
          <div className="text-[10.5px] text-slate-400">Missing: {(st.totalLeads || 0) - (st.withEmail || 0)}</div>
        </div>

        <div
          onClick={() => setCompleteness('needs_update')}
          className="bg-amber-50/70 border border-amber-200 rounded-xl px-3.5 py-2.5 cursor-pointer hover:bg-amber-100/60"
        >
          <div className="text-[10.5px] text-amber-800 font-medium flex items-center gap-1">
            <AlertCircle className="w-3 h-3" /> Manual Update
          </div>
          <div className="text-[17px] font-bold text-amber-800 font-mono-num mt-0.5">{st.needsManualUpdate || 0}</div>
          <div className="text-[10.5px] text-amber-700 underline">Click to fill inline</div>
        </div>
      </div>

      <div className="bg-white border border-slate-200/90 rounded-xl shadow-xs overflow-hidden">
        <div className="p-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center flex-wrap gap-1">
            {COMPLETENESS_TABS.map((tab) => (
              <button
                key={tab.key}
                onClick={() => setCompleteness(tab.key)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition cursor-pointer ${
                  completeness === tab.key
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'bg-slate-100/80 text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center flex-wrap gap-2 ml-auto">
            {isAdmin && st.demoSeedCount > 0 && (
              <button
                onClick={handlePurgeDemo}
                className="px-2.5 py-1.5 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 text-[11px] font-medium flex items-center gap-1 cursor-pointer"
              >
                <Sparkles className="w-3 h-3" /> Purge {st.demoSeedCount} Sample Rows
              </button>
            )}

            <button
              onClick={() => setShowAddModal(true)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-[11.5px] font-medium flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Lead
            </button>

            {canManageCampaigns && (
              <button
                onClick={() =>
                  onLaunchCampaignWithLeads?.(selectedIds.length > 0 ? selectedIds : leads.map((l) => l.id))
                }
                className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11.5px] font-medium flex items-center gap-1.5 shadow-2xs cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                {selectedIds.length > 0
                  ? `Run Campaign (${selectedIds.length} Selected)`
                  : `Send Campaign (${leads.filter((l) => l.has_phone || l.has_email).length} Ready)`}
              </button>
            )}
          </div>
        </div>

        <div className="px-3.5 py-2 bg-slate-50/70 border-b border-slate-200/70 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-1 min-w-[240px]">
            <div className="relative flex-1 max-w-xs">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search business, city, phone, email..."
                className="w-full pl-8 pr-2.5 py-1 text-[11.5px] bg-white border border-slate-200 rounded-md focus:outline-none focus:border-indigo-500"
              />
            </div>

            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="px-2.5 py-1 text-[11.5px] bg-white border border-slate-200 rounded-md focus:outline-none focus:border-indigo-500"
            >
              <option value="All">All Categories</option>
              {(summary?.categories || []).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            {canManageCampaigns && selectedIds.length > 0 && (
              <button
                onClick={handleBulkDelete}
                className="px-2 py-1 rounded-md bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-medium flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" /> Delete ({selectedIds.length})
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleExcelUpload}
              className="hidden"
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-indigo-600" /> Import Excel
            </button>

            <a
              href={exportUrl}
              className="px-2.5 py-1 rounded-lg border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100/70 text-emerald-800 text-[11px] font-medium flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5 text-emerald-700" /> Export Excel (.xlsx)
            </a>
          </div>

          <div className="text-[11px] text-slate-500">
            💡 Click any <span className="font-medium text-slate-700 underline decoration-dotted">Contact, Phone, Email, or Note</span> cell to edit inline.
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-2 px-3 w-8">
                  <input
                    type="checkbox"
                    checked={leads.length > 0 && selectedIds.length === leads.length}
                    onChange={() =>
                      setSelectedIds(selectedIds.length === leads.length ? [] : leads.map((l) => l.id))
                    }
                    className="rounded border-slate-300"
                  />
                </th>
                <th className="py-2 px-2">Business & Category</th>
                <th className="py-2 px-2">Region / City</th>
                <th className="py-2 px-2">Contact Person</th>
                <th className="py-2 px-2">Phone / WhatsApp</th>
                <th className="py-2 px-2">Email ID</th>
                <th className="py-2 px-2">Status / Readiness</th>
                <th className="py-2 px-2">Notes / Engagement</th>
                <th className="py-2 pl-2 pr-3 text-right sticky right-0 bg-slate-50 shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.08)]">Quick Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-[12px]">
              {leads.map((lead) => {
                const isComplete = lead.has_phone && lead.has_email;
                const isPartial = !isComplete && (lead.has_phone || lead.has_email);
                const isHot = Boolean(lead.is_hot || lead.click_count > 0 || lead.status === 'replied');

                return (
                  <tr
                    key={lead.id}
                    className={`${isHot ? 'bg-orange-50/30 hover:bg-orange-50/60' : 'hover:bg-indigo-50/25'} transition-colors`}
                  >
                    <td className="py-2 px-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(lead.id)}
                        onChange={() =>
                          setSelectedIds((prev) =>
                            prev.includes(lead.id) ? prev.filter((x) => x !== lead.id) : [...prev, lead.id]
                          )
                        }
                        className="rounded border-slate-300"
                      />
                    </td>

                    <td className="py-2 px-2 max-w-[185px]">
                      <div className="font-semibold text-slate-900 truncate flex items-center gap-1" title={lead.business_name}>
                        {isHot && <Flame className="w-3.5 h-3.5 text-orange-600 shrink-0" />}
                        <span className="truncate">{lead.business_name}</span>
                      </div>
                      <div className="text-[10.5px] text-slate-500 flex items-center gap-1.5">
                        <span>{lead.category}</span>
                        {lead.instagram_handle && (
                          <span className="text-pink-600 font-medium">{lead.instagram_handle}</span>
                        )}
                      </div>
                    </td>

                    <td className="py-2 px-2 whitespace-nowrap">
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10.5px] font-medium bg-slate-100 text-slate-700">
                        {lead.region || '—'}
                      </span>
                      <div className="text-[11px] text-slate-500 mt-0.5 truncate max-w-[130px]" title={lead.city}>
                        {lead.city || '—'}
                      </div>
                    </td>

                    <td
                      onClick={() =>
                        setEditingCell({ id: lead.id, field: 'contact_name', value: lead.contact_name || '' })
                      }
                      className="py-2 px-2 cursor-text hover:bg-slate-100/70 rounded whitespace-nowrap"
                    >
                      {editingCell?.id === lead.id && editingCell?.field === 'contact_name' ? (
                        <input
                          autoFocus
                          value={editingCell.value}
                          onChange={(e) => setEditingCell({ ...editingCell, value: e.target.value })}
                          onBlur={saveInlineEdit}
                          onKeyDown={(e) => e.key === 'Enter' && saveInlineEdit()}
                          className="w-full px-1.5 py-0.5 text-[12px] bg-white border border-indigo-500 rounded focus:outline-none"
                        />
                      ) : lead.contact_name ? (
                        <span className="text-slate-700">{lead.contact_name}</span>
                      ) : (
                        <span className="text-[11px] text-slate-400 italic">+ Add name</span>
                      )}
                    </td>

                    <td
                      onClick={() => setEditingCell({ id: lead.id, field: 'phone', value: lead.phone || '' })}
                      className="py-2 px-2 cursor-text hover:bg-slate-100/70 rounded font-mono-num whitespace-nowrap"
                    >
                      {editingCell?.id === lead.id && editingCell?.field === 'phone' ? (
                        <input
                          autoFocus
                          placeholder="+9198..."
                          value={editingCell.value}
                          onChange={(e) => setEditingCell({ ...editingCell, value: e.target.value })}
                          onBlur={saveInlineEdit}
                          onKeyDown={(e) => e.key === 'Enter' && saveInlineEdit()}
                          className="w-36 px-1.5 py-0.5 text-[12px] bg-white border border-indigo-500 rounded focus:outline-none"
                        />
                      ) : lead.has_phone ? (
                        <span className="text-emerald-700 font-medium">{lead.phone}</span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200/80 text-[10.5px] font-sans">
                          + Add Phone
                        </span>
                      )}
                    </td>

                    <td
                      onClick={() => setEditingCell({ id: lead.id, field: 'email', value: lead.email || '' })}
                      className="py-2 px-2 cursor-text hover:bg-slate-100/70 rounded font-mono-num whitespace-nowrap"
                    >
                      {editingCell?.id === lead.id && editingCell?.field === 'email' ? (
                        <input
                          autoFocus
                          placeholder="name@company.com"
                          value={editingCell.value}
                          onChange={(e) => setEditingCell({ ...editingCell, value: e.target.value })}
                          onBlur={saveInlineEdit}
                          onKeyDown={(e) => e.key === 'Enter' && saveInlineEdit()}
                          className="w-44 px-1.5 py-0.5 text-[12px] bg-white border border-indigo-500 rounded focus:outline-none"
                        />
                      ) : lead.has_email ? (
                        <span className="text-slate-700 truncate block max-w-[155px]" title={lead.email}>
                          {lead.email}
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200/80 text-[10.5px] font-sans">
                          + Add Email ID
                        </span>
                      )}
                    </td>

                    <td className="py-2 px-2 whitespace-nowrap">
                      {isHot ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-orange-100 text-orange-800 border border-orange-300">
                          🔥 {lead.status === 'replied' ? 'Replied' : `Hot (${lead.click_count || 1} click)`}
                        </span>
                      ) : isComplete ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <CheckCircle2 className="w-3 h-3" /> Complete
                        </span>
                      ) : isPartial ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-blue-50 text-blue-700 border border-blue-200">
                          Ready (1 ch)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-amber-50 text-amber-800 border border-amber-200">
                          Manual Check
                        </span>
                      )}
                    </td>

                    <td
                      onClick={() => setEditingCell({ id: lead.id, field: 'notes', value: lead.notes || '' })}
                      className="py-2 px-2 cursor-text hover:bg-slate-100/70 rounded max-w-[150px]"
                    >
                      {editingCell?.id === lead.id && editingCell?.field === 'notes' ? (
                        <input
                          autoFocus
                          value={editingCell.value}
                          onChange={(e) => setEditingCell({ ...editingCell, value: e.target.value })}
                          onBlur={saveInlineEdit}
                          onKeyDown={(e) => e.key === 'Enter' && saveInlineEdit()}
                          className="w-full px-1.5 py-0.5 text-[11.5px] bg-white border border-indigo-500 rounded focus:outline-none"
                        />
                      ) : (
                        <span className="text-[11px] text-slate-500 truncate block" title={lead.notes}>
                          {lead.notes || 'Click to note...'}
                        </span>
                      )}
                    </td>

                    <td
                      className={`py-2 pl-2 pr-3 text-right whitespace-nowrap sticky right-0 shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.08)] ${
                        isHot ? 'bg-orange-50' : 'bg-white'
                      }`}
                    >
                      <div className="inline-flex items-center justify-end gap-1">
                        {lead.has_phone && (
                          <a
                            href={`https://wa.me/${lead.phone.replace(/[^\d]/g, '')}?text=${encodeURIComponent(
                              `Hello ${lead.business_name}, greetings from ${summary?.workspace?.companyName || 'Maventra Technologies'}!`
                            )}`}
                            target="_blank"
                            rel="noreferrer"
                            title="Open Direct WhatsApp Chat"
                            className="p-1 rounded hover:bg-emerald-50 text-emerald-600"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                          </a>
                        )}
                        <a
                          href={
                            lead.google_maps_url ||
                            `https://www.google.com/search?q=${encodeURIComponent(
                              `${lead.business_name} ${lead.city} contact email phone`
                            )}`
                          }
                          target="_blank"
                          rel="noreferrer"
                          title="Search Business on Google / Maps"
                          className="p-1 rounded hover:bg-slate-100 text-slate-500 hover:text-indigo-600"
                        >
                          <MapPin className="w-3.5 h-3.5" />
                        </a>
                        {lead.website && (
                          <a
                            href={lead.website.startsWith('http') ? lead.website : `https://${lead.website}`}
                            target="_blank"
                            rel="noreferrer"
                            title="Open Business Website"
                            className="p-1 rounded hover:bg-slate-100 text-slate-500 hover:text-indigo-600"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                        {canManageCampaigns && (
                          <button
                            type="button"
                            onClick={() => handleSingleDelete(lead)}
                            title="Delete Lead"
                            className="p-1 rounded hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}

              {leads.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-[12px] text-slate-400">
                    No leads match this filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer Bar */}
        <div className="px-3.5 py-2.5 bg-slate-50/70 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
          <div className="text-slate-500 font-mono-num">
            {totalLeadsCount === 0
              ? 'Showing 0 leads'
              : `Showing ${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, totalLeadsCount)} of ${totalLeadsCount} leads`}
          </div>

          <div className="flex items-center flex-wrap gap-2 ml-auto">
            <select
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
              className="px-2 py-1 text-[11px] bg-white border border-slate-200 rounded-md font-mono-num"
            >
              {[10, 15, 25, 50, 100].map((sz) => (
                <option key={sz} value={sz}>
                  {sz} / page
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 text-slate-700 font-medium cursor-pointer disabled:cursor-not-allowed"
              >
                Prev
              </button>

              {Array.from({ length: totalPages }, (_, i) => i + 1)
                .filter((pNum) => pNum === 1 || pNum === totalPages || Math.abs(pNum - page) <= 1)
                .reduce((acc, pNum, idx, arr) => {
                  if (idx > 0 && pNum - arr[idx - 1] > 1) acc.push('...');
                  acc.push(pNum);
                  return acc;
                }, [])
                .map((item, idx) =>
                  item === '...' ? (
                    <span key={`dots-${idx}`} className="px-1.5 text-slate-400">
                      ...
                    </span>
                  ) : (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setPage(item)}
                      className={`px-2.5 py-1 rounded-md border font-mono-num text-[11px] font-medium cursor-pointer ${
                        page === item
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {item}
                    </button>
                  )
                )}

              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 text-slate-700 font-medium cursor-pointer disabled:cursor-not-allowed"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      </div>

      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-[13.5px] font-semibold text-slate-900">Add New Lead Manually</h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddLead} className="p-4 space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="col-span-2">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Business Name *</label>
                  <input
                    required
                    value={newLead.business_name}
                    onChange={(e) => setNewLead({ ...newLead, business_name: e.target.value })}
                    placeholder="e.g. Gold's Gym Al Barsha"
                    className="w-full px-2.5 py-1.5 text-[12px] border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Region / Country</label>
                  <input
                    list="dynamic-regions-list"
                    value={newLead.region}
                    onChange={(e) => setNewLead({ ...newLead, region: e.target.value })}
                    placeholder="e.g. India, UK, Singapore..."
                    className="w-full px-2.5 py-1.5 text-[12px] border border-slate-200 rounded-lg"
                  />
                  <datalist id="dynamic-regions-list">
                    {(summary?.regions || []).map((r) => (
                      <option key={r.name} value={r.name} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">City / Area</label>
                  <input
                    value={newLead.city}
                    onChange={(e) => setNewLead({ ...newLead, city: e.target.value })}
                    placeholder="Mumbai / Bengaluru"
                    className="w-full px-2.5 py-1.5 text-[12px] border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Contact Person</label>
                  <input
                    value={newLead.contact_name}
                    onChange={(e) => setNewLead({ ...newLead, contact_name: e.target.value })}
                    placeholder="Owner / Manager"
                    className="w-full px-2.5 py-1.5 text-[12px] border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Category</label>
                  <input
                    value={newLead.category}
                    onChange={(e) => setNewLead({ ...newLead, category: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-[12px] border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Phone / WhatsApp</label>
                  <input
                    value={newLead.phone}
                    onChange={(e) => setNewLead({ ...newLead, phone: e.target.value })}
                    placeholder="+97150... or +9198..."
                    className="w-full px-2.5 py-1.5 text-[12px] border border-slate-200 rounded-lg font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Email ID</label>
                  <input
                    type="email"
                    value={newLead.email}
                    onChange={(e) => setNewLead({ ...newLead, email: e.target.value })}
                    placeholder="info@gym.com"
                    className="w-full px-2.5 py-1.5 text-[12px] border border-slate-200 rounded-lg font-mono-num"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-[12px] text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-lg bg-indigo-600 text-white text-[12px] font-medium cursor-pointer"
                >
                  Save Lead
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
