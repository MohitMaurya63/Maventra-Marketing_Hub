import React, { useState, useEffect, useCallback } from 'react';
import {
  QrCode,
  ArrowRight,
  Flame,
  CheckCircle2,
  AlertTriangle,
  Zap,
  CalendarClock,
  Repeat,
  Webhook,
  RefreshCw,
  BarChart3,
  Radio,
  Search,
  TrendingUp,
  MapPin,
  Users,
  Activity,
  Loader2,
} from 'lucide-react';
import { apiFetch } from '../services/api';

export default function OverviewPage({
  summary,
  globalRegion = 'All',
  canManageCampaigns,
  setActiveTab,
  openSheetWithFilter,
  onRefresh,
}) {
  const [subView, setSubView] = useState('dashboard'); // 'dashboard' | 'analytics'
  const [days, setDays] = useState(14);
  const [analytics, setAnalytics] = useState(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);

  const loadAnalytics = useCallback(async () => {
    if (!canManageCampaigns) return;
    setLoadingAnalytics(true);
    try {
      const data = await apiFetch(
        `/api/dashboard/analytics?region=${encodeURIComponent(globalRegion)}&days=${days}`
      );
      setAnalytics(data);
    } catch {
      // handled gracefully
    } finally {
      setLoadingAnalytics(false);
    }
  }, [canManageCampaigns, globalRegion, days]);

  useEffect(() => {
    if (subView === 'analytics') {
      loadAnalytics();
    }
  }, [subView, loadAnalytics]);

  const st = summary?.leads || {};
  const campSt = summary?.campaigns || {};
  const waQr = summary?.whatsappQr || {};
  const regions = summary?.regions || [];
  const categories = summary?.categoryBreakdown || [];
  const recentScrapes = summary?.recentScrapes || [];
  const recentCampaigns = summary?.recentCampaigns || [];
  const channels = (summary?.channels || []).filter((c) => c.channel !== 'ai_scraper');

  const total = st.totalLeads || 0;
  const readyPct = total ? Math.round(((st.campaignReady || 0) / total) * 100) : 0;
  const phonePct = total ? Math.round(((st.withPhone || 0) / total) * 100) : 0;
  const emailPct = total ? Math.round(((st.withEmail || 0) / total) * 100) : 0;

  const missingPhone = Math.max(0, total - (st.withPhone || 0));
  const missingEmail = Math.max(0, total - (st.withEmail || 0));
  const latestScrape = recentScrapes[0];

  const scopeSubtitle =
    globalRegion === 'All'
      ? regions.map((r) => `${r.name}: ${r.count}`).join(' • ') || 'All Markets'
      : `${globalRegion} Market • ${categories.length} Categories`;

  const funnel = analytics?.funnel || {};
  const timeline = analytics?.timeline || [];
  const maxTimelineVal = Math.max(
    1,
    ...timeline.map((t) => Math.max(t.leadsAdded || 0, t.messagesSent || 0))
  );

  const funnelSteps = [
    {
      label: 'Total Leads Extracted',
      value: funnel.totalLeads || 0,
      color: 'bg-slate-700',
      filter: 'All',
    },
    {
      label: 'Campaign Ready (Phone/Email)',
      value: funnel.campaignReady || 0,
      color: 'bg-emerald-600',
      filter: 'ready',
    },
    {
      label: 'Outreach Contacted',
      value: funnel.contacted || 0,
      color: 'bg-indigo-600',
      filter: 'All',
    },
    {
      label: 'Opened / Engaged',
      value: funnel.engaged || 0,
      color: 'bg-blue-600',
      filter: 'hot',
    },
    {
      label: 'Hot Leads (Clicked / Replied)',
      value: funnel.hotLeads || 0,
      color: 'bg-orange-500',
      filter: 'hot',
    },
  ];
  const funnelMax = Math.max(1, funnelSteps[0].value);

  return (
    <div className="space-y-4">
      {/* Unified Header Bar with Operational Dashboard <-> Analytics & Funnel Switcher */}
      <div className="bg-white border border-slate-200/90 rounded-xl px-4 py-3 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="inline-flex bg-slate-100 p-0.5 rounded-lg border border-slate-200/80">
            <button
              type="button"
              onClick={() => setSubView('dashboard')}
              className={`px-3 py-1 rounded-md text-[11.5px] font-semibold flex items-center gap-1.5 cursor-pointer transition ${
                subView === 'dashboard'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Activity className="w-3.5 h-3.5 text-indigo-600" />
              Operational Dashboard
            </button>
            <button
              type="button"
              onClick={() => setSubView('analytics')}
              className={`px-3 py-1 rounded-md text-[11.5px] font-semibold flex items-center gap-1.5 cursor-pointer transition ${
                subView === 'analytics'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
              Analytics & Conversion Funnel
            </button>
          </div>

          <span className="text-[10.5px] font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md">
            Scope: {globalRegion === 'All' ? 'All Markets' : globalRegion}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {subView === 'analytics' && (
            <select
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-700"
            >
              <option value={7}>Last 7 Days</option>
              <option value={14}>Last 14 Days</option>
              <option value={30}>Last 30 Days</option>
            </select>
          )}
          <button
            type="button"
            onClick={() => {
              onRefresh?.();
              if (subView === 'analytics') loadAnalytics();
            }}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-[11.5px] font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingAnalytics ? 'animate-spin' : ''}`} /> Refresh
          </button>
          {canManageCampaigns && (
            <button
              onClick={() => setActiveTab('channels')}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11.5px] font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <QrCode className="w-3.5 h-3.5" /> WhatsApp QR & Webhooks <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {subView === 'dashboard' ? (
        <>
          {/* Live 4-Step Pipeline */}
          <div className="bg-white border border-slate-200/90 rounded-xl p-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="text-[14px] font-bold text-slate-900">
                  Maventra Technologies — Automated Lead-to-Conversion Pipeline
                </h2>
                <p className="text-[11px] text-slate-500">
                  Real-time operational status across discovery, enrichment, outreach, and hot-lead capture.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSubView('analytics')}
                className="text-[11.5px] font-semibold text-indigo-600 hover:underline flex items-center gap-1 cursor-pointer"
              >
                Open Funnel & Channel Analytics <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              {[
                {
                  step: 'STEP 01',
                  title: 'Lead Discovery Engine',
                  desc: latestScrape
                    ? `${recentScrapes.length} recent runs • ${total} leads across ${categories.length} categories. Last: "${latestScrape.query}" in ${latestScrape.location}.`
                    : `${total} leads in database across ${categories.length} categories. Run a live Maps & Web search.`,
                  action: () => setActiveTab(canManageCampaigns ? 'extractor' : 'sheet'),
                  cta: canManageCampaigns ? 'Open Extractor →' : 'View Sheet →',
                },
                {
                  step: 'STEP 02',
                  title: 'Lead Sheet & Telecaller Desk',
                  desc: `${st.campaignReady || 0} campaign-ready (${st.withPhone || 0} Phone • ${st.withEmail || 0} Email). ${st.needsManualUpdate || 0} pending manual update.`,
                  action: () => openSheetWithFilter('All'),
                  cta: 'Open Lead Sheet →',
                },
                {
                  step: 'STEP 03',
                  title: 'Schedule & Anti-Ban Queue',
                  desc: `${campSt.totalCampaigns || 0} campaigns (${campSt.runningCampaigns || 0} running • ${campSt.scheduledCampaigns || 0} scheduled) • ${campSt.totalMessagesSent || 0} sent 1-by-1.`,
                  action: () => setActiveTab(canManageCampaigns ? 'campaigns' : 'sheet'),
                  cta: 'Campaign Studio →',
                },
                {
                  step: 'STEP 04',
                  title: 'Drip Follow-Ups & Hot Leads',
                  desc: `${st.hotLeads || 0} Hot / Replied leads • ${campSt.totalClicks || 0} CTA clicks • ${campSt.totalDripSent || 0} drip follow-ups.`,
                  action: () => openSheetWithFilter('hot'),
                  cta: 'View Hot Leads →',
                },
              ].map((card) => (
                <div
                  key={card.step}
                  onClick={card.action}
                  className="p-3 rounded-xl bg-slate-50/80 hover:bg-indigo-50/40 border border-slate-200/80 hover:border-indigo-200 transition cursor-pointer flex flex-col justify-between"
                >
                  <div>
                    <div className="text-[10px] font-mono-num font-semibold text-indigo-600">{card.step}</div>
                    <div className="text-[12.5px] font-semibold text-slate-900 mt-0.5">{card.title}</div>
                    <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">{card.desc}</p>
                  </div>
                  <div className="text-[11px] font-semibold text-indigo-600 mt-2.5">{card.cta}</div>
                </div>
              ))}
            </div>
          </div>

          {/* 6 Fully Clickable Dynamic KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
            <div
              onClick={() => openSheetWithFilter('All')}
              className="bg-white border border-slate-200/90 hover:border-indigo-300 rounded-xl p-3.5 cursor-pointer transition"
            >
              <div className="text-[11px] text-slate-500">Total Database Leads</div>
              <div className="text-[20px] font-bold text-slate-900 font-mono-num mt-1">{total}</div>
              <div className="text-[10.5px] text-slate-400 mt-0.5 truncate" title={scopeSubtitle}>
                {scopeSubtitle}
              </div>
            </div>

            <div
              onClick={() => openSheetWithFilter('hot')}
              className="bg-orange-50/70 border border-orange-200 rounded-xl p-3.5 cursor-pointer hover:bg-orange-100/60 transition"
            >
              <div className="text-[11px] text-orange-800 font-semibold flex items-center gap-1">
                <Flame className="w-3.5 h-3.5 text-orange-600" /> Hot / Engaged
              </div>
              <div className="text-[20px] font-bold text-orange-700 font-mono-num mt-1">{st.hotLeads || 0}</div>
              <div className="text-[10.5px] text-orange-700 underline mt-0.5">Clicked / Replied / Social →</div>
            </div>

            <div
              onClick={() => openSheetWithFilter('ready')}
              className="bg-white border border-slate-200/90 hover:border-emerald-300 rounded-xl p-3.5 cursor-pointer transition"
            >
              <div className="text-[11px] text-emerald-700 font-medium flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> Campaign Ready
              </div>
              <div className="text-[20px] font-bold text-emerald-700 font-mono-num mt-1">{st.campaignReady || 0}</div>
              <div className="text-[10.5px] text-slate-400 mt-0.5">
                {st.withPhone || 0} Phone • {st.withEmail || 0} Email
              </div>
            </div>

            <div
              onClick={() => openSheetWithFilter('needs_update')}
              className="bg-amber-50/60 border border-amber-200 rounded-xl p-3.5 cursor-pointer hover:bg-amber-100/50 transition"
            >
              <div className="text-[11px] text-amber-800 font-medium flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5" /> Manual Update
              </div>
              <div className="text-[20px] font-bold text-amber-800 font-mono-num mt-1">
                {st.needsManualUpdate || 0}
              </div>
              <div className="text-[10.5px] text-amber-700 mt-0.5">
                {missingPhone} no phone • {missingEmail} no email
              </div>
            </div>

            <div
              onClick={() => canManageCampaigns && setActiveTab('campaigns')}
              className="bg-white border border-slate-200/90 hover:border-indigo-300 rounded-xl p-3.5 cursor-pointer transition"
            >
              <div className="text-[11px] text-indigo-700 font-medium flex items-center gap-1">
                <Zap className="w-3.5 h-3.5" /> Sent + Drip Followups
              </div>
              <div className="text-[20px] font-bold text-indigo-700 font-mono-num mt-1">
                {campSt.totalMessagesSent || 0}
              </div>
              <div className="text-[10.5px] text-slate-400 mt-0.5 flex items-center gap-1">
                <Repeat className="w-3 h-3" /> {campSt.totalDripSent || 0} Drip • {campSt.scheduledCampaigns || 0} Scheduled
              </div>
            </div>

            <div
              onClick={() => canManageCampaigns && setActiveTab('channels')}
              className="bg-white border border-slate-200/90 hover:border-pink-300 rounded-xl p-3.5 cursor-pointer transition"
            >
              <div className="text-[11px] text-pink-700 font-medium flex items-center gap-1">
                <Webhook className="w-3.5 h-3.5" /> FB / IG Auto-Captures
              </div>
              <div className="text-[20px] font-bold text-slate-900 font-mono-num mt-1">
                {summary?.webhookEventsCount || 0}
              </div>
              <div className="text-[10.5px] text-slate-400 mt-0.5">Lead Ads & Comment-to-DM</div>
            </div>
          </div>

          {/* 3-Column Live Operational Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-4 bg-white border border-slate-200/90 rounded-xl p-4 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-[12.5px] font-semibold text-slate-900 flex items-center gap-1.5">
                  <BarChart3 className="w-3.5 h-3.5 text-indigo-600" /> Data Readiness & Categories
                </h3>
                <span className="text-[10.5px] font-mono-num text-slate-400">{categories.length} types</span>
              </div>

              <div className="space-y-2">
                {[
                  { label: 'Campaign Readiness', pct: readyPct, color: 'bg-emerald-500' },
                  { label: 'Phone / WhatsApp Coverage', pct: phonePct, color: 'bg-indigo-500' },
                  { label: 'Email ID Coverage', pct: emailPct, color: 'bg-blue-500' },
                ].map((bar) => (
                  <div key={bar.label}>
                    <div className="flex justify-between text-[11px] mb-0.5">
                      <span className="text-slate-600">{bar.label}</span>
                      <span className="font-mono-num font-semibold text-slate-800">{bar.pct}%</span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div className={`h-full ${bar.color} transition-all`} style={{ width: `${bar.pct}%` }} />
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-2 border-t border-slate-100">
                <div className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Top Business Categories
                </div>
                {categories.length === 0 ? (
                  <div className="text-[11px] text-slate-400">No categories found in this scope.</div>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {categories.slice(0, 8).map((cat) => (
                      <button
                        key={cat.name}
                        onClick={() => openSheetWithFilter('All')}
                        className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 text-[11px] font-medium cursor-pointer"
                      >
                        {cat.name} <span className="font-mono-num text-slate-400">({cat.count})</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-4 bg-white border border-slate-200/90 rounded-xl p-4 shadow-xs space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-[12.5px] font-semibold text-slate-900 flex items-center gap-1.5">
                  <Radio className="w-3.5 h-3.5 text-emerald-600" /> Channel & QR Health
                </h3>
                {canManageCampaigns && (
                  <button
                    onClick={() => setActiveTab('channels')}
                    className="text-[11px] text-indigo-600 hover:underline cursor-pointer"
                  >
                    Configure →
                  </button>
                )}
              </div>

              <div className="divide-y divide-slate-100">
                <div className="py-2 flex items-center justify-between text-[12px]">
                  <span className="font-medium text-slate-800">WhatsApp QR Bridge</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${
                      waQr.status === 'connected'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-amber-50 text-amber-700 border border-amber-200'
                    }`}
                  >
                    {waQr.status === 'connected' ? `● ${waQr.connectedPhone}` : '● Pair QR'}
                  </span>
                </div>

                {channels.map((ch) => (
                  <div key={ch.channel} className="py-2 flex items-center justify-between text-[12px]">
                    <span className="font-medium capitalize text-slate-800">{ch.channel}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10.5px] font-medium ${
                        ch.mode === 'live'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {ch.mode === 'live' ? '● Live API' : '● Demo Queue'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-4 bg-white border border-slate-200/90 rounded-xl p-4 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-[12.5px] font-semibold text-slate-900 flex items-center gap-1.5">
                  <CalendarClock className="w-3.5 h-3.5 text-indigo-600" /> Recent Activity
                </h3>
                {canManageCampaigns && (
                  <button
                    onClick={() => setActiveTab('campaigns')}
                    className="text-[11px] text-indigo-600 hover:underline cursor-pointer"
                  >
                    Studio →
                  </button>
                )}
              </div>

              {recentCampaigns.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Latest Campaigns
                  </div>
                  {recentCampaigns.slice(0, 3).map((c) => (
                    <div key={c.id} className="p-2 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-between text-[11.5px]">
                      <div className="min-w-0 pr-2">
                        <div className="font-semibold text-slate-800 truncate">{c.name}</div>
                        <div className="text-[10px] text-slate-400">
                          {c.region} • {(c.channels || []).join(', ')}
                        </div>
                      </div>
                      <div className="text-right font-mono-num shrink-0">
                        <span className="text-emerald-600 font-semibold">{c.sent_count}</span>/{c.total_targets}
                        <div className="text-[9.5px] uppercase text-slate-400">{c.status}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                  <Search className="w-3 h-3" /> Recent Lead Extractions
                </div>
                {recentScrapes.length === 0 ? (
                  <div className="text-[11px] text-slate-400">No extractions recorded for this scope yet.</div>
                ) : (
                  recentScrapes.slice(0, 3).map((job) => (
                    <div key={job.id} className="p-2 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-between text-[11.5px]">
                      <div className="min-w-0 pr-2">
                        <div className="font-medium text-slate-800 truncate">
                          {job.query} • {job.location}
                        </div>
                        <div className="text-[10px] text-slate-400">{job.region}</div>
                      </div>
                      <div className="font-mono-num text-[11px] font-semibold text-indigo-600 shrink-0">
                        +{job.inserted_count}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {canManageCampaigns && summary?.goLiveChecklist && (
            <div className="bg-white border border-slate-200/90 rounded-xl px-4 py-3 shadow-xs flex flex-wrap items-center justify-between gap-2.5">
              <div className="text-[11.5px] font-semibold text-slate-800">
                Production Go-Live Readiness:
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                {[
                  {
                    label: 'WhatsApp QR',
                    ok: summary.goLiveChecklist.whatsappConnected,
                    okText: 'Connected',
                    pendingText: 'Scan QR in Tab 4',
                  },
                  {
                    label: 'SMTP Email',
                    ok: summary.goLiveChecklist.smtpConfigured,
                    okText: 'Live SMTP',
                    pendingText: 'Add SMTP in Tab 4',
                  },
                  {
                    label: 'Google Maps Key',
                    ok: summary.goLiveChecklist.mapsKeyConfigured,
                    okText: 'Serper / Places Active',
                    pendingText: 'Free OSM Mode (Optional Key)',
                  },
                  {
                    label: 'Public HTTPS URL',
                    ok: summary.goLiveChecklist.publicUrlConfigured,
                    okText: 'Configured',
                    pendingText: 'Set PUBLIC_BASE_URL on Deploy',
                  },
                ].map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => setActiveTab('channels')}
                    className={`px-2.5 py-1 rounded-lg border font-medium cursor-pointer transition ${
                      item.ok
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-amber-50/80 text-amber-800 border-amber-200 hover:bg-amber-100/70'
                    }`}
                  >
                    {item.ok ? '● ' : '○ '}
                    {item.label}: <span className="font-semibold">{item.ok ? item.okText : item.pendingText}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      ) : (
        /* Analytics & Conversion Funnel View */
        <div className="space-y-4">
          {loadingAnalytics && !analytics ? (
            <div className="bg-white border border-slate-200/90 rounded-xl p-10 flex items-center justify-center gap-2 text-[12px] text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-600" /> Loading live MongoDB analytics...
            </div>
          ) : (
            <>
              {/* Row 1: Conversion Funnel + Daily Activity Timeline */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-5 bg-white border border-slate-200/90 rounded-xl p-4 shadow-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[12.5px] font-semibold text-slate-900 flex items-center gap-1.5">
                      <TrendingUp className="w-4 h-4 text-indigo-600" /> Lead-to-Hot Conversion Funnel
                    </h3>
                    <span className="text-[10.5px] font-mono-num text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full font-semibold">
                      {funnel.totalLeads ? Math.round(((funnel.hotLeads || 0) / funnel.totalLeads) * 100) : 0}% Hot Rate
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {funnelSteps.map((step, idx) => {
                      const pctOfTotal = funnelMax ? Math.round((step.value / funnelMax) * 100) : 0;
                      const prevVal = idx > 0 ? funnelSteps[idx - 1].value : step.value;
                      const stepConv = prevVal > 0 ? Math.round((step.value / prevVal) * 100) : 0;
                      return (
                        <div
                          key={step.label}
                          onClick={() => openSheetWithFilter(step.filter)}
                          className="cursor-pointer group"
                        >
                          <div className="flex items-center justify-between text-[11px] mb-1">
                            <span className="font-medium text-slate-700 group-hover:text-indigo-600">
                              {idx + 1}. {step.label}
                            </span>
                            <span className="font-mono-num font-semibold text-slate-900">
                              {step.value}{' '}
                              <span className="text-[10px] text-slate-400 font-normal">
                                ({idx === 0 ? '100%' : `${stepConv}% step`})
                              </span>
                            </span>
                          </div>
                          <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full ${step.color} rounded-full transition-all`}
                              style={{ width: `${Math.max(step.value > 0 ? 4 : 0, pctOfTotal)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Daily Activity Bar Chart */}
                <div className="lg:col-span-7 bg-white border border-slate-200/90 rounded-xl p-4 shadow-xs flex flex-col justify-between space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-[12.5px] font-semibold text-slate-900 flex items-center gap-1.5">
                        <BarChart3 className="w-4 h-4 text-emerald-600" /> {days}-Day Acquisition vs Outreach Activity
                      </h3>
                      <p className="text-[10.5px] text-slate-500">
                        Daily leads extracted into MongoDB vs messages dispatched across channels.
                      </p>
                    </div>
                    <div className="flex items-center gap-3 text-[10.5px]">
                      <span className="flex items-center gap-1 text-slate-600">
                        <span className="w-2.5 h-2.5 rounded-xs bg-indigo-500 inline-block" /> Leads Added
                      </span>
                      <span className="flex items-center gap-1 text-slate-600">
                        <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500 inline-block" /> Messages Sent
                      </span>
                    </div>
                  </div>

                  <div className="h-44 flex items-end gap-1.5 pt-4 border-b border-slate-200 pb-1">
                    {timeline.map((day) => {
                      const leadsH = Math.round(((day.leadsAdded || 0) / maxTimelineVal) * 100);
                      const sentH = Math.round(((day.messagesSent || 0) / maxTimelineVal) * 100);
                      return (
                        <div
                          key={day.date}
                          className="flex-1 h-full flex flex-col justify-end items-center group relative"
                          title={`${day.date}: ${day.leadsAdded} leads, ${day.messagesSent} sent, ${day.clicks} clicks`}
                        >
                          <div className="w-full flex items-end justify-center gap-0.5 h-full">
                            <div
                              className="w-1/2 max-w-[12px] bg-indigo-500/90 hover:bg-indigo-600 rounded-t-xs transition-all"
                              style={{ height: `${day.leadsAdded > 0 ? Math.max(6, leadsH) : 2}%` }}
                            />
                            <div
                              className="w-1/2 max-w-[12px] bg-emerald-500/90 hover:bg-emerald-600 rounded-t-xs transition-all"
                              style={{ height: `${day.messagesSent > 0 ? Math.max(6, sentH) : 2}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <div className="flex justify-between text-[9.5px] font-mono-num text-slate-400">
                    <span>{timeline[0]?.label || ''}</span>
                    <span>{timeline[Math.floor(timeline.length / 2)]?.label || ''}</span>
                    <span>{timeline[timeline.length - 1]?.label || ''}</span>
                  </div>
                </div>
              </div>

              {/* Row 2: Channel Performance + Top Cities + Lead Sources & Team Enrichment */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-5 bg-white border border-slate-200/90 rounded-xl p-4 shadow-xs space-y-2.5">
                  <h3 className="text-[12.5px] font-semibold text-slate-900 flex items-center gap-1.5">
                    <Radio className="w-4 h-4 text-indigo-600" /> Channel Performance Breakdown
                  </h3>
                  {(analytics?.channelPerformance || []).length === 0 ? (
                    <div className="text-[11.5px] text-slate-400 py-6 text-center">
                      No campaign dispatches recorded in this scope yet.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-[11.5px]">
                        <thead>
                          <tr className="text-[10px] uppercase text-slate-400 border-b border-slate-100">
                            <th className="py-1.5 text-left font-semibold">Channel</th>
                            <th className="py-1.5 text-right font-semibold">Sent</th>
                            <th className="py-1.5 text-right font-semibold">Open</th>
                            <th className="py-1.5 text-right font-semibold">Click</th>
                            <th className="py-1.5 text-right font-semibold">Deliv %</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-mono-num">
                          {analytics.channelPerformance.map((ch) => (
                            <tr key={ch.channel}>
                              <td className="py-2 font-sans font-semibold capitalize text-slate-800">{ch.channel}</td>
                              <td className="py-2 text-right text-emerald-700 font-semibold">{ch.sent}</td>
                              <td className="py-2 text-right text-blue-600">{ch.opened}</td>
                              <td className="py-2 text-right text-orange-600 font-semibold">{ch.clicked}</td>
                              <td className="py-2 text-right text-slate-700">{ch.deliveryRate}%</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div className="lg:col-span-4 bg-white border border-slate-200/90 rounded-xl p-4 shadow-xs space-y-2.5">
                  <h3 className="text-[12.5px] font-semibold text-slate-900 flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-rose-500" /> Top Cities & Hot Markets
                  </h3>
                  {(analytics?.topCities || []).length === 0 ? (
                    <div className="text-[11.5px] text-slate-400 py-6 text-center">No city data yet.</div>
                  ) : (
                    <div className="space-y-1.5">
                      {analytics.topCities.slice(0, 6).map((c) => (
                        <div
                          key={`${c.city}-${c.region}`}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-between text-[11.5px]"
                        >
                          <div className="min-w-0 pr-2">
                            <span className="font-semibold text-slate-800 truncate">{c.city}</span>
                            <span className="text-[10px] text-slate-400 ml-1.5">({c.region})</span>
                          </div>
                          <div className="font-mono-num text-[11px] shrink-0">
                            <span className="font-semibold text-slate-800">{c.count}</span>
                            {c.hot > 0 && (
                              <span className="ml-2 text-orange-600 font-semibold">{c.hot} hot</span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-3 bg-white border border-slate-200/90 rounded-xl p-4 shadow-xs space-y-2.5">
                  <h3 className="text-[12.5px] font-semibold text-slate-900 flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-indigo-600" /> Lead Sources & Desk
                  </h3>
                  <div className="space-y-1.5">
                    {(analytics?.leadSources || []).map((s) => (
                      <div key={s.source} className="flex items-center justify-between text-[11px] py-1 border-b border-slate-100 last:border-0">
                        <span className="text-slate-700 truncate pr-2">{s.source}</span>
                        <span className="font-mono-num font-semibold text-slate-900">{s.count}</span>
                      </div>
                    ))}
                  </div>
                  {(analytics?.teamActivity || []).length > 0 && (
                    <div className="pt-2 border-t border-slate-100 space-y-1">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Telecaller / Team Updates
                      </div>
                      {analytics.teamActivity.map((t) => (
                        <div key={t.member} className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-600 truncate">{t.member}</span>
                          <span className="font-mono-num text-emerald-700 font-semibold">{t.updatedCount}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
