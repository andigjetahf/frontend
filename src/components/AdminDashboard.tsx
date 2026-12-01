'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { AdminOverview, Instance, ProxmoxNode, ScoreboardEntry } from '@/types';
import {
  getAdminOverview,
  getAllInstances,
  killInstance,
  getScoreboard,
  getProxmoxNodes,
} from '@/lib/backendApi';
import Scoreboard from './Scoreboard';
import UserManagementModal from './UserManagementModal';
import ChallengeManagementModal from './ChallengeManagementModal';
import clsx from 'clsx';

const POLL_INTERVAL_MS = 10_000;

function StatCard({
  label,
  value,
  accent = 'green',
  onClick,
  badge,
}: {
  label: string;
  value: number | string;
  accent?: 'green' | 'blue' | 'red' | 'amber';
  onClick?: () => void;
  badge?: string;
}) {
  const styles = {
    green: {
      border: 'border-slate-200 hover:border-[#007B3D]/60',
      top: 'bg-[#007B3D]',
      text: 'text-[#007B3D]',
      pill: 'bg-emerald-50 text-[#007B3D] border-emerald-200 group-hover:bg-[#007B3D] group-hover:text-white',
    },
    blue: {
      border: 'border-slate-200 hover:border-[#049FD9]/60',
      top: 'bg-[#049FD9]',
      text: 'text-[#005073]',
      pill: 'bg-sky-50 text-[#005073] border-sky-200 group-hover:bg-[#049FD9] group-hover:text-white',
    },
    amber: {
      border: 'border-slate-200 hover:border-amber-400',
      top: 'bg-amber-500',
      text: 'text-amber-600',
      pill: 'bg-amber-50 text-amber-700 border-amber-200 group-hover:bg-amber-500 group-hover:text-white',
    },
    red: {
      border: 'border-slate-200 hover:border-rose-400',
      top: 'bg-rose-600',
      text: 'text-rose-600',
      pill: 'bg-rose-50 text-rose-700 border-rose-200 group-hover:bg-rose-600 group-hover:text-white',
    },
  }[accent];

  return (
    <div
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      className={clsx(
        'bg-white border rounded-2xl overflow-hidden shadow-academy-sm transition-all duration-150',
        styles.border,
        onClick && 'cursor-pointer hover:shadow-academy-md hover:-translate-y-0.5 group'
      )}
    >
      <div className={clsx('h-1 w-full', styles.top)} />
      <div className="p-5">
        <div className="flex items-center justify-between gap-2 mb-2">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">{label}</p>
          {badge && (
            <span
              className={clsx(
                'text-[10px] font-bold px-2 py-0.5 rounded-full border transition-colors',
                styles.pill
              )}
            >
              {badge}
            </span>
          )}
        </div>
        <p className={clsx('text-3xl font-extrabold tracking-tight', styles.text)}>{value}</p>
      </div>
    </div>
  );
}

function InstanceStatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    RUNNING: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    PROVISIONING: 'bg-sky-50 text-sky-700 border-sky-200 animate-pulse',
    STOPPING: 'bg-amber-50 text-amber-700 border-amber-200 animate-pulse',
    STOPPED: 'bg-slate-100 text-slate-600 border-slate-200',
    EXPIRED: 'bg-rose-50 text-rose-700 border-rose-200',
    FAILED: 'bg-rose-50 text-rose-700 border-rose-200',
  };
  return (
    <span
      className={clsx(
        'text-[11px] font-bold border rounded-full px-2.5 py-0.5 uppercase inline-flex items-center gap-1',
        map[status] ?? 'bg-slate-100 text-slate-600 border-slate-200'
      )}
    >
      {status}
    </span>
  );
}

