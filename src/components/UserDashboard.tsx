'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  Challenge,
  Instance,
  InstanceHistoryItem,
  PlacementRecommendation,
  ScoreboardEntry,
} from '@/types';
import {
  getChallenges,
  getMyInstanceStatus,
  getMyInstanceHistory,
  getPlacementRecommendation,
  getMe,
  getUserScoreboard,
  startInstance,
  stopInstance,
  extendInstance,
} from '@/lib/backendApi';
import {
  getAllowedLevelsForUser,
  getDifficultyBadgeStyles,
  getDifficultyRank,
  normalizeDifficultyOption,
} from '@/lib/difficulty';
import { getSafeChallengeLinks } from '@/lib/challengeLinks';
import {
  formatDateTimeShort,
  formatDurationSeconds,
  formatStopReason,
  formatTimeOnly,
  formatVerificationTypeLabel,
} from '@/lib/formatHistory';
import { useAuth } from '@/context/AuthContext';
import InstanceCard from './InstanceCard';
import ChallengeVerificationBox from './ChallengeVerificationBox';
import Scoreboard from './Scoreboard';
import clsx from 'clsx';

const FAST_POLL_INTERVAL_MS = 4_000;
const NORMAL_POLL_INTERVAL_MS = 10_000;

const PROVISION_STEPS = [
  { step: 1, label: 'Klonimi i Shabllonit' },
  { step: 2, label: 'Hardware & DHCP' },
  { step: 3, label: 'Nisja (Start)' },
  { step: 4, label: 'Proxmox HA' },
  { step: 5, label: 'Zbulimi i IP-së' },
  { step: 6, label: 'Online për pak' },
];

function extractStepNumber(stageText?: string | null): number {
  if (!stageText) return 1;
  const m = stageText.match(/(\d+)\s*\/\s*(?:5|6)/);
  return m ? Math.min(6, Math.max(1, parseInt(m[1], 10))) : 1;
}

function DifficultyBadge({ difficulty }: { difficulty: string }) {
  return (
    <span
      className={clsx(
        'text-[11px] font-bold border rounded-full px-2.5 py-0.5 uppercase tracking-wide',
        getDifficultyBadgeStyles(difficulty)
      )}
    >
      {difficulty}
    </span>
  );
}

function getCategoryAccent(category: string): string {
  const lower = category.toLowerCase();
  if (lower.includes('network')) return 'from-[#005073] to-[#049FD9]';
  if (lower.includes('privilege')) return 'from-[#0B253A] to-[#007B3D]';
  if (lower.includes('reverse') || lower.includes('crypto')) return 'from-[#1E293B] to-[#4F46E5]';
  return 'from-[#007B3D] to-[#1D9A58]';
}

