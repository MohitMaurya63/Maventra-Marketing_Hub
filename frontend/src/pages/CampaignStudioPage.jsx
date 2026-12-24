import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Sparkles,
  Image as ImageIcon,
  Send,
  Pause,
  Play,
  RotateCcw,
  CheckCircle2,
  XCircle,
  Clock,
  Loader2,
  Wand2,
  Eye,
  Radio,
  ShieldAlert,
  Flame,
  MousePointerClick,
  CalendarClock,
  Repeat,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { apiFetch, withTokenUrl } from '../services/api';

const DELAY_PRESETS = [
  { key: 'demo', label: '0.8s – 1.6s (Fast Demo)', min: 800, max: 1600 },
  { key: 'balanced', label: '4s – 9s (Balanced)', min: 4000, max: 9000 },
  { key: 'safe_wa', label: '10s – 22s (Safe WhatsApp Anti-Ban)', min: 10000, max: 22000 },
  { key: 'ultra', label: '18s – 35s (Ultra-Safe Cold Blast)', min: 18000, max: 35000 },
];

const PLACEHOLDER_PILLS = [
  { label: '+ {{businessName}}', token: '{{businessName}}' },
  { label: '+ {{contactName}}', token: '{{contactName}}' },
  { label: '+ {{city}}', token: '{{city}}' },
  { label: '+ {{category}}', token: '{{category}}' },
  { label: '+ {Hello|Hi|Greetings}', token: '{Hello|Hi|Greetings}' },
];