export default function AdminDashboard() {
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [instances, setInstances] = useState<Instance[]>([]);
  const [scoreboard, setScoreboard] = useState<ScoreboardEntry[]>([]);
  const [nodes, setNodes] = useState<ProxmoxNode[]>([]);
  const [loading, setLoading] = useState(true);
  const [killing, setKilling] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [challengeModalOpen, setChallengeModalOpen] = useState(false);
  const pollRef = useRef<NodeJS.Timeout | null>(null);

  const fetchAll = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const [ov, inst, sb, proxNodes] = await Promise.all([
        getAdminOverview(),
        getAllInstances(),
        getScoreboard(),
        getProxmoxNodes(),
      ]);
      setOverview(ov);
      setInstances(inst);
      setScoreboard(sb);
      setNodes(proxNodes);
    } catch {
      if (!silent) setError('Dështoi marrja e telemetrisë administrative.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
    pollRef.current = setInterval(() => fetchAll(true), POLL_INTERVAL_MS);
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [fetchAll]);

  const handleKill = async (id: string) => {
    setKilling(id);
    try {
      await killInstance(id);
      await fetchAll(true);
    } catch {
      setError(`Dështoi fshirja e instancës ${id}.`);
    } finally {
      setKilling(null);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-72 gap-4">
        <div className="w-10 h-10 border-[3px] border-[#005073] border-t-transparent rounded-full animate-spin" />
        <span className="text-sm font-medium text-slate-600">
          Po ngarkohet paneli i administratorit...
        </span>
      </div>
    );
  }

  const safeInstances = Array.isArray(instances) ? instances : [];

  return (
    <div className="space-y-8">
      {/* NetAcad Instructor / Admin Hero Header */}
      <section className="netacad-hero-pattern rounded-2xl p-6 sm:p-8 text-white shadow-academy-lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[#38BDF8]">
              <span className="w-2 h-2 rounded-full bg-[#00B55E]" />
              Instructor &amp; Infrastructure Console
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Menaxhimi i CyberRange Academy
            </h1>
            <p className="text-sm text-slate-300 max-w-2xl">
              Kontrollo kapacitetin e klasterit Proxmox Datacenter (CHF1), shto sfida me
              specifikime hardware dhe administro studentët e sesionet aktive.
            </p>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <button
              onClick={() => setChallengeModalOpen(true)}
              className="inline-flex items-center gap-2 text-xs font-bold bg-[#007B3D] hover:bg-[#006632] text-white px-4 py-3 rounded-xl shadow-sm transition-all"
            >
              <span>⚙</span>
              <span>Menaxho Sfidat (Challenges)</span>
            </button>
            <button
              onClick={() => setUserModalOpen(true)}
              className="inline-flex items-center gap-2 text-xs font-bold bg-white text-[#0B253A] hover:bg-slate-100 px-4 py-3 rounded-xl shadow-sm transition-all"
            >
              <span>👤</span>
              <span>Menaxho Përdoruesit</span>
            </button>
          </div>
        </div>
      </section>

      {/* Error */}
      {error && (
        <div className="border border-rose-200 bg-rose-50 rounded-xl p-4 text-rose-800 text-sm">
          ⚠ {error}
        </div>
      )}

      {/* Overview KPI Cards */}
      {overview && (
        <section>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              label="Përdoruesit Gjithsej"
              value={overview.totalUsers}
              accent="green"
              badge="Menaxho →"
              onClick={() => setUserModalOpen(true)}
            />
            <StatCard label="Instanca Aktive" value={overview.activeInstances} accent="blue" />
            <StatCard
              label="Sfidat (Challenges)"
              value={overview.challengesCount}
              accent="amber"
              badge="Menaxho →"
              onClick={() => setChallengeModalOpen(true)}
            />
            <StatCard
              label="Zgjidhje të Fundit"
              value={overview.recentSubmissions}
              accent="green"
            />
          </div>
        </section>
      )}

      {/* Proxmox Datacenter Cluster (CHF1) Live Node Placement Telemetry */}
      {nodes.length > 0 && (
        <section className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-slate-900">
              Proxmox Datacenter (CHF1) — Kapaciteti i Nyjeve &amp; Parapërcaktimi
            </h2>
            <span className="font-mono text-xs text-slate-500 bg-white border border-slate-200 px-3 py-1 rounded-full">
              ChallengeHoste (192.168.200.15)
            </span>
          </div>

          {nodes.some((n) => n.telemetryLive === false) && (
            <div className="border border-amber-300 bg-amber-50 rounded-xl px-4 py-3 text-xs text-amber-900">
              <strong className="font-bold">⚠ Vërejtje:</strong> Telemetria live e Proxmox nuk po
              merret nga Container 119 (ChallengeHoste). Kontrollo kredencialet / rrjetin në{' '}
              <span className="font-mono font-bold">/root/challenge-host/.env</span>:{' '}
              <span>
                {nodes.find((n) => n.telemetryError)?.telemetryError || 'Proxmox API unreachable'}
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {nodes.map((node) => {
              const isOnline = node.status === 'online';
              return (
                <div
                  key={node.id}
                  className={clsx(
                    'bg-white border rounded-2xl p-5 shadow-academy-sm space-y-4 transition-all',
                    node.isRecommended
                      ? 'border-[#007B3D] ring-2 ring-[#007B3D]/15'
                      : isOnline
                      ? 'border-slate-200'
                      : 'border-rose-200 bg-rose-50/30 opacity-80'
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={clsx(
                          'w-2.5 h-2.5 rounded-full',
                          isOnline ? 'bg-[#007B3D]' : 'bg-rose-500'
                        )}
                      />
                      <span className="font-bold text-base text-slate-900">{node.id}</span>
                      {node.isRecommended && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-50 text-[#007B3D] border border-emerald-200 font-bold uppercase">
                          ★ Optimal
                        </span>
                      )}
                      {!isOnline && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 border border-rose-200 font-bold uppercase">
                          Offline
                        </span>
                      )}
                    </div>
                    {node.healthScore !== undefined && (
                      <span className="text-xs font-bold text-[#005073] bg-sky-50 border border-sky-200 px-2.5 py-0.5 rounded-full">
                        Score: {node.healthScore}/100
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2.5 text-xs">
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                      <span className="text-slate-500 text-[11px] block">CPU</span>
                      <span className="text-slate-900 font-bold font-mono">
                        {node.cpuPercent !== undefined ? `${node.cpuPercent}%` : '—'}
                      </span>
                    </div>
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                      <span className="text-slate-500 text-[11px] block">RAM i Lirë</span>
                      <span className="text-slate-900 font-bold font-mono">
                        {node.freeRamMB !== undefined
                          ? `${(node.freeRamMB / 1024).toFixed(1)} GB`
                          : '—'}
                      </span>
                    </div>
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                      <span className="text-slate-500 text-[11px] block">Lab / Përd.</span>
                      <span className="text-[#007B3D] font-bold font-mono">
                        {node.activeLabs ?? 0} / {node.preAssignedUsers ?? 0}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Active Instances Table */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">Të Gjitha Instancat Aktive</h2>
          <button
            onClick={() => fetchAll()}
            className="text-xs font-semibold text-slate-600 hover:text-[#007B3D] bg-white border border-slate-200 px-3 py-1.5 rounded-lg shadow-sm transition-colors"
          >
            ↻ Rifresko
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-academy-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  {[
                    'Studenti',
                    'Sfida',
                    'Runtime / Nyja',
                    'Statusi',
                    'Detaje / Burime',
                    'Skadon më',
                    'Veprime',
                  ].map((h) => (
                    <th
                      key={h}
                      className="text-[11px] font-bold text-slate-500 uppercase tracking-wider px-5 py-3.5"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {safeInstances.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-slate-500 text-sm text-center px-5 py-10">
                      Nuk ka asnjë instancë aktive aktualisht.
                    </td>
                  </tr>
                ) : (
                  safeInstances.map((inst) => (
                    <tr key={inst.id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-5 py-3.5 font-semibold text-slate-900">
                        {inst.user?.displayName ||
                          inst.user?.username ||
                          `${inst.userId.slice(0, 8)}…`}
                      </td>
                      <td className="px-5 py-3.5 text-slate-700 font-medium">
                        {inst.challenge?.name ?? inst.challengeId.slice(0, 8)}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-xs">
                        {inst.vmid ? (
                          <div>
                            <span className="text-[#005073] font-bold">
                              {inst.proxmoxNode || 'pms1'} · VMID {inst.vmid}
                            </span>
                            {inst.ipAddress && (
                              <span className="text-slate-500 block">{inst.ipAddress}</span>
                            )}
                          </div>
                        ) : (
                          <span className="text-sky-700 font-semibold">Docker @192.168.200.15</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        <InstanceStatusBadge status={inst.status} />
                      </td>
                      <td className="px-5 py-3.5 font-mono text-xs">
                        {inst.stats ? (
                          <div>
                            <span
                              className={clsx(
                                'font-bold mr-2',
                                inst.stats.cpuPercent > 80
                                  ? 'text-rose-600'
                                  : inst.stats.cpuPercent > 50
                                  ? 'text-amber-600'
                                  : 'text-[#007B3D]'
                              )}
                            >
                              {inst.stats.cpuPercent.toFixed(1)}%
                            </span>
                            <span className="text-[#005073]">
                              {inst.stats.memoryMB}/{inst.stats.memoryLimitMB}MB
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-600 max-w-xs truncate block">
                            {inst.connectionUrl || inst.hostUrl || 'Proxmox VE'}
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-xs text-slate-500 tabular-nums">
                        {new Date(inst.expiresAt).toLocaleTimeString()}
                      </td>
                      <td className="px-5 py-3.5">
                        <button
                          onClick={() => handleKill(inst.id)}
                          disabled={killing === inst.id}
                          className={clsx(
                            'text-xs font-semibold px-3 py-1.5 rounded-lg border transition-colors',
                            killing === inst.id
                              ? 'border-slate-200 text-slate-400 cursor-not-allowed'
                              : 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white'
                          )}
                        >
                          {killing === inst.id
                            ? '...'
                            : inst.status === 'RUNNING' || inst.status === 'PROVISIONING'
                            ? 'Ndalo & Fshij'
                            : 'Fshij'}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Scoreboard */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold text-slate-900">Renditja e Studentëve (Leaderboard)</h2>
        <Scoreboard entries={scoreboard} />
      </section>

      <UserManagementModal
        isOpen={userModalOpen}
        onClose={() => setUserModalOpen(false)}
        onUserCountChanged={() => fetchAll(true)}
      />

      <ChallengeManagementModal
        isOpen={challengeModalOpen}
        onClose={() => setChallengeModalOpen(false)}
        onChallengeCountChanged={() => fetchAll(true)}
      />
    </div>
  );
}