export default function UserDashboard() {
  const { user, isAdmin } = useAuth();
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [instance, setInstance] = useState<Instance | null>(null);
  const [history, setHistory] = useState<InstanceHistoryItem[]>([]);
  const [totalAttempts, setTotalAttempts] = useState(0);
  const [attemptsByChallenge, setAttemptsByChallenge] = useState<Record<string, number>>({});
  const [placement, setPlacement] = useState<PlacementRecommendation | null>(null);
  const [userLevel, setUserLevel] = useState<string>('Easy');
  const [myTotalPoints, setMyTotalPoints] = useState(0);
  const [myAdjustmentPoints, setMyAdjustmentPoints] = useState(0);
  const [mySolvedCount, setMySolvedCount] = useState(0);
  const [myRank, setMyRank] = useState<number | null>(null);
  const [myTotalRanked, setMyTotalRanked] = useState(0);
  const [scoreboard, setScoreboard] = useState<ScoreboardEntry[]>([]);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [verifyModalChallengeId, setVerifyModalChallengeId] = useState<string | null>(null);
  const [loadingData, setLoadingData] = useState(true);
  const [starting, setStarting] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [extending, setExtending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedChallenge, setSelectedChallenge] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const pollRef = useRef<NodeJS.Timeout | null>(null);

  const fetchData = useCallback(async (silent = false) => {
    if (!silent) setLoadingData(true);
    if (!silent) setError(null);
    try {
      const [cList, instStatus, rec, meProfile, histRes, sbList] = await Promise.all([
        getChallenges(),
        getMyInstanceStatus(),
        getPlacementRecommendation(),
        getMe().catch(() => null),
        getMyInstanceHistory(),
        getUserScoreboard(),
      ]);
      setChallenges(cList);
      setInstance(instStatus.instance);
      setPlacement(rec);
      setHistory(histRes.history ?? []);
      setTotalAttempts(histRes.totalAttempts ?? 0);
      setAttemptsByChallenge(histRes.attemptsByChallenge ?? {});
      setScoreboard(sbList);
      const solvedFallback = cList.filter((c) => c.isSolved);
      setMyTotalPoints(
        meProfile?.totalPoints ??
          solvedFallback.reduce((sum, c) => sum + (c.earnedPoints ?? c.points ?? 0), 0)
      );
      setMyAdjustmentPoints(meProfile?.adjustmentPoints ?? 0);
      setMySolvedCount(meProfile?.solvedCount ?? solvedFallback.length);
      const sbMine = sbList.find(
        (e) => (user?.id && e.userId === user.id) || (user?.username && e.username === user.username)
      );
      setMyRank(meProfile?.rank !== undefined ? meProfile.rank : sbMine?.rank ?? null);
      setMyTotalRanked(meProfile?.totalRanked ?? sbList.length);
      if (meProfile?.level) {
        setUserLevel(normalizeDifficultyOption(meProfile.level));
      }
      if (instStatus.lastError && !instStatus.instance) {
        setError(instStatus.lastError);
      }
    } catch {
      if (!silent) setError('Nuk u arrit lidhja me backend-in.');
    } finally {
      if (!silent) setLoadingData(false);
    }
  }, [user?.id, user?.username]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    const intervalMs =
      instance?.status === 'PROVISIONING' ? FAST_POLL_INTERVAL_MS : NORMAL_POLL_INTERVAL_MS;
    pollRef.current = setInterval(() => fetchData(true), intervalMs);
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [fetchData, instance?.status]);

  const handleStart = async (challengeId: string) => {
    setStarting(true);
    setError(null);
    setSelectedChallenge(challengeId);
    try {
      const inst = await startInstance(challengeId);
      setInstance(inst);
      fetchData(true).catch(() => null);
    } catch (err: any) {
      const msg =
        err?.response?.data?.details ||
        err?.response?.data?.error ||
        err?.message ||
        'Dështoi nisja e laboratorit. Ju lutem provoni përsëri.';
      setError(msg);
    } finally {
      setStarting(false);
      setSelectedChallenge(null);
    }
  };

  const handleStop = async () => {
    setStopping(true);
    setError(null);
    try {
      await stopInstance();
      await fetchData(true);
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi ndalimi i laboratorit.');
    } finally {
      setStopping(false);
    }
  };

  const handleExtend = async () => {
    setExtending(true);
    setError(null);
    try {
      const updated = await extendInstance();
      setInstance(updated);
      fetchData(true).catch(() => null);
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi zgjatja e kohës së sesionit.');
    } finally {
      setExtending(false);
    }
  };

  const allowedLevels = useMemo(() => getAllowedLevelsForUser(userLevel), [userLevel]);

  const safeChallenges = useMemo(() => {
    if (!Array.isArray(challenges)) return [];
    const maxRank = getDifficultyRank(userLevel);
    return challenges
      .filter((c) => {
        if (c.isEnabled === false) return false;
        if (!isAdmin && getDifficultyRank(c.difficulty) > maxRank) return false;
        return true;
      })
      .sort((a, b) => getDifficultyRank(a.difficulty) - getDifficultyRank(b.difficulty));
  }, [challenges, userLevel, isAdmin]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const c of safeChallenges) {
      if (c.category) set.add(c.category);
    }
    return ['ALL', ...Array.from(set)];
  }, [safeChallenges]);

  const filteredChallenges = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return safeChallenges.filter((ch) => {
      const catMatch = categoryFilter === 'ALL' || ch.category === categoryFilter;
      const textMatch =
        !q ||
        ch.name.toLowerCase().includes(q) ||
        ch.description.toLowerCase().includes(q) ||
        ch.category.toLowerCase().includes(q) ||
        getSafeChallengeLinks(ch.links).some((l) => l.label.toLowerCase().includes(q)) ||
        ch.difficulty.toLowerCase().includes(q);
      return catMatch && textMatch;
    });
  }, [safeChallenges, categoryFilter, searchQuery]);

  if (loadingData) {
    return (
      <div className="flex flex-col items-center justify-center h-72 gap-4">
        <div className="w-10 h-10 border-[3px] border-[#007B3D] border-t-transparent rounded-full animate-spin" />
        <span className="text-sm font-medium text-slate-600">
          Po ngarkohen laboratorët dhe nyjet Proxmox...
        </span>
      </div>
    );
  }

  const hasActiveInstance =
    instance &&
    (instance.status === 'RUNNING' ||
      instance.status === 'PROVISIONING' ||
      instance.status === 'STOPPING');

  const activeStep = extractStepNumber(instance?.connectionUrl);

  return (
    <div className="space-y-8">
      {/* NetAcad Student Learning Hero Banner */}
      <section className="netacad-hero-pattern rounded-2xl p-6 sm:p-8 text-white shadow-academy-lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[#38BDF8]">
              <span className="w-2 h-2 rounded-full bg-[#00B55E]" />
              Qendra e Laboratorëve Virtualë
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Mirë se vini, {user?.displayName || user?.username || 'Student'}!
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Zgjidh një sfidë nga katalogu më poshtë për të hapur mjedisin tënd të dedikuar të
              laboratorit me akses të autorizuar.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col gap-3 shrink-0">

            <div className="bg-white/10 backdrop-blur border border-white/15 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-4 text-xs">
              <div>
                <span className="text-slate-300 block">Pikët e Mia</span>
                <span className="text-lg font-extrabold text-[#00B55E] tabular-nums">
                  {myTotalPoints.toLocaleString()} pts
                </span>
                <span className="text-[10px] text-slate-300 block">
                  {mySolvedCount} sfida të zgjidhura
                  {myRank !== null ? ` · Pozicioni: #${myRank}` : ''}
                  {myAdjustmentPoints !== 0
                    ? ` · ${myAdjustmentPoints > 0 ? `+${myAdjustmentPoints}` : myAdjustmentPoints} rregullim`
                    : ''}
                </span>
              </div>
              <div className="h-8 w-px bg-white/15" />
              <div>
                <span className="text-slate-300 block">Kategoria Jote</span>
                <span className="text-sm font-extrabold text-[#38BDF8]">{userLevel}</span>
                <span className="text-[10px] text-slate-300 block mt-0.5">
                  {isAdmin
                    ? 'Akses i plotë'
                    : allowedLevels.length === 1
                    ? 'Vetëm Easy'
                    : `Hapen: ${allowedLevels[0]}–${allowedLevels[allowedLevels.length - 1]}`}
                </span>
              </div>
              <div className="h-8 w-px bg-white/15" />
              <div>
                <span className="text-slate-300 block">Sfida Aktive</span>
                <span className="text-lg font-bold text-white">{safeChallenges.length}</span>
              </div>
              <div className="h-8 w-px bg-white/15" />
              <div>
                <span className="text-slate-300 block">Statusi</span>
                <span className="text-sm font-bold text-[#00B55E]">
                  {hasActiveInstance ? instance?.status : 'Gati për Nisje'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowLeaderboard((prev) => !prev)}
                className="text-[11px] font-bold px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white border border-white/20 transition-colors flex items-center gap-1.5"
              >
                {showLeaderboard ? (
                  <span>✕ Mbyll Renditjen</span>
                ) : (
                  <>
                    <span>🏆 Renditja</span>
                    <span className="px-1.5 py-0.5 rounded bg-[#007B3D] text-white font-mono text-[10px]">
                      {myRank !== null ? `#${myRank}${myTotalRanked > 0 ? `/${myTotalRanked}` : ''}` : 'Pa renditje'}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Collapsible Student Leaderboard */}
      {showLeaderboard && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-slate-900">
              🏆 Renditja e Studentëve (Leaderboard)
            </h2>
            <button
              type="button"
              onClick={() => setShowLeaderboard(false)}
              className="text-xs font-semibold text-slate-500 hover:text-slate-900 px-3 py-1 rounded-lg border border-slate-200 bg-white"
            >
              Mbyll
            </button>
          </div>
          <Scoreboard entries={scoreboard} currentUserId={user?.id} />
        </section>
      )}

      {/* Error alert */}
      {error && (
        <div className="border border-rose-200 bg-rose-50 rounded-xl p-4 text-rose-800 text-sm flex items-start gap-3 shadow-sm">
          <svg className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <div>
            <p className="font-semibold">Njoftim i Sistemit</p>
            <p className="text-xs mt-0.5">{error}</p>
          </div>
        </div>
      )}

      {/* Active instance section */}
      {hasActiveInstance && instance ? (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#007B3D]" />
              Laboratori im Aktiv
            </h2>
          </div>

          {instance.status === 'PROVISIONING' ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-academy-md space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-5">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-sky-50 border border-sky-200 flex items-center justify-center shrink-0">
                    <div className="w-6 h-6 border-[3px] border-[#049FD9] border-t-transparent rounded-full animate-spin" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-lg">
                      Duke përgatitur mjedisin e laboratorit...
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {instance.challenge?.name ?? 'Virtual Lab Environment'} · Kërkuar më{' '}
                      <span className="font-mono font-semibold text-slate-700">
                        {formatTimeOnly(instance.createdAt)}
                      </span>{' '}
                      · Tentativa #{instance.attemptNumber ?? 1}
                    </p>
                  </div>
                </div>

                <span className="font-mono text-xs font-bold text-[#005073] bg-sky-50 border border-sky-200 px-3 py-1.5 rounded-lg self-start sm:self-center">
                  Sesioni #{instance.attemptNumber ?? 1}
                </span>
              </div>

              {/* NetAcad Visual 6-Step Progress Stepper */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                {PROVISION_STEPS.map((s) => {
                  const isDone = activeStep > s.step;
                  const isCurrent = activeStep === s.step;
                  return (
                    <div
                      key={s.step}
                      className={clsx(
                        'rounded-xl border p-3 transition-all',
                        isDone
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : isCurrent
                          ? 'bg-sky-50 border-[#049FD9] text-[#0B253A] ring-2 ring-[#049FD9]/15'
                          : 'bg-slate-50 border-slate-200 text-slate-400'
                      )}
                    >
                      <div className="flex items-center justify-between text-[11px] font-bold mb-1">
                        <span>Hapi {s.step}</span>
                        <span>{isDone ? '✓' : isCurrent ? '•••' : '○'}</span>
                      </div>
                      <div className="text-xs font-semibold leading-snug">{s.label}</div>
                    </div>
                  );
                })}
              </div>

              {instance.connectionUrl && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 font-mono text-xs text-slate-700">
                  {instance.connectionUrl}
                </div>
              )}

              {getSafeChallengeLinks(instance.challenge?.links).length > 0 && (
                <div className="bg-sky-50/70 border border-sky-200 rounded-xl p-3.5 space-y-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#005073] block">
                    Formularë &amp; Informacione Shtesë
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {getSafeChallengeLinks(instance.challenge?.links).map((lnk, idx) => (
                      <a
                        key={`prov-link-${idx}`}
                        href={lnk.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border border-sky-200 bg-white text-[#005073] hover:bg-[#005073] hover:text-white transition-colors shadow-sm"
                      >
                        <span>{lnk.label}</span>
                        <span>↗</span>
                      </a>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
                <p className="text-xs text-slate-500 max-w-2xl leading-relaxed">
                  Klonimi në servera me performancë të ulët mund të zgjasë 15–30 minuta. Nuk ka
                  timeout: sapo të përfundojë klonimi, makina startohet, futet në High Availability
                  (HA), zbulon IP-në dhe verifikohet që shërbimi të jetë publik dhe gati para se
                  t&apos;ju hapet qasja.
                </p>

                <button
                  onClick={handleStop}
                  disabled={stopping}
                  className="px-4 py-2.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white font-semibold text-xs whitespace-nowrap transition-colors"
                >
                  {stopping ? 'Duke anuluar...' : 'Anulo / Ndalo'}
                </button>
              </div>
            </div>
          ) : (
            <InstanceCard
              instance={instance}
              onStop={handleStop}
              onExtend={handleExtend}
              onVerified={() => fetchData(true)}
              stopping={stopping}
              extending={extending}
            />
          )}
        </section>
      ) : (
        /* NetAcad Course/Lab Catalog View */
        <section className="space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-slate-900 tracking-tight">
                Katalogu i Sfidave &amp; Laboratorëve
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Kliko mbi një laborator për të klonuar dhe nisur instancën tënde të dedikuar.
              </p>
            </div>

            <div className="relative w-full md:w-72">
              <input
                type="text"
                placeholder="Kërko sfidë ose kategori..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-xl pl-9 pr-3.5 py-2 text-sm text-slate-800 placeholder-slate-400 focus:border-[#007B3D] focus:ring-2 focus:ring-[#007B3D]/15"
              />
              <svg
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M11 19a8 8 0 100-16 8 8 0 000 16z" />
              </svg>
            </div>
          </div>

          {/* Category filter pills */}
          {categories.length > 2 && (
            <div className="flex items-center gap-2 flex-wrap">
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setCategoryFilter(cat)}
                  className={clsx(
                    'text-xs font-semibold px-3.5 py-1.5 rounded-full border transition-all',
                    categoryFilter === cat
                      ? 'bg-[#0B253A] text-white border-[#0B253A] shadow-sm'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:text-slate-900'
                  )}
                >
                  {cat === 'ALL' ? 'Të Gjitha Kategoritë' : cat}
                </button>
              ))}
            </div>
          )}

          {filteredChallenges.length === 0 ? (
            <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-12 text-center">
              <p className="text-sm font-medium text-slate-500">
                Nuk u gjet asnjë sfidë aktive për kategorinë tuaj ({userLevel}) me këtë filtër.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
              {filteredChallenges.map((ch) => (
                <div
                  key={ch.id}
                  className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-academy-sm hover:shadow-academy-md hover:-translate-y-0.5 transition-all duration-200 flex flex-col"
                >
                  {/* NetAcad-style Top Visual Card Strip */}
                  <div className={clsx('h-2 w-full bg-gradient-to-r', getCategoryAccent(ch.category))} />

                  <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                    <div className="space-y-3">
                      {/* Category & Difficulty */}
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-xs font-bold text-[#005073] uppercase tracking-wider">
                          {ch.category}
                        </span>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {ch.isBlocked ? (
                            <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-300">
                              🚫 E Bllokuar (0 pikë)
                            </span>
                          ) : ch.isSolved ? (
                            <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-[#007B3D] border border-emerald-300">
                              ✓ E Zgjidhur (+{ch.earnedPoints ?? ch.points})
                            </span>
                          ) : ch.reviewRequest?.status === 'PENDING' ? (
                            <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                              ⏳ Në Pritje
                            </span>
                          ) : ch.reviewRequest?.status === 'REJECTED' ? (
                            <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-300">
                              ✕ Kërkon Rishikim
                            </span>
                          ) : null}
                          <DifficultyBadge difficulty={ch.difficulty} />
                        </div>
                      </div>

                      {/* Title & Description */}
                      <div>
                        <h3 className="font-bold text-slate-900 text-lg leading-snug mb-1.5">
                          {ch.name}
                        </h3>
                        <p className="text-slate-600 text-xs leading-relaxed line-clamp-3">
                          {ch.description}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-4 pt-2 border-t border-slate-100">
                      {/* Specs + Points */}
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-sm font-extrabold text-[#007B3D]">
                            {ch.isBlocked
                              ? 0
                              : ch.effectiveBasePoints !== undefined
                              ? ch.effectiveBasePoints
                              : ch.points}{' '}
                            pikë
                          </span>
                          {!ch.isBlocked && (ch.penaltyPoints ?? 0) > 0 && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                              -{ch.penaltyPoints} penalizim (nga {ch.points})
                            </span>
                          )}
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-50 text-[#005073] border border-sky-200">
                            {formatVerificationTypeLabel(
                              ch.verificationType,
                              ch.autoCheckType,
                              ch.dynamicFlag
                            )}
                          </span>
                          {(attemptsByChallenge[ch.id] ?? 0) > 0 && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                              Tentativa: {attemptsByChallenge[ch.id]}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] font-medium text-slate-600 border border-slate-200 rounded-lg px-2.5 py-1 bg-slate-50">
                          {ch.connectionType || 'HTTP'} · {ch.cpuCores || 1} vCPU / {ch.ramMB || 1024} MB
                        </span>
                      </div>

                      {/* Challenge Reference / Form Links */}
                      {getSafeChallengeLinks(ch.links).length > 0 && (
                        <div className="space-y-1.5">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                            Formularë &amp; Informacione
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {getSafeChallengeLinks(ch.links).map((lnk, idx) => (
                              <a
                                key={`${ch.id}-link-${idx}`}
                                href={lnk.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-lg border border-sky-200 bg-sky-50 text-[#005073] hover:bg-[#005073] hover:text-white transition-colors"
                              >
                                <span className="truncate max-w-[170px]">{lnk.label}</span>
                                <span>↗</span>
                              </a>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Launch + Verification buttons */}
                      {(() => {
                        const isBlocked = Boolean(ch.isBlocked);
                        const isSealed = Boolean(
                          ch.isSealed || ch.isSolved || isBlocked || ch.reviewRequest?.status === 'PENDING'
                        );
                        return (
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => !isSealed && handleStart(ch.id)}
                              disabled={starting || isSealed}
                              className={clsx(
                                'flex-1 font-semibold text-xs py-2.5 px-4 rounded-xl transition-all flex items-center justify-center gap-2',
                                isBlocked
                                  ? 'bg-rose-50 text-rose-700 border border-rose-200 cursor-not-allowed'
                                  : isSealed
                                  ? 'bg-slate-100 text-slate-500 border border-slate-200 cursor-not-allowed'
                                  : starting && selectedChallenge === ch.id
                                  ? 'bg-[#0B253A] text-white cursor-wait'
                                  : starting
                                  ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                  : 'bg-[#007B3D] hover:bg-[#006632] text-white shadow-sm'
                              )}
                            >
                              {isBlocked ? (
                                <span>🚫 E Bllokuar (0 pikë)</span>
                              ) : isSealed ? (
                                <span>
                                  {ch.isSolved
                                    ? '🔒 E Vulosur · E Kryer'
                                    : '🔒 E Vulosur · Në Pritje'}
                                </span>
                              ) : starting && selectedChallenge === ch.id ? (
                                <>
                                  <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                  <span>Po niset në Proxmox...</span>
                                </>
                              ) : (
                                <span>Fillo Laboratorin →</span>
                              )}
                            </button>

                            {(isBlocked ||
                              ch.isSolved ||
                              !ch.verificationType ||
                              ch.verificationType === 'FLAG' ||
                              ch.verificationType === 'MANUAL') && (
                              <button
                                type="button"
                                onClick={() => setVerifyModalChallengeId(ch.id)}
                                className={clsx(
                                  'font-semibold text-xs py-2.5 px-3 rounded-xl border transition-colors whitespace-nowrap',
                                  isBlocked
                                    ? 'border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100'
                                    : ch.isSolved
                                    ? 'border-emerald-300 bg-emerald-50 text-[#007B3D] hover:bg-emerald-100'
                                    : ch.reviewRequest?.status === 'PENDING'
                                    ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                                    : 'border-sky-300 bg-sky-50 text-[#005073] hover:bg-[#005073] hover:text-white'
                                )}
                              >
                                {isBlocked
                                  ? 'Detaje'
                                  : ch.isSolved
                                  ? '✓ Zgjidhja'
                                  : ch.reviewRequest?.status === 'PENDING'
                                  ? '⏳ Shiko Provën'
                                  : ch.verificationType === 'MANUAL'
                                  ? 'Dërgo Provën'
                                  : 'Dorëzo Flag'}
                              </button>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* User Attempt History Section */}
      {history.length > 0 && (
        <section className="space-y-3 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Historiku i Tentativave të Mia
              </h2>
              <p className="text-xs text-slate-500">
                Regjistri i plotë me orën kur kërkuat laboratorin, kur nisi sfida dhe kur u ndalua.
              </p>
            </div>
            <span className="text-xs font-bold px-3 py-1 rounded-full bg-sky-50 text-[#005073] border border-sky-200">
              Gjithsej Tentativa: {totalAttempts}
            </span>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-academy-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                    {[
                      'Sfida & Tentativa',
                      'Lidhja',
                      'Kërkuar (Nisur)',
                      'Sfida Gati',
                      'Ndaluar më',
                      'Kohëzgjatja',
                      'Zgjatje',
                      'Statusi',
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
                  {history.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-900">
                          {item.challenge?.name ?? item.challengeId.slice(0, 8)}
                        </div>
                        <span className="inline-block text-[10px] font-bold text-[#005073] bg-sky-50 border border-sky-200 px-2 py-0.5 rounded-full mt-0.5">
                          Tentativa #{item.attemptNumber}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-700">
                        {item.challenge?.connectionType || 'HTTP'}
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
                          : item.status === 'RUNNING' || item.status === 'PROVISIONING'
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
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* Challenge Submission Modal from Catalog */}
      {verifyModalChallengeId && (() => {
        const modalCh = challenges.find((c) => c.id === verifyModalChallengeId);
        if (!modalCh) return null;
        return (
          <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white border border-slate-200 rounded-2xl max-w-xl w-full p-6 shadow-2xl space-y-4">
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">{modalCh.name}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {modalCh.category} · {modalCh.difficulty} · {modalCh.points} pikë
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setVerifyModalChallengeId(null)}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-900 px-2.5 py-1 rounded-lg border border-slate-200"
                >
                  ✕
                </button>
              </div>

              {getSafeChallengeLinks(modalCh.links).length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {getSafeChallengeLinks(modalCh.links).map((lnk, idx) => (
                    <a
                      key={`modal-lnk-${idx}`}
                      href={lnk.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-lg border border-sky-200 bg-sky-50 text-[#005073] hover:bg-[#005073] hover:text-white transition-colors"
                    >
                      <span>{lnk.label}</span>
                      <span>↗</span>
                    </a>
                  ))}
                </div>
              )}

              <ChallengeVerificationBox
                challenge={modalCh}
                isRunningInstance={
                  Boolean(instance && instance.challengeId === modalCh.id && instance.status === 'RUNNING')
                }
                isSolved={Boolean(modalCh.isSolved)}
                isBlocked={Boolean(modalCh.isBlocked)}
                blockReason={modalCh.blockReason}
                penaltyPoints={modalCh.penaltyPoints}
                effectiveBasePoints={modalCh.effectiveBasePoints}
                solvedAt={modalCh.solvedAt}
                earnedPoints={modalCh.earnedPoints}
                scoreBreakdown={modalCh.scoreBreakdown}
                verificationMethod={modalCh.verificationMethod}
                reviewRequest={modalCh.reviewRequest}
                onVerified={() => fetchData(true)}
              />
            </div>
          </div>
        );
      })()}
    </div>
  );
}
