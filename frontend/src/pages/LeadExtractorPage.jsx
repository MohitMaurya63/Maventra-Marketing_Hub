import React, { useState, useEffect } from 'react';
import {
  Search,
  MapPin,
  Sparkles,
  Globe2,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Loader2,
  Phone,
  Mail,
  Building2,
  History,
  RotateCcw,
  Trash2,
  ExternalLink,
} from 'lucide-react';
import { apiFetch, withTokenUrl } from '../services/api';

export default function LeadExtractorPage({ globalRegion, summary, onLeadsUpdated, onOpenSheet, notify }) {
  const [query, setQuery] = useState('');
  const [location, setLocation] = useState('');
  const [region, setRegion] = useState(globalRegion === 'All' ? '' : globalRegion);
  const [limit, setLimit] = useState(35);
  const [crawlWebsites, setCrawlWebsites] = useState(true);
  const [loading, setLoading] = useState(false);
  const [lastResult, setLastResult] = useState(null);
  const [history, setHistory] = useState([]);
  const [selectedJobIds, setSelectedJobIds] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [schedCadence, setSchedCadence] = useState('weekly');
  const [autoLaunchCampaign, setAutoLaunchCampaign] = useState(true);
  const [savingSched, setSavingSched] = useState(false);
  const [historyPage, setHistoryPage] = useState(1);
  const historyPageSize = 10;

  const aiScraperCfg = (summary?.channels || []).find((c) => c.channel === 'ai_scraper')?.config || {};
  const activeEngineLabel = aiScraperCfg.serperApiKey
    ? 'Google Maps (Serper API)'
    : aiScraperCfg.googlePlacesApiKey
    ? 'Google Places Official API'
    : 'Live Maps + Website Contact Harvester';

  useEffect(() => {
    setRegion(globalRegion === 'All' ? '' : globalRegion);
  }, [globalRegion]);

  const loadHistory = async () => {
    try {
      const [rows, schedRows] = await Promise.all([
        apiFetch(`/api/scraper/history?region=${encodeURIComponent(globalRegion)}`),
        apiFetch(`/api/scraper/schedules?region=${encodeURIComponent(globalRegion)}`).catch(() => []),
      ]);
      setHistory(rows);
      setSchedules(schedRows || []);
      setHistoryPage(1);
    } catch {}
  };

  const handleCreateSchedule = async () => {
    if (!query.trim() || !location.trim()) {
      notify('Enter business category & target location above first', 'error');
      return;
    }
    setSavingSched(true);
    try {
      await apiFetch('/api/scraper/schedules', {
        method: 'POST',
        body: JSON.stringify({
          query: query.trim(),
          location: location.trim(),
          region: region.trim() || (globalRegion !== 'All' ? globalRegion : 'India'),
          limit,
          cadence: schedCadence,
          auto_launch_campaign: autoLaunchCampaign,
          campaign_channels: ['whatsapp', 'email'],
          campaign_mode: 'live',
          enable_drip: true,
        }),
      });
      await loadHistory();
      notify(`Auto-discovery scheduled (${schedCadence})!`, 'success');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSavingSched(false);
    }
  };

  const handleDeleteSchedule = async (id) => {
    try {
      await apiFetch(`/api/scraper/schedules/${id}`, { method: 'DELETE' });
      await loadHistory();
      notify('Scheduled extraction removed', 'success');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  useEffect(() => {
    loadHistory();
  }, [globalRegion]);

  const runSearch = async ({ q, loc, reg, lim, crawl }) => {
    if (!q.trim() || !loc.trim()) {
      notify('Enter both business category and target location', 'error');
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch('/api/scraper/discover', {
        method: 'POST',
        body: JSON.stringify({
          query: q.trim(),
          location: loc.trim(),
          region: reg,
          limit: Number(lim),
          crawlWebsites: crawl,
        }),
      });
      setLastResult(res);
      onLeadsUpdated?.();
      loadHistory();
      notify(`Extracted ${res.totalFound} businesses (${res.insertedCount} new saved)`, 'success');
    } catch (err) {
      notify(err.message || 'Search failed', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleDiscover = (e) => {
    e?.preventDefault();
    runSearch({ q: query, loc: location, reg: region, lim: limit, crawl: crawlWebsites });
  };

  const handleDeleteJob = async (jobId) => {
    try {
      await apiFetch(`/api/scraper/history/${jobId}`, { method: 'DELETE' });
      setSelectedJobIds((prev) => prev.filter((id) => id !== jobId));
      loadHistory();
      notify('Discovery run removed from history', 'success');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleBulkDeleteJobs = async (clearAll = false) => {
    if (!clearAll && selectedJobIds.length === 0) return;
    const msg = clearAll
      ? `Clear all discovery runs (${globalRegion})?`
      : `Delete ${selectedJobIds.length} selected discovery runs?`;
    if (!window.confirm(msg)) return;
    try {
      const res = await apiFetch('/api/scraper/history/bulk-delete', {
        method: 'POST',
        body: JSON.stringify(
          clearAll ? { clearAll: true, region: globalRegion } : { ids: selectedJobIds }
        ),
      });
      setSelectedJobIds([]);
      loadHistory();
      notify(`Deleted ${res.deletedCount || 0} discovery runs`, 'success');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleClearSchedules = async () => {
    if (!window.confirm(`Remove all ${schedules.length} auto-schedules?`)) return;
    try {
      await apiFetch('/api/scraper/schedules/bulk-delete', {
        method: 'POST',
        body: JSON.stringify({ clearAll: true, region: globalRegion }),
      });
      loadHistory();
      notify('All schedules removed', 'success');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  // Dynamic Quick Targets built solely from real DB history
  const dynamicTargets = [];
  const seenTarget = new Set();
  for (const job of history) {
    const key = `${job.query}|${job.location}|${job.region}`.toLowerCase();
    if (!seenTarget.has(key)) {
      seenTarget.add(key);
      dynamicTargets.push({
        label: `${job.query} in ${job.location}`,
        query: job.query,
        location: job.location,
        region: job.region,
      });
    }
    if (dynamicTargets.length >= 6) break;
  }
  const uniqueLocations = Array.from(new Set(history.map((h) => h.location).filter(Boolean)));

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200/90 rounded-xl shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-gradient-to-r from-slate-50 to-indigo-50/30">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center shadow-xs">
              <Sparkles className="w-3.5 h-3.5" />
            </div>
            <div>
              <h2 className="text-[13.5px] font-semibold text-slate-900 tracking-tight">
                AI & Live Maps Business Lead Extractor
              </h2>
              <p className="text-[11px] text-slate-500">
                Search local businesses, crawl websites for Email & Phone, and save straight into your Lead Sheet.
              </p>
            </div>
          </div>
          <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
            Engine: {activeEngineLabel}
          </span>
        </div>

        <form onSubmit={handleDiscover} className="p-4 space-y-3.5">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-3">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Business Category / Keyword
              </label>
              <div className="relative">
                <Building2 className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  list="extractor-categories"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Gym, Salon, Clinic, Retail..."
                  className="w-full pl-8 pr-2.5 py-1.5 text-[12px] bg-slate-50/70 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-indigo-500"
                />
                <datalist id="extractor-categories">
                  {(summary?.categories || []).map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
            </div>

            <div className="md:col-span-4">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Target Area / City
              </label>
              <div className="relative">
                <MapPin className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  list="extractor-locations"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Andheri West, Mumbai or Indiranagar, Bengaluru"
                  className="w-full pl-8 pr-2.5 py-1.5 text-[12px] bg-slate-50/70 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-indigo-500"
                />
                <datalist id="extractor-locations">
                  {uniqueLocations.map((loc) => (
                    <option key={loc} value={loc} />
                  ))}
                </datalist>
              </div>
            </div>

            <div className="md:col-span-2">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Market Region</label>
              <div className="relative">
                <Globe2 className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  list="extractor-regions"
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  placeholder="India, UK, Singapore..."
                  className="w-full pl-8 pr-2 py-1.5 text-[12px] bg-slate-50/70 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-indigo-500"
                />
                <datalist id="extractor-regions">
                  {(summary?.regions || []).map((r) => (
                    <option key={r.name} value={r.name} />
                  ))}
                </datalist>
              </div>
            </div>

            <div className="md:col-span-1">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Max Leads</label>
              <select
                value={limit}
                onChange={(e) => setLimit(Number(e.target.value))}
                className="w-full px-2 py-1.5 text-[12px] bg-slate-50/70 border border-slate-200 rounded-lg font-mono-num"
              >
                <option value={20}>20</option>
                <option value={35}>35</option>
                <option value={60}>60</option>
                <option value={100}>100</option>
                <option value={150}>150</option>
              </select>
            </div>

            <div className="md:col-span-2 flex items-end">
              <button
                type="submit"
                disabled={loading}
                className="w-full py-1.5 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-medium text-[12px] flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
              >
                {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                {loading ? 'Scanning...' : 'Extract Leads'}
              </button>
            </div>
          </div>

          <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center flex-wrap gap-1.5">
              {dynamicTargets.length > 0 && (
                <>
                  <span className="text-[10.5px] font-medium text-slate-400 uppercase tracking-wider mr-1">
                    Recent Targets:
                  </span>
                  {dynamicTargets.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => {
                        setQuery(p.query);
                        setLocation(p.location);
                        setRegion(p.region);
                      }}
                      className="px-2 py-0.5 rounded-md text-[11px] bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 text-slate-600 border border-slate-200/80 transition cursor-pointer"
                    >
                      {p.region} • {p.label}
                    </button>
                  ))}
                </>
              )}
            </div>

            <label className="flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={crawlWebsites}
                onChange={(e) => setCrawlWebsites(e.target.checked)}
                className="rounded border-slate-300"
              />
              Crawl Websites for Emails & Phones
            </label>
          </div>
        </form>
      </div>

      {/* Auto-Scheduled Lead Discovery (Daily / Weekly Cron) */}
      <div className="bg-white border border-slate-200/90 rounded-xl p-4 shadow-xs space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[12.5px] font-semibold text-slate-900">
              Auto-Scheduled Lead Discovery (Daily / Weekly Cron)
            </h3>
            <p className="text-[10.5px] text-slate-500">
              Automatically extract fresh leads for the category & city above on a recurring schedule.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-[11px] text-slate-700 font-medium cursor-pointer bg-indigo-50/70 border border-indigo-200/80 px-2.5 py-1 rounded-md">
              <input
                type="checkbox"
                checked={autoLaunchCampaign}
                onChange={(e) => setAutoLaunchCampaign(e.target.checked)}
                className="accent-indigo-600"
              />
              Auto-Pilot AI Campaign + Drip
            </label>
            <select
              value={schedCadence}
              onChange={(e) => setSchedCadence(e.target.value)}
              className="px-2 py-1 text-[11px] bg-slate-50 border border-slate-200 rounded-md font-medium"
            >
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
            </select>
            <button
              type="button"
              disabled={savingSched}
              onClick={handleCreateSchedule}
              className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold cursor-pointer"
            >
              {savingSched ? 'Saving...' : '+ Schedule Above Search'}
            </button>
            {schedules.length > 1 && (
              <button
                type="button"
                onClick={handleClearSchedules}
                className="px-2 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-semibold cursor-pointer"
              >
                Clear All
              </button>
            )}
          </div>
        </div>

        {schedules.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-1">
            {schedules.map((s) => (
              <div
                key={s.id}
                className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2 text-[11px]"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-slate-800 truncate">
                    {s.query} • {s.location}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    <span className="uppercase font-semibold text-indigo-600">{s.cadence}</span> • {s.region} • Next:{' '}
                    {new Date(s.next_run_at).toLocaleDateString()}
                    {s.auto_launch_campaign && (
                      <span className="ml-1.5 px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 font-semibold">
                        Auto-Pilot
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteSchedule(s.id)}
                  className="p-1 rounded text-slate-400 hover:text-rose-600 cursor-pointer"
                  title="Remove schedule"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Live Extraction Result + Preview Table */}
      {lastResult && (
        <div className="bg-white border border-indigo-200 rounded-xl p-4 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <h3 className="text-[13px] font-semibold text-slate-900">
                  Extraction Complete: "{lastResult.query}" near {lastResult.location} ({lastResult.region})
                </h3>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Engine: <span className="font-medium text-slate-700">{lastResult.engine}</span> • Duplicates skipped ({lastResult.duplicatesSkipped})
              </p>
            </div>

            <div className="flex items-center gap-2">
              <a
                href={withTokenUrl(`/api/leads/export-excel?region=${encodeURIComponent(lastResult.region)}`)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-[11.5px] font-medium"
              >
                Download Excel (.xlsx)
              </a>
              <button
                onClick={() => onOpenSheet?.('All')}
                className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11.5px] font-medium flex items-center gap-1.5 cursor-pointer"
              >
                Open in Lead Sheet <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/70">
              <div className="text-[10.5px] text-slate-500">Total Discovered</div>
              <div className="text-[16px] font-bold text-slate-900 font-mono-num">{lastResult.totalFound}</div>
            </div>
            <div className="p-2.5 rounded-lg bg-indigo-50/60 border border-indigo-200/70">
              <div className="text-[10.5px] text-indigo-700">New Saved</div>
              <div className="text-[16px] font-bold text-indigo-700 font-mono-num">+{lastResult.insertedCount}</div>
            </div>
            <div className="p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200/70">
              <div className="text-[10.5px] text-emerald-700 flex items-center gap-1">
                <Phone className="w-3 h-3" /> With Phone No.
              </div>
              <div className="text-[16px] font-bold text-emerald-700 font-mono-num">{lastResult.withPhone}</div>
            </div>
            <div className="p-2.5 rounded-lg bg-blue-50/70 border border-blue-200/70">
              <div className="text-[10.5px] text-blue-700 flex items-center gap-1">
                <Mail className="w-3 h-3" /> With Email ID
              </div>
              <div className="text-[16px] font-bold text-blue-700 font-mono-num">{lastResult.withEmail}</div>
            </div>
            <div
              onClick={() => onOpenSheet?.('needs_update')}
              className="p-2.5 rounded-lg bg-amber-50/80 border border-amber-200 cursor-pointer hover:bg-amber-100/70"
            >
              <div className="text-[10.5px] text-amber-800 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3" /> Needs Manual Update
              </div>
              <div className="text-[16px] font-bold text-amber-800 font-mono-num">{lastResult.missingInfoCount}</div>
            </div>
          </div>

          {(lastResult.leads || []).length > 0 && (
            <div className="overflow-x-auto border border-slate-200/80 rounded-lg">
              <table className="w-full text-left border-collapse text-[11.5px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-semibold uppercase text-slate-500">
                    <th className="py-1.5 px-3">Discovered Business</th>
                    <th className="py-1.5 px-3">City</th>
                    <th className="py-1.5 px-3">Phone</th>
                    <th className="py-1.5 px-3">Email</th>
                    <th className="py-1.5 px-3">Website</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lastResult.leads.slice(0, 8).map((l) => (
                    <tr key={l.id} className="hover:bg-slate-50/60">
                      <td className="py-1.5 px-3 font-semibold text-slate-900">{l.business_name}</td>
                      <td className="py-1.5 px-3 text-slate-600">{l.city || '—'}</td>
                      <td className="py-1.5 px-3 font-mono-num text-emerald-700">{l.phone || 'Missing'}</td>
                      <td className="py-1.5 px-3 font-mono-num text-blue-700">{l.email || 'Missing'}</td>
                      <td className="py-1.5 px-3">
                        {l.website ? (
                          <a
                            href={l.website.startsWith('http') ? l.website : `https://${l.website}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-indigo-600 hover:underline"
                          >
                            Visit <ExternalLink className="w-3 h-3" />
                          </a>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Region-Scoped Recent Discovery Runs */}
      <div className="bg-white border border-slate-200/90 rounded-xl shadow-xs overflow-hidden">
        <div className="px-4 py-2.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[12px] font-semibold text-slate-800">
            <History className="w-3.5 h-3.5 text-slate-400" />
            Recent Discovery Runs ({globalRegion === 'All' ? 'All Markets' : globalRegion})
          </div>
          <div className="flex items-center gap-2">
            {selectedJobIds.length > 0 && (
              <button
                type="button"
                onClick={() => handleBulkDeleteJobs(false)}
                className="px-2.5 py-1 rounded-md bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" /> Delete ({selectedJobIds.length})
              </button>
            )}
            {history.length > 0 && (
              <button
                type="button"
                onClick={() => handleBulkDeleteJobs(true)}
                className="px-2 py-1 rounded-md border border-slate-200 hover:bg-rose-50 text-slate-600 hover:text-rose-700 text-[11px] font-medium cursor-pointer"
              >
                Clear All
              </button>
            )}
            <span className="text-[11px] text-slate-400">{history.length} runs</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-2 pl-3.5 pr-1.5 w-7">
                  <input
                    type="checkbox"
                    checked={history.length > 0 && selectedJobIds.length === history.length}
                    onChange={() =>
                      setSelectedJobIds(
                        selectedJobIds.length === history.length ? [] : history.map((j) => j.id)
                      )
                    }
                    className="accent-indigo-600 cursor-pointer"
                  />
                </th>
                <th className="py-2 px-3">Keyword</th>
                <th className="py-2 px-3">Location</th>
                <th className="py-2 px-3">Region</th>
                <th className="py-2 px-3">Found</th>
                <th className="py-2 px-3">Saved</th>
                <th className="py-2 px-3">Phone</th>
                <th className="py-2 px-3">Email</th>
                <th className="py-2 px-3">Engine</th>
                <th className="py-2 px-3">Date</th>
                <th className="py-2 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-[12px]">
              {history
                .slice((historyPage - 1) * historyPageSize, historyPage * historyPageSize)
                .map((job) => (
                  <tr key={job.id} className="hover:bg-slate-50/70">
                    <td className="py-2 pl-3.5 pr-1.5">
                      <input
                        type="checkbox"
                        checked={selectedJobIds.includes(job.id)}
                        onChange={() =>
                          setSelectedJobIds((prev) =>
                            prev.includes(job.id) ? prev.filter((id) => id !== job.id) : [...prev, job.id]
                          )
                        }
                        className="accent-indigo-600 cursor-pointer"
                      />
                    </td>
                    <td className="py-2 px-3 font-medium text-slate-800">{job.query}</td>
                    <td className="py-2 px-3 text-slate-600">{job.location}</td>
                    <td className="py-2 px-3">
                      <span className="px-1.5 py-0.5 rounded text-[10.5px] font-medium bg-slate-100 text-slate-700">
                        {job.region}
                      </span>
                    </td>
                    <td className="py-2 px-3 font-mono-num text-slate-700">{job.total_found}</td>
                    <td className="py-2 px-3 font-mono-num font-semibold text-indigo-600">+{job.inserted_count}</td>
                    <td className="py-2 px-3 font-mono-num text-emerald-600">{job.with_phone}</td>
                    <td className="py-2 px-3 font-mono-num text-blue-600">{job.with_email}</td>
                    <td className="py-2 px-3 text-[11px] text-slate-500">{job.engine}</td>
                    <td className="py-2 px-3 text-[10.5px] font-mono-num text-slate-400">
                      {job.created_at ? new Date(job.created_at).toLocaleDateString() : '—'}
                    </td>
                    <td className="py-2 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() => {
                            setQuery(job.query);
                            setLocation(job.location);
                            setRegion(job.region);
                            runSearch({
                              q: job.query,
                              loc: job.location,
                              reg: job.region,
                              lim: limit,
                              crawl: crawlWebsites,
                            });
                          }}
                          title="Re-Run This Search"
                          className="p-1 rounded hover:bg-indigo-50 text-slate-500 hover:text-indigo-600 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenSheet?.('All')}
                          title="View Leads in Sheet"
                          className="p-1 rounded hover:bg-slate-100 text-slate-500 hover:text-slate-800 cursor-pointer"
                        >
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteJob(job.id)}
                          title="Delete Run from History"
                          className="p-1 rounded hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}

              {history.length === 0 && (
                <tr>
                  <td colSpan={11} className="py-6 text-center text-[11.5px] text-slate-400">
                    No discovery runs for this market yet. Enter a keyword & city above and click Extract Leads!
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {history.length > historyPageSize && (
          <div className="px-4 py-2 bg-slate-50/70 border-t border-slate-200/80 flex items-center justify-between text-[11px]">
            <span className="text-slate-500 font-mono-num">
              Page {historyPage} of {Math.ceil(history.length / historyPageSize)} ({history.length} runs)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={historyPage <= 1}
                onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
                className="px-2.5 py-1 rounded border border-slate-200 bg-white disabled:opacity-40 cursor-pointer"
              >
                Prev
              </button>
              <button
                type="button"
                disabled={historyPage >= Math.ceil(history.length / historyPageSize)}
                onClick={() => setHistoryPage((p) => p + 1)}
                className="px-2.5 py-1 rounded border border-slate-200 bg-white disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
