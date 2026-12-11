'use client';

import React, { useMemo, useState } from 'react';
import type { AdminInstanceHistoryResponse } from '@/types';
import {
  formatDateTimeShort,
  formatDurationSeconds,
  formatStopReason,
} from '@/lib/formatHistory';
import clsx from 'clsx';

interface AttemptHistoryModalProps {
  isOpen: boolean;
  historyData: AdminInstanceHistoryResponse | null;
  onClose: () => void;
  onRefresh: () => void;
  onStopOrPurge: (id: string, purge: boolean) => Promise<void>;
}

export default function AttemptHistoryModal({
  isOpen,
  historyData,
  onClose,
  onRefresh,
  onStopOrPurge,
}: AttemptHistoryModalProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'RUNNING' | 'STOPPED' | 'EXPIRED' | 'FAILED'>('ALL');
  const [busyId, setBusyId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const rows = historyData?.history ?? [];
    const q = search.trim().toLowerCase();
    return rows.filter((item) => {
      const statusOk = statusFilter === 'ALL' || item.status === statusFilter;
      const textOk =
        !q ||
        (item.user?.username || '').toLowerCase().includes(q) ||
        (item.user?.displayName || '').toLowerCase().includes(q) ||
        (item.challenge?.name || '').toLowerCase().includes(q) ||
        (item.proxmoxNode || '').toLowerCase().includes(q) ||
        (item.vmid ? String(item.vmid).includes(q) : false);
      return statusOk && textOk;
    });
  }, [historyData, search, statusFilter]);

  if (!isOpen) return null;

  const handleAction = async (id: string, purge: boolean) => {
    setBusyId(id);
    try {
      await onStopOrPurge(id, purge);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-2 sm:p-3">
      <div className="bg-white border border-slate-200 rounded-xl sm:rounded-2xl w-full max-w-none h-[calc(100vh-1rem)] sm:h-[calc(100vh-1.5rem)] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-6 py-4 bg-[#0B253A] text-white flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="px-2.5 py-1 rounded-md bg-[#005073] text-white text-[11px] font-bold tracking-wider">
              HISTORIKU
            </span>
            <div>
              <h2 className="text-base sm:text-lg font-bold">
                Historiku i Tentativave të Studentëve
              </h2>
              <p className="text-xs text-slate-300">
                Oraret e kërkesës, nisjes, ndalimit, zgjatjeve dhe arsyeja e përfundimit
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-300 hover:text-white text-xs font-semibold border border-white/20 px-3 py-1.5 rounded-lg hover:bg-white/10 transition-colors"
          >
            ✕ Mbylle
          </button>
        </div>

        {/* Summary & Filters */}
        <div className="px-6 py-3.5 bg-slate-50 border-b border-slate-200 space-y-3">
          {historyData && (
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
              <span className="px-2.5 py-1 rounded-full bg-white text-slate-800 border border-slate-200">
                Gjithsej: {historyData.totalAttempts}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                Aktive: {historyData.activeCount}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                Ndaluar: {historyData.stoppedCount}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                Skaduar: {historyData.expiredCount}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                Dështuar: {historyData.failedCount}
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <input
              type="text"
              placeholder="Filtro student, sfidë, nyje ose VMID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full sm:w-72 bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs text-slate-800 focus:border-[#007B3D]"
            />

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center bg-white border border-slate-200 rounded-xl overflow-hidden">
                {(['ALL', 'RUNNING', 'STOPPED', 'EXPIRED', 'FAILED'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={clsx(
                      'text-xs font-semibold px-3 py-1.5 transition-colors',
                      statusFilter === st
                        ? 'bg-[#0B253A] text-white'
                        : 'text-slate-600 hover:bg-slate-50'
                    )}
                  >
                    {st === 'ALL' ? 'Të Gjitha' : st}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={onRefresh}
                className="text-xs font-semibold text-slate-600 hover:text-[#005073] bg-white px-3 py-1.5 rounded-xl border border-slate-200"
              >
                ↻ Rifresko
              </button>
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="flex-1 overflow-y-auto p-6">
          <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-academy-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                    {[
                      'Studenti',
                      'Sfida & Tentativa',
                      'Nyja / VMID',
                      'Kërkuar',
                      'Sfida Gati',
                      'Ndaluar më',
                      'Kohëzgjatja',
                      'Zgjatje',
                      'Statusi',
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
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="text-center text-slate-500 py-10 text-sm">
                        Nuk ka regjistrime me këtë filtër.
                      </td>
                    </tr>
                  ) : (
                    filtered.map((item) => {
                      const isActive =
                        item.status === 'RUNNING' ||
                        item.status === 'PROVISIONING' ||
                        item.status === 'STOPPING';
                      return (
                        <tr key={item.id} className="hover:bg-slate-50 transition-colors">
                          <td className="px-4 py-3">
                            <div className="font-semibold text-slate-900">
                              {item.user?.displayName || item.user?.username || '—'}
                            </div>
                            <div className="font-mono text-[11px] text-slate-500">
                              @{item.user?.username || '—'}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-slate-800">
                              {item.challenge?.name ?? item.challengeId.slice(0, 8)}
                            </div>
                            <span className="inline-block text-[10px] font-bold text-[#005073] bg-sky-50 border border-sky-200 px-2 py-0.5 rounded-full mt-0.5">
                              Tentativa #{item.attemptNumber}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-700">
                            {item.vmid ? `${item.proxmoxNode || 'pms1'} · #${item.vmid}` : 'Docker'}
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-700 tabular-nums">
                            {formatDateTimeShort(item.createdAt)}
                          </td>
                          <td className="px-4 py-3 font-mono text-[#007B3D] font-semibold tabular-nums">
                            {formatDateTimeShort(item.startedAt)}
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-700 tabular-nums">
                            {item.stoppedAt
                              ? formatDateTimeShort(item.stoppedAt)
                              : isActive
                              ? 'Aktive'
                              : '—'}
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-700 tabular-nums">
                            {formatDurationSeconds(item.durationSeconds)}
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-700">
                            {item.extensionsCount}/{item.maxExtensions ?? 2}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={clsx(
                                'inline-block text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border',
                                item.status === 'RUNNING'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : item.status === 'PROVISIONING'
                                  ? 'bg-sky-50 text-sky-700 border-sky-200'
                                  : item.status === 'EXPIRED'
                                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                                  : item.status === 'FAILED'
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : 'bg-slate-100 text-slate-700 border-slate-200'
                              )}
                            >
                              {item.status}
                            </span>
                            <span className="block text-[10px] text-slate-500 mt-0.5">
                              {formatStopReason(item.stopReason, item.status)}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() => handleAction(item.id, !isActive)}
                              disabled={busyId === item.id}
                              className="text-[11px] font-semibold px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white transition-colors disabled:opacity-50"
                            >
                              {busyId === item.id ? '...' : isActive ? 'Ndalo' : 'Fshij'}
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
      </div>
    </div>
  );
}
