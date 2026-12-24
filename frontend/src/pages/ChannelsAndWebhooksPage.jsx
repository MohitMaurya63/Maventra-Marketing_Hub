import React, { useState, useEffect } from 'react';
import {
  Save,
  MessageSquare,
  Mail,
  Share2,
  Cpu,
  QrCode,
  Smartphone,
  CheckCircle2,
  Loader2,
  LogOut,
  RefreshCw,
  Webhook,
  Zap,
  Copy,
  Eye,
  EyeOff,
  Trash2,
  PlugZap,
  ArrowRight,
} from 'lucide-react';
import { apiFetch, withTokenUrl } from '../services/api';
import { useAuth } from '../context/AuthContext';

const META = {
  whatsapp: {
    title: 'Meta WhatsApp Cloud API (Optional Fallback)',
    subtitle: 'Official Meta Cloud API if not using the Direct QR Bridge above',
    icon: MessageSquare,
    color: 'text-emerald-600 bg-emerald-50',
    fields: [
      {
        key: 'aiAutoReplyEnabled',
        label: 'Enable Gemini AI Auto-Reply Bot on WhatsApp Replies (includes Video Meet link)',
        type: 'checkbox',
      },
      {
        key: 'aiAutoReplyOffer',
        label: 'AI Auto-Reply Core Services / Offer',
        placeholder: 'Website Development, Custom Software/CRM & Automation',
      },
      { key: 'phoneNumberId', label: 'Meta Phone Number ID', placeholder: 'e.g. 10948275920184' },
      { key: 'businessAccountId', label: 'WhatsApp Business Account ID', placeholder: 'e.g. 294810482910' },
      { key: 'accessToken', label: 'Permanent System User Access Token', type: 'password', placeholder: 'EAAGm0PX4ZCps...' },
    ],
  },
  email: {
    title: 'SMTP Bulk Email Engine (Nodemailer + Open/Click Tracker)',
    subtitle: 'Connect Gmail App Password, Hostinger, Zoho, or Microsoft 365',
    icon: Mail,
    color: 'text-blue-600 bg-blue-50',
    fields: [
      { key: 'smtpHost', label: 'SMTP Host', placeholder: 'smtp.gmail.com or smtp.hostinger.com' },
      { key: 'smtpPort', label: 'SMTP Port', placeholder: '587' },
      { key: 'smtpUser', label: 'SMTP Username / Email', placeholder: 'growth@maventratechnologies.com' },
      { key: 'smtpPass', label: 'SMTP Password / App Password', type: 'password', placeholder: '••••••••••••' },
      { key: 'fromName', label: 'Sender Display Name', placeholder: 'Maventra Technologies' },
    ],
  },
  facebook: {
    title: 'Facebook Page, Lead Ads & Comment-to-DM',
    subtitle: 'Auto-capture FB Lead Ads & auto-DM users who comment trigger keywords',
    icon: Share2,
    color: 'text-indigo-600 bg-indigo-50',
    fields: [
      { key: 'pageName', label: 'Facebook Page Name', placeholder: 'Maventra Technologies Official' },
      { key: 'pageId', label: 'Facebook Page ID', placeholder: 'e.g. 1029384756102' },
      { key: 'pageAccessToken', label: 'Page Access Token', type: 'password', placeholder: 'EAAG...' },
      { key: 'verifyToken', label: 'Webhook Verify Token', placeholder: 'jts_meta_verify_2026' },
      { key: 'commentKeywords', label: 'Comment-to-DM Keywords', placeholder: 'DEMO, PRICE, INFO, INTERESTED' },
      { key: 'autoReplyTemplate', label: 'Auto-DM Reply Template ({{name}})', placeholder: 'Hi {{name}}! Thanks for reaching out...' },
    ],
  },
  instagram: {
    title: 'Instagram Business & Comment-to-DM',
    subtitle: 'Publish posts & auto-DM followers commenting keyword triggers',
    icon: Share2,
    color: 'text-pink-600 bg-pink-50',
    fields: [
      { key: 'igHandle', label: 'Instagram Handle', placeholder: '@maventra.tech' },
      { key: 'igBusinessId', label: 'IG Business Account ID', placeholder: '17841400000000' },
      { key: 'accessToken', label: 'Meta Graph Access Token', type: 'password', placeholder: 'EAAG...' },
      { key: 'commentKeywords', label: 'Comment-to-DM Keywords', placeholder: 'DEMO, PRICE, DETAILS, LINK' },
      { key: 'autoReplyTemplate', label: 'Auto-DM Reply Template ({{name}})', placeholder: 'Hey {{name}}! Just DM’d you...' },
    ],
  },
  telegram: {
    title: 'Telegram Bot & Channel Broadcast (@jts_marketing_bot)',
    subtitle: 'Send flyers, campaign broadcasts & hot-lead alerts via your Telegram Bot API',
    icon: MessageSquare,
    color: 'text-sky-600 bg-sky-50',
    fields: [
      { key: 'botUsername', label: 'Bot Username', placeholder: '@jts_marketing_bot' },
      { key: 'botToken', label: 'BotFather HTTP API Token', type: 'password', placeholder: '9283392033:AA...' },
      { key: 'defaultChatId', label: 'Target Channel / Group / Chat ID', placeholder: '@your_channel or -100123456789' },
    ],
  },
  workspace: {
    title: 'Workspace & Brand Settings (Dynamic Defaults)',
    subtitle: 'Configure company name, default CTA booking URL, product suggestions & Inbox quick replies',
    icon: Cpu,
    color: 'text-slate-700 bg-slate-100',
    fields: [
      { key: 'companyName', label: 'Company / Brand Name', placeholder: 'Maventra Technologies' },
      { key: 'defaultCtaUrl', label: 'Default Booking / CTA URL', placeholder: 'https://maventratechnologies.com/book-demo' },
      { key: 'jtsMeetBaseUrl', label: 'Video Meet Base URL (Primary Meeting Link)', placeholder: 'https://meet.jtsmiddleeast.com' },
      { key: 'productsCsv', label: 'Product Suggestions (comma-separated)', placeholder: 'Product A, Product B...' },
      { key: 'quickRepliesCsv', label: 'Inbox Quick Replies (pipe | separated)', placeholder: 'Reply 1|Reply 2...' },
    ],
  },
  ai_scraper: {
    title: 'Google Maps (Serper.dev) & Gemini AI Keys',
    subtitle: 'Add Serper.dev key for 90%+ Google Maps phone numbers & Gemini key for AI copy',
    icon: Cpu,
    color: 'text-violet-600 bg-violet-50',
    fields: [
      { key: 'serperApiKey', label: 'Serper.dev Google Maps Key (Recommended)', type: 'password', placeholder: 'Free key from serper.dev' },
      { key: 'geminiApiKey', label: 'Google Gemini API Key (Live AI Copywriter)', type: 'password', placeholder: 'AIzaSy...' },
      { key: 'googlePlacesApiKey', label: 'Official Google Places API Key', type: 'password', placeholder: 'AIzaSy...' },
    ],
  },
};