export default function CampaignStudioPage({
  globalRegion,
  summary,
  whatsappQrStatus,
  preselectedLeadIds = [],
  onClearPreselected,
  onCampaignUpdated,
  notify,
}) {
  const [name, setName] = useState('Maventra Smart Growth Outreach');
  const [region, setRegion] = useState(globalRegion);
  const [targetCategory, setTargetCategory] = useState('All');
  const [channels, setChannels] = useState(['whatsapp', 'email']);
  const [mode, setMode] = useState(whatsappQrStatus?.status === 'connected' ? 'live' : 'sandbox');

  // Live Audience & Preview State
  const [eligibleLeads, setEligibleLeads] = useState([]);
  const [loadingAudience, setLoadingAudience] = useState(false);
  const [previewLeadId, setPreviewLeadId] = useState('');

  // Priority 3: Anti-Ban Shield
  const [delayPreset, setDelayPreset] = useState('demo');
  const [useSpintax, setUseSpintax] = useState(true);
  const [dailyCap, setDailyCap] = useState(200);

  // Priority 6: IST Timezone Scheduler
  const [scheduleMode, setScheduleMode] = useState('now');
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [scheduledLocal, setScheduledLocal] = useState('');

  // Priority 5: Automated Day-3 & Day-7 Follow-Up Drip
  const [enableDrip, setEnableDrip] = useState(true);
  const [dripDay3, setDripDay3] = useState(
    `{Hi|Hello} {{contactName}}, quick follow-up on our note for *{{businessName}}* in {{city}}. Would a 5-min walkthrough work tomorrow?`
  );
  const [dripDay7, setDripDay7] = useState(
    `{Hello|Greetings} {{contactName}}, checking in one final time regarding *{{businessName}}*. Reply "DEMO" anytime if you’d like priority onboarding!`
  );

  // AI copy generator states
  const [aiProduct, setAiProduct] = useState('Custom Website & Software Suite');
  const [aiLanguage, setAiLanguage] = useState('english');
  const [aiTone, setAiTone] = useState('professional');
  const [generatingAi, setGeneratingAi] = useState(false);

  // Creative & content
  const [imageUrl, setImageUrl] = useState('');
  const [uploadingImg, setUploadingImg] = useState(false);
  const [subject, setSubject] = useState(
    'Helping {{businessName}} automate leads, billing & WhatsApp retention in {{city}}'
  );
  const [messageTemplate, setMessageTemplate] = useState(
    `{Hello|Hi|Greetings} {{contactName}},\n\nGreetings from *Maventra Technologies*! While reviewing top {{category}} venues in *{{city}}*, *{{businessName}}* stood out.\n\nWe help leading businesses scale faster with *Custom Software & Web Solutions*:\n• Automated WhatsApp & Email follow-ups\n• Complete Website, CRM & Billing Automation\n• GST ready invoicing\n\n*Priority Offer:* {Free 14-Day Live Demo|Complimentary Walkthrough} + Zero Setup Fee this week.\n\nReply *"DEMO"* or click below to book a 10-minute walkthrough!`
  );
  const [ctaUrl, setCtaUrl] = useState('https://maventratechnologies.com/book-demo');

  // Queue & Logs State
  const [campaigns, setCampaigns] = useState([]);
  const [activeCampaign, setActiveCampaign] = useState(null);
  const [showBulkCampaignDelete, setShowBulkCampaignDelete] = useState(false);
  const [selectedCampIds, setSelectedCampIds] = useState([]);
  const [logFilter, setLogFilter] = useState('all');
  const [logPage, setLogPage] = useState(1);
  const logPageSize = 8;
  const [nextWaitMs, setNextWaitMs] = useState(null);
  const [launching, setLaunching] = useState(false);
  const [templates, setTemplates] = useState([]);
  const [selectedTplId, setSelectedTplId] = useState('');
  const [savingTpl, setSavingTpl] = useState(false);
  const [rightTab, setRightTab] = useState('preview'); // 'preview' | 'queue'

  const imgInputRef = useRef(null);
  const messageBoxRef = useRef(null);

  useEffect(() => {
    setRegion(globalRegion);
  }, [globalRegion]);

  useEffect(() => {
    const matched = (summary?.regions || []).find((r) => r.name === region);
    if (matched?.timezone) {
      setTimezone(matched.timezone);
    } else if (region === 'UAE') {
      setTimezone('Asia/Dubai');
    } else {
      setTimezone('Asia/Kolkata');
    }
  }, [region, summary?.regions]);

  // Fetch matching real leads from MongoDB Atlas whenever region/category/selection changes
  useEffect(() => {
    let active = true;
    setLoadingAudience(true);
    const params = new URLSearchParams({
      region,
      category: targetCategory,
      completeness: preselectedLeadIds.length > 0 ? 'All' : 'ready',
      limit: '250',
    });

    apiFetch(`/api/leads?${params.toString()}`)
      .then((res) => {
        if (!active) return;
        let list = res.leads || [];
        if (preselectedLeadIds.length > 0) {
          const idSet = new Set(preselectedLeadIds.map(Number));
          list = list.filter((l) => idSet.has(l.id));
        }
        setEligibleLeads(list);
        if (list.length > 0) {
          setPreviewLeadId((prev) =>
            list.some((l) => String(l.id) === String(prev)) ? prev : String(list[0].id)
          );
        } else {
          setPreviewLeadId('');
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingAudience(false);
      });

    return () => {
      active = false;
    };
  }, [region, targetCategory, preselectedLeadIds]);

  const audienceStats = useMemo(() => {
    const waReady = eligibleLeads.filter((l) => l.has_phone).length;
    const emailReady = eligibleLeads.filter((l) => l.has_email).length;
    const igReady =
      mode === 'sandbox'
        ? eligibleLeads.length
        : eligibleLeads.filter((l) => Boolean(l.instagram_handle)).length;
    const fbReady =
      mode === 'sandbox'
        ? eligibleLeads.length
        : eligibleLeads.filter((l) => Boolean(l.facebook_page)).length;

    let totalDispatches = 0;
    if (channels.includes('whatsapp')) totalDispatches += waReady;
    if (channels.includes('email')) totalDispatches += emailReady;
    if (channels.includes('instagram')) totalDispatches += igReady;
    if (channels.includes('facebook')) totalDispatches += fbReady;
    if (channels.includes('telegram')) totalDispatches += eligibleLeads.length;

    return { waReady, emailReady, igReady, fbReady, tgReady: eligibleLeads.length, totalDispatches };
  }, [eligibleLeads, channels, mode]);

  const channelOptions = [
    { id: 'whatsapp', label: 'WhatsApp', count: audienceStats.waReady, badge: 'bg-emerald-50 text-emerald-700 border-emerald-300' },
    { id: 'email', label: 'Email SMTP', count: audienceStats.emailReady, badge: 'bg-blue-50 text-blue-700 border-blue-300' },
    { id: 'telegram', label: 'Telegram Bot', count: audienceStats.tgReady, badge: 'bg-sky-50 text-sky-700 border-sky-300' },
    { id: 'instagram', label: 'Instagram', count: audienceStats.igReady, badge: 'bg-pink-50 text-pink-700 border-pink-300' },
    { id: 'facebook', label: 'Facebook', count: audienceStats.fbReady, badge: 'bg-indigo-50 text-indigo-700 border-indigo-300' },
  ];

  const loadCampaigns = async (selectId = null) => {
    try {
      const list = await apiFetch('/api/campaigns');
      setCampaigns(list);
      const targetId = selectId || activeCampaign?.id || list[0]?.id;
      if (targetId) {
        const detail = await apiFetch(`/api/campaigns/${targetId}`);
        setActiveCampaign(detail);
      } else {
        setActiveCampaign(null);
      }
    } catch {}
  };

  useEffect(() => {
    loadCampaigns();
    apiFetch('/api/templates')
      .then((rows) => setTemplates(rows || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (summary?.workspace?.defaultCtaUrl) {
      setCtaUrl((prev) => (prev === 'https://maventratechnologies.com/book-demo' ? summary.workspace.defaultCtaUrl : prev));
    }
  }, [summary?.workspace?.defaultCtaUrl]);

  const dynamicProducts = useMemo(() => {
    const csv = summary?.workspace?.productsCsv || '';
    const list = csv
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return list.length > 0
      ? list
      : [
          'Custom Website Development',
          'Custom Software & ERP',
          'Omnichannel CRM & Automation',
          'Mobile App Development',
          'E-Commerce & Booking Platform',
        ];
  }, [summary?.workspace?.productsCsv]);

  const handleSaveTemplate = async () => {
    const tplName = window.prompt('Enter a name for this reusable template:', name || 'New Campaign Template');
    if (!tplName || !tplName.trim()) return;
    setSavingTpl(true);
    try {
      const created = await apiFetch('/api/templates', {
        method: 'POST',
        body: JSON.stringify({
          name: tplName.trim(),
          category: targetCategory === 'All' ? 'General' : targetCategory,
          subject,
          body: messageTemplate,
          cta_url: ctaUrl,
        }),
      });
      setTemplates((prev) => [created, ...prev]);
      notify(`Template "${created.name}" saved!`, 'success');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSavingTpl(false);
    }
  };

  const handleApplyTemplate = (tplId) => {
    setSelectedTplId(tplId);
    const found = templates.find((t) => String(t.id) === String(tplId));
    if (!found) return;
    if (found.subject) setSubject(found.subject);
    if (found.body) setMessageTemplate(found.body);
    if (found.cta_url) setCtaUrl(found.cta_url);
    notify(`Loaded template "${found.name}"`, 'success');
  };

  const handleDeleteTemplate = async () => {
    if (!selectedTplId) return;
    try {
      await apiFetch(`/api/templates/${selectedTplId}`, { method: 'DELETE' });
      setTemplates((prev) => prev.filter((t) => String(t.id) !== String(selectedTplId)));
      setSelectedTplId('');
      notify('Template deleted', 'success');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  useEffect(() => {
    if (!activeCampaign?.id) return;
    const es = new EventSource(withTokenUrl(`/api/campaigns/${activeCampaign.id}/stream`));
    es.onmessage = async (evt) => {
      try {
        const payload = JSON.parse(evt.data || '{}');
        if (payload.nextDelayMs) setNextWaitMs(payload.nextDelayMs);
        if (payload.type === 'completed' || payload.type === 'paused') setNextWaitMs(null);
        const fresh = await apiFetch(`/api/campaigns/${activeCampaign.id}`);
        setActiveCampaign(fresh);
        const list = await apiFetch('/api/campaigns');
        setCampaigns(list);
        onCampaignUpdated?.();
      } catch {}
    };
    return () => es.close();
  }, [activeCampaign?.id]);

  const toggleChannel = (ch) => {
    setChannels((prev) => (prev.includes(ch) ? prev.filter((x) => x !== ch) : [...prev, ch]));
  };

  const insertPlaceholder = (token) => {
    const el = messageBoxRef.current;
    if (!el) {
      setMessageTemplate((prev) => `${prev} ${token}`);
      return;
    }
    const start = el.selectionStart ?? messageTemplate.length;
    const end = el.selectionEnd ?? messageTemplate.length;
    const next = messageTemplate.slice(0, start) + token + messageTemplate.slice(end);
    setMessageTemplate(next);
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + token.length, start + token.length);
    }, 0);
  };

  const handleUploadImage = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImg(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      const res = await apiFetch('/api/uploads/image', { method: 'POST', body: fd });
      setImageUrl(res.imageUrl);
      notify('Campaign creative image attached!', 'success');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setUploadingImg(false);
      e.target.value = '';
    }
  };

  const handleGenerateSmartBanner = async () => {
    setUploadingImg(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1200;
      canvas.height = 630;
      const ctx = canvas.getContext('2d');

      const grad = ctx.createLinearGradient(0, 0, 1200, 630);
      grad.addColorStop(0, '#0f172a');
      grad.addColorStop(0.55, '#1e1b4b');
      grad.addColorStop(1, '#312e81');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1200, 630);

      ctx.fillStyle = 'rgba(99, 102, 241, 0.22)';
      ctx.beginPath();
      ctx.arc(980, 160, 260, 0, Math.PI * 2);
      ctx.fill();

      const marketTag =
        region === 'All'
          ? (summary?.regions || []).map((r) => r.name.toUpperCase()).join('  •  ') || 'GLOBAL'
          : region.toUpperCase();
      const catTag = targetCategory === 'All' ? 'ENTERPRISE SUITE' : targetCategory.toUpperCase();

      ctx.fillStyle = 'rgba(16, 185, 129, 0.2)';
      ctx.fillRect(70, 72, 460, 42);
      ctx.fillStyle = '#34d399';
      ctx.font = '600 19px sans-serif';
      ctx.fillText(`${marketTag}  •  ${catTag}`, 90, 100);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 52px sans-serif';
      ctx.fillText(aiProduct.slice(0, 32), 70, 195);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '400 26px sans-serif';
      ctx.fillText('Automate Leads, Billing, WhatsApp Retention & Digital Engagement', 70, 255);

      const pills = ['✓ Automated WhatsApp Alerts', '✓ VAT & GST Ready', '✓ 24-Hr Fast Setup'];
      pills.forEach((txt, idx) => {
        const x = 70 + idx * 355;
        ctx.fillStyle = 'rgba(255,255,255,0.09)';
        ctx.fillRect(x, 320, 335, 62);
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '600 21px sans-serif';
        ctx.fillText(txt, x + 22, 358);
      });

      ctx.fillStyle = '#4f46e5';
      ctx.fillRect(70, 455, 430, 78);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 26px sans-serif';
      ctx.fillText('Book Free 10-Min Live Demo →', 102, 503);

      const brandName = summary?.workspace?.companyName || 'Maventra Technologies';
      ctx.fillStyle = '#94a3b8';
      ctx.font = '500 22px sans-serif';
      ctx.fillText(`Powered by ${brandName}`, 860, 503);

      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      const fd = new FormData();
      fd.append('image', blob, 'campaign_poster.png');
      const res = await apiFetch('/api/uploads/image', { method: 'POST', body: fd });
      setImageUrl(res.imageUrl);
      notify('Generated & attached dynamic campaign poster!', 'success');
    } catch (err) {
      notify(err.message || 'Banner generation failed', 'error');
    } finally {
      setUploadingImg(false);
    }
  };

  const handleGenerateAiCopy = async () => {
    setGeneratingAi(true);
    try {
      const res = await apiFetch('/api/ai/generate-copy', {
        method: 'POST',
        body: JSON.stringify({
          product: aiProduct,
          category: targetCategory === 'All' ? eligibleLeads[0]?.category || 'Business' : targetCategory,
          region: region === 'All' ? eligibleLeads[0]?.region || summary?.regions?.[0]?.name || 'India' : region,
          tone: aiTone,
          language: aiLanguage,
        }),
      });
      setSubject(res.subject);
      setMessageTemplate(res.body);
      notify(`AI Copy crafted via ${res.source}`, 'success');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setGeneratingAi(false);
    }
  };

  const handleLaunchCampaign = async (e) => {
    e.preventDefault();
    if (channels.length === 0) {
      notify('Select at least one channel', 'error');
      return;
    }
    if (audienceStats.totalDispatches === 0) {
      notify('No eligible contacts with valid Phone/Email in this market & category filter', 'error');
      return;
    }
    if (scheduleMode === 'scheduled' && !scheduledLocal) {
      notify('Pick a date & time for the scheduled launch', 'error');
      return;
    }
    const chosenDelay = DELAY_PRESETS.find((d) => d.key === delayPreset) || DELAY_PRESETS[0];
    setLaunching(true);
    try {
      const created = await apiFetch('/api/campaigns', {
        method: 'POST',
        body: JSON.stringify({
          name,
          region,
          target_category: targetCategory,
          channels,
          subject,
          message_template: messageTemplate,
          image_url: imageUrl,
          cta_url: ctaUrl,
          delay_ms: chosenDelay.min,
          delay_max_ms: chosenDelay.max,
          use_spintax: useSpintax,
          daily_cap: Number(dailyCap),
          mode,
          scheduleMode,
          timezone,
          scheduled_for_local: scheduledLocal,
          enable_drip: enableDrip,
          drip_day3_template: dripDay3,
          drip_day7_template: dripDay7,
          leadIds: preselectedLeadIds.length > 0 ? preselectedLeadIds : null,
        }),
      });
      onClearPreselected?.();
      await loadCampaigns(created.id);
      setRightTab('queue');
      onCampaignUpdated?.();
      notify(
        scheduleMode === 'scheduled'
          ? `Scheduled for ${scheduledLocal} (${timezone})!`
          : `Campaign started! Sending 1-by-1 (${created.total_targets} queued)`,
        'success'
      );
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLaunching(false);
    }
  };

  const handleQueueAction = async (action) => {
    if (!activeCampaign) return;
    try {
      await apiFetch(`/api/campaigns/${activeCampaign.id}/${action}`, { method: 'POST' });
      await loadCampaigns(activeCampaign.id);
      notify(`Campaign ${action} executed`, 'success');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleDeleteCampaign = async () => {
    if (!activeCampaign) return;
    if (!window.confirm(`Delete campaign "${activeCampaign.name}"?`)) return;
    try {
      await apiFetch(`/api/campaigns/${activeCampaign.id}`, { method: 'DELETE' });
      await loadCampaigns(null);
      onCampaignUpdated?.();
      notify('Campaign deleted', 'success');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleBulkDeleteCampaigns = async () => {
    if (selectedCampIds.length === 0) return;
    if (!window.confirm(`Delete ${selectedCampIds.length} selected campaigns?`)) return;
    try {
      const res = await apiFetch('/api/campaigns/bulk-delete', {
        method: 'POST',
        body: JSON.stringify({ ids: selectedCampIds }),
      });
      setSelectedCampIds([]);
      setShowBulkCampaignDelete(false);
      await loadCampaigns(null);
      onCampaignUpdated?.();
      notify(`Deleted ${res.deletedCount || 0} campaigns`, 'success');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleTriggerDripNow = async (stepType) => {
    if (!activeCampaign) return;
    try {
      const res = await apiFetch(`/api/campaigns/${activeCampaign.id}/trigger-drip`, {
        method: 'POST',
        body: JSON.stringify({ stepType }),
      });
      await loadCampaigns(activeCampaign.id);
      onCampaignUpdated?.();
      notify(
        res.queuedCount > 0
          ? `Enqueued ${res.queuedCount} ${stepType === 'drip_day3' ? 'Day-3' : 'Day-7'} follow-ups!`
          : 'All recipients already engaged or received this follow-up!',
        'success'
      );
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleSimulateLeadClick = async (logId, bizName) => {
    try {
      await fetch(`/api/track/click/${logId}?preview=1`);
      await loadCampaigns(activeCampaign.id);
      onCampaignUpdated?.();
      notify(`Lead ${bizName} clicked CTA link -> Auto-marked as HOT LEAD!`, 'success');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const selectedPreviewLead =
    eligibleLeads.find((l) => String(l.id) === String(previewLeadId)) || eligibleLeads[0] || null;

  const replaceVars = (str = '') =>
    str
      .replace(/\{([^{}|]+)(?:\|[^{}|]+)+\}/g, '$1')
      .replace(/\{\{\s*businessName\s*\}\}/gi, selectedPreviewLead?.business_name || 'Sample Business')
      .replace(
        /\{\{\s*contactName\s*\}\}/gi,
        selectedPreviewLead?.contact_name ||
          (selectedPreviewLead?.business_name ? `${selectedPreviewLead.business_name} Team` : 'Team')
      )
      .replace(/\{\{\s*city\s*\}\}/gi, selectedPreviewLead?.city || selectedPreviewLead?.region || 'City')
      .replace(/\{\{\s*category\s*\}\}/gi, selectedPreviewLead?.category || 'Business');

  const samplePreviewSubject = replaceVars(subject);
  const samplePreviewText = replaceVars(messageTemplate);

  const filteredLogs = useMemo(() => {
    const all = activeCampaign?.logs || [];
    if (logFilter === 'all') return all;
    if (logFilter === 'hot') return all.filter((l) => Boolean(l.clicked_at));
    return all.filter((l) => l.status === logFilter);
  }, [activeCampaign?.logs, logFilter]);

  const progressPct = activeCampaign?.total_targets
    ? Math.min(
        100,
        Math.round(((activeCampaign.sent_count + activeCampaign.failed_count) / activeCampaign.total_targets) * 100)
      )
    : 0;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
      {/* LEFT 7 COLS: Clean 3-Card Campaign Builder */}
      <form onSubmit={handleLaunchCampaign} className="xl:col-span-7 space-y-3.5 min-w-0">
        {/* Card 1: Audience & Channels */}
        <div className="bg-white border border-slate-200/90 rounded-xl shadow-xs overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50/50">
            <div>
              <h2 className="text-[13px] font-bold text-slate-900">1. Audience & Channels</h2>
              <p className="text-[10.5px] text-slate-500">
                Choose market, business category, and active outreach channels.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {whatsappQrStatus?.status === 'connected' && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-semibold">
                  ● WA QR Ready ({whatsappQrStatus.connectedPhone})
                </span>
              )}
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200 text-[10.5px] font-semibold">
                <button
                  type="button"
                  onClick={() => setMode('sandbox')}
                  className={`px-2.5 py-1 rounded-md cursor-pointer transition ${
                    mode === 'sandbox' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Demo Queue
                </button>
                <button
                  type="button"
                  onClick={() => setMode('live')}
                  className={`px-2.5 py-1 rounded-md cursor-pointer transition ${
                    mode === 'live' ? 'bg-emerald-600 text-white shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Live Dispatch
                </button>
              </div>
            </div>
          </div>

          <div className="p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-6">
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Campaign Title</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-[12px] bg-slate-50/70 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Target Market</label>
                <select
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  disabled={preselectedLeadIds.length > 0}
                  className="w-full px-2 py-1.5 text-[12px] bg-slate-50/70 border border-slate-200 rounded-lg"
                >
                  <option value="All">All Markets ({summary?.leads?.totalLeads || 0})</option>
                  {(summary?.regions || []).map((r) => (
                    <option key={r.name} value={r.name}>
                      {r.name} ({r.count})
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Target Category</label>
                <select
                  value={targetCategory}
                  onChange={(e) => setTargetCategory(e.target.value)}
                  disabled={preselectedLeadIds.length > 0}
                  className="w-full px-2 py-1.5 text-[12px] bg-slate-50/70 border border-slate-200 rounded-lg"
                >
                  <option value="All">All Categories</option>
                  {(summary?.categoryBreakdown || []).map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name} ({c.count})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="flex items-center gap-1.5 font-medium text-slate-700">
                <Users className="w-3.5 h-3.5 text-indigo-600" />
                {loadingAudience ? (
                  'Calculating eligible contacts...'
                ) : (
                  <>
                    Matched Contacts: <strong className="font-mono-num text-slate-900">{eligibleLeads.length}</strong>
                    {' • '}Total Queued Dispatches:{' '}
                    <strong className="font-mono-num text-emerald-700">{audienceStats.totalDispatches}</strong>
                  </>
                )}
              </span>
              {preselectedLeadIds.length > 0 && (
                <button
                  type="button"
                  onClick={onClearPreselected}
                  className="text-[10.5px] text-indigo-600 hover:underline cursor-pointer"
                >
                  Clear {preselectedLeadIds.length} Sheet Selection
                </button>
              )}
            </div>

            <div>
              <div className="text-[11px] font-medium text-slate-600 mb-1.5">Active Channels</div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5">
                {channelOptions.map((ch) => {
                  const active = channels.includes(ch.id);
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => toggleChannel(ch.id)}
                      className={`px-2 py-1.5 rounded-lg text-[11px] font-medium border transition cursor-pointer flex items-center justify-between gap-1 ${
                        active ? ch.badge : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <span className="truncate">
                        {active ? '✓ ' : '+ '}
                        {ch.label}
                      </span>
                      <span className="font-mono-num text-[10px] opacity-80">({ch.count})</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Card 2: Flyer Creative & AI Copywriter */}
        <div className="bg-white border border-slate-200/90 rounded-xl shadow-xs overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-100 bg-slate-50/50 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[13px] font-bold text-slate-900">2. Offer Flyer, Templates & AI Copywriter</h2>
              <p className="text-[10.5px] text-slate-500">
                Load saved templates, attach a poster, and personalize with Gemini AI.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <select
                value={selectedTplId}
                onChange={(e) => handleApplyTemplate(e.target.value)}
                className="px-2 py-1 text-[11px] bg-white border border-slate-200 rounded-md max-w-[175px]"
              >
                <option value="">Load Saved Template ({templates.length})</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              {selectedTplId && (
                <button
                  type="button"
                  onClick={handleDeleteTemplate}
                  title="Delete selected template"
                  className="p-1 rounded border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                disabled={savingTpl}
                onClick={handleSaveTemplate}
                className="px-2 py-1 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-[10.5px] font-semibold cursor-pointer"
              >
                {savingTpl ? 'Saving...' : '+ Save Template'}
              </button>
            </div>
          </div>

          <div className="p-4 space-y-3">
            {/* Creative Poster Image */}
            <div className="p-2.5 rounded-xl bg-slate-50 border border-dashed border-slate-300 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                {imageUrl ? (
                  <div className="relative shrink-0">
                    <img
                      src={imageUrl}
                      alt="Creative"
                      className="w-14 h-10 object-cover rounded-lg border border-slate-200"
                    />
                    <button
                      type="button"
                      onClick={() => setImageUrl('')}
                      title="Remove image"
                      className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-slate-900 text-white flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  </div>
                ) : (
                  <div className="w-11 h-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-400 shrink-0">
                    <ImageIcon className="w-4 h-4" />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-[11.5px] font-semibold text-slate-800">Campaign Image / Offer Flyer</div>
                  <div className="text-[10.5px] text-slate-500 truncate">
                    {imageUrl ? 'Creative attached for WhatsApp, Email & Telegram' : 'Upload PNG/JPG or auto-create JTS poster'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <input
                  ref={imgInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleUploadImage}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingImg}
                  onClick={handleGenerateSmartBanner}
                  className="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                >
                  <Wand2 className="w-3.5 h-3.5" /> Auto-Create Poster
                </button>
                <button
                  type="button"
                  disabled={uploadingImg}
                  onClick={() => imgInputRef.current?.click()}
                  className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-medium cursor-pointer"
                >
                  Upload
                </button>
              </div>
            </div>

            {/* Dynamic AI Copywriter */}
            <div className="p-2.5 rounded-xl bg-indigo-50/50 border border-indigo-100 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-indigo-950 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-indigo-600" /> AI Copywriter
              </span>
              <div className="flex items-center flex-wrap gap-1.5">
                <input
                  list="jts-products-datalist"
                  value={aiProduct}
                  onChange={(e) => setAiProduct(e.target.value)}
                  placeholder="Product or Service name"
                  className="px-2 py-1 text-[11px] bg-white border border-indigo-200 rounded-md w-40"
                />
                <datalist id="jts-products-datalist">
                  {dynamicProducts.map((prod) => (
                    <option key={prod} value={prod} />
                  ))}
                </datalist>
                <select
                  value={aiLanguage}
                  onChange={(e) => setAiLanguage(e.target.value)}
                  className="px-2 py-1 text-[11px] bg-white border border-indigo-200 rounded-md"
                >
                  <option value="english">English</option>
                  <option value="hinglish">Hinglish</option>
                </select>
                <select
                  value={aiTone}
                  onChange={(e) => setAiTone(e.target.value)}
                  className="px-2 py-1 text-[11px] bg-white border border-indigo-200 rounded-md"
                >
                  <option value="professional">Consultative</option>
                  <option value="urgent">Urgent Offer</option>
                </select>
                <button
                  type="button"
                  disabled={generatingAi}
                  onClick={handleGenerateAiCopy}
                  className="px-2.5 py-1 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                >
                  {generatingAi ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                  Write with AI
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Email Subject Line</label>
              <input
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full px-2.5 py-1.5 text-[12px] bg-slate-50/70 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-1 mb-1">
                <label className="text-[11px] font-medium text-slate-600">Day-1 Primary Message</label>
                <div className="flex items-center flex-wrap gap-1">
                  {PLACEHOLDER_PILLS.map((p) => (
                    <button
                      key={p.token}
                      type="button"
                      onClick={() => insertPlaceholder(p.token)}
                      className="px-1.5 py-0.5 rounded bg-slate-100 hover:bg-indigo-50 text-slate-600 hover:text-indigo-700 text-[10px] font-mono-num cursor-pointer"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
              <textarea
                ref={messageBoxRef}
                rows={5}
                required
                value={messageTemplate}
                onChange={(e) => setMessageTemplate(e.target.value)}
                className="w-full p-2.5 text-[12px] leading-relaxed bg-slate-50/70 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Tracked CTA Link URL</label>
              <input
                value={ctaUrl}
                onChange={(e) => setCtaUrl(e.target.value)}
                placeholder="https://maventratechnologies.com/book-demo"
                className="w-full px-2.5 py-1.5 text-[11.5px] bg-slate-50/70 border border-slate-200 rounded-lg font-mono-num focus:bg-white focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>
        </div>

        {/* Card 3: Anti-Ban Shield, Timezone Schedule, Drip & Launch */}
        <div className="bg-white border border-slate-200/90 rounded-xl shadow-xs overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-100 bg-slate-50/50">
            <h2 className="text-[13px] font-bold text-slate-900">3. Anti-Ban, Schedule & Drip Launch</h2>
          </div>

          <div className="p-4 space-y-3">
            <div className="p-2.5 rounded-xl bg-emerald-50/50 border border-emerald-200/80 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
              <div className="sm:col-span-5">
                <label className="block text-[10.5px] font-semibold text-emerald-900 mb-0.5 flex items-center gap-1">
                  <ShieldAlert className="w-3 h-3 text-emerald-700" /> Random Delay (Anti-Ban)
                </label>
                <select
                  value={delayPreset}
                  onChange={(e) => setDelayPreset(e.target.value)}
                  className="w-full px-2 py-1 text-[11px] bg-white border border-emerald-200 rounded-md font-mono-num"
                >
                  {DELAY_PRESETS.map((p) => (
                    <option key={p.key} value={p.key}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[10.5px] font-semibold text-emerald-900 mb-0.5">Daily Cap</label>
                <select
                  value={dailyCap}
                  onChange={(e) => setDailyCap(Number(e.target.value))}
                  className="w-full px-2 py-1 text-[11px] bg-white border border-emerald-200 rounded-md font-mono-num"
                >
                  <option value={50}>50 msgs/run</option>
                  <option value={150}>150 msgs/run</option>
                  <option value={250}>250 msgs/run</option>
                  <option value={500}>500 msgs/run</option>
                </select>
              </div>

              <div className="sm:col-span-4 flex items-center gap-2 pt-3">
                <input
                  id="spintaxToggle"
                  type="checkbox"
                  checked={useSpintax}
                  onChange={(e) => setUseSpintax(e.target.checked)}
                  className="rounded border-emerald-400"
                />
                <label htmlFor="spintaxToggle" className="text-[11px] font-medium text-emerald-900 cursor-pointer">
                  Auto-Spintax Variation
                </label>
              </div>
            </div>

            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
              <div className={scheduleMode === 'scheduled' ? 'sm:col-span-4' : 'sm:col-span-5'}>
                <label className="block text-[10.5px] font-semibold text-slate-700 mb-0.5 flex items-center gap-1">
                  <CalendarClock className="w-3 h-3 text-indigo-600" /> Launch Timing
                </label>
                <select
                  value={scheduleMode}
                  onChange={(e) => setScheduleMode(e.target.value)}
                  className="w-full px-2 py-1 text-[11px] bg-white border border-slate-200 rounded-md font-medium"
                >
                  <option value="now">Send Immediately (1-by-1)</option>
                  <option value="scheduled">Schedule by Timezone</option>
                </select>
              </div>

              {scheduleMode === 'now' ? (
                <div className="sm:col-span-7 text-[11px] text-slate-500 pb-1">
                  Dispatches sequentially right after launch using your anti-ban delay settings.
                </div>
              ) : (
                <>
                  <div className="sm:col-span-4">
                    <label className="block text-[10.5px] font-medium text-slate-600 mb-0.5">Country Timezone</label>
                    <select
                      value={timezone}
                      onChange={(e) => setTimezone(e.target.value)}
                      className="w-full px-2 py-1 text-[11px] bg-white border border-slate-200 rounded-md"
                    >
                      {Array.from(
                        new Map(
                          [
                            ...(summary?.regions || [])
                              .filter((r) => r.timezone)
                              .map((r) => [r.timezone, `${r.name} (${r.timezone})`]),
                            ['Asia/Dubai', 'Dubai / UAE (GST UTC+4)'],
                            ['Asia/Kolkata', 'India (IST UTC+5:30)'],
                            ['Asia/Riyadh', 'Saudi Arabia (AST UTC+3)'],
                            ['Asia/Qatar', 'Qatar (AST UTC+3)'],
                            ['Asia/Muscat', 'Oman (GST UTC+4)'],
                            ['Europe/London', 'UK (GMT UTC+0)'],
                            ['America/New_York', 'USA (EST UTC-5)'],
                          ]
                        ).entries()
                      ).map(([tz, label]) => (
                        <option key={tz} value={tz}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block text-[10.5px] font-medium text-slate-600 mb-0.5">Date & Local Time</label>
                    <input
                      type="datetime-local"
                      value={scheduledLocal}
                      onChange={(e) => setScheduledLocal(e.target.value)}
                      className="w-full px-2 py-1 text-[11px] bg-white border border-slate-200 rounded-md font-mono-num"
                    />
                  </div>
                </>
              )}
            </div>

            <div className="p-3 rounded-xl bg-amber-50/40 border border-amber-200/80 space-y-2">
              <label className="flex items-center gap-2 text-[11.5px] font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enableDrip}
                  onChange={(e) => setEnableDrip(e.target.checked)}
                  className="rounded border-amber-400"
                />
                <Repeat className="w-3.5 h-3.5 text-amber-600" />
                Automated Follow-Up Drip (Day-3 & Day-7 if Lead Doesn't Reply/Click)
              </label>

              {enableDrip && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                      Day-3 Gentle Follow-up
                    </label>
                    <textarea
                      rows={2}
                      value={dripDay3}
                      onChange={(e) => setDripDay3(e.target.value)}
                      className="w-full p-2 text-[11px] bg-white border border-amber-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                      Day-7 Final Check-in
                    </label>
                    <textarea
                      rows={2}
                      value={dripDay7}
                      onChange={(e) => setDripDay7(e.target.value)}
                      className="w-full p-2 text-[11px] bg-white border border-amber-200 rounded-lg"
                    />
                  </div>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={launching || audienceStats.totalDispatches === 0}
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold text-[12.5px] flex items-center justify-center gap-2 shadow-sm cursor-pointer transition"
            >
              {launching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              {scheduleMode === 'scheduled'
                ? `Schedule Campaign (${audienceStats.totalDispatches} Dispatches)`
                : `Start 1-by-1 ${mode === 'live' ? 'LIVE' : 'Demo'} Send (${audienceStats.totalDispatches} Dispatches)`}
            </button>
          </div>
        </div>
      </form>

      {/* RIGHT 5 COLS: Sticky Tabbed Live Preview & Live Queue Monitor (Zero Cut-off) */}
      <div className="xl:col-span-5 xl:sticky xl:top-0 space-y-3 min-w-0">
        <div className="bg-white border border-slate-200/90 rounded-xl p-1.5 shadow-xs flex items-center justify-between gap-2">
          <div className="grid grid-cols-2 gap-1 flex-1 bg-slate-100 p-0.5 rounded-lg">
            <button
              type="button"
              onClick={() => setRightTab('preview')}
              className={`px-2.5 py-1.5 rounded-md text-[11.5px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition ${
                rightTab === 'preview'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Eye className="w-3.5 h-3.5 text-indigo-600" />
              Live Preview
            </button>
            <button
              type="button"
              onClick={() => setRightTab('queue')}
              className={`px-2.5 py-1.5 rounded-md text-[11.5px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition ${
                rightTab === 'queue'
                  ? 'bg-slate-950 text-white shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Radio
                className={`w-3.5 h-3.5 ${
                  activeCampaign?.status === 'running' ? 'text-emerald-400 animate-pulse' : 'text-emerald-600'
                }`}
              />
              Queue Monitor
              {activeCampaign && (
                <span className="px-1.5 py-0.2 rounded-full bg-emerald-500/20 text-emerald-500 text-[10px] font-mono-num">
                  {activeCampaign.sent_count}/{activeCampaign.total_targets}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Tab 1: Real-Lead Live Preview */}
        {rightTab === 'preview' ? (
          <div className="bg-white border border-slate-200/90 rounded-xl shadow-xs overflow-hidden">
            <div className="px-3.5 py-2.5 border-b border-slate-100 flex items-center justify-between gap-2 bg-slate-50/60">
              <span className="text-[12px] font-semibold text-slate-800 flex items-center gap-1.5 shrink-0">
                <Eye className="w-3.5 h-3.5 text-indigo-600" /> Prospect Message Preview
              </span>
              {eligibleLeads.length > 0 ? (
                <select
                  value={previewLeadId}
                  onChange={(e) => setPreviewLeadId(e.target.value)}
                  className="max-w-[215px] truncate px-2 py-1 text-[10.5px] bg-white border border-slate-200 rounded-md text-slate-700"
                >
                  {eligibleLeads.slice(0, 25).map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.business_name} ({l.city || l.region})
                    </option>
                  ))}
                </select>
              ) : (
                <span className="text-[10.5px] text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full font-medium">
                  No matching leads
                </span>
              )}
            </div>

            <div className="p-3.5 bg-[#ECE5DD]/60 max-h-[520px] overflow-y-auto">
              <div className="bg-white rounded-xl p-3.5 shadow-xs border border-slate-200/80 space-y-2.5">
                {channels.includes('email') && samplePreviewSubject && (
                  <div className="pb-2 border-b border-slate-100 text-[11px] text-slate-500">
                    <span className="font-semibold text-slate-700">Subject:</span> {samplePreviewSubject}
                  </div>
                )}
                {imageUrl && (
                  <img
                    src={imageUrl}
                    alt="Campaign Creative Preview"
                    className="w-full h-40 object-cover rounded-lg border border-slate-100"
                  />
                )}
                <div className="text-[12px] text-slate-800 whitespace-pre-line leading-relaxed break-words">
                  {samplePreviewText.split(/(\*[^*\n]+\*)/g).map((part, idx) =>
                    part.startsWith('*') && part.endsWith('*') && part.length > 2 ? (
                      <strong key={idx} className="font-semibold text-slate-950">
                        {part.slice(1, -1)}
                      </strong>
                    ) : (
                      <React.Fragment key={idx}>{part}</React.Fragment>
                    )
                  )}
                </div>
                {ctaUrl && (
                  <div className="pt-2 border-t border-slate-100 text-[11px] text-indigo-600 font-medium truncate">
                    {ctaUrl}
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          /* Tab 2: Live Queue, Drip & Click Monitor */
          <div className="bg-slate-950 text-slate-100 border border-slate-800 rounded-xl shadow-xs overflow-hidden">
          <div className="px-3.5 py-2.5 border-b border-slate-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Radio
                className={`w-3.5 h-3.5 shrink-0 ${
                  activeCampaign?.status === 'running' ? 'text-emerald-400 animate-pulse' : 'text-slate-400'
                }`}
              />
              <span className="text-[12px] font-semibold truncate">Live Queue & Click Monitor</span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {campaigns.length > 0 && (
                <select
                  value={activeCampaign?.id || ''}
                  onChange={(e) => {
                    setLogPage(1);
                    loadCampaigns(Number(e.target.value));
                  }}
                  className="bg-slate-900 border border-slate-700 rounded px-2 py-0.5 text-[10.5px] text-slate-300 max-w-[155px]"
                >
                  {campaigns.map((c) => (
                    <option key={c.id} value={c.id}>
                      #{c.id} {c.name.slice(0, 18)} ({c.status})
                    </option>
                  ))}
                </select>
              )}
              {activeCampaign && (
                <button
                  type="button"
                  onClick={handleDeleteCampaign}
                  title="Delete Campaign"
                  className="p-1 rounded hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
              {campaigns.length > 1 && (
                <button
                  type="button"
                  onClick={() => setShowBulkCampaignDelete((v) => !v)}
                  className="px-1.5 py-0.5 rounded border border-slate-700 hover:border-rose-500/50 text-[10px] text-slate-300 hover:text-rose-300 cursor-pointer"
                >
                  {showBulkCampaignDelete ? 'Close' : 'Bulk'}
                </button>
              )}
            </div>
          </div>

          {showBulkCampaignDelete && campaigns.length > 0 && (
            <div className="px-3.5 py-2.5 bg-slate-900 border-b border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-[10.5px]">
                <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedCampIds.length === campaigns.length}
                    onChange={() =>
                      setSelectedCampIds(
                        selectedCampIds.length === campaigns.length ? [] : campaigns.map((c) => c.id)
                      )
                    }
                    className="accent-rose-500"
                  />
                  Select All ({campaigns.length})
                </label>
                {selectedCampIds.length > 0 && (
                  <button
                    type="button"
                    onClick={handleBulkDeleteCampaigns}
                    className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" /> Delete ({selectedCampIds.length})
                  </button>
                )}
              </div>
              <div className="max-h-28 overflow-y-auto space-y-1">
                {campaigns.map((c) => (
                  <label
                    key={c.id}
                    className="flex items-center justify-between gap-2 text-[10.5px] text-slate-300 cursor-pointer hover:bg-slate-800/70 px-1.5 py-0.5 rounded"
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      <input
                        type="checkbox"
                        checked={selectedCampIds.includes(c.id)}
                        onChange={() =>
                          setSelectedCampIds((prev) =>
                            prev.includes(c.id) ? prev.filter((id) => id !== c.id) : [...prev, c.id]
                          )
                        }
                        className="accent-rose-500"
                      />
                      #{c.id} {c.name}
                    </span>
                    <span className="text-[9.5px] text-slate-500 uppercase">{c.status}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {!activeCampaign ? (
            <div className="p-6 text-center text-[11.5px] text-slate-400">
              No active queue yet. Launch or schedule a campaign to track live 1-by-1 sending!
            </div>
          ) : (
            <div className="p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                <span className="text-slate-300 font-medium truncate max-w-[180px]">{activeCampaign.name}</span>
                <div className="flex items-center gap-1.5">
                  {activeCampaign.status === 'running' ? (
                    <button
                      type="button"
                      onClick={() => handleQueueAction('pause')}
                      className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 flex items-center gap-1 text-[10.5px] cursor-pointer"
                    >
                      <Pause className="w-3 h-3" /> Pause
                    </button>
                  ) : activeCampaign.status !== 'completed' ? (
                    <button
                      type="button"
                      onClick={() => handleQueueAction('start')}
                      className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center gap-1 text-[10.5px] cursor-pointer"
                    >
                      <Play className="w-3 h-3" /> Start Now
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => handleTriggerDripNow('drip_day3')}
                        className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 flex items-center gap-1 text-[10.5px] cursor-pointer"
                      >
                        <Repeat className="w-3 h-3" /> Day-3 Drip
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTriggerDripNow('drip_day7')}
                        className="px-2 py-0.5 rounded bg-violet-500/20 text-violet-300 border border-violet-500/40 flex items-center gap-1 text-[10.5px] cursor-pointer"
                      >
                        <Repeat className="w-3 h-3" /> Day-7 Drip
                      </button>
                    </>
                  )}
                  {activeCampaign.failed_count > 0 && (
                    <button
                      type="button"
                      onClick={() => handleQueueAction('retry-failed')}
                      className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40 flex items-center gap-1 text-[10.5px] cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" /> Retry
                    </button>
                  )}
                </div>
              </div>

              {activeCampaign.status === 'scheduled' && (
                <div className="p-2 rounded-lg bg-indigo-950/70 border border-indigo-700/60 text-[11px] text-indigo-200">
                  Scheduled for <strong>{activeCampaign.scheduled_for_local}</strong> ({activeCampaign.timezone})
                </div>
              )}

              <div>
                <div className="flex justify-between text-[10.5px] font-mono-num text-slate-400 mb-1">
                  <span>
                    Sent: <strong className="text-emerald-400">{activeCampaign.sent_count}</strong>/
                    {activeCampaign.total_targets} •{' '}
                    <span className="text-orange-400">Clicks: {activeCampaign.click_count || 0}</span>
                  </span>
                  <span>{progressPct}%</span>
                </div>
                <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                {activeCampaign.status === 'running' && nextWaitMs && (
                  <div className="text-[10px] text-emerald-400/90 font-mono-num mt-1">
                    Anti-Ban Jitter: Waiting {(nextWaitMs / 1000).toFixed(1)}s before next contact...
                  </div>
                )}
              </div>

              {/* Log Status Filter Pills */}
              <div className="flex items-center flex-wrap gap-1">
                {['all', 'sent', 'queued', 'failed', 'hot'].map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => {
                      setLogFilter(f);
                      setLogPage(1);
                    }}
                    className={`px-2 py-0.5 rounded text-[10px] uppercase font-semibold cursor-pointer ${
                      logFilter === f
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>

              <div className="space-y-1 max-h-[360px] overflow-y-auto pr-1 font-mono-num">
                {filteredLogs
                  .slice((logPage - 1) * logPageSize, logPage * logPageSize)
                  .map((log, i) => (
                    <div
                      key={log.id}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-900/90 border border-slate-800/90 flex items-center justify-between gap-2 text-[11px]"
                    >
                      <div className="min-w-0">
                        <div className="text-slate-200 truncate font-sans font-medium flex items-center gap-1">
                          <span className="text-slate-500 font-mono-num">
                            #{(logPage - 1) * logPageSize + i + 1}
                          </span>
                          <span className="truncate">{log.business_name}</span>
                          {log.step_type !== 'initial' && (
                            <span className="px-1 py-0.2 rounded bg-indigo-500/20 text-indigo-300 text-[9px] shrink-0">
                              DRIP
                            </span>
                          )}
                          {log.clicked_at && (
                            <span className="px-1 py-0.2 rounded bg-orange-500/20 text-orange-300 text-[9.5px] flex items-center gap-0.5 shrink-0">
                              <Flame className="w-2.5 h-2.5" /> HOT
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          [{log.channel.toUpperCase()}] {log.recipient}
                        </div>
                      </div>

                      <div className="shrink-0 flex items-center gap-1.5">
                        {log.status === 'sent' && !log.clicked_at && (
                          <button
                            type="button"
                            onClick={() => handleSimulateLeadClick(log.id, log.business_name)}
                            title="Simulate Lead Click (Marks Lead as Hot)"
                            className="p-1 rounded bg-slate-800 hover:bg-orange-500/20 text-slate-400 hover:text-orange-300 cursor-pointer"
                          >
                            <MousePointerClick className="w-3 h-3" />
                          </button>
                        )}
                        {log.status === 'sent' && (
                          <span className="inline-flex items-center gap-1 text-emerald-400 text-[10.5px]">
                            <CheckCircle2 className="w-3 h-3" /> Sent
                          </span>
                        )}
                        {log.status === 'sending' && (
                          <span className="inline-flex items-center gap-1 text-amber-300 text-[10.5px]">
                            <Loader2 className="w-3 h-3 animate-spin" /> Sending
                          </span>
                        )}
                        {log.status === 'queued' && (
                          <span className="inline-flex items-center gap-1 text-slate-500 text-[10.5px]">
                            <Clock className="w-3 h-3" /> Queued
                          </span>
                        )}
                        {log.status === 'failed' && (
                          <span
                            title={log.provider_response}
                            className="inline-flex items-center gap-1 text-rose-400 text-[10.5px]"
                          >
                            <XCircle className="w-3 h-3" /> Failed
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
              </div>

              {filteredLogs.length > logPageSize && (
                <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-[10.5px] font-mono-num text-slate-400">
                  <span>
                    Page {logPage} / {Math.ceil(filteredLogs.length / logPageSize)} ({filteredLogs.length})
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={logPage <= 1}
                      onClick={() => setLogPage((p) => Math.max(1, p - 1))}
                      className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 disabled:opacity-40 cursor-pointer"
                    >
                      Prev
                    </button>
                    <button
                      type="button"
                      disabled={logPage >= Math.ceil(filteredLogs.length / logPageSize)}
                      onClick={() => setLogPage((p) => p + 1)}
                      className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 disabled:opacity-40 cursor-pointer"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
        )}
      </div>
    </div>
  );
}
