import React, { useState, useEffect } from 'react';
import { Users, Plus, Trash2, Shield, CheckCircle2, Lock, KeyRound, Ban, X } from 'lucide-react';
import { apiFetch, withTokenUrl } from '../services/api';

export default function TeamUsersPage({ summary, notify }) {
  const dynamicRegionNames =
    (summary?.regions || []).length > 0 ? summary.regions.map((r) => r.name) : ['UAE', 'India'];

  const [users, setUsers] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [reportDays, setReportDays] = useState(7);
  const [teleReport, setTeleReport] = useState([]);
  const [resettingUser, setResettingUser] = useState(null);
  const [newPass, setNewPass] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'telecaller',
    assigned_region: 'All',
  });

  const loadUsers = async (daysOverride = reportDays) => {
    try {
      const [list, logs, rep] = await Promise.all([
        apiFetch('/api/auth/users'),
        apiFetch('/api/audit-logs').catch(() => []),
        apiFetch(`/api/reports/telecaller?days=${daysOverride}`).catch(() => ({ report: [] })),
      ]);
      setUsers(list);
      setAuditLogs(logs || []);
      setTeleReport(rep?.report || []);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  useEffect(() => {
    loadUsers(reportDays);
  }, [reportDays]);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/auth/users', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setForm({ name: '', email: '', password: '', role: 'telecaller', assigned_region: 'All' });
      setShowCreateModal(false);
      loadUsers();
      notify('Team member account created!', 'success');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleUpdateUser = async (u, patch) => {
    try {
      await apiFetch(`/api/auth/users/${u.id}`, {
        method: 'PUT',
        body: JSON.stringify(patch),
      });
      loadUsers();
      notify(`Updated ${u.name}`, 'success');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleDelete = async (u) => {
    try {
      await apiFetch(`/api/auth/users/${u.id}`, { method: 'DELETE' });
      loadUsers();
      notify(`Removed ${u.name}`, 'success');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handlePasswordReset = async (e) => {
    e.preventDefault();
    if (!resettingUser || !newPass.trim()) return;
    await handleUpdateUser(resettingUser, { password: newPass.trim() });
    setResettingUser(null);
    setNewPass('');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-12 bg-white border border-slate-200/90 rounded-xl shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-indigo-600" />
            <h2 className="text-[13px] font-semibold text-slate-900">Active Team & Role Access Matrix</h2>
            <span className="text-[11px] text-slate-400 font-medium">({users.length} Team Members)</span>
          </div>
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11.5px] font-semibold flex items-center gap-1.5 cursor-pointer shadow-2xs"
          >
            <Plus className="w-3.5 h-3.5" /> Create Staff Account
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 px-3.5">Member</th>
                <th className="py-2.5 px-3">Role</th>
                <th className="py-2.5 px-3">Region Scope</th>
                <th className="py-2.5 px-3">Status & Permissions</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-[12px]">
              {users.map((u) => {
                const isFixedSuperAdmin = u.id === 1 || u.email === 'admin@jts.com';
                return (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3.5">
                      <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                        {u.name}
                        {!u.active && (
                          <span className="px-1.5 py-0.2 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[9.5px]">
                            Suspended
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono-num">{u.email}</div>
                    </td>

                    <td className="py-2.5 px-3">
                      {isFixedSuperAdmin ? (
                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-semibold">
                          <Lock className="w-3 h-3" /> Super Admin (Fixed)
                        </span>
                      ) : (
                        <select
                          value={u.role}
                          onChange={(e) => handleUpdateUser(u, { role: e.target.value })}
                          className="px-2 py-1 rounded-md border border-slate-200 bg-white text-[11px] font-medium"
                        >
                          <option value="manager">manager</option>
                          <option value="telecaller">telecaller</option>
                        </select>
                      )}
                    </td>

                    <td className="py-2.5 px-3">
                      {isFixedSuperAdmin ? (
                        <span className="inline-flex items-center px-2 py-1 rounded-md bg-slate-100 text-slate-700 text-[11px] font-medium">
                          All Markets (Global)
                        </span>
                      ) : (
                        <select
                          value={u.assigned_region || 'All'}
                          onChange={(e) => handleUpdateUser(u, { assigned_region: e.target.value })}
                          className="px-2 py-1 rounded-md border border-slate-200 bg-white text-[11px]"
                        >
                          <option value="All">All Markets</option>
                          {dynamicRegionNames.map((rn) => (
                            <option key={rn} value={rn}>
                              {rn}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>

                    <td className="py-2.5 px-3 text-[11px] text-slate-600">
                      {u.role === 'admin' && (
                        <span className="inline-flex items-center gap-1 text-indigo-700 font-medium">
                          <Shield className="w-3 h-3" /> Full Admin + APIs + Delete
                        </span>
                      )}
                      {u.role === 'manager' && (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                          <CheckCircle2 className="w-3 h-3" /> Scraper + Campaigns + Drip
                        </span>
                      )}
                      {u.role === 'telecaller' && (
                        <span className="text-amber-700 font-medium">
                          Lead Sheet Only (No Delete / No Blast)
                        </span>
                      )}
                    </td>

                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      {isFixedSuperAdmin ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-500 text-[10.5px] font-medium">
                          Protected Owner
                        </span>
                      ) : (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleUpdateUser(u, { active: !u.active })}
                            title={u.active ? 'Suspend Account' : 'Activate Account'}
                            className={`p-1.5 rounded cursor-pointer ${
                              u.active
                                ? 'hover:bg-amber-50 text-slate-400 hover:text-amber-600'
                                : 'bg-emerald-50 text-emerald-600'
                            }`}
                          >
                            <Ban className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setResettingUser(u);
                              setNewPass('');
                            }}
                            title="Reset Password"
                            className="p-1.5 rounded hover:bg-indigo-50 text-slate-400 hover:text-indigo-600 cursor-pointer"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(u)}
                            className="p-1.5 rounded hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer"
                            title="Delete user"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Telecaller Daily Target & Performance Report */}
      <div className="lg:col-span-12 bg-white border border-slate-200/90 rounded-xl shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[13px] font-semibold text-slate-900">
              Telecaller Daily Target & Performance Report
            </h3>
            <p className="text-[11px] text-slate-500">
              Track missing phone/email updates completed and demos booked per team member.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={reportDays}
              onChange={(e) => setReportDays(Number(e.target.value))}
              className="px-2.5 py-1 text-[11px] bg-slate-50 border border-slate-200 rounded-lg font-medium"
            >
              <option value={1}>Today</option>
              <option value={7}>Last 7 Days</option>
              <option value={30}>Last 30 Days</option>
            </select>
            <a
              href={withTokenUrl(`/api/reports/telecaller?days=${reportDays}&format=csv`)}
              className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[11px] font-semibold"
            >
              Export CSV
            </a>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[11.5px]">
            <thead className="bg-slate-50 text-[10px] uppercase text-slate-500 border-b border-slate-100">
              <tr>
                <th className="py-2 px-3 text-left">Team Member</th>
                <th className="py-2 px-3 text-right">Leads Updated</th>
                <th className="py-2 px-3 text-right">With Phone</th>
                <th className="py-2 px-3 text-right">With Email</th>
                <th className="py-2 px-3 text-right">100% Complete</th>
                <th className="py-2 px-3 text-right">Demos Booked</th>
                <th className="py-2 px-3 text-right">Closed Won</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono-num">
              {teleReport.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-4 text-center text-slate-400 font-sans">
                    No telecaller lead updates recorded in this timeframe yet.
                  </td>
                </tr>
              ) : (
                teleReport.map((r) => (
                  <tr key={r.member} className="hover:bg-slate-50/70">
                    <td className="py-2 px-3 font-sans font-semibold text-slate-800">{r.member}</td>
                    <td className="py-2 px-3 text-right font-semibold text-slate-900">{r.totalUpdated}</td>
                    <td className="py-2 px-3 text-right text-indigo-600">{r.phoneFilled}</td>
                    <td className="py-2 px-3 text-right text-blue-600">{r.emailFilled}</td>
                    <td className="py-2 px-3 text-right text-emerald-700 font-semibold">{r.bothComplete}</td>
                    <td className="py-2 px-3 text-right text-indigo-700 font-semibold">{r.demosBooked}</td>
                    <td className="py-2 px-3 text-right text-emerald-700 font-bold">{r.closedWon}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Security & Activity Audit Log */}
      <div className="lg:col-span-12 bg-white border border-slate-200/90 rounded-xl shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-[13px] font-semibold text-slate-900">
            Security & Activity Audit Log (Encrypted Secrets Active)
          </h3>
          <span className="text-[11px] font-mono-num text-slate-400">{auditLogs.length} recent events</span>
        </div>
        <div className="overflow-x-auto max-h-60 overflow-y-auto">
          <table className="w-full text-[11.5px]">
            <thead className="bg-slate-50 text-[10px] uppercase text-slate-500 border-b border-slate-100">
              <tr>
                <th className="py-2 px-3 text-left">Time</th>
                <th className="py-2 px-3 text-left">Actor</th>
                <th className="py-2 px-3 text-left">Action</th>
                <th className="py-2 px-3 text-left">Target</th>
                <th className="py-2 px-3 text-left">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono-num">
              {auditLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-4 text-center text-slate-400 font-sans">
                    No audit events recorded yet.
                  </td>
                </tr>
              ) : (
                auditLogs.slice(0, 20).map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="py-1.5 px-3 text-slate-500 whitespace-nowrap">
                      {new Date(log.created_at).toLocaleString()}
                    </td>
                    <td className="py-1.5 px-3 font-sans font-medium text-slate-800">{log.actor_name}</td>
                    <td className="py-1.5 px-3 text-indigo-700 font-semibold">{log.action}</td>
                    <td className="py-1.5 px-3 font-sans text-slate-700">{log.target}</td>
                    <td className="py-1.5 px-3 font-sans text-slate-500">{log.details}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <div className="flex items-center gap-2">
                <Plus className="w-4 h-4 text-indigo-600" />
                <h3 className="text-[13px] font-bold text-slate-900">Create Staff / Telecaller Account</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="p-4 space-y-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Full Name</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Neha Sharma (Telecaller)"
                  className="w-full px-3 py-1.5 text-[12px] bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Email ID</label>
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="neha@maventratechnologies.com"
                  className="w-full px-3 py-1.5 text-[12px] bg-slate-50 border border-slate-200 rounded-lg font-mono-num focus:bg-white focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Password</label>
                <input
                  type="text"
                  required
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="Pass@123"
                  className="w-full px-3 py-1.5 text-[12px] bg-slate-50 border border-slate-200 rounded-lg font-mono-num focus:bg-white focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Role</label>
                  <select
                    value={form.role}
                    onChange={(e) => setForm({ ...form, role: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-[12px] bg-slate-50 border border-slate-200 rounded-lg"
                  >
                    <option value="telecaller">Telecaller (Sheet Only)</option>
                    <option value="manager">Growth Manager</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Region Scope</label>
                  <select
                    value={form.assigned_region}
                    onChange={(e) => setForm({ ...form, assigned_region: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-[12px] bg-slate-50 border border-slate-200 rounded-lg"
                  >
                    <option value="All">All Markets</option>
                    {dynamicRegionNames.map((rn) => (
                      <option key={rn} value={rn}>
                        {rn} Only
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-3.5 py-1.5 rounded-lg border border-slate-200 text-[12px] text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-[12px] cursor-pointer"
                >
                  Create Team Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {resettingUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4">
          <form
            onSubmit={handlePasswordReset}
            className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-sm p-4 space-y-3"
          >
            <h3 className="text-[13.5px] font-semibold text-slate-900">
              Reset Password for {resettingUser.name}
            </h3>
            <input
              autoFocus
              required
              type="text"
              value={newPass}
              onChange={(e) => setNewPass(e.target.value)}
              placeholder="Enter new password"
              className="w-full px-2.5 py-1.5 text-[12px] border border-slate-200 rounded-lg font-mono-num"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setResettingUser(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-[12px] text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-lg bg-indigo-600 text-white text-[12px] font-medium cursor-pointer"
              >
                Save Password
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
