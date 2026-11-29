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

const POLL_INTERVAL_MS = 15_000;

function StatCard({
  label,
  value,
  accent = 'green',
  onClick,
  badge,
}: {
  label: string;
  value: number | string;
  accent?: 'green' | 'cyan' | 'red' | 'yellow';
  onClick?: () => void;
  badge?: string;
}) {
  const color = {
    green: 'text-cyber-green border-cyber-green/30 hover:border-cyber-green/60',
    cyan: 'text-cyber-cyan border-cyber-cyan/30 hover:border-cyber-cyan/60',
    red: 'text-cyber-red border-cyber-red/30 hover:border-cyber-red/60',
    yellow: 'text-cyber-yellow border-cyber-yellow/30 hover:border-cyber-yellow/60',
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
        'border bg-dark-card rounded-lg p-4 transition-all duration-150',
        color,
        onClick && 'cursor-pointer hover:scale-[1.02] shadow-[0_0_20px_rgba(0,0,0,0.4)] group'
      )}
    >
      <div className="flex items-center justify-between mb-1">
        <p className="font-mono text-xs text-gray-500 uppercase tracking-widest">{label}</p>
        {badge && (
          <span className="font-mono text-[10px] text-cyber-cyan border border-cyber-cyan/40 px-1.5 py-0.5 rounded bg-cyber-cyan/10 group-hover:bg-cyber-cyan group-hover:text-dark-bg transition-colors">
            {badge}
          </span>
        )}
      </div>
      <p className={clsx('font-mono text-3xl font-bold', color.split(' ')[0])}>{value}</p>
    </div>
  );
}

function InstanceStatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    RUNNING: 'text-cyber-green border-cyber-green/40',
    PROVISIONING: 'text-cyber-cyan border-cyber-cyan/40 animate-pulse',
    STOPPING: 'text-cyber-yellow border-cyber-yellow/40 animate-pulse',
    STOPPED: 'text-gray-500 border-gray-600',
    EXPIRED: 'text-cyber-red border-cyber-red/40',
    FAILED: 'text-cyber-red border-cyber-red/40',
  };
  return (
    <span
      className={clsx(
        'font-mono text-xs border rounded px-2 py-0.5 uppercase',
        map[status] ?? 'text-gray-400 border-gray-600'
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
      if (!silent) setError('Failed to fetch admin telemetry.');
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
      setError(`Failed to delete instance ${id}.`);
    } finally {
      setKilling(null);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-4">
        <div className="w-8 h-8 border-2 border-cyber-cyan border-t-transparent rounded-full animate-spin" />
        <span className="font-mono text-cyber-cyan text-sm animate-pulse">
          Loading admin panel...
        </span>
      </div>
    );
  }

  const safeInstances = Array.isArray(instances) ? instances : [];

  return (
    <div className="space-y-8">
      {/* Error */}
      {error && (
        <div className="border border-cyber-red/40 bg-cyber-red/10 rounded p-3 font-mono text-cyber-red text-sm">
          ⚠ {error}
        </div>
      )}

      {/* Overview cards */}
      {overview && (
        <section>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
            <h2 className="font-mono text-cyber-cyan text-xs uppercase tracking-widest">
              ▶ System Overview
            </h2>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                onClick={() => setChallengeModalOpen(true)}
                className="font-mono text-xs text-cyber-yellow border border-cyber-yellow/50 bg-cyber-yellow/10 hover:bg-cyber-yellow hover:text-dark-bg px-3 py-1.5 rounded transition-all duration-150 uppercase tracking-widest font-bold"
              >
                ⚙ Menaxho Sfidat (Challenges)
              </button>
              <button
                onClick={() => setUserModalOpen(true)}
                className="font-mono text-xs text-cyber-green border border-cyber-green/50 bg-cyber-green/10 hover:bg-cyber-green hover:text-dark-bg px-3 py-1.5 rounded transition-all duration-150 uppercase tracking-widest font-bold"
              >
                👤 Menaxho Përdoruesit
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <StatCard
              label="Total Users"
              value={overview.totalUsers}
              accent="green"
              badge="[ MANAGE ]"
              onClick={() => setUserModalOpen(true)}
            />
            <StatCard label="Active Instances" value={overview.activeInstances} accent="cyan" />
            <StatCard
              label="Challenges"
              value={overview.challengesCount}
              accent="yellow"
              badge="[ MANAGE ]"
              onClick={() => setChallengeModalOpen(true)}
            />
            <StatCard label="Recent Submissions" value={overview.recentSubmissions} accent="green" />
          </div>
        </section>
      )}

      {/* Proxmox Datacenter Cluster (CHF1) Live Node Placement Telemetry */}
      {nodes.length > 0 && (
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-mono text-cyber-cyan text-xs uppercase tracking-widest">
              ▶ Proxmox Datacenter (CHF1) — Kapaciteti i Nyjeve & Parapërcaktimi
            </h2>
            <span className="font-mono text-[11px] text-gray-500">
              ChallengeHoste (192.168.200.15)
            </span>
          </div>
          {nodes.some((n) => n.telemetryLive === false) && (
            <div className="mb-3 border border-cyber-yellow/50 bg-cyber-yellow/10 rounded px-3 py-2 font-mono text-xs text-cyber-yellow">
              ⚠ Telemetria live e Proxmox nuk po merret nga Container 119 (ChallengeHoste). Kontrollo kredencialet / rrjetin në{' '}
              <span className="font-bold">/root/challenge-host/.env</span>:{' '}
              <span className="text-gray-200">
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
                    'border rounded-lg p-4 bg-dark-card font-mono text-xs space-y-2',
                    node.isRecommended
                      ? 'border-cyber-green/60 shadow-[0_0_20px_rgba(0,255,150,0.12)]'
                      : isOnline
                      ? 'border-dark-border'
                      : 'border-cyber-red/50 opacity-75'
                  )}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span
                        className={clsx(
                          'w-2 h-2 rounded-full',
                          isOnline ? 'bg-cyber-green' : 'bg-cyber-red'
                        )}
                      />
                      <span className="font-bold text-sm text-gray-100">{node.id}</span>
                      {node.isRecommended && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyber-green/20 text-cyber-green border border-cyber-green/40 font-bold">
                          ★ OPTIMAL
                        </span>
                      )}
                    </div>
                    {node.healthScore !== undefined && (
                      <span className="text-cyber-cyan font-bold">
                        Score: {node.healthScore}/100
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-1 text-[11px]">
                    <div className="bg-dark-bg border border-dark-border rounded p-2">
                      <span className="text-gray-500 block">CPU</span>
                      <span className="text-gray-200 font-bold">
                        {node.cpuPercent !== undefined ? `${node.cpuPercent}%` : '—'}
                      </span>
                    </div>
                    <div className="bg-dark-bg border border-dark-border rounded p-2">
                      <span className="text-gray-500 block">RAM i Lirë</span>
                      <span className="text-gray-200 font-bold">
                        {node.freeRamMB !== undefined
                          ? `${(node.freeRamMB / 1024).toFixed(1)} GB`
                          : '—'}
                      </span>
                    </div>
                    <div className="bg-dark-bg border border-dark-border rounded p-2">
                      <span className="text-gray-500 block">Lab / Përd.</span>
                      <span className="text-cyber-yellow font-bold">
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

      {/* Instances table */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-mono text-cyber-cyan text-xs uppercase tracking-widest">
            ▶ All Instances
          </h2>
          <button
            onClick={() => fetchAll()}
            className="font-mono text-xs text-gray-500 hover:text-cyber-cyan transition-colors uppercase tracking-widest"
          >
            [ REFRESH ]
          </button>
        </div>

        <div className="border border-dark-border rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-dark-card border-b border-dark-border">
                <tr>
                  {['User', 'Challenge', 'Runtime / Node', 'Status', 'CPU / RAM', 'Expires', 'Actions'].map(
                    (h) => (
                      <th
                        key={h}
                        className="font-mono text-xs text-gray-500 uppercase tracking-widest px-4 py-3"
                      >
                        {h}
                      </th>
                    )
                  )}
                </tr>
              </thead>
              <tbody>
                {safeInstances.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="font-mono text-gray-600 text-sm text-center px-4 py-8"
                    >
                      No active instances.
                    </td>
                  </tr>
                ) : (
                  safeInstances.map((inst) => (
                    <tr
                      key={inst.id}
                      className="border-b border-dark-border hover:bg-dark-hover transition-colors duration-100"
                    >
                      <td className="font-mono text-gray-300 text-sm px-4 py-3">
                        {inst.user?.displayName || inst.user?.username || `${inst.userId.slice(0, 8)}…`}
                      </td>
                      <td className="font-mono text-gray-300 text-sm px-4 py-3">
                        {inst.challenge?.name ?? inst.challengeId.slice(0, 8)}
                      </td>
                      <td className="font-mono text-xs px-4 py-3">
                        {inst.vmid ? (
                          <div>
                            <span className="text-cyber-yellow font-bold">
                              {inst.proxmoxNode || 'pms1'} · VMID {inst.vmid}
                            </span>
                            {inst.ipAddress && (
                              <span className="text-gray-500 block">{inst.ipAddress}</span>
                            )}
                          </div>
                        ) : (
                          <span className="text-cyber-cyan">Docker @192.168.200.15</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <InstanceStatusBadge status={inst.status} />
                      </td>
                      <td className="font-mono text-xs px-4 py-3">
                        {inst.stats ? (
                          <div>
                            <span
                              className={clsx(
                                'font-bold mr-2',
                                inst.stats.cpuPercent > 80
                                  ? 'text-cyber-red'
                                  : inst.stats.cpuPercent > 50
                                  ? 'text-cyber-yellow'
                                  : 'text-cyber-green'
                              )}
                            >
                              {inst.stats.cpuPercent.toFixed(1)}%
                            </span>
                            <span className="text-cyber-cyan">
                              {inst.stats.memoryMB}/{inst.stats.memoryLimitMB}MB
                            </span>
                          </div>
                        ) : (
                          <span className="text-gray-500">
                            {inst.connectionUrl || inst.hostUrl || 'Proxmox VE'}
                          </span>
                        )}
                      </td>
                      <td className="font-mono text-xs text-gray-400 px-4 py-3 tabular-nums">
                        {new Date(inst.expiresAt).toLocaleTimeString()}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          onClick={() => handleKill(inst.id)}
                          disabled={killing === inst.id}
                          className={clsx(
                            'font-mono text-xs uppercase tracking-widest px-3 py-1 rounded border transition-all duration-150',
                            killing === inst.id
                              ? 'border-dark-border text-gray-600 cursor-not-allowed'
                              : 'border-cyber-red/40 text-cyber-red hover:bg-cyber-red hover:text-dark-bg'
                          )}
                        >
                          {killing === inst.id
                            ? '...'
                            : inst.status === 'RUNNING' || inst.status === 'PROVISIONING'
                            ? '[ KILL ]'
                            : '[ DELETE ]'}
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
      <section>
        <h2 className="font-mono text-cyber-cyan text-xs uppercase tracking-widest mb-3">
          ▶ Scoreboard
        </h2>
        <Scoreboard entries={scoreboard} />
      </section>

      {/* User Management Modal */}
      <UserManagementModal
        isOpen={userModalOpen}
        onClose={() => setUserModalOpen(false)}
        onUserCountChanged={() => fetchAll(true)}
      />

      {/* Challenge Management Modal */}
      <ChallengeManagementModal
        isOpen={challengeModalOpen}
        onClose={() => setChallengeModalOpen(false)}
        onChallengeCountChanged={() => fetchAll(true)}
      />
    </div>
  );
}
