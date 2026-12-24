import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  MessageSquareMore,
  Send,
  Flame,
  CalendarClock,
  Loader2,
  RefreshCw,
  Briefcase,
  Phone,
  Mail,
  Search,
  Video,
  ExternalLink,
  Trash2,
} from 'lucide-react';
import { apiFetch, withTokenUrl } from '../services/api';

const DEAL_STAGES = [
  { id: 'prospect', label: 'Prospect', badge: 'bg-slate-100 text-slate-700' },
  { id: 'demo_booked', label: 'Demo Booked', badge: 'bg-indigo-100 text-indigo-700' },
  { id: 'proposal_sent', label: 'Proposal Sent', badge: 'bg-amber-100 text-amber-800' },
  { id: 'closed_won', label: 'Closed Won', badge: 'bg-emerald-100 text-emerald-700' },
  { id: 'closed_lost', label: 'Closed Lost', badge: 'bg-rose-100 text-rose-700' },
];

const QUICK_REPLIES = [
  { label: '+ Demo Slot', text: 'Thanks for replying! Can we schedule a quick 10-minute live demo tomorrow at 3:00 PM?' },
  { label: '+ Pricing & Deck', text: 'Sharing Maventra Technologies brochure & pricing details now. Let us know your preferred slot!' },
  { label: '+ Confirming Demo', text: 'Confirmed! Our specialist will connect with you at the scheduled time.' },
];

function renderMessageWithLinks(text = '', isOutbound = false) {
  const parts = String(text).split(/(https?:\/\/[^\s]+)/g);
  return parts.map((part, i) =>
    /^https?:\/\//i.test(part) ? (
      <a
        key={i}
        href={part}
        target="_blank"
        rel="noreferrer"
        className={`underline font-semibold break-all ${
          isOutbound ? 'text-white hover:text-emerald-100' : 'text-indigo-600 hover:text-indigo-800'
        }`}
      >
        {part}
      </a>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    )
  );
}

