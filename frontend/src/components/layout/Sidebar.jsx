import React from 'react';
import { QrCode, LogOut, Shield } from 'lucide-react';

export default function Sidebar({
  navItems,
  activeTab,
  setActiveTab,
  summary,
  user,
  onLogout,
}) {
  const st = summary?.leads || {};
  const waQr = summary?.whatsappQr || {};

  return (
    <aside className="w-56 h-screen sticky top-0 shrink-0 bg-[#0B1120] text-slate-300 flex flex-col justify-between border-r border-slate-800/80 select-none overflow-y-auto">
      <div className="p-3.5 space-y-4">
        <div className="flex items-center gap-2.5 px-1">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-500 to-emerald-500 flex items-center justify-center text-white font-bold text-[13px] shadow-sm">
            {(summary?.workspace?.companyName || 'Maventra Technologies').charAt(0).toUpperCase()}
          </div>
          <div>
            <div className="text-[13px] font-bold text-white tracking-tight leading-none truncate max-w-[140px]">
              {summary?.workspace?.companyName || 'Maventra Technologies'}
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">Lead & Campaign Hub</div>
          </div>
        </div>

        <nav className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full px-2.5 py-2 rounded-lg text-[11.5px] font-medium flex items-center justify-between transition cursor-pointer ${
                  active
                    ? 'bg-indigo-600/15 text-white border border-indigo-500/30'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-900/60'
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-indigo-400' : 'text-slate-500'}`} />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'sheet' && st.totalLeads > 0 && (
                  <span className="px-1.5 py-0.2 rounded bg-slate-800 text-slate-300 text-[10px] font-mono-num">
                    {st.totalLeads}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom User & Status Panel */}
      <div className="p-3.5 border-t border-slate-800/80 space-y-2.5">
        {user?.role !== 'telecaller' && (
          <div
            onClick={() => setActiveTab('channels')}
            className="p-2 rounded-lg bg-slate-900/90 border border-slate-800 hover:border-emerald-500/40 cursor-pointer transition"
          >
            <div className="flex items-center justify-between text-[10.5px]">
              <span className="flex items-center gap-1 text-slate-300 font-medium">
                <QrCode className="w-3 h-3 text-emerald-400" /> WhatsApp QR
              </span>
              <span
                className={`text-[10px] font-semibold ${
                  waQr.status === 'connected' ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                {waQr.status === 'connected' ? '● Live' : 'Pair →'}
              </span>
            </div>
          </div>
        )}

        <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-white truncate">{user?.name}</div>
            <div className="text-[9.5px] uppercase tracking-wider text-indigo-400 flex items-center gap-1 mt-0.5">
              <Shield className="w-2.5 h-2.5" /> {user?.role}
            </div>
          </div>
          <button
            onClick={onLogout}
            title="Sign Out"
            className="p-1.5 rounded-md bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </aside>
  );
}