export default function ChannelsAndWebhooksPage({
  globalRegion = 'All',
  summary,
  onOpenSheet,
  notify,
  onSaved,
}) {
  const { isAdmin } = useAuth();
  const [channels, setChannels] = useState([]);
  const [webhookEvents, setWebhookEvents] = useState([]);
  const [eventsPage, setEventsPage] = useState(1);
  const eventsPageSize = 5;

  const [savingKey, setSavingKey] = useState('');
  const [testingKey, setTestingKey] = useState('');
  const [revealedSecrets, setRevealedSecrets] = useState({});
  const [waSlot, setWaSlot] = useState('primary');
  const [waQr, setWaQr] = useState({ status: 'disconnected', qrDataUrl: '', connectedPhone: '', connectedName: '', poolConnectedCount: 0, slots: [] });
  const [qrLoading, setQrLoading] = useState(false);

  // Dynamic Inbound Webhook Tester Form
  const [testWebhook, setTestWebhook] = useState({
    platform: 'instagram',
    eventType: 'comment_dm',
    region: globalRegion === 'All' ? summary?.regions?.[0]?.name || 'India' : globalRegion,
    senderName: '',
    contact: '',
    city: '',
    commentText: 'Please send DEMO & PRICE details',
  });

  useEffect(() => {
    if (globalRegion !== 'All') {
      setTestWebhook((prev) => ({ ...prev, region: globalRegion }));
    }
  }, [globalRegion]);

  const load = async (slotOverride = waSlot) => {
    try {
      const [rows, qrSt, evts] = await Promise.all([
        apiFetch('/api/channels'),
        apiFetch(`/api/whatsapp-qr/status?slot=${encodeURIComponent(slotOverride)}`),
        apiFetch('/api/webhooks/events'),
      ]);
      setChannels(rows);
      setWaQr(qrSt);
      setWebhookEvents(evts);
    } catch {}
  };

  useEffect(() => {
    load(waSlot);
  }, [waSlot]);

  useEffect(() => {
    const es = new EventSource(withTokenUrl(`/api/whatsapp-qr/stream?slot=${encodeURIComponent(waSlot)}`));
    es.onmessage = (evt) => {
      try {
        const fresh = JSON.parse(evt.data || '{}');
        if (fresh?.status) {
          setWaQr((prev) => {
            if (prev.status !== 'connected' && fresh.status === 'connected') {
              notify(`WhatsApp Connected (${waSlot}): ${fresh.connectedPhone}!`, 'success');
              onSaved?.();
            }
            return fresh;
          });
        }
      } catch {}
    };
    return () => es.close();
  }, [waSlot]);

  const handleStartQr = async () => {
    setQrLoading(true);
    try {
      const st = await apiFetch('/api/whatsapp-qr/start', {
        method: 'POST',
        body: JSON.stringify({ slot: waSlot }),
      });
      setWaQr(st);
      notify(`Generating live WhatsApp QR (${waSlot})...`, 'success');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setQrLoading(false);
    }
  };

  const handleDisconnectQr = async () => {
    setQrLoading(true);
    try {
      const st = await apiFetch('/api/whatsapp-qr/disconnect', {
        method: 'POST',
        body: JSON.stringify({ slot: waSlot }),
      });
      setWaQr(st);
      onSaved?.();
      notify(`WhatsApp QR (${waSlot}) disconnected`, 'success');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setQrLoading(false);
    }
  };

  const handleFireCustomWebhook = async (e) => {
    e.preventDefault();
    if (!testWebhook.senderName.trim()) {
      notify('Enter a prospect / business name to test inbound capture', 'error');
      return;
    }
    try {
      const isEmail = testWebhook.contact.includes('@');
      const isHandle = testWebhook.contact.startsWith('@');
      const payload = {
        platform: testWebhook.platform,
        eventType: testWebhook.eventType,
        senderName: testWebhook.senderName.trim(),
        phone: !isEmail && !isHandle ? testWebhook.contact.trim() : '',
        email: isEmail ? testWebhook.contact.trim() : '',
        handle: isHandle ? testWebhook.contact.trim() : '',
        region: testWebhook.region || summary?.regions?.[0]?.name || 'India',
        city: testWebhook.city.trim() || testWebhook.region || 'Mumbai',
        commentText: testWebhook.commentText.trim() || 'DEMO',
      };
      const res = await apiFetch('/api/webhooks/simulate', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setTestWebhook((prev) => ({ ...prev, senderName: '', contact: '', city: '' }));
      await load();
      onSaved?.();
      notify(`Captured ${res.lead.business_name} into Hot Leads + Auto-DM triggered!`, 'success');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleDeleteEvent = async (id) => {
    try {
      await apiFetch(`/api/webhooks/events/${id}`, { method: 'DELETE' });
      await load();
      onSaved?.();
      notify('Webhook event deleted', 'success');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleClearEvents = async () => {
    try {
      await apiFetch('/api/webhooks/events', { method: 'DELETE' });
      await load();
      onSaved?.();
      notify('Cleared all webhook logs', 'success');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const updateField = (channelName, fieldKey, val) => {
    setChannels((prev) =>
      prev.map((c) => (c.channel === channelName ? { ...c, config: { ...c.config, [fieldKey]: val } } : c))
    );
  };

  const updateMode = (channelName, mode) => {
    setChannels((prev) => prev.map((c) => (c.channel === channelName ? { ...c, mode } : c)));
  };

  const saveChannel = async (chObj) => {
    setSavingKey(chObj.channel);
    try {
      await apiFetch(`/api/channels/${chObj.channel}`, {
        method: 'PUT',
        body: JSON.stringify({
          enabled: chObj.enabled,
          mode: chObj.mode,
          config: chObj.config,
        }),
      });
      onSaved?.();
      notify(`${META[chObj.channel]?.title || chObj.channel} saved!`, 'success');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSavingKey('');
    }
  };

  const testChannel = async (channelName) => {
    setTestingKey(channelName);
    try {
      const res = await apiFetch(`/api/channels/${channelName}/test`, { method: 'POST' });
      notify(res.message || 'Connection verified', 'success');
    } catch (err) {
      notify(err.message || 'Connection test failed', 'error');
    } finally {
      setTestingKey('');
    }
  };

  const fbConfig = channels.find((c) => c.channel === 'facebook')?.config || {};
  const dynamicVerifyToken = fbConfig.verifyToken || 'jts_meta_verify_2026';
  const callbackUrl =
    window.location.hostname === 'localhost'
      ? 'http://localhost:5080/api/webhooks/meta'
      : `${window.location.origin}/api/webhooks/meta`;

  const dynamicRegionNames =
    (summary?.regions || []).length > 0 ? summary.regions.map((r) => r.name) : ['UAE', 'India'];

  return (
    <div className="space-y-4">
      {/* Direct WhatsApp QR Scanner */}
      <div className="bg-white border-2 border-emerald-500/30 rounded-xl p-4 shadow-xs">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          <div className="md:col-span-8 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <Smartphone className="w-3 h-3" /> Multi-Device WhatsApp Rotation Pool ({waQr.poolConnectedCount || 0}/3 Live)
              </div>
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200 text-[10.5px] font-semibold">
                {[
                  { id: 'primary', label: 'Primary' },
                  { id: 'slot_2', label: 'Sender #2' },
                  { id: 'slot_3', label: 'Sender #3' },
                ].map((s) => {
                  const slotInfo = (waQr.slots || []).find((x) => x.slotId === s.id);
                  const live = slotInfo?.status === 'connected';
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setWaSlot(s.id)}
                      className={`px-2 py-0.5 rounded-md cursor-pointer flex items-center gap-1 ${
                        waSlot === s.id ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${live ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                      {s.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <h2 className="text-[14px] font-bold text-slate-900">
              Pair WhatsApp Business Device
            </h2>
            <p className="text-[11.5px] text-slate-600 leading-relaxed">
              Scan once via <strong>WhatsApp → Linked Devices → Link a Device</strong> to send Flyer Images + Personalized Spintax messages 1-by-1 and auto-capture replies as <strong>Hot Leads</strong>.
            </p>

            <div className="pt-1 flex items-center flex-wrap gap-2">
              {waQr.status === 'connected' ? (
                <>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-[12px] font-semibold">
                    <CheckCircle2 className="w-4 h-4" /> Connected: {waQr.connectedPhone} ({waQr.connectedName})
                  </span>
                  {isAdmin && (
                    <button
                      onClick={handleDisconnectQr}
                      disabled={qrLoading}
                      className="px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11.5px] font-medium flex items-center gap-1.5 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" /> Disconnect
                    </button>
                  )}
                </>
              ) : (
                <button
                  onClick={handleStartQr}
                  disabled={qrLoading || waQr.status === 'initializing'}
                  className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-[12px] font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  {waQr.status === 'initializing' || qrLoading ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" /> Generating Live QR...
                    </>
                  ) : waQr.status === 'qr_ready' ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5" /> Refresh QR Code
                    </>
                  ) : (
                    <>
                      <QrCode className="w-4 h-4" /> Generate WhatsApp QR Code
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          <div className="md:col-span-4 flex flex-col items-center justify-center">
            {waQr.status === 'qr_ready' && waQr.qrDataUrl ? (
              <div className="p-2.5 bg-white border-2 border-emerald-500 rounded-xl shadow-sm text-center">
                <img src={waQr.qrDataUrl} alt="Scan WhatsApp QR" className="w-44 h-44 mx-auto rounded" />
                <span className="block text-[10.5px] font-semibold text-emerald-700 mt-1">
                  Scan with WhatsApp → Linked Devices
                </span>
              </div>
            ) : waQr.status === 'connected' ? (
              <div className="w-44 h-36 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-col items-center justify-center text-center p-3">
                <CheckCircle2 className="w-9 h-9 text-emerald-600 mb-1.5" />
                <div className="text-[12px] font-bold text-emerald-900">Device Active</div>
                <div className="text-[11px] text-emerald-700 font-mono-num">{waQr.connectedPhone}</div>
              </div>
            ) : (
              <div className="w-44 h-36 rounded-xl bg-slate-50 border border-dashed border-slate-300 flex flex-col items-center justify-center text-center p-3 text-slate-400">
                <QrCode className="w-8 h-8 mb-1.5 text-slate-300" />
                <span className="text-[11px]">Click "Generate WhatsApp QR Code"</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Meta Lead Ads & Comment-to-DM Webhook Center */}
      <div className="bg-white border border-indigo-200/90 rounded-xl p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-pink-50 text-pink-700 border border-pink-200">
              <Webhook className="w-3 h-3" /> Meta Graph Webhook & Auto-DM Engine
            </div>
            <h3 className="text-[13.5px] font-bold text-slate-900 mt-1">
              Facebook & Instagram Inbound Lead Capture + Auto-DM Responder
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Callback URL:{' '}
              <code className="bg-slate-100 px-1.5 py-0.5 rounded font-mono-num">{callbackUrl}</code> • Verify Token:{' '}
              <code className="bg-slate-100 px-1.5 py-0.5 rounded font-mono-num">{dynamicVerifyToken}</code>
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(callbackUrl);
                notify('Webhook Callback URL copied!', 'success');
              }}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-medium flex items-center gap-1 cursor-pointer"
            >
              <Copy className="w-3 h-3" /> Copy Webhook URL
            </button>
            {onOpenSheet && (
              <button
                type="button"
                onClick={() => onOpenSheet('hot')}
                className="px-2.5 py-1.5 rounded-lg bg-orange-50 hover:bg-orange-100 text-orange-800 border border-orange-200 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
              >
                View Hot Leads <ArrowRight className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* Dynamic Inbound Webhook Tester Form */}
        <form
          onSubmit={handleFireCustomWebhook}
          className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 grid grid-cols-1 sm:grid-cols-12 gap-2 items-end"
        >
          <div className="sm:col-span-2">
            <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">Platform</label>
            <select
              value={testWebhook.platform}
              onChange={(e) => setTestWebhook({ ...testWebhook, platform: e.target.value })}
              className="w-full px-2 py-1.5 text-[11px] bg-white border border-slate-200 rounded-md"
            >
              <option value="instagram">Instagram</option>
              <option value="facebook">Facebook</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">Event Type</label>
            <select
              value={testWebhook.eventType}
              onChange={(e) => setTestWebhook({ ...testWebhook, eventType: e.target.value })}
              className="w-full px-2 py-1.5 text-[11px] bg-white border border-slate-200 rounded-md"
            >
              <option value="comment_dm">Comment-to-DM</option>
              <option value="leadgen">Lead Ad Form</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">Prospect Name *</label>
            <input
              required
              value={testWebhook.senderName}
              onChange={(e) => setTestWebhook({ ...testWebhook, senderName: e.target.value })}
              placeholder="e.g. Apex Gym"
              className="w-full px-2 py-1.5 text-[11px] bg-white border border-slate-200 rounded-md"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">Phone / Email / @IG</label>
            <input
              value={testWebhook.contact}
              onChange={(e) => setTestWebhook({ ...testWebhook, contact: e.target.value })}
              placeholder="+97150... or @handle"
              className="w-full px-2 py-1.5 text-[11px] bg-white border border-slate-200 rounded-md font-mono-num"
            />
          </div>
          <div className="sm:col-span-1">
            <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">Region</label>
            <select
              value={testWebhook.region}
              onChange={(e) => setTestWebhook({ ...testWebhook, region: e.target.value })}
              className="w-full px-1.5 py-1.5 text-[11px] bg-white border border-slate-200 rounded-md"
            >
              {dynamicRegionNames.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">Comment / Form Text</label>
            <input
              value={testWebhook.commentText}
              onChange={(e) => setTestWebhook({ ...testWebhook, commentText: e.target.value })}
              className="w-full px-2 py-1.5 text-[11px] bg-white border border-slate-200 rounded-md"
            />
          </div>
          <div className="sm:col-span-1">
            <button
              type="submit"
              className="w-full py-1.5 px-2 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
              title="Fire Inbound Webhook Test"
            >
              <Zap className="w-3.5 h-3.5" /> Test
            </button>
          </div>
        </form>

        {/* Inbound Webhook Events Log Table with Delete & Pagination */}
        {webhookEvents.length > 0 && (
          <div className="border border-slate-200/80 rounded-lg overflow-hidden">
            <div className="px-3 py-1.5 bg-slate-50 border-b border-slate-200/80 flex items-center justify-between text-[11px]">
              <span className="font-semibold text-slate-700">
                Inbound Webhook Captures ({webhookEvents.length})
              </span>
              {isAdmin && (
                <button
                  type="button"
                  onClick={handleClearEvents}
                  className="text-rose-600 hover:underline text-[10.5px] font-medium cursor-pointer"
                >
                  Clear All Logs
                </button>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[11.5px]">
                <thead>
                  <tr className="bg-slate-50/60 border-b border-slate-200 text-[10px] font-semibold uppercase text-slate-500">
                    <th className="py-1.5 px-3">Platform</th>
                    <th className="py-1.5 px-3">Prospect</th>
                    <th className="py-1.5 px-3">Trigger / Comment</th>
                    <th className="py-1.5 px-3">Auto-DM / Action Status</th>
                    <th className="py-1.5 px-3">Time</th>
                    <th className="py-1.5 px-3 text-right">Del</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {webhookEvents
                    .slice((eventsPage - 1) * eventsPageSize, eventsPage * eventsPageSize)
                    .map((ev) => (
                      <tr key={ev.id} className="hover:bg-slate-50/70">
                        <td className="py-1.5 px-3 capitalize font-medium text-slate-700">{ev.platform}</td>
                        <td className="py-1.5 px-3 font-semibold text-slate-900">
                          {ev.sender_name}{' '}
                          <span className="text-[10.5px] font-normal text-slate-400 font-mono-num">
                            ({ev.sender_contact})
                          </span>
                        </td>
                        <td className="py-1.5 px-3 text-slate-600">{ev.trigger_text}</td>
                        <td className="py-1.5 px-3 text-emerald-700 font-medium">{ev.auto_reply_status}</td>
                        <td className="py-1.5 px-3 text-[10px] font-mono-num text-slate-400">
                          {ev.created_at ? new Date(ev.created_at).toLocaleTimeString() : '—'}
                        </td>
                        <td className="py-1.5 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteEvent(ev.id)}
                            className="p-1 rounded hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>

            {webhookEvents.length > eventsPageSize && (
              <div className="px-3 py-1.5 bg-slate-50 border-t border-slate-200/80 flex items-center justify-between text-[10.5px] font-mono-num text-slate-500">
                <span>
                  Page {eventsPage} / {Math.ceil(webhookEvents.length / eventsPageSize)}
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    disabled={eventsPage <= 1}
                    onClick={() => setEventsPage((p) => Math.max(1, p - 1))}
                    className="px-2 py-0.5 rounded bg-white border border-slate-200 disabled:opacity-40 cursor-pointer"
                  >
                    Prev
                  </button>
                  <button
                    type="button"
                    disabled={eventsPage >= Math.ceil(webhookEvents.length / eventsPageSize)}
                    onClick={() => setEventsPage((p) => p + 1)}
                    className="px-2 py-0.5 rounded bg-white border border-slate-200 disabled:opacity-40 cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* API Configuration Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {channels.map((ch) => {
          const meta = META[ch.channel];
          if (!meta) return null;
          const Icon = meta.icon;

          return (
            <div
              key={ch.channel}
              className={`bg-white border border-slate-200/90 rounded-xl p-4 shadow-xs flex flex-col justify-between space-y-3 ${
                ch.channel === 'workspace' ? 'md:col-span-2' : ''
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${meta.color}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-[13px] font-semibold text-slate-900">{meta.title}</h3>
                      <p className="text-[11px] text-slate-500 leading-snug">{meta.subtitle}</p>
                    </div>
                  </div>

                  {ch.channel !== 'ai_scraper' && ch.channel !== 'workspace' && (
                    <select
                      disabled={!isAdmin}
                      value={ch.mode}
                      onChange={(e) => updateMode(ch.channel, e.target.value)}
                      className={`px-2 py-1 rounded-md text-[10.5px] font-semibold border ${
                        ch.mode === 'live'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-slate-100 text-slate-600 border-slate-200'
                      }`}
                    >
                      <option value="sandbox">Demo Queue</option>
                      <option value="live">Live API</option>
                    </select>
                  )}
                </div>

                {isAdmin ? (
                  <div
                    className={
                      ch.channel === 'workspace'
                        ? 'grid grid-cols-1 md:grid-cols-2 gap-3 pt-1'
                        : 'space-y-2 pt-1'
                    }
                  >
                    {meta.fields.map((f) => {
                      if (f.type === 'checkbox') {
                        return (
                          <label
                            key={f.key}
                            className="md:col-span-2 flex items-center gap-2 px-2.5 py-2 rounded-lg bg-emerald-50/70 border border-emerald-200/80 text-[11.5px] font-medium text-emerald-900 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={Boolean(ch.config?.[f.key])}
                              onChange={(e) => updateField(ch.channel, f.key, e.target.checked)}
                              className="accent-emerald-600"
                            />
                            {f.label}
                          </label>
                        );
                      }

                      const secretId = `${ch.channel}:${f.key}`;
                      const isSecret = f.type === 'password';
                      const revealed = Boolean(revealedSecrets[secretId]);

                      return (
                        <div key={f.key}>
                          <label className="block text-[10.5px] font-medium text-slate-600 mb-0.5">{f.label}</label>
                          <div className="relative">
                            <input
                              type={isSecret && !revealed ? 'password' : 'text'}
                              value={ch.config?.[f.key] || ''}
                              onChange={(e) => updateField(ch.channel, f.key, e.target.value)}
                              placeholder={f.placeholder}
                              className={`w-full px-2.5 py-1.5 text-[11.5px] bg-slate-50/70 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-indigo-500 font-mono-num ${
                                isSecret ? 'pr-8' : ''
                              }`}
                            />
                            {isSecret && (
                              <button
                                type="button"
                                onClick={() =>
                                  setRevealedSecrets((prev) => ({ ...prev, [secretId]: !prev[secretId] }))
                                }
                                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                              >
                                {revealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-[11px] text-slate-400 italic pt-1">
                    API credentials managed by Super Admin.
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => testChannel(ch.channel)}
                  disabled={testingKey === ch.channel}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                >
                  {testingKey === ch.channel ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <PlugZap className="w-3.5 h-3.5 text-indigo-600" />
                  )}
                  Test Connection
                </button>

                {isAdmin && (
                  <button
                    onClick={() => saveChannel(ch)}
                    disabled={savingKey === ch.channel}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11.5px] font-medium flex items-center gap-1.5 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {savingKey === ch.channel ? 'Saving...' : 'Save Settings'}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
