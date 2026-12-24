import React, { useState, useEffect, useMemo } from 'react';
import {
  LayoutDashboard,
  Search,
  Table2,
  Send,
  Settings2,
  Users,
  Sparkles,
  Flame,
  Globe,
  FileSpreadsheet,
  Plus,
  Trash2,
  X,
  MessageSquareMore,
  BarChart3,
} from 'lucide-react';
import { apiFetch, withTokenUrl } from './services/api';
import { useAuth } from './context/AuthContext';
import LoginPage from './components/auth/LoginPage';
import Sidebar from './components/layout/Sidebar';
import OverviewPage from './pages/OverviewPage';
import LeadExtractorPage from './pages/LeadExtractorPage';
import LeadSheetPage from './pages/LeadSheetPage';
import CampaignStudioPage from './pages/CampaignStudioPage';
import ChannelsAndWebhooksPage from './pages/ChannelsAndWebhooksPage';
import TeamUsersPage from './pages/TeamUsersPage';
import InboxAndDealsPage from './pages/InboxAndDealsPage';

export default function App() {
  const { user, loadingAuth, logout, canManageCampaigns, isAdmin } = useAuth();
  const [activeTab, setActiveTab] = useState('overview');
  const [globalRegion, setGlobalRegion] = useState('All');
  const [summary, setSummary] = useState(null);
  const [sheetFilter, setSheetFilter] = useState('All');
  const [preselectedLeadIds, setPreselectedLeadIds] = useState([]);
  const [toast, setToast] = useState(null);
  const [showMarketsModal, setShowMarketsModal] = useState(false);
  const [marketForm, setMarketForm] = useState({ name: '', dial_code: '', timezone: 'Asia/Dubai' });
  const [savingMarket, setSavingMarket] = useState(false);
  const [worldCatalog, setWorldCatalog] = useState({ countries: [], timezones: [] });

  const notify = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3400);
  };

  // Strictly separated role navigation items
  const navItems = useMemo(() => {
    const items = [];
    if (canManageCampaigns) {
      items.push({ id: 'overview', label: 'Dashboard', icon: LayoutDashboard });
      items.push({ id: 'analytics', label: 'Analytics & Funnel', icon: BarChart3 });
      items.push({ id: 'extractor', label: '1. Google / AI Lead Finder', icon: Search });
    }
    items.push({ id: 'sheet', label: '2. Lead Sheet & Excel', icon: Table2 });
    items.push({ id: 'inbox', label: 'Inbox & Demo Pipeline', icon: MessageSquareMore });
    if (canManageCampaigns) {
      items.push({ id: 'campaigns', label: '3. Campaign, Schedule & Drip', icon: Send });
      items.push({ id: 'channels', label: '4. WA QR & Meta Webhooks', icon: Settings2 });
    }
    if (isAdmin) {
      items.push({ id: 'users', label: '5. Team & Roles (RBAC)', icon: Users });
    }
    return items;
  }, [canManageCampaigns, isAdmin]);

  useEffect(() => {
    if (user?.assigned_region && user.assigned_region !== 'All') {
      setGlobalRegion(user.assigned_region);
    }
    if (user?.role === 'telecaller') {
      setActiveTab('sheet');
    }
  }, [user]);

  const fetchSummary = async () => {
    if (!user) return;
    try {
      const data = await apiFetch(`/api/dashboard/summary?region=${encodeURIComponent(globalRegion)}`);
      setSummary(data);
    } catch { }
  };

  useEffect(() => {
    fetchSummary();
  }, [user, globalRegion]);

  useEffect(() => {
    if (!showMarketsModal || worldCatalog.countries.length > 0) return;
    apiFetch('/api/markets/world-catalog')
      .then((res) => {
        if (res?.countries) setWorldCatalog(res);
      })
      .catch(() => { });
  }, [showMarketsModal, worldCatalog.countries.length]);

  if (loadingAuth) {
    return (
      <div className="min-h-screen bg-[#070B14] relative overflow-hidden flex flex-col items-center justify-center p-6 select-none">
        {/* Ambient radial glows */}
        <div className="w-72 h-72 rounded-full bg-indigo-600/20 blur-3xl absolute -top-16 -left-16 animate-pulse pointer-events-none" />
        <div className="w-72 h-72 rounded-full bg-emerald-500/15 blur-3xl absolute -bottom-16 -right-16 animate-pulse pointer-events-none" />

        {/* Orbital Hub Emblem */}
        <div className="relative flex items-center justify-center w-28 h-28 mb-5">
          <div className="absolute inset-0 rounded-full border border-dashed border-indigo-400/35 animate-spin" style={{ animationDuration: '8s' }} />
          <div className="absolute inset-2 rounded-full border-2 border-transparent border-t-emerald-400 border-r-indigo-400 animate-orbit-reverse" />
          <div className="absolute inset-4 rounded-full bg-indigo-500/10 blur-md animate-pulse" />
          <div className="relative w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-500 via-violet-500 to-emerald-500 p-[1px] shadow-xl shadow-indigo-500/30">
            <div className="w-full h-full rounded-2xl bg-slate-950/30 backdrop-blur-xs flex items-center justify-center text-white font-extrabold text-[22px] tracking-tight">
              J
            </div>
          </div>
        </div>

        {/* Brand & Shimmer Bar */}
        <div className="text-center space-y-1.5 z-10">
          <div className="text-[16px] font-bold text-white tracking-tight flex items-center justify-center gap-2">
            <span>{summary?.workspace?.companyName || 'Maventra Technologies'}</span>
            <span className="px-1.5 py-0.5 rounded bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 text-[9.5px] font-semibold uppercase tracking-wider">
              Enterprise
            </span>
          </div>
          <div className="text-[11.5px] text-slate-400">
            Connecting Markets, Channels & AI Engine...
          </div>
        </div>

        {/* Animated Shimmer Progress */}
        <div className="w-48 h-1 bg-slate-800/90 rounded-full overflow-hidden mt-4 z-10">
          <div className="w-20 h-full rounded-full bg-gradient-to-r from-indigo-500 via-emerald-400 to-indigo-500 animate-shimmer-slide" />
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  const openSheetWithFilter = (completenessFilter = 'All') => {
    setSheetFilter(completenessFilter);
    setActiveTab('sheet');
  };

  const handleLaunchCampaignFromSheet = (ids = []) => {
    setPreselectedLeadIds(ids);
    setActiveTab('campaigns');
  };

  const st = summary?.leads || {};
  const waQr = summary?.whatsappQr || {};
  const dynamicRegions = summary?.regions || [];
  const lockedRegion = user?.assigned_region && user.assigned_region !== 'All';

  const handleSaveMarket = async (e) => {
    e.preventDefault();
    if (!marketForm.name.trim()) return;
    setSavingMarket(true);
    try {
      await apiFetch('/api/markets', {
        method: 'POST',
        body: JSON.stringify(marketForm),
      });
      setMarketForm({ name: '', dial_code: '', timezone: 'Asia/Kolkata' });
      await fetchSummary();
      notify(`Market "${marketForm.name.trim()}" saved!`, 'success');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSavingMarket(false);
    }
  };

  const handleDeleteMarket = async (marketName) => {
    try {
      await apiFetch(`/api/markets/${encodeURIComponent(marketName)}`, { method: 'DELETE' });
      if (globalRegion === marketName) setGlobalRegion('All');
      await fetchSummary();
      notify(`Market "${marketName}" removed`, 'success');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  return (
    <div className="h-screen overflow-hidden flex bg-[#F8FAFC] text-slate-900">
      <Sidebar
        navItems={navItems}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        summary={summary}
        user={user}
        onLogout={logout}
      />

      <div className="flex-1 flex flex-col h-screen overflow-hidden min-w-0">
        <header className="h-12 bg-white border-b border-slate-200/80 px-5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <h1 className="text-[14px] font-bold text-slate-900 tracking-tight truncate">
              {navItems.find((n) => n.id === activeTab)?.label || 'Workspace'}
            </h1>
            <div className="hidden sm:flex items-center gap-1.5">
              <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-100 border border-slate-200/80 text-[11px] font-medium text-slate-700">
                <Globe className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                <select
                  value={globalRegion}
                  disabled={Boolean(lockedRegion)}
                  onChange={(e) => setGlobalRegion(e.target.value)}
                  className="bg-transparent text-[11px] font-semibold text-slate-800 focus:outline-none cursor-pointer disabled:cursor-not-allowed"
                  title="Filter workspace by Target Market"
                >
                  <option value="All">All Markets ({st.totalLeads || 0} Leads)</option>
                  {dynamicRegions.map((r) => (
                    <option key={r.name} value={r.name}>
                      {r.name} ({r.count} Leads){r.dial_code ? ` • ${r.dial_code}` : ''}
                    </option>
                  ))}
                </select>
              </div>
              {canManageCampaigns && !lockedRegion && (
                <button
                  type="button"
                  onClick={() => setShowMarketsModal(true)}
                  className="px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-indigo-700 text-[10.5px] font-semibold flex items-center gap-1 cursor-pointer transition"
                  title="Add or Manage Target Markets"
                >
                  <Plus className="w-3 h-3" /> Markets
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {st.hotLeads > 0 && (
              <button
                onClick={() => openSheetWithFilter('hot')}
                className="px-2.5 py-1 rounded-lg bg-orange-50 hover:bg-orange-100 text-orange-800 border border-orange-200 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Flame className="w-3 h-3 text-orange-600" /> {st.hotLeads} Hot Leads
              </button>
            )}
            <a
              href={withTokenUrl(`/api/leads/export-excel?region=${encodeURIComponent(globalRegion)}`)}
              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-[11px] font-medium flex items-center gap-1.5"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              Export Excel
            </a>
            {canManageCampaigns && (
              <button
                onClick={() => setActiveTab('extractor')}
                className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-medium flex items-center gap-1 cursor-pointer"
              >
                <Sparkles className="w-3 h-3" />
                Extract Leads
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-5">
          <div className="max-w-[1440px] w-full mx-auto space-y-4">
            {(activeTab === 'overview' || activeTab === 'analytics') && (
              <OverviewPage
                initialView={activeTab === 'analytics' ? 'analytics' : 'dashboard'}
                summary={summary}
                globalRegion={globalRegion}
                canManageCampaigns={canManageCampaigns}
                setActiveTab={setActiveTab}
                openSheetWithFilter={openSheetWithFilter}
                onRefresh={fetchSummary}
              />
            )}

            {activeTab === 'extractor' && canManageCampaigns && (
              <LeadExtractorPage
                globalRegion={globalRegion}
                summary={summary}
                onLeadsUpdated={fetchSummary}
                onOpenSheet={openSheetWithFilter}
                notify={notify}
              />
            )}

            {activeTab === 'sheet' && (
              <LeadSheetPage
                globalRegion={globalRegion}
                initialCompleteness={sheetFilter}
                summary={summary}
                onDataChanged={fetchSummary}
                onLaunchCampaignWithLeads={handleLaunchCampaignFromSheet}
                notify={notify}
              />
            )}

            {activeTab === 'inbox' && (
              <InboxAndDealsPage
                globalRegion={globalRegion}
                summary={summary}
                notify={notify}
                onDataChanged={fetchSummary}
              />
            )}

            {activeTab === 'campaigns' && canManageCampaigns && (
              <CampaignStudioPage
                globalRegion={globalRegion}
                summary={summary}
                whatsappQrStatus={waQr}
                preselectedLeadIds={preselectedLeadIds}
                onClearPreselected={() => setPreselectedLeadIds([])}
                onCampaignUpdated={fetchSummary}
                notify={notify}
              />
            )}

            {activeTab === 'channels' && canManageCampaigns && (
              <ChannelsAndWebhooksPage
                globalRegion={globalRegion}
                summary={summary}
                onOpenSheet={openSheetWithFilter}
                notify={notify}
                onSaved={fetchSummary}
              />
            )}

            {activeTab === 'users' && isAdmin && <TeamUsersPage summary={summary} notify={notify} />}
          </div>
        </main>
      </div>

      {showMarketsModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-indigo-600" />
                <div>
                  <h3 className="text-[13.5px] font-bold text-slate-900 leading-none">
                    Manage Target Markets & Countries
                  </h3>
                  <p className="text-[10.5px] text-slate-500 mt-0.5">
                    Select any country worldwide to auto-configure dial code & timezone.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowMarketsModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {dynamicRegions.map((m) => (
                  <div
                    key={m.name}
                    className="px-3.5 py-2.5 rounded-xl bg-slate-50/90 border border-slate-200/80 flex items-center justify-between gap-3 text-[12px]"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 flex items-center gap-2">
                        <span>{m.name}</span>
                        {m.dial_code && (
                          <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200/70 text-[10.5px] font-mono-num">
                            {m.dial_code}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {m.timezone || 'Asia/Dubai'} • <span className="font-mono-num font-medium">{m.count}</span> leads
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setGlobalRegion(m.name);
                          setShowMarketsModal(false);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-indigo-300 hover:text-indigo-700 text-[11px] font-semibold text-slate-700 cursor-pointer transition"
                      >
                        Filter
                      </button>
                      {isAdmin && m.isManaged && (
                        <button
                          type="button"
                          onClick={() => handleDeleteMarket(m.name)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer transition"
                          title={`Remove ${m.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <form onSubmit={handleSaveMarket} className="pt-3.5 border-t border-slate-100 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold text-slate-800">Add / Update Market</span>
                  <span className="text-[10.5px] text-slate-400">
                    {worldCatalog.countries.length > 0
                      ? `${worldCatalog.countries.length} countries loaded`
                      : 'Loading world countries...'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <div className="sm:col-span-12">
                    <label className="block text-[10.5px] font-medium text-slate-600 mb-1">
                      Select Country (All World)
                    </label>
                    <select
                      required
                      value={marketForm.name}
                      onChange={(e) => {
                        const chosenName = e.target.value;
                        const found = worldCatalog.countries.find((c) => c.name === chosenName);
                        setMarketForm({
                          name: chosenName,
                          dial_code: found?.dial_code || marketForm.dial_code,
                          timezone: found?.timezone || marketForm.timezone,
                        });
                      }}
                      className="w-full px-3 py-2 text-[12px] bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-indigo-500"
                    >
                      <option value="">-- Choose any country worldwide --</option>
                      {worldCatalog.countries.map((c) => (
                        <option key={`${c.code}-${c.name}`} value={c.name}>
                          {c.fullName} ({c.dial_code})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-4">
                    <label className="block text-[10.5px] font-medium text-slate-600 mb-1">Dial Code</label>
                    <input
                      value={marketForm.dial_code}
                      onChange={(e) => setMarketForm((p) => ({ ...p, dial_code: e.target.value }))}
                      placeholder="+966"
                      className="w-full px-3 py-2 text-[12px] bg-slate-50 border border-slate-200 rounded-lg font-mono-num focus:bg-white focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div className="sm:col-span-8">
                    <label className="block text-[10.5px] font-medium text-slate-600 mb-1">Timezone</label>
                    <select
                      value={marketForm.timezone}
                      onChange={(e) => setMarketForm((p) => ({ ...p, timezone: e.target.value }))}
                      className="w-full px-3 py-2 text-[12px] bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-indigo-500"
                    >
                      {(worldCatalog.timezones.length > 0
                        ? worldCatalog.timezones
                        : ['Asia/Dubai', 'Asia/Kolkata', 'Asia/Riyadh', 'Europe/London', 'America/New_York', 'UTC']
                      ).map((tz) => (
                        <option key={tz} value={tz}>
                          {tz}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowMarketsModal(false)}
                    className="px-3.5 py-1.5 rounded-lg border border-slate-200 text-[11.5px] font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    disabled={savingMarket || !marketForm.name}
                    className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11.5px] font-semibold cursor-pointer disabled:opacity-60"
                  >
                    {savingMarket ? 'Saving...' : 'Save Market'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div
          className={`fixed bottom-4 right-4 z-50 px-3.5 py-2 rounded-lg shadow-lg border text-[12px] font-medium flex items-center gap-2 ${toast.type === 'error'
            ? 'bg-rose-950 text-rose-100 border-rose-800'
            : 'bg-slate-900 text-white border-slate-700'
            }`}
        >
          <span className={`w-2 h-2 rounded-full ${toast.type === 'error' ? 'bg-rose-400' : 'bg-emerald-400'}`} />
          {toast.msg}
        </div>
      )}
    </div>
  );
}
