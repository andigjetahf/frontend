'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AdminChallenge,
  AdminInstanceHistoryResponse,
  AdminOverview,
  AdminUser,
  ChallengeBlockItem,
  Instance,
  ProxmoxNode,
  ScoreboardEntry,
  SubmissionItem,
  VerificationRequestItem,
} from '@/types';
import {
  getAdminOverview,
  getAllInstances,
  getAdminInstanceHistory,
  killInstance,
  getScoreboard,
  getProxmoxNodes,
  getAdminVerificationRequests,
  getAdminChallengeBlocks,
  approveVerificationRequest,
  rejectVerificationRequest,
  getAdminSubmissions,
  awardAdminSubmission,
  deleteAdminSubmission,
  getAdminUsers,
  getAdminChallenges,
} from '@/lib/backendApi';
import {
  formatDateTimeShort,
  formatDurationSeconds,
  formatStopReason,
  formatTimeOnly,
  formatVerificationMethod,
} from '@/lib/formatHistory';
import Scoreboard from './Scoreboard';
import UserManagementModal from './UserManagementModal';
import ChallengeManagementModal from './ChallengeManagementModal';
import ActiveInstancesModal from './ActiveInstancesModal';
import AttemptHistoryModal from './AttemptHistoryModal';
import VerificationScoringModal from './VerificationScoringModal';
import LeaderboardManagementModal from './LeaderboardManagementModal';
import clsx from 'clsx';

const POLL_INTERVAL_MS = 10_000;

