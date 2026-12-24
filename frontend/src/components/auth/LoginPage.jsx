import React, { useState } from 'react';
import {
  Lock,
  Mail,
  ArrowRight,
  ShieldCheck,
  Loader2,
  Eye,
  EyeOff,
  Sparkles,
  Workflow,
  Inbox,
  Check,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

const QUICK_ACCOUNTS = [
  { label: 'Super Admin', email: 'admin@jts.com', pass: 'Admin@123', desc: 'Full Access + APIs + Users' },
  { label: 'Growth Manager', email: 'manager@jts.com', pass: 'Manager@123', desc: 'Scraper + Campaigns + Drip' },
  { label: 'Telecaller Desk', email: 'caller@jts.com', pass: 'Caller@123', desc: 'Lead Sheet Entry Only' },
];

const HIGHLIGHTS = [
  {
    icon: Sparkles,
    title: 'AI Lead Discovery',
    desc: 'Extract, enrich, and score high-intent prospects in seconds.',
  },
  {
    icon: Workflow,
    title: 'Omnichannel Automation',
    desc: 'Run coordinated WhatsApp, Email, and drip campaigns effortlessly.',
  },
  {
    icon: Inbox,
    title: 'Unified Deal Desk',
    desc: 'Seamless handoffs between automated outreach and telecallers.',
  },
];

export default function LoginPage() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email, password);
    } catch (err) {
      setError(err.message || 'Sign in failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:grid lg:grid-cols-12">
      {/* Left Brand Showcase (Desktop) */}
      <div className="hidden lg:flex lg:col-span-7 relative overflow-hidden bg-[#070B14] text-white flex-col justify-between p-12 xl:p-16">
        {/* Ambient background glow & subtle grid */}
        <div
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'radial-gradient(rgba(148, 163, 184, 0.25) 1px, transparent 1px)',
            backgroundSize: '24px 24px',
          }}
        />
        <div className="pointer-events-none absolute -top-28 -left-28 w-96 h-96 rounded-full bg-indigo-600/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 right-0 w-[28rem] h-[28rem] rounded-full bg-emerald-500/15 blur-3xl" />

        {/* Top Brand Lockup */}
        <div className="relative z-10 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 via-indigo-600 to-emerald-500 flex items-center justify-center font-bold text-base shadow-lg shadow-indigo-500/25 ring-1 ring-white/15">
            M
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-bold tracking-tight text-white">
                Maventra Technologies
              </span>
              <span className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-400/20">
                GrowthOS
              </span>
            </div>
            <p className="text-xs text-slate-400">
              AI Lead Discovery &amp; Omnichannel Automation
            </p>
          </div>
        </div>

        {/* Center Hero Copy & Feature Highlights */}
        <div className="relative z-10 max-w-xl my-auto py-10">
          <h2 className="text-3xl xl:text-4xl font-bold tracking-tight text-white leading-[1.18]">
            Turn raw signals into{' '}
            <span className="bg-gradient-to-r from-indigo-300 via-sky-200 to-emerald-300 bg-clip-text text-transparent">
              qualified pipeline.
            </span>
          </h2>
          <p className="mt-4 text-sm text-slate-300/90 leading-relaxed max-w-md">
            One clean command center for lead extraction, multi-channel drip
            sequences, and live team conversions.
          </p>

          <div className="mt-10 space-y-4">
            {HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="flex items-start gap-3.5 p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.07] backdrop-blur-sm"
                >
                  <div className="w-9 h-9 rounded-lg bg-indigo-500/15 border border-indigo-400/20 flex items-center justify-center shrink-0 text-indigo-300">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-[13px] font-semibold text-white">
                      {item.title}
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                      {item.desc}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Bottom Footer */}
        <div className="relative z-10 flex items-center justify-between text-xs text-slate-500 border-t border-white/[0.08] pt-5">
          <span>GrowthOS Workspace</span>
          <span className="flex items-center gap-1.5 text-slate-400">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            Encrypted Session
          </span>
        </div>
      </div>

      {/* Right Sign-In Panel */}
      <div className="flex-1 lg:col-span-5 flex flex-col justify-center items-center px-5 py-10 sm:px-10 bg-white relative">
        <div className="w-full max-w-[400px]">
          {/* Mobile Brand Header */}
          <div className="flex lg:hidden items-center gap-2.5 mb-8">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-emerald-500 flex items-center justify-center font-bold text-sm text-white shadow-md shadow-indigo-500/20">
              M
            </div>
            <div>
              <h1 className="text-sm font-bold text-slate-900 tracking-tight">
                Maventra Technologies
              </h1>
              <p className="text-[11px] text-slate-500">
                GrowthOS — AI Lead Discovery
              </p>
            </div>
          </div>

          {/* Heading */}
          <div className="mb-7">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Welcome back
            </h1>
            <p className="text-[13px] text-slate-500 mt-1">
              Sign in to access your GrowthOS workspace.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200/80 text-rose-700 text-xs font-medium">
                {error}
              </div>
            )}

            <div>
              <label
                htmlFor="login-email"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Work Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="w-full pl-10 pr-3.5 py-2.5 text-[13px] text-slate-900 placeholder:text-slate-400 bg-slate-50/80 border border-slate-200 rounded-xl transition focus:bg-white focus:outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full pl-10 pr-10 py-2.5 text-[13px] text-slate-900 placeholder:text-slate-400 bg-slate-50/80 border border-slate-200 rounded-xl transition focus:bg-white focus:outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 rounded-md transition cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-[0.99] disabled:opacity-60 text-white font-semibold text-[13px] flex items-center justify-center gap-2 shadow-sm shadow-indigo-600/20 transition cursor-pointer"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ArrowRight className="w-4 h-4" />
              )}
              Sign In to Workspace
            </button>

            {/* Quick Role Switcher for Local Development Only */}
            {import.meta.env.DEV && (
              <div className="pt-5 mt-5 border-t border-slate-100 space-y-2.5">
                <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  Quick Role Access (Dev Only)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {QUICK_ACCOUNTS.map((acc) => {
                    const selected = email === acc.email;
                    return (
                      <button
                        key={acc.email}
                        type="button"
                        onClick={() => {
                          setEmail(acc.email);
                          setPassword(acc.pass);
                        }}
                        className={`relative p-2.5 rounded-xl border text-left transition cursor-pointer ${
                          selected
                            ? 'bg-indigo-50/80 border-indigo-400 ring-2 ring-indigo-500/15'
                            : 'bg-slate-50/70 hover:bg-slate-100/80 border-slate-200/80'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[11px] font-bold text-slate-800">
                            {acc.label}
                          </span>
                          {selected && (
                            <Check className="w-3 h-3 text-indigo-600 shrink-0" />
                          )}
                        </div>
                        <div className="text-[10px] text-slate-500 leading-snug mt-0.5">
                          {acc.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