export default function InboxAndDealsPage({ globalRegion = 'All', summary, notify, onDataChanged }) {
  const dynamicQuickReplies = useMemo(() => {
    const csv = summary?.workspace?.quickRepliesCsv || '';
    const parts = csv
      .split('|')
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length > 0) {
      return parts.map((text, idx) => ({ label: `+ Quick #${idx + 1}`, text }));
    }
    return QUICK_REPLIES;
  }, [summary?.workspace?.quickRepliesCsv]);
  const [subTab, setSubTab] = useState('inbox'); // 'inbox' | 'pipeline'
  const [conversations, setConversations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedLead, setSelectedLead] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);

  const [searchTerm, setSearchTerm] = useState('');
  const [stageFilter, setStageFilter] = useState('all');

  const [replyChannel, setReplyChannel] = useState('whatsapp');
  const [emailSubject, setEmailSubject] = useState('Follow-up from Maventra Technologies');
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);

  const threadEndRef = useRef(null);

  const loadConversations = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const list = await apiFetch(`/api/inbox?region=${encodeURIComponent(globalRegion)}`);
        setConversations(list || []);
        if (list?.length > 0) {
          setSelectedLead((prev) => list.find((l) => l.id === prev?.id) || list[0]);
        } else {
          setSelectedLead(null);
        }
      } catch {
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [globalRegion]
  );

  useEffect(() => {
    loadConversations(false);
  }, [loadConversations]);

  const loadThread = useCallback(async (leadId, silent = false) => {
    if (!leadId) return;
    if (!silent) setLoadingMsgs(true);
    try {
      const rows = await apiFetch(`/api/inbox/${leadId}`);
      setMessages(rows || []);
    } catch {
      if (!silent) setMessages([]);
    } finally {
      if (!silent) setLoadingMsgs(false);
    }
  }, []);

  useEffect(() => {
    if (selectedLead?.id) {
      loadThread(selectedLead.id, false);
      setReplyChannel(selectedLead.phone ? 'whatsapp' : 'email');
    }
  }, [selectedLead?.id, loadThread]);

  // Instant Real-Time SSE Push for incoming WhatsApp replies & messages
  useEffect(() => {
    const es = new EventSource(withTokenUrl('/api/inbox/stream'));
    es.onmessage = (evt) => {
      try {
        const payload = JSON.parse(evt.data || '{}');
        loadConversations(true);
        if (
          selectedLead?.id &&
          subTab === 'inbox' &&
          (!payload.leadId || Number(payload.leadId) === Number(selectedLead.id))
        ) {
          loadThread(selectedLead.id, true);
        }
      } catch {}
    };
    return () => es.close();
  }, [loadConversations, loadThread, selectedLead?.id, subTab]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const buildJtsMeetUrl = (lead) => {
    if (lead?.meeting_url) return lead.meeting_url;
    const base = String(summary?.workspace?.jtsMeetBaseUrl || 'https://meet.jtsmiddleeast.com').replace(/\/+$/, '');
    const slug = String(lead?.business_name || 'demo')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 24);
    return `${base}/join/room-${slug || 'demo'}-${lead?.id || Date.now()}`;
  };

  const handleInsertJtsMeet = async (lead = selectedLead) => {
    if (!lead) return;
    const url = buildJtsMeetUrl(lead);
    if (!lead.meeting_url) {
      await handleUpdateDeal(lead.id, { meeting_url: url });
    }
    setReplyText(
      `Here is your Video Meet link for our live demo with ${lead.business_name}: ${url}`
    );
  };

  const handleDeleteMessage = async (msgId) => {
    try {
      await apiFetch(`/api/inbox/messages/${msgId}`, { method: 'DELETE' });
      setMessages((prev) => prev.filter((m) => m.id !== msgId));
      loadConversations();
      notify('Message deleted', 'success');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleClearThread = async (leadId) => {
    if (!window.confirm('Clear all messages in this conversation?')) return;
    try {
      await apiFetch(`/api/inbox/${leadId}/messages`, { method: 'DELETE' });
      setMessages([]);
      loadConversations();
      notify('Conversation cleared', 'success');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleSendReply = async (e) => {
    e.preventDefault();
    if (!selectedLead || !replyText.trim()) return;
    setSending(true);
    try {
      const saved = await apiFetch(`/api/inbox/${selectedLead.id}/reply`, {
        method: 'POST',
        body: JSON.stringify({
          text: replyText.trim(),
          channel: replyChannel,
          subject: emailSubject.trim() || 'Follow-up from Maventra Technologies',
        }),
      });
      setMessages((prev) => [...prev, saved]);
      setReplyText('');
      notify(`Reply sent via ${replyChannel.toUpperCase()}!`, 'success');
      loadConversations(true);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSending(false);
    }
  };

  const handleUpdateDeal = async (leadId, patch) => {
    try {
      const updated = await apiFetch(`/api/leads/${leadId}`, {
        method: 'PUT',
        body: JSON.stringify(patch),
      });
      setConversations((prev) => prev.map((c) => (c.id === leadId ? { ...c, ...updated } : c)));
      if (selectedLead?.id === leadId) setSelectedLead((prev) => ({ ...prev, ...updated }));
      onDataChanged?.();
      notify('Deal stage / follow-up updated', 'success');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const filteredConversations = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return conversations.filter((c) => {
      const matchesQ =
        !q ||
        (c.business_name || '').toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q) ||
        (c.email || '').toLowerCase().includes(q) ||
        (c.city || '').toLowerCase().includes(q);
      const matchesStage =
        stageFilter === 'all' || (c.deal_stage || 'prospect') === stageFilter;
      return matchesQ && (subTab === 'inbox' ? true : matchesStage);
    });
  }, [conversations, searchTerm, stageFilter, subTab]);

  const pipelineCounts = useMemo(() => {
    const counts = { total: conversations.length, demo_booked: 0, proposal_sent: 0, closed_won: 0, followups: 0 };
    for (const c of conversations) {
      const st = c.deal_stage || 'prospect';
      if (st === 'demo_booked') counts.demo_booked++;
      if (st === 'proposal_sent') counts.proposal_sent++;
      if (st === 'closed_won') counts.closed_won++;
      if (c.next_followup_at) counts.followups++;
    }
    return counts;
  }, [conversations]);

  return (
    <div className="space-y-4">
      {/* Sub-tab header */}
      <div className="bg-white border border-slate-200/90 rounded-xl px-4 py-3 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="inline-flex bg-slate-100 p-0.5 rounded-lg border border-slate-200/80">
            <button
              type="button"
              onClick={() => setSubTab('inbox')}
              className={`px-3 py-1 rounded-md text-[11.5px] font-semibold flex items-center gap-1.5 cursor-pointer transition ${
                subTab === 'inbox' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <MessageSquareMore className="w-3.5 h-3.5 text-emerald-600" />
              2-Way Live Inbox ({conversations.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('pipeline')}
              className={`px-3 py-1 rounded-md text-[11.5px] font-semibold flex items-center gap-1.5 cursor-pointer transition ${
                subTab === 'pipeline' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Briefcase className="w-3.5 h-3.5 text-indigo-600" />
              Demo & Follow-Up Pipeline
            </button>
          </div>

          <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10.5px] font-semibold">
            ● Live SSE Push
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            loadConversations(false);
            if (selectedLead?.id) loadThread(selectedLead.id, false);
          }}
          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-[11.5px] font-medium flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {subTab === 'inbox' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left: Searchable Conversation List */}
          <div className="lg:col-span-4 bg-white border border-slate-200/90 rounded-xl shadow-xs overflow-hidden flex flex-col h-[560px]">
            <div className="p-2.5 border-b border-slate-100 bg-slate-50/60 space-y-2">
              <div className="text-[12px] font-semibold text-slate-800">Active & Hot Prospects</div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search business, phone, city..."
                  className="w-full pl-8 pr-2.5 py-1.5 text-[11.5px] bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {loading ? (
                <div className="p-6 text-center text-[11.5px] text-slate-400">Loading conversations...</div>
              ) : filteredConversations.length === 0 ? (
                <div className="p-6 text-center text-[11.5px] text-slate-400">
                  No matching conversations found. Send a WhatsApp/Email campaign to see live replies here.
                </div>
              ) : (
                filteredConversations.map((c) => {
                  const active = selectedLead?.id === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedLead(c)}
                      className={`w-full text-left p-3 transition cursor-pointer ${
                        active ? 'bg-indigo-50/70 border-l-2 border-indigo-600' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12px] font-semibold text-slate-900 truncate flex items-center gap-1">
                          {c.is_hot === 1 && <Flame className="w-3 h-3 text-orange-500 shrink-0" />}
                          {c.business_name}
                        </span>
                        <span className="text-[9.5px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-medium shrink-0">
                          {DEAL_STAGES.find((s) => s.id === (c.deal_stage || 'prospect'))?.label || 'Prospect'}
                        </span>
                      </div>
                      <div className="text-[10.5px] text-slate-500 truncate mt-0.5">
                        {c.lastMessage || c.phone || c.email}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right: Live Thread + Quick Replies + Reply Composer */}
          <div className="lg:col-span-8 bg-white border border-slate-200/90 rounded-xl shadow-xs overflow-hidden flex flex-col h-[560px]">
            {!selectedLead ? (
              <div className="flex-1 flex items-center justify-center text-[12px] text-slate-400">
                Select a prospect from the left to view messages & update deal stage.
              </div>
            ) : (
              <>
                <div className="px-4 py-2.5 border-b border-slate-100 bg-slate-50/60 flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[13px] font-bold text-slate-900 truncate">{selectedLead.business_name}</div>
                    <div className="text-[10.5px] text-slate-500 flex items-center gap-3 flex-wrap">
                      {selectedLead.phone && (
                        <span className="flex items-center gap-1 font-mono-num">
                          <Phone className="w-3 h-3 text-emerald-600" /> {selectedLead.phone}
                        </span>
                      )}
                      {selectedLead.email && (
                        <span className="flex items-center gap-1 font-mono-num">
                          <Mail className="w-3 h-3 text-blue-600" /> {selectedLead.email}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    {selectedLead.meeting_url && (
                      <a
                        href={selectedLead.meeting_url}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2 py-1 rounded-md bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-[10.5px] font-semibold flex items-center gap-1"
                        title={selectedLead.meeting_url}
                      >
                        <Video className="w-3 h-3" /> Video Meet <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    )}
                    <select
                      value={selectedLead.deal_stage || 'prospect'}
                      onChange={(e) => handleUpdateDeal(selectedLead.id, { deal_stage: e.target.value })}
                      className="px-2 py-1 text-[11px] font-semibold bg-white border border-slate-200 rounded-md"
                    >
                      {DEAL_STAGES.map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="datetime-local"
                      value={selectedLead.next_followup_at || ''}
                      onChange={(e) => handleUpdateDeal(selectedLead.id, { next_followup_at: e.target.value })}
                      title="Next Follow-Up / Demo Date"
                      className="px-2 py-1 text-[10.5px] bg-white border border-slate-200 rounded-md font-mono-num"
                    />
                    {messages.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleClearThread(selectedLead.id)}
                        title="Clear Conversation Messages"
                        className="px-2 py-1 rounded-md bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[10.5px] font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" /> Clear Chat
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-2.5 bg-[#ECE5DD]/45">
                  {loadingMsgs ? (
                    <div className="text-center text-[11.5px] text-slate-500 py-8">Loading thread...</div>
                  ) : messages.length === 0 ? (
                    <div className="text-center text-[11.5px] text-slate-500 py-8">
                      No direct message logs yet. Send a WhatsApp QR or Email reply below!
                    </div>
                  ) : (
                    messages.map((m) => (
                      <div
                        key={m.id}
                        className={`flex ${m.direction === 'outbound' ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[78%] rounded-xl px-3 py-2 text-[11.5px] shadow-2xs border ${
                            m.direction === 'outbound'
                              ? 'bg-emerald-600 text-white border-emerald-700'
                              : 'bg-white text-slate-800 border-slate-200'
                          }`}
                        >
                          <div className="text-[9.5px] opacity-75 mb-0.5 flex items-center justify-between gap-3">
                            <span className="uppercase font-semibold">{m.channel}</span>
                            <span className="flex items-center gap-1.5">
                              <span>{new Date(m.created_at).toLocaleString()}</span>
                              <button
                                type="button"
                                onClick={() => handleDeleteMessage(m.id)}
                                title="Delete message"
                                className="opacity-70 hover:opacity-100 cursor-pointer"
                              >
                                <Trash2 className="w-2.5 h-2.5" />
                              </button>
                            </span>
                          </div>
                          <div className="whitespace-pre-line leading-relaxed break-words">
                            {renderMessageWithLinks(m.body, m.direction === 'outbound')}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                  <div ref={threadEndRef} />
                </div>

                <form onSubmit={handleSendReply} className="p-3 border-t border-slate-100 bg-white space-y-2">
                  <div className="flex items-center flex-wrap gap-1.5">
                    <span className="text-[10px] font-semibold uppercase text-slate-400">Quick Replies:</span>
                    <button
                      type="button"
                      onClick={() => handleInsertJtsMeet(selectedLead)}
                      className="px-2 py-0.5 rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-[10.5px] font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Video className="w-3 h-3" /> + Video Meet Link
                    </button>
                    {dynamicQuickReplies.map((qr) => (
                      <button
                        key={qr.label}
                        type="button"
                        onClick={() => setReplyText(qr.text)}
                        className="px-2 py-0.5 rounded bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 text-[10.5px] font-medium cursor-pointer"
                      >
                        {qr.label}
                      </button>
                    ))}
                  </div>

                  {replyChannel === 'email' && (
                    <input
                      value={emailSubject}
                      onChange={(e) => setEmailSubject(e.target.value)}
                      placeholder="Email Subject..."
                      className="w-full px-2.5 py-1.5 text-[11.5px] bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-indigo-500"
                    />
                  )}

                  <div className="flex items-center gap-2">
                    <select
                      value={replyChannel}
                      onChange={(e) => setReplyChannel(e.target.value)}
                      className="px-2.5 py-2 text-[11.5px] font-medium bg-slate-50 border border-slate-200 rounded-lg"
                    >
                      <option value="whatsapp">WhatsApp QR</option>
                      <option value="email">Email SMTP</option>
                    </select>
                    <input
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder={`Reply to ${selectedLead.business_name} via ${replyChannel}...`}
                      className="flex-1 px-3 py-2 text-[12px] bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-indigo-500"
                    />
                    <button
                      type="submit"
                      disabled={sending || !replyText.trim()}
                      className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[11.5px] font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                      Send
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        </div>
      ) : (
        /* Demo & Follow-Up Pipeline View */
        <div className="space-y-3.5">
          {/* Pipeline Summary KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {[
              { label: 'Active Prospects', value: pipelineCounts.total, cls: 'text-slate-900' },
              { label: 'Demo Booked', value: pipelineCounts.demo_booked, cls: 'text-indigo-700' },
              { label: 'Proposal Sent', value: pipelineCounts.proposal_sent, cls: 'text-amber-700' },
              { label: 'Closed Won', value: pipelineCounts.closed_won, cls: 'text-emerald-700' },
              { label: 'Follow-ups Scheduled', value: pipelineCounts.followups, cls: 'text-blue-700' },
            ].map((k) => (
              <div key={k.label} className="bg-white border border-slate-200/90 rounded-xl p-3">
                <div className="text-[10.5px] text-slate-500">{k.label}</div>
                <div className={`text-[18px] font-bold font-mono-num mt-0.5 ${k.cls}`}>{k.value}</div>
              </div>
            ))}
          </div>

          <div className="bg-white border border-slate-200/90 rounded-xl shadow-xs overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[13px] font-semibold text-slate-900 flex items-center gap-1.5">
                <CalendarClock className="w-4 h-4 text-indigo-600" /> Demo Bookings & Follow-Up Schedule
              </h3>
              <div className="flex items-center flex-wrap gap-1.5">
                {[{ id: 'all', label: 'All' }, ...DEAL_STAGES].map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setStageFilter(st.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition ${
                      stageFilter === st.id
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-[12px]">
                <thead className="bg-slate-50 text-[10.5px] uppercase text-slate-500 border-b border-slate-100">
                  <tr>
                    <th className="py-2 px-3 text-left">Business & Contact</th>
                    <th className="py-2 px-3 text-left">Phone / Email</th>
                    <th className="py-2 px-3 text-left">Deal Stage</th>
                    <th className="py-2 px-3 text-left">Next Follow-Up / Demo</th>
                    <th className="py-2 px-3 text-left">Video Meet Room</th>
                    <th className="py-2 px-3 text-right">Quick Chat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredConversations.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-400">
                        No leads in this deal stage yet.
                      </td>
                    </tr>
                  ) : (
                    filteredConversations.map((c) => {
                      const stageMeta =
                        DEAL_STAGES.find((s) => s.id === (c.deal_stage || 'prospect')) || DEAL_STAGES[0];
                      return (
                        <tr key={c.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-slate-900 flex items-center gap-1">
                              {c.is_hot === 1 && <Flame className="w-3.5 h-3.5 text-orange-500" />}
                              {c.business_name}
                            </div>
                            <div className="text-[10.5px] text-slate-500">{c.city || c.region}</div>
                          </td>
                          <td className="py-2.5 px-3 font-mono-num text-[11px] text-slate-600">
                            <div>{c.phone || '—'}</div>
                            <div className="text-[10.5px] text-slate-400">{c.email || '—'}</div>
                          </td>
                          <td className="py-2.5 px-3">
                            <select
                              value={c.deal_stage || 'prospect'}
                              onChange={(e) => handleUpdateDeal(c.id, { deal_stage: e.target.value })}
                              className={`px-2 py-1 rounded-md text-[11px] font-semibold border border-slate-200 ${stageMeta.badge}`}
                            >
                              {DEAL_STAGES.map((st) => (
                                <option key={st.id} value={st.id}>
                                  {st.label}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2.5 px-3">
                            <input
                              type="datetime-local"
                              value={c.next_followup_at || ''}
                              onChange={(e) => handleUpdateDeal(c.id, { next_followup_at: e.target.value })}
                              className="px-2 py-1 text-[11px] bg-slate-50 border border-slate-200 rounded-md font-mono-num"
                            />
                          </td>
                          <td className="py-2.5 px-3">
                            {c.meeting_url ? (
                              <a
                                href={c.meeting_url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10.5px] font-semibold"
                              >
                                <Video className="w-3 h-3" /> Join Video Meet <ExternalLink className="w-2.5 h-2.5" />
                              </a>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleUpdateDeal(c.id, { meeting_url: buildJtsMeetUrl(c) })}
                                className="px-2 py-1 rounded-md bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 text-[10.5px] font-medium cursor-pointer"
                              >
                                + Generate Video Meet
                              </button>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedLead(c);
                                setSubTab('inbox');
                              }}
                              className="px-2.5 py-1 rounded-md bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-semibold cursor-pointer"
                            >
                              Open Chat →
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
