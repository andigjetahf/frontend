'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import type { AdminUser, UserRole } from '@/types';
import {
  getAdminUsers,
  createAdminUser,
  updateAdminUser,
  rebalanceAdminUsers,
  deleteAdminUser,
} from '@/lib/backendApi';
import {
  DIFFICULTY_LEVELS,
  getAllowedLevelsForUser,
  getDifficultyBadgeStyles,
  normalizeDifficultyOption,
} from '@/lib/difficulty';
import PointAdjustmentDialog from './PointAdjustmentDialog';
import clsx from 'clsx';

interface UserManagementModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUserCountChanged?: () => void;
}

function formatAlbanianDate(dateStr: string): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '—';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${day}/${month}/${year} ${hours}:${minutes}`;
}

export default function UserManagementModal({
  isOpen,
  onClose,
  onUserCountChanged,
}: UserManagementModalProps) {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | 'ADMIN' | 'USER'>('ALL');
  const [levelFilter, setLevelFilter] = useState<string>('ALL');

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [deletingUser, setDeletingUser] = useState<AdminUser | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [updatingLevelId, setUpdatingLevelId] = useState<string | null>(null);
  const [rebalancing, setRebalancing] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [adjustUserTarget, setAdjustUserTarget] = useState<AdminUser | null>(null);

  const [formData, setFormData] = useState({
    username: '',
    displayName: '',
    email: '',
    role: 'USER' as UserRole,
    level: 'Easy',
    preferredNode: 'AUTO',
  });

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getAdminUsers();
      setUsers(data);
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi ngarkimi i listës së përdoruesve.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      fetchUsers();
    }
  }, [isOpen, fetchUsers]);

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      const userLevel = normalizeDifficultyOption(u.level);
      const matchesRole = roleFilter === 'ALL' || u.role === roleFilter;
      const matchesLevel = levelFilter === 'ALL' || userLevel === levelFilter;
      const q = search.toLowerCase();
      const matchesSearch =
        !search ||
        u.username.toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        userLevel.toLowerCase().includes(q) ||
        (u.assignedNode && u.assignedNode.toLowerCase().includes(q));
      return matchesRole && matchesLevel && matchesSearch;
    });
  }, [users, roleFilter, levelFilter, search]);

  const openAdd = () => {
    setFormData({
      username: '',
      displayName: '',
      email: '',
      role: 'USER',
      level: 'Easy',
      preferredNode: 'AUTO',
    });
    setFormError(null);
    setIsAddOpen(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.username || !formData.displayName || !formData.email) {
      setFormError('Ju lutem plotësoni të gjitha fushat e kërkuara.');
      return;
    }
    setActionLoading(true);
    setFormError(null);
    try {
      await createAdminUser(formData);
      setIsAddOpen(false);
      await fetchUsers();
      onUserCountChanged?.();
    } catch (err: any) {
      setFormError(err?.response?.data?.error || 'Dështoi krijimi i përdoruesit.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleChangePreferredNode = async (userId: string, nextNode: string) => {
    try {
      await updateAdminUser(userId, { preferredNode: nextNode });
      await fetchUsers();
    } catch (err: any) {
      setError(
        err?.response?.data?.error || 'Dështoi përditësimi i nyjes Proxmox për përdoruesin.'
      );
    }
  };

  const handleChangeLevel = async (userId: string, nextLevel: string) => {
    setUpdatingLevelId(userId);
    setError(null);
    try {
      await updateAdminUser(userId, { level: nextLevel });
      await fetchUsers();
    } catch (err: any) {
      setError(
        err?.response?.data?.error || 'Dështoi përditësimi i nivelit të përdoruesit.'
      );
    } finally {
      setUpdatingLevelId(null);
    }
  };

  const handleRebalanceAll = async () => {
    setRebalancing(true);
    setError(null);
    try {
      await rebalanceAdminUsers();
      await fetchUsers();
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi rillogaritja e nyjeve Proxmox.');
    } finally {
      setRebalancing(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingUser) return;
    setActionLoading(true);
    try {
      await deleteAdminUser(deletingUser.id);
      setDeletingUser(null);
      await fetchUsers();
      onUserCountChanged?.();
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi fshirja e përdoruesit.');
    } finally {
      setActionLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-6xl my-8 flex flex-col overflow-hidden max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-[#0B253A] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#049FD9] text-white uppercase tracking-wider">
              User Directory
            </span>
            <div>
              <h2 className="text-lg font-bold">Drejtoriumi i Përdoruesve &amp; Parapërcaktimi Proxmox</h2>
              <p className="text-xs text-slate-300">
                Core-Backend parapërcakton nyjen optimale (pms1 / pms2 / pms3) për çdo student
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-xs font-semibold text-slate-300 hover:text-white px-3 py-1.5 rounded-lg border border-white/20 hover:bg-white/10 transition-colors"
          >
            ✕ Mbyll
          </button>
        </div>

        {/* Toolbar */}
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-col md:flex-row gap-3 items-center justify-between">
          <div className="flex items-center gap-3 w-full md:w-auto flex-1 flex-wrap">
            <input
              type="text"
              placeholder="Filtro sipas username, emrit, email ose nyjes..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs text-slate-800 placeholder-slate-400 w-full max-w-md focus:border-[#007B3D] focus:ring-2 focus:ring-[#007B3D]/15"
            />

            <div className="flex items-center bg-white border border-slate-200 rounded-xl overflow-hidden">
              {(['ALL', 'ADMIN', 'USER'] as const).map((r) => (
                <button
                  key={r}
                  onClick={() => setRoleFilter(r)}
                  className={clsx(
                    'text-xs font-semibold px-3 py-1.5 transition-colors',
                    roleFilter === r
                      ? 'bg-[#0B253A] text-white'
                      : 'text-slate-600 hover:bg-slate-50'
                  )}
                >
                  {r === 'ALL' ? 'Të Gjithë' : r}
                </button>
              ))}
            </div>

            <select
              value={levelFilter}
              onChange={(e) => setLevelFilter(e.target.value)}
              className="bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-700 focus:border-[#007B3D]"
            >
              <option value="ALL">Kategoria: Të Gjitha</option>
              {DIFFICULTY_LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 w-full md:w-auto justify-end flex-wrap">
            <button
              onClick={handleRebalanceAll}
              disabled={rebalancing}
              className="text-xs font-semibold text-[#005073] bg-sky-50 hover:bg-[#005073] hover:text-white transition-colors px-3 py-2 rounded-xl border border-sky-200 disabled:opacity-50"
            >
              {rebalancing ? 'Duke rillogaritur...' : '⚖ Rillogarit Nyjet (AUTO)'}
            </button>
            <button
              onClick={() => fetchUsers()}
              className="text-xs font-semibold text-slate-600 hover:text-[#005073] bg-white px-3 py-2 rounded-xl border border-slate-200 transition-colors"
            >
              ↻ Rifresko
            </button>
            <button
              onClick={openAdd}
              className="text-xs font-bold text-white bg-[#007B3D] hover:bg-[#006632] transition-all px-4 py-2 rounded-xl shadow-sm"
            >
              + Shto Përdorues
            </button>
          </div>
        </div>

        {/* Notice & Error */}
        {notice && (
          <div className="mx-6 mt-4 p-3 border border-emerald-200 bg-emerald-50 rounded-xl text-emerald-800 text-xs flex items-center justify-between">
            <span>✓ {notice}</span>
            <button type="button" onClick={() => setNotice(null)} className="font-bold">
              ✕
            </button>
          </div>
        )}
        {error && (
          <div className="mx-6 mt-4 p-3 border border-rose-200 bg-rose-50 rounded-xl text-rose-800 text-xs">
            ⚠ {error}
          </div>
        )}

        {/* Table Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 gap-3">
              <div className="w-8 h-8 border-[3px] border-[#005073] border-t-transparent rounded-full animate-spin" />
              <span className="text-xs font-medium text-slate-500">
                Po ngarkohen të dhënat e përdoruesve...
              </span>
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="text-center py-16 border border-dashed border-slate-300 rounded-2xl">
              <p className="text-slate-500 text-sm mb-2">
                Nuk u gjet asnjë përdorues me këtë filtër.
              </p>
              <button
                onClick={openAdd}
                className="text-xs font-semibold text-[#007B3D] hover:underline"
              >
                + Krijo një përdorues të ri tani
              </button>
            </div>
          ) : (
            <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-academy-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr>
                      {[
                        'Përdoruesi',
                        'Email',
                        'Roli',
                        'Kategoria (Niveli)',
                        'Nyja Proxmox (Pre-caktuar)',
                        'Pikët',
                        'Tentativa',
                        'Regjistruar',
                        'Veprime',
                      ].map((h) => (
                        <th
                          key={h}
                          className="text-[11px] font-bold text-slate-500 uppercase tracking-wider px-4 py-3"
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filteredUsers.map((u) => (
                      <tr key={u.id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-900">{u.displayName}</div>
                          <div className="font-mono text-slate-500 text-[11px]">@{u.username}</div>
                        </td>
                        <td className="px-4 py-3 text-slate-700">{u.email}</td>
                        <td className="px-4 py-3">
                          <span
                            className={clsx(
                              'px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase border',
                              u.role === 'ADMIN'
                                ? 'border-sky-200 text-[#005073] bg-sky-50'
                                : 'border-emerald-200 text-[#007B3D] bg-emerald-50'
                            )}
                          >
                            {u.role}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {(() => {
                            const currentLevel = normalizeDifficultyOption(u.level);
                            const allowed = getAllowedLevelsForUser(currentLevel);
                            return (
                              <div>
                                <select
                                  value={currentLevel}
                                  disabled={updatingLevelId === u.id}
                                  onChange={(e) => handleChangeLevel(u.id, e.target.value)}
                                  className={clsx(
                                    'border rounded-lg px-2 py-1 text-[11px] font-bold focus:border-[#007B3D] transition-colors',
                                    getDifficultyBadgeStyles(currentLevel),
                                    updatingLevelId === u.id && 'opacity-50 cursor-wait'
                                  )}
                                >
                                  {DIFFICULTY_LEVELS.map((lvl) => (
                                    <option key={lvl} value={lvl} className="bg-white text-slate-900">
                                      {lvl}
                                    </option>
                                  ))}
                                </select>
                                <span className="block text-[10px] text-slate-500 mt-1">
                                  {u.role === 'ADMIN'
                                    ? 'Admin: akses i plotë'
                                    : allowed.length === 1
                                    ? 'Hapen: vetëm Easy'
                                    : `Hapen: ${allowed[0]}–${allowed[allowed.length - 1]}`}
                                </span>
                              </div>
                            );
                          })()}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <select
                              value={u.preferredNode || 'AUTO'}
                              onChange={(e) => handleChangePreferredNode(u.id, e.target.value)}
                              className="bg-white border border-slate-300 rounded-lg px-2 py-1 text-[11px] text-[#005073] font-semibold focus:border-[#007B3D]"
                            >
                              <option value="AUTO">AUTO (Best Node)</option>
                              <option value="pms1">pms1 (Pinned)</option>
                              <option value="pms2">pms2 (Pinned)</option>
                              <option value="pms3">pms3 (Pinned)</option>
                            </select>
                            {u.assignedNode && (
                              <span className="font-mono px-2 py-0.5 rounded-md text-[10px] bg-emerald-50 border border-emerald-200 text-[#007B3D] font-bold">
                                ➔ {u.assignedNode}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-bold text-[#007B3D] text-sm">
                            {u.totalPoints ?? 0}
                          </span>
                          <span className="text-slate-500 text-[10px] ml-1">pts</span>
                          {(u.adjustmentPoints ?? 0) !== 0 && (
                            <span
                              className={clsx(
                                'block text-[10px] font-mono font-semibold',
                                (u.adjustmentPoints ?? 0) < 0 ? 'text-rose-600' : 'text-[#005073]'
                              )}
                            >
                              {(u.adjustmentPoints ?? 0) > 0
                                ? `+${u.adjustmentPoints}`
                                : u.adjustmentPoints}{' '}
                              rregullim
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-700 font-medium">
                          {u.instancesCount ?? 0}
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-500 tabular-nums">
                          {formatAlbanianDate(u.createdAt)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setAdjustUserTarget(u)}
                              className="px-2.5 py-1 rounded-lg border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-600 hover:text-white font-semibold transition-colors whitespace-nowrap"
                            >
                              ⚖ Pikët
                            </button>
                            <button
                              onClick={() => setDeletingUser(u)}
                              className="px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white font-semibold transition-colors"
                            >
                              Fshij
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            Shfaqur: {filteredUsers.length} nga {users.length} përdorues gjithsej
          </span>
          <span>Parapërcaktimi: Core-Backend zgjedh pms1 / pms2 / pms3 me ngarkesë optimale</span>
        </div>
      </div>

      {/* ADD USER MODAL */}
      {isAddOpen && (
        <div className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-slate-900 mb-4">
              Shto Përdorues të Ri në Platformë
            </h3>
            {formError && (
              <div className="mb-4 p-3 border border-rose-200 bg-rose-50 rounded-xl text-rose-800 text-xs">
                ⚠ {formError}
              </div>
            )}
            <form onSubmit={handleCreate} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Username *</label>
                <input
                  type="text"
                  required
                  placeholder="p.sh. agjeta"
                  value={formData.username}
                  onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:border-[#007B3D]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Emri i Plotë (Display Name) *
                </label>
                <input
                  type="text"
                  required
                  placeholder="p.sh. Andi Gjeta"
                  value={formData.displayName}
                  onChange={(e) => setFormData({ ...formData, displayName: e.target.value })}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:border-[#007B3D]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Email *</label>
                <input
                  type="email"
                  required
                  placeholder="p.sh. andigjeta@harryfultz.local"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:border-[#007B3D]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Roli</label>
                  <select
                    value={formData.role}
                    onChange={(e) => setFormData({ ...formData, role: e.target.value as UserRole })}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:border-[#007B3D]"
                  >
                    <option value="USER">USER (Student)</option>
                    <option value="ADMIN">ADMIN</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Kategoria (Niveli)
                  </label>
                  <select
                    value={formData.level}
                    onChange={(e) => setFormData({ ...formData, level: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-[#007B3D] font-bold focus:border-[#007B3D]"
                  >
                    {DIFFICULTY_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Nyja Proxmox</label>
                  <select
                    value={formData.preferredNode}
                    onChange={(e) => setFormData({ ...formData, preferredNode: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-[#005073] font-bold focus:border-[#007B3D]"
                  >
                    <option value="AUTO">AUTO (Best Node)</option>
                    <option value="pms1">pms1</option>
                    <option value="pms2">pms2</option>
                    <option value="pms3">pms3</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-xl text-slate-700 font-semibold hover:bg-slate-50"
                >
                  Anulo
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-5 py-2 bg-[#007B3D] hover:bg-[#006632] text-white font-bold rounded-xl disabled:opacity-50"
                >
                  {actionLoading ? 'Duke krijuar...' : 'Krijo Përdorues'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION */}
      {deletingUser && (
        <div className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-sm w-full p-6 shadow-2xl">
            <h3 className="text-base font-bold text-rose-700 mb-2">⚠ Konfirmo Fshirjen</h3>
            <p className="text-xs text-slate-600 mb-5 leading-relaxed">
              A jeni i sigurt që dëshironi të fshini përdoruesin{' '}
              <span className="text-slate-900 font-bold">
                &quot;{deletingUser.displayName}&quot;
              </span>{' '}
              (<span className="font-mono text-[#005073]">@{deletingUser.username}</span>)?
              <br />
              <br />
              <span className="text-rose-700 font-semibold">Kujdes:</span> Të gjitha instancat,
              përgjigjet e sfidave dhe të dhënat e sesioneve të këtij përdoruesi do të fshihen
              përfundimisht.
            </p>

            <div className="flex items-center justify-end gap-3 text-xs">
              <button
                type="button"
                onClick={() => setDeletingUser(null)}
                className="px-3.5 py-2 border border-slate-300 rounded-xl text-slate-700 font-semibold hover:bg-slate-50"
              >
                Anulo
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={handleDelete}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl disabled:opacity-50"
              >
                {actionLoading ? 'Duke fshirë...' : 'Fshij Përdoruesin'}
              </button>
            </div>
          </div>
        </div>
      )}
      <PointAdjustmentDialog
        isOpen={Boolean(adjustUserTarget)}
        user={adjustUserTarget}
        onClose={() => setAdjustUserTarget(null)}
        onSaved={async (msg) => {
          setNotice(msg);
          await fetchUsers();
          onUserCountChanged?.();
        }}
      />
    </div>
  );
}
