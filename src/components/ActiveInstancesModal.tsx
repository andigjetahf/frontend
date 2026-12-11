'use client';

import React, { useMemo, useState } from 'react';
import type { Instance } from '@/types';
import { formatTimeOnly } from '@/lib/formatHistory';
import clsx from 'clsx';

interface ActiveInstancesModalProps {
  isOpen: boolean;
  instances: Instance[];
  onClose: () => void;
  onRefresh: () => void;
  onStopInstance: (id: string) => Promise<void>;
}

export default function ActiveInstancesModal({
  isOpen,
  instances,
  onClose,
  onRefresh,
  onStopInstance,
}: ActiveInstancesModalProps) {
  const [search, setSearch] = useState('');
  const [stoppingId, setStoppingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return instances;
    return instances.filter(
      (i) =>
        (i.user?.username || '').toLowerCase().includes(q) ||
        (i.user?.displayName || '').toLowerCase().includes(q) ||
        (i.challenge?.name || '').toLowerCase().includes(q) ||
        (i.proxmoxNode || '').toLowerCase().includes(q) ||
        (i.vmid ? String(i.vmid).includes(q) : false)
    );
  }, [instances, search]);

  if (!isOpen) return null;

  const handleStop = async (id: string) => {
    setStoppingId(id);
    try {
      await onStopInstance(id);
    } finally {
      setStoppingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-2 sm:p-3">
      <div className="bg-white border border-slate-200 rounded-xl sm:rounded-2xl w-full max-w-none h-[calc(100vh-1rem)] sm:h-[calc(100vh-1.5rem)] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-6 py-4 bg-[#0B253A] text-white flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="px-2.5 py-1 rounded-md bg-[#049FD9] text-white text-[11px] font-bold tracking-wider">
              INSTANCA AKTIVE
            </span>
            <div>
              <h2 className="text-base sm:text-lg font-bold">
                Menaxhimi i Instancave &amp; Sesioneve Aktive
              </h2>
              <p className="text-xs text-slate-300">
                Monitoro nyjet Proxmox / Docker dhe ndalo sesionet në ekzekutim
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

        {/* Toolbar */}
        <div className="px-6 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <input
            type="text"
            placeholder="Kërko student, sfidë, nyje (pms1/2/3) ose VMID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full sm:w-80 bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs text-slate-800 focus:border-[#007B3D]"
          />
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold px-3 py-1.5 rounded-xl bg-sky-50 text-[#005073] border border-sky-200">
              Aktive: {instances.length}
            </span>
            <button
              type="button"
              onClick={onRefresh}
              className="text-xs font-semibold text-slate-600 hover:text-[#005073] bg-white px-3.5 py-2 rounded-xl border border-slate-200"
            >
              ↻ Rifresko
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-academy-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                    {[
                      'Studenti',
                      'Sfida & Tentativa',
                      'Runtime / Nyja',
                      'Statusi',
                      'Detaje / Burime',
                      'Kërkuar / Gati / Skadon',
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
                      <td colSpan={7} className="text-center text-slate-500 py-12 text-sm">
                        Nuk ka asnjë instancë aktive me këtë filtër.
                      </td>
                    </tr>
                  ) : (
                    filtered.map((inst) => (
                      <tr key={inst.id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-900">
                            {inst.user?.displayName || inst.user?.username || inst.userId.slice(0, 8)}
                          </div>
                          {inst.user?.username && (
                            <div className="font-mono text-[11px] text-slate-500">
                              @{inst.user.username}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-800">
                            {inst.challenge?.name ?? inst.challengeId.slice(0, 8)}
                          </div>
                          <span className="inline-block text-[10px] font-bold text-[#005073] bg-sky-50 border border-sky-200 px-2 py-0.5 rounded-full mt-0.5">
                            Tentativa #{inst.attemptNumber ?? 1} · Zgjatje {inst.extensionsCount ?? 0}/
                            {inst.maxExtensions ?? 2}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono">
                          {inst.vmid ? (
                            <div>
                              <span className="text-[#005073] font-bold">
                                {inst.proxmoxNode || 'pms1'} · VMID {inst.vmid}
                              </span>
                              {inst.ipAddress && (
                                <span className="block text-slate-500">
                                  {inst.ipAddress}
                                  {inst.internalPort ? `:${inst.internalPort}` : ''}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-sky-700 font-semibold">
                              Docker @{inst.ipAddress || '192.168.200.15'}
                              {inst.internalPort ? `:${inst.internalPort}` : ''}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={clsx(
                              'inline-block text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full border',
                              inst.status === 'RUNNING'
                                ? 'bg-emerald-50 text-[#007B3D] border-emerald-200'
                                : inst.status === 'PROVISIONING'
                                ? 'bg-sky-50 text-sky-700 border-sky-200 animate-pulse'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                            )}
                          >
                            {inst.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono">
                          {inst.stats && (
                            <div className="mb-1">
                              <span className="font-bold text-[#007B3D] mr-2">
                                {inst.stats.cpuPercent.toFixed(1)}%
                              </span>
                              <span className="text-[#005073]">
                                {inst.stats.memoryMB}/{inst.stats.memoryLimitMB}MB
                              </span>
                            </div>
                          )}
                          {(inst.connectionUrl || inst.hostUrl) && (
                            (inst.connectionUrl || inst.hostUrl || '').startsWith('http') ? (
                              <a
                                href={inst.connectionUrl || inst.hostUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[#005073] hover:text-[#049FD9] hover:underline max-w-xs truncate block"
                              >
                                {inst.connectionUrl || inst.hostUrl} ↗
                              </a>
                            ) : (
                              <span className="text-slate-600 max-w-xs truncate block">
                                {inst.connectionUrl || inst.hostUrl}
                              </span>
                            )
                          )}
                          {inst.dynamicFlag && (
                            <span className="inline-block text-[10px] font-mono bg-emerald-50 text-[#007B3D] border border-emerald-200 px-1.5 py-0.5 rounded mt-1">
                              Flag: {inst.dynamicFlag}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-600 tabular-nums">
                          <div>Kërkuar: {formatTimeOnly(inst.createdAt)}</div>
                          <div className="text-[#007B3D]">
                            Gati: {inst.startedAt ? formatTimeOnly(inst.startedAt) : 'Në pritje...'}
                          </div>
                          <div className="text-slate-800 font-semibold">
                            Skadon: {formatTimeOnly(inst.expiresAt)}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => handleStop(inst.id)}
                            disabled={stoppingId === inst.id}
                            className="px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white font-semibold transition-colors disabled:opacity-50"
                          >
                            {stoppingId === inst.id ? '...' : 'Ndalo Laboratorin'}
                          </button>
                        </td>
                      </tr>
                    ))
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