function StatCard({
  label,
  value,
  accent = 'green',
  onClick,
  badge,
  subtitle,
}: {
  label: string;
  value: number | string;
  accent?: 'green' | 'blue' | 'red' | 'amber';
  onClick?: () => void;
  badge?: string;
  subtitle?: string;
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
        {subtitle && <p className="text-[11px] text-slate-500 mt-1 truncate">{subtitle}</p>}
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
  const [historyData, setHistoryData] = useState<AdminInstanceHistoryResponse | null>(null);
  const [historySearch, setHistorySearch] = useState('');
  const [historyStatusFilter, setHistoryStatusFilter] = useState<string>('ALL');
  const [scoreboard, setScoreboard] = useState<ScoreboardEntry[]>([]);
  const [nodes, setNodes] = useState<ProxmoxNode[]>([]);
  const [loading, setLoading] = useState(true);
  const [killing, setKilling] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [challengeModalOpen, setChallengeModalOpen] = useState(false);
  const [instancesModalOpen, setInstancesModalOpen] = useState(false);
  const [verificationModalOpen, setVerificationModalOpen] = useState(false);
  const [verificationInitialTab, setVerificationInitialTab] = useState<
    'REVIEWS' | 'SUBMISSIONS' | 'BLOCKS' | 'DIRECT_AWARD'
  >('REVIEWS');
  const [leaderboardModalOpen, setLeaderboardModalOpen] = useState(false);
  const [historyModalOpen, setHistoryModalOpen] = useState(false);

  // Manual reviews, cheat-blocks & direct scoring state
  const [reviewRequests, setReviewRequests] = useState<VerificationRequestItem[]>([]);
  const [reviewCounts, setReviewCounts] = useState({ pending: 0, approved: 0, rejected: 0 });
  const [challengeBlocks, setChallengeBlocks] = useState<ChallengeBlockItem[]>([]);
  const [blockedCount, setBlockedCount] = useState(0);
  const [reviewStatusFilter, setReviewStatusFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'>('ALL');
  const [submissions, setSubmissions] = useState<SubmissionItem[]>([]);
  const [reviewModal, setReviewModal] = useState<{
    item: VerificationRequestItem;
    action: 'APPROVE' | 'REJECT';
  } | null>(null);
  const [reviewPointsInput, setReviewPointsInput] = useState<number>(500);
  const [reviewNoteInput, setReviewNoteInput] = useState<string>('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);

  const [awardModalOpen, setAwardModalOpen] = useState(false);
  const [awardUsers, setAwardUsers] = useState<AdminUser[]>([]);
  const [awardChallenges, setAwardChallenges] = useState<AdminChallenge[]>([]);
  const [awardUserId, setAwardUserId] = useState('');
  const [awardChallengeId, setAwardChallengeId] = useState('');
  const [awardPoints, setAwardPoints] = useState<number>(500);
  const [awardNotes, setAwardNotes] = useState('');
  const [awardSubmitting, setAwardSubmitting] = useState(false);
  const [revokingSubmissionId, setRevokingSubmissionId] = useState<string | null>(null);
  const pollRef = useRef<NodeJS.Timeout | null>(null);

  const fetchAll = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const [ov, inst, hist, sb, proxNodes, revRes, subList, blocksRes] = await Promise.all([
        getAdminOverview(),
        getAllInstances(),
        getAdminInstanceHistory(),
        getScoreboard(),
        getProxmoxNodes(),
        getAdminVerificationRequests('ALL'),
        getAdminSubmissions(),
        getAdminChallengeBlocks('ALL'),
      ]);
      setOverview(ov);
      setInstances(inst);
      setHistoryData(hist);
      setScoreboard(sb);
      setNodes(proxNodes);
      setReviewRequests(revRes.requests);
      setReviewCounts({
        pending: revRes.pendingCount,
        approved: revRes.approvedCount,
        rejected: revRes.rejectedCount,
      });
      setSubmissions(subList);
      setChallengeBlocks(blocksRes.items);
      setBlockedCount(blocksRes.blockedCount);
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

  const handleKill = async (id: string, purge = false) => {
    setKilling(id);
    try {
      await killInstance(id, purge);
      await fetchAll(true);
    } catch {
      setError(`Dështoi ndalimi/fshirja e instancës ${id}.`);
    } finally {
      setKilling(null);
    }
  };

  const openReviewActionModal = (item: VerificationRequestItem, action: 'APPROVE' | 'REJECT') => {
    setReviewModal({ item, action });
    setReviewPointsInput(item.suggestedGameTheoryPoints ?? item.challenge?.points ?? 500);
    setReviewNoteInput('');
  };

  const handleSubmitReviewDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewModal) return;
    setReviewSubmitting(true);
    setError(null);
    try {
      if (reviewModal.action === 'APPROVE') {
        await approveVerificationRequest(reviewModal.item.id, {
          points: reviewPointsInput,
          reviewerNotes: reviewNoteInput.trim() || undefined,
        });
      } else {
        await rejectVerificationRequest(reviewModal.item.id, {
          reviewerNotes: reviewNoteInput.trim() || undefined,
        });
      }
      setReviewModal(null);
      await fetchAll(true);
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi regjistrimi i vendimit të vlerësimit.');
    } finally {
      setReviewSubmitting(false);
    }
  };

  const openAwardModal = async () => {
    setAwardModalOpen(true);
    setAwardNotes('');
    try {
      const [uList, cList] = await Promise.all([getAdminUsers(), getAdminChallenges()]);
      setAwardUsers(uList);
      setAwardChallenges(cList);
      if (uList.length > 0 && !awardUserId) setAwardUserId(uList[0].id);
      if (cList.length > 0 && !awardChallengeId) {
        setAwardChallengeId(cList[0].id);
        setAwardPoints(cList[0].points ?? 500);
      }
    } catch {
      setError('Dështoi ngarkimi i studentëve dhe sfidave për pikëzim manual.');
    }
  };

  const handleSubmitDirectAward = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!awardUserId || !awardChallengeId) return;
    setAwardSubmitting(true);
    setError(null);
    try {
      await awardAdminSubmission({
        userId: awardUserId,
        challengeId: awardChallengeId,
        points: awardPoints,
        notes: awardNotes.trim() || undefined,
      });
      setAwardModalOpen(false);
      await fetchAll(true);
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi dhënia manuale e pikëve.');
    } finally {
      setAwardSubmitting(false);
    }
  };

  const handleRevokeSubmission = async (subId: string) => {
    setRevokingSubmissionId(subId);
    try {
      await deleteAdminSubmission(subId);
      await fetchAll(true);
    } catch {
      setError('Dështoi heqja e zgjidhjes.');
    } finally {
      setRevokingSubmissionId(null);
    }
  };

  const filteredReviews = useMemo(() => {
    if (reviewStatusFilter === 'ALL') return reviewRequests;
    return reviewRequests.filter((r) => r.status === reviewStatusFilter);
  }, [reviewRequests, reviewStatusFilter]);

  const filteredHistory = useMemo(() => {
    const rows = historyData?.history ?? [];
    const q = historySearch.trim().toLowerCase();
    return rows.filter((item) => {
      const statusOk = historyStatusFilter === 'ALL' || item.status === historyStatusFilter;
      const textOk =
        !q ||
        (item.user?.username || '').toLowerCase().includes(q) ||
        (item.user?.displayName || '').toLowerCase().includes(q) ||
        (item.challenge?.name || '').toLowerCase().includes(q) ||
        (item.proxmoxNode || '').toLowerCase().includes(q) ||
        (item.vmid ? String(item.vmid).includes(q) : false);
      return statusOk && textOk;
    });
  }, [historyData, historySearch, historyStatusFilter]);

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

      {/* Anti-Cheat Blocked Challenges Alert */}
      {blockedCount > 0 && (
        <div className="border border-rose-300 bg-rose-50 rounded-xl px-4 py-3 text-rose-900 text-xs flex flex-wrap items-center justify-between gap-3 shadow-sm">
          <div>
            <strong className="font-bold">🚫 Tentativë Mashtrimi e Zbuluar:</strong>{' '}
            <span>
              {blockedCount} sfidë/a janë bllokuar me 0 pikë (studenti dorëzoi pa hapur sfidën).
              Vetëm administratori mund t&apos;i zhbllokojë duke aplikuar penalizim.
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setVerificationInitialTab('BLOCKS');
              setVerificationModalOpen(true);
            }}
            className="text-xs font-bold px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white transition-colors shrink-0"
          >
            Shiko &amp; Zhblloko →
          </button>
        </div>
      )}

      {/* Overview KPI Cards */}
      {overview && (
        <section>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <StatCard
              label="Përdoruesit Gjithsej"
              value={overview.totalUsers}
              accent="green"
              badge="Menaxho →"
              onClick={() => setUserModalOpen(true)}
            />
            <StatCard
              label="Instanca Aktive"
              value={overview.activeInstances}
              accent="blue"
              badge="Menaxho →"
              onClick={() => setInstancesModalOpen(true)}
            />
            <StatCard
              label="Sfidat (Challenges)"
              value={overview.challengesCount}
              accent="amber"
              badge="Menaxho →"
              onClick={() => setChallengeModalOpen(true)}
            />
            <StatCard
              label="Zgjidhje & Aprovime"
              value={overview.recentSubmissions}
              accent="green"
              subtitle={
                blockedCount > 0
                  ? `${blockedCount} e bllokuar (mashtrim) · ${reviewCounts.pending} në pritje`
                  : reviewCounts.pending > 0
                  ? `${reviewCounts.pending} kërkesa në pritje për vlerësim`
                  : 'Teoria e Lojërave · Vlerësim & Pikë'
              }
              badge={
                blockedCount > 0
                  ? `${blockedCount} bllokuar · Menaxho →`
                  : reviewCounts.pending > 0
                  ? `${reviewCounts.pending} në pritje · Menaxho →`
                  : 'Menaxho →'
              }
              onClick={() => {
                setVerificationInitialTab(blockedCount > 0 ? 'BLOCKS' : 'REVIEWS');
                setVerificationModalOpen(true);
              }}
            />
            <StatCard
              label="Renditja e Studentëve (Leaderboard)"
              value={
                overview.topLeaderScore !== undefined && overview.topLeaderScore > 0
                  ? `${overview.topLeaderScore} pts`
                  : scoreboard.length
              }
              accent="amber"
              subtitle={
                overview.topLeaderName
                  ? `#1: ${overview.topLeaderName} · ${scoreboard.length} në renditje`
                  : `${scoreboard.length} studentë në renditje`
              }
              badge="Menaxho →"
              onClick={() => setLeaderboardModalOpen(true)}
            />
            <StatCard
              label="Historiku i Tentativave të Studentëve"
              value={overview.totalAttemptsCount ?? historyData?.totalAttempts ?? 0}
              accent="blue"
              subtitle={
                historyData
                  ? `${historyData.stoppedCount} ndaluar · ${historyData.expiredCount} skaduar`
                  : 'Regjistri i tentativave & kohëve'
              }
              badge="Menaxho →"
              onClick={() => setHistoryModalOpen(true)}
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
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="text-lg font-bold text-slate-900">Të Gjitha Instancat Aktive</h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setInstancesModalOpen(true)}
              className="text-xs font-bold text-[#005073] bg-sky-50 hover:bg-[#005073] hover:text-white border border-sky-200 px-3 py-1.5 rounded-lg transition-colors"
            >
              Menaxho →
            </button>
            <button
              onClick={() => fetchAll()}
              className="text-xs font-semibold text-slate-600 hover:text-[#007B3D] bg-white border border-slate-200 px-3 py-1.5 rounded-lg shadow-sm transition-colors"
            >
              ↻ Rifresko
            </button>
          </div>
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
                    'Kërkuar / Gati / Skadon',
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
                        <div>{inst.challenge?.name ?? inst.challengeId.slice(0, 8)}</div>
                        <span className="text-[10px] font-bold text-[#005073] bg-sky-50 border border-sky-200 px-2 py-0.5 rounded-full">
                          Tentativa #{inst.attemptNumber ?? 1} · Zgjatje {inst.extensionsCount ?? 0}/{inst.maxExtensions ?? 2}
                        </span>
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
                        {inst.dynamicFlag && (
                          <span className="inline-block text-[10px] font-mono bg-emerald-50 text-[#007B3D] border border-emerald-200 px-1.5 py-0.5 rounded mt-1">
                            Flag: {inst.dynamicFlag}
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-xs text-slate-500 tabular-nums">
                        <div>Kërkuar: {formatTimeOnly(inst.createdAt)}</div>
                        <div className="text-[#007B3D]">
                          Gati: {inst.startedAt ? formatTimeOnly(inst.startedAt) : 'Në pritje...'}
                        </div>
                        <div className="text-slate-700 font-semibold">
                          Skadon: {formatTimeOnly(inst.expiresAt)}
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <button
                          onClick={() => handleKill(inst.id, false)}
                          disabled={killing === inst.id}
                          className={clsx(
                            'text-xs font-semibold px-3 py-1.5 rounded-lg border transition-colors',
                            killing === inst.id
                              ? 'border-slate-200 text-slate-400 cursor-not-allowed'
                              : 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white'
                          )}
                        >
                          {killing === inst.id ? '...' : 'Ndalo Laboratorin'}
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

      {/* Attempt History Table (All Students) */}
      <section className="space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Historiku i Tentativave të Studentëve
            </h2>
            <p className="text-xs text-slate-500">
              Numri i tentativave, koha e kërkesës, koha kur sfida u bë gati, koha e ndalimit dhe zgjatjet.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
            {historyData && (
              <>
                <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-800 border border-slate-200">
                  Gjithsej: {historyData.totalAttempts}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Aktive: {historyData.activeCount}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-sky-50 text-[#005073] border border-sky-200">
                  Ndaluara: {historyData.stoppedCount}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                  Skaduara: {historyData.expiredCount}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                  Dështuara: {historyData.failedCount}
                </span>
              </>
            )}
            <button
              type="button"
              onClick={() => setHistoryModalOpen(true)}
              className="text-xs font-bold text-[#005073] bg-sky-50 hover:bg-[#005073] hover:text-white border border-sky-200 px-3 py-1 rounded-lg transition-colors"
            >
              Menaxho →
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
          <input
            type="text"
            placeholder="Filtro historikun sipas studentit, sfidës, nyjes ose VMID..."
            value={historySearch}
            onChange={(e) => setHistorySearch(e.target.value)}
            className="bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs text-slate-800 placeholder-slate-400 w-full sm:max-w-sm focus:border-[#007B3D]"
          />

          <div className="flex items-center bg-white border border-slate-200 rounded-xl overflow-hidden flex-wrap">
            {(['ALL', 'RUNNING', 'STOPPED', 'EXPIRED', 'FAILED'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setHistoryStatusFilter(st)}
                className={clsx(
                  'text-xs font-semibold px-3 py-1.5 transition-colors',
                  historyStatusFilter === st
                    ? 'bg-[#0B253A] text-white'
                    : 'text-slate-600 hover:bg-slate-50'
                )}
              >
                {st === 'ALL' ? 'Të Gjitha' : st}
              </button>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-academy-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  {[
                    'Studenti',
                    'Sfida & Tentativa',
                    'Nyja / VMID',
                    'Kërkuar (Përdoruesi)',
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
                {filteredHistory.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="text-slate-500 text-sm text-center px-5 py-10">
                      Nuk ka ende regjistrime në historik me këtë filtër.
                    </td>
                  </tr>
                ) : (
                  filteredHistory.map((item) => {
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
                          <InstanceStatusBadge status={item.status} />
                          <span className="block text-[10px] text-slate-500 mt-0.5">
                            {formatStopReason(item.stopReason, item.status)}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => handleKill(item.id, !isActive)}
                            disabled={killing === item.id}
                            className="text-[11px] font-semibold px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white transition-colors disabled:opacity-50"
                          >
                            {killing === item.id ? '...' : isActive ? 'Ndalo' : 'Fshij'}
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
      </section>

      {/* Manual Verification Queue & Direct Award (Method 3) */}
      <section className="space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-lg font-bold text-slate-900">
                Vlerësimi Manual &amp; Kërkesat e Studentëve
              </h2>
              {reviewCounts.pending > 0 && (
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                  {reviewCounts.pending} në pritje
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              Aprovo provat e dërguara nga studentët (ose formularët te link-et) ose jep pikë direkt.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { key: 'ALL', label: `Të Gjitha (${reviewRequests.length})` },
                { key: 'PENDING', label: `Në Pritje (${reviewCounts.pending})` },
                { key: 'APPROVED', label: `Aprovuar (${reviewCounts.approved})` },
                { key: 'REJECTED', label: `Refuzuar (${reviewCounts.rejected})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setReviewStatusFilter(tab.key)}
                className={clsx(
                  'text-xs font-semibold px-3 py-1.5 rounded-lg border transition-colors',
                  reviewStatusFilter === tab.key
                    ? 'bg-[#0B253A] text-white border-[#0B253A]'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                )}
              >
                {tab.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => {
                setVerificationInitialTab('REVIEWS');
                setVerificationModalOpen(true);
              }}
              className="text-xs font-bold text-[#005073] bg-sky-50 hover:bg-[#005073] hover:text-white border border-sky-200 px-3 py-1.5 rounded-lg transition-colors"
            >
              Menaxho Pikët &amp; Aprovimet →
            </button>
            <button
              type="button"
              onClick={openAwardModal}
              className="text-xs font-bold bg-[#007B3D] hover:bg-[#006632] text-white px-3.5 py-1.5 rounded-lg shadow-sm transition-colors"
            >
              + Jep Pikë Manualisht
            </button>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-academy-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  {[
                    'Studenti',
                    'Sfida & Pikët',
                    'Prova / Linku / Shënimet',
                    'Dërguar më',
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
                {filteredReviews.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-slate-500 text-center px-5 py-8">
                      Nuk ka kërkesa për vlerësim manual në këtë filtër.
                    </td>
                  </tr>
                ) : (
                  filteredReviews.map((req) => {
                    const safeHref =
                      req.submissionUrl &&
                      (req.submissionUrl.startsWith('http://') ||
                        req.submissionUrl.startsWith('https://'))
                        ? req.submissionUrl
                        : null;
                    return (
                      <tr key={req.id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-900">
                            {req.user?.displayName || req.user?.username || '—'}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500">
                            @{req.user?.username}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-800">
                            {req.challenge?.name || req.challengeId.slice(0, 8)}
                          </div>
                          <span className="text-[11px] font-bold text-[#007B3D]">
                            {req.challenge?.points ?? 500} pikë
                          </span>
                        </td>
                        <td className="px-4 py-3 max-w-md">
                          <p className="text-slate-700 whitespace-pre-wrap break-words">
                            {req.notes}
                          </p>
                          {safeHref && (
                            <a
                              href={safeHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 mt-1 text-[11px] font-semibold text-[#005073] hover:underline"
                            >
                              Hap Provën / Formularin ↗
                            </a>
                          )}
                          {req.reviewerNotes && (
                            <p className="text-[11px] text-slate-500 mt-1">
                              <strong>Admin:</strong> {req.reviewerNotes}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                          {formatDateTimeShort(req.createdAt)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={clsx(
                              'inline-block text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full border',
                              req.status === 'PENDING'
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : req.status === 'APPROVED'
                                ? 'bg-emerald-50 text-[#007B3D] border-emerald-200'
                                : 'bg-rose-50 text-rose-700 border-rose-200'
                            )}
                          >
                            {req.status}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1.5">
                            {req.status !== 'APPROVED' && (
                              <button
                                type="button"
                                onClick={() => openReviewActionModal(req, 'APPROVE')}
                                className="text-[11px] font-bold px-2.5 py-1 rounded-lg border border-emerald-200 bg-emerald-50 text-[#007B3D] hover:bg-[#007B3D] hover:text-white transition-colors whitespace-nowrap"
                              >
                                ✓ Aprovo
                              </button>
                            )}
                            {req.status === 'PENDING' && (
                              <button
                                type="button"
                                onClick={() => openReviewActionModal(req, 'REJECT')}
                                className="text-[11px] font-bold px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white transition-colors whitespace-nowrap"
                              >
                                ✕ Refuzo
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Submissions & Points Log */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Regjistri i Zgjidhjeve &amp; Pikëve të Fitura
            </h2>
            <p className="text-xs text-slate-500">
              Çdo zgjidhje e konfirmuar (Flag CTF, Kontroll Automatik apo Vlerësim Manual).
            </p>
          </div>
          <span className="text-xs font-bold px-3 py-1 rounded-full bg-emerald-50 text-[#007B3D] border border-emerald-200">
            Gjithsej Zgjidhje: {submissions.length}
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-academy-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  {[
                    'Studenti',
                    'Sfida',
                    'Mënyra e Verifikimit',
                    'Flag / Prova',
                    'Pikët',
                    'Zgjidhur më',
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
                {submissions.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-slate-500 text-center px-5 py-8">
                      Ende nuk ka asnjë sfidë të zgjidhur.
                    </td>
                  </tr>
                ) : (
                  submissions.slice(0, 50).map((sub) => (
                    <tr key={sub.id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-900">
                          {sub.user?.displayName || sub.user?.username || sub.userId.slice(0, 8)}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500">
                          @{sub.user?.username}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-800">
                        {sub.challenge?.name || sub.challengeId.slice(0, 8)}
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-block text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-sky-50 text-[#005073] border border-sky-200">
                          {formatVerificationMethod(sub.verificationMethod)}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-600 max-w-xs truncate" title={sub.notes || sub.flag}>
                        {sub.flag}
                      </td>
                      <td className="px-4 py-3 font-bold text-[#007B3D] tabular-nums">
                        +{sub.points} pts
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                        {formatDateTimeShort(sub.solvedAt)}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => handleRevokeSubmission(sub.id)}
                          disabled={revokingSubmissionId === sub.id}
                          className="text-[11px] font-semibold px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white transition-colors disabled:opacity-50"
                        >
                          {revokingSubmissionId === sub.id ? '...' : 'Hiq'}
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
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="text-lg font-bold text-slate-900">Renditja e Studentëve (Leaderboard)</h2>
          <button
            type="button"
            onClick={() => setLeaderboardModalOpen(true)}
            className="text-xs font-bold text-amber-800 bg-amber-50 hover:bg-amber-600 hover:text-white border border-amber-200 px-3 py-1.5 rounded-lg transition-colors"
          >
            ⚖ Menaxho Pikët &amp; Renditjen →
          </button>
        </div>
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

      <ActiveInstancesModal
        isOpen={instancesModalOpen}
        instances={safeInstances}
        onClose={() => setInstancesModalOpen(false)}
        onRefresh={() => void fetchAll(true)}
        onStopInstance={(id) => handleKill(id, false)}
      />

      <AttemptHistoryModal
        isOpen={historyModalOpen}
        historyData={historyData}
        onClose={() => setHistoryModalOpen(false)}
        onRefresh={() => void fetchAll(true)}
        onStopOrPurge={(id, purge) => handleKill(id, purge)}
      />

      <VerificationScoringModal
        isOpen={verificationModalOpen}
        initialTab={verificationInitialTab}
        requests={reviewRequests}
        counts={reviewCounts}
        submissions={submissions}
        challengeBlocks={challengeBlocks}
        blockedCount={blockedCount}
        onClose={() => setVerificationModalOpen(false)}
        onRefresh={() => void fetchAll(true)}
      />

      <LeaderboardManagementModal
        isOpen={leaderboardModalOpen}
        entries={scoreboard}
        onClose={() => setLeaderboardModalOpen(false)}
        onRefresh={() => void fetchAll(true)}
      />

      {/* Approve / Reject Verification Request Modal */}
      {reviewModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitReviewDecision}
            className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 text-xs"
          >
            <h3 className="text-base font-bold text-slate-900">
              {reviewModal.action === 'APPROVE'
                ? '✓ Aprovo Vlerësimin & Jep Pikët'
                : '✕ Refuzo Kërkesën për Rishikim'}
            </h3>
            <p className="text-slate-600">
              Studenti: <strong>{reviewModal.item.user?.displayName}</strong> · Sfida:{' '}
              <strong>{reviewModal.item.challenge?.name}</strong>
            </p>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-slate-700 whitespace-pre-wrap">
              {reviewModal.item.notes}
            </div>

            {reviewModal.action === 'APPROVE' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="font-semibold text-slate-700">
                    Pikët që do t&apos;i jepen
                  </label>
                  {reviewModal.item.suggestedGameTheoryPoints !== undefined && (
                    <button
                      type="button"
                      onClick={() =>
                        setReviewPointsInput(
                          reviewModal.item.suggestedGameTheoryPoints ?? reviewPointsInput
                        )
                      }
                      className="text-[10px] font-bold text-[#005073] bg-sky-50 border border-sky-200 px-2 py-0.5 rounded-lg hover:bg-sky-100"
                    >
                      Teoria e Lojërave: {reviewModal.item.suggestedGameTheoryPoints} pts
                    </button>
                  )}
                </div>
                <input
                  type="number"
                  min={0}
                  max={50000}
                  value={reviewPointsInput}
                  onChange={(e) => setReviewPointsInput(parseInt(e.target.value, 10) || 0)}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 font-bold text-[#007B3D]"
                />
                {reviewModal.item.scoreBreakdown?.summary && (
                  <p className="text-[10px] text-slate-500">
                    {reviewModal.item.scoreBreakdown.summary}
                  </p>
                )}
              </div>
            )}

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                {reviewModal.action === 'APPROVE'
                  ? 'Shënim i Adminit (opsionale)'
                  : 'Arsyeja e Refuzimit (për studentin)'}
              </label>
              <textarea
                rows={2}
                placeholder={
                  reviewModal.action === 'APPROVE'
                    ? 'Shkëlqyeshëm, zgjidhja u verifikua.'
                    : 'Shkruani çfarë mungon që studenti ta ridërgojë...'
                }
                value={reviewNoteInput}
                onChange={(e) => setReviewNoteInput(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setReviewModal(null)}
                className="px-4 py-2 border border-slate-300 rounded-xl text-slate-700 font-semibold hover:bg-slate-50"
              >
                Anulo
              </button>
              <button
                type="submit"
                disabled={reviewSubmitting}
                className={clsx(
                  'px-4 py-2 rounded-xl text-white font-bold disabled:opacity-50',
                  reviewModal.action === 'APPROVE'
                    ? 'bg-[#007B3D] hover:bg-[#006632]'
                    : 'bg-rose-600 hover:bg-rose-700'
                )}
              >
                {reviewSubmitting
                  ? 'Duke ruajtur...'
                  : reviewModal.action === 'APPROVE'
                  ? `Aprovo (+${reviewPointsInput} pts)`
                  : 'Konfirmo Refuzimin'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Direct Manual Score Award Modal */}
      {awardModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitDirectAward}
            className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 text-xs"
          >
            <h3 className="text-base font-bold text-slate-900">
              + Jep Pikë Manualisht (Vlerësim Direkt)
            </h3>
            <p className="text-slate-600">
              Përdoreni kur studenti e ka plotësuar formularin ose e ka prezantuar detyrën direkt.
            </p>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Studenti *</label>
              <select
                required
                value={awardUserId}
                onChange={(e) => setAwardUserId(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2"
              >
                {awardUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.displayName} (@{u.username})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Sfida *</label>
              <select
                required
                value={awardChallengeId}
                onChange={(e) => {
                  const id = e.target.value;
                  setAwardChallengeId(id);
                  const found = awardChallenges.find((c) => c.id === id);
                  if (found) setAwardPoints(found.points ?? 500);
                }}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2"
              >
                {awardChallenges.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.points} pikë)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Pikët *</label>
              <input
                type="number"
                min={0}
                max={10000}
                required
                value={awardPoints}
                onChange={(e) => setAwardPoints(parseInt(e.target.value, 10) || 0)}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 font-bold text-[#007B3D]"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Shënim / Arsyeja</label>
              <input
                type="text"
                placeholder="p.sh. Formulari u plotësua saktë te Google Forms"
                value={awardNotes}
                onChange={(e) => setAwardNotes(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAwardModalOpen(false)}
                className="px-4 py-2 border border-slate-300 rounded-xl text-slate-700 font-semibold hover:bg-slate-50"
              >
                Anulo
              </button>
              <button
                type="submit"
                disabled={awardSubmitting || !awardUserId || !awardChallengeId}
                className="px-4 py-2 bg-[#007B3D] hover:bg-[#006632] text-white font-bold rounded-xl disabled:opacity-50"
              >
                {awardSubmitting ? 'Duke regjistruar...' : `Regjistro (+${awardPoints} pts)`}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
