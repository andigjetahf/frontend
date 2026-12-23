'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  BankUserStateResponse,
  Challenge,
  Instance,
  InstanceHistoryItem,
  NotificationItem,
  ScoreboardEntry,
  SiaStatusResponse,
  TeamStandingsItem,
  UserTeamStateResponse,
} from '@/types';
import {
  deleteTeamProject,
  extendInstance,
  getChallenges,
  getMe,
  getMyInstanceHistory,
  getMyInstanceStatus,
  getMyNotifications,
  getMyTeamState,
  getTeamScoreboard,
  getUserScoreboard,
  markNotificationRead,
  openTeamProjectPdf,
  startInstance,
  stopInstance,
  uploadTeamProjectPdf,
} from '@/lib/backendApi';
import {
  getAllowedLevelsForUser,
  getDifficultyBadgeStyles,
  getDifficultyRank,
  normalizeDifficultyOption,
} from '@/lib/difficulty';
import { getSafeChallengeLinks } from '@/lib/challengeLinks';
import { getMyBankState } from '@/lib/bankApi';
import { getMySiaStatus } from '@/lib/siaApi';
import { getStudentLessons, type LessonItem } from '@/lib/lessonsApi';
import {
  formatDateTimeShort,
  formatDurationSeconds,
  formatStopReason,
  formatTimeOnly,
  formatVerificationTypeLabel,
} from '@/lib/formatHistory';
import {
  TEAM_META,
  formatFileSize,
  getTeamVerdictBadge,
  readFileAsBase64,
} from '@/lib/teamMeta';
import {
  NOTIFICATION_SEVERITY_META,
  formatNotificationTargetLabel,
} from '@/lib/platformMeta';
import { useAuth } from '@/context/AuthContext';
import InstanceCard from './InstanceCard';
import ChallengeVerificationBox from './ChallengeVerificationBox';
import Scoreboard from './Scoreboard';
import BankUserModal from './BankUserModal';
import SiaUserModal from './SiaUserModal';
import LessonsTab from './LessonsTab';
import TeamStandingsPanel from './TeamStandingsPanel';
import StudentUpdatesAndReportModal from './StudentUpdatesAndReportModal';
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
  if (lower.includes('xss')) return 'from-[#D97706] to-[#F59E0B]';
  if (lower.includes('misconfig') || lower.includes('sensitive')) {
    return 'from-[#B91C1C] to-[#EF4444]';
  }
  if (lower.includes('validation') || lower.includes('redirect')) {
    return 'from-[#6D28D9] to-[#8B5CF6]';
  }
  if (lower.includes('network')) return 'from-[#005073] to-[#049FD9]';
  if (lower.includes('privilege')) return 'from-[#0B253A] to-[#007B3D]';
  if (lower.includes('reverse') || lower.includes('crypto')) return 'from-[#1E293B] to-[#4F46E5]';
  if (lower.includes('misc')) return 'from-[#0F766E] to-[#14B8A6]';
  return 'from-[#007B3D] to-[#1D9A58]';
}

export default function UserDashboard() {
  const { user, isAdmin, isTester } = useAuth();
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [instance, setInstance] = useState<Instance | null>(null);
  const [history, setHistory] = useState<InstanceHistoryItem[]>([]);
  const [totalAttempts, setTotalAttempts] = useState(0);
  const [attemptsByChallenge, setAttemptsByChallenge] = useState<Record<string, number>>({});
  const [userLevel, setUserLevel] = useState<string>('Easy');
  const [myTotalPoints, setMyTotalPoints] = useState(0);
  const [myHistoricalPoints, setMyHistoricalPoints] = useState(0);
  const [myConvertedPoints, setMyConvertedPoints] = useState(0);
  const [myAdjustmentPoints, setMyAdjustmentPoints] = useState(0);
  const [myTeamPoints, setMyTeamPoints] = useState(0);
  const [myTeamWinsCount, setMyTeamWinsCount] = useState(0);
  const [mySolvedCount, setMySolvedCount] = useState(0);
  const [bankState, setBankState] = useState<BankUserStateResponse | null>(null);
  const [bankModalOpen, setBankModalOpen] = useState(false);
  const [siaStatus, setSiaStatus] = useState<SiaStatusResponse | null>(null);
  const [siaModalOpen, setSiaModalOpen] = useState(false);
  const [siaInitialSlug, setSiaInitialSlug] = useState<string | null>(null);
  const [teamState, setTeamState] = useState<UserTeamStateResponse | null>(null);
  const [teamStandings, setTeamStandings] = useState<TeamStandingsItem[]>([]);
  const [lessons, setLessons] = useState<LessonItem[]>([]);
  const [lessonsLoading, setLessonsLoading] = useState(true);
  const [lessonsError, setLessonsError] = useState<string | null>(null);
  // Tab-i "Mësimet" (CT 106) është i pari dhe aktiv si parazgjedhje para "Sfidat & Laboratorët".
  const [activeStudentTab, setActiveStudentTab] = useState<'LESSONS' | 'LABS' | 'TEAM'>('LESSONS');
  const appliedChallengeQueryRef = useRef(false);
  const [pdfTitle, setPdfTitle] = useState('');
  const [pdfDesc, setPdfDesc] = useState('');
  const [pdfChallengeId, setPdfChallengeId] = useState('');
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [teamActionError, setTeamActionError] = useState<string | null>(null);
  const [teamActionNotice, setTeamActionNotice] = useState<string | null>(null);
  const [deletingProjectId, setDeletingProjectId] = useState<string | null>(null);
  const [openingPdfId, setOpeningPdfId] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadNotifsCount, setUnreadNotifsCount] = useState(0);
  const [updatesModalOpen, setUpdatesModalOpen] = useState(false);
  const [updatesModalTab, setUpdatesModalTab] = useState<'NOTIFICATIONS' | 'REPORT'>('NOTIFICATIONS');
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
  const [teamScopeFilter, setTeamScopeFilter] = useState<'ALL' | 'MY_TEAM' | 'PUBLIC'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedDescIds, setExpandedDescIds] = useState<Record<string, boolean>>({});
  const [showAllHistory, setShowAllHistory] = useState(false);
  const pollRef = useRef<NodeJS.Timeout | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  const handleSiaStatusLoaded = useCallback((st: SiaStatusResponse) => {
    setSiaStatus(st);
  }, []);

  const openSiaModal = useCallback((challengeSlug?: string | null) => {
    setSiaInitialSlug(challengeSlug ?? null);
    setSiaModalOpen(true);
  }, []);

  const fetchLessons = useCallback(async (silent = false) => {
    if (!silent) setLessonsLoading(true);
    try {
      const res = await getStudentLessons();
      setLessons(Array.isArray(res?.lessons) ? res.lessons : []);
      setLessonsError(null);
    } catch (err: any) {
      if (!silent) {
        setLessonsError(
          err?.response?.data?.error ||
            'Shërbimi i Mësimeve (CT 106) nuk është i arritshëm për momentin.'
        );
      }
    } finally {
      if (!silent) setLessonsLoading(false);
    }
  }, []);

  const fetchData = useCallback(async (silent = false) => {
    if (!silent) setLoadingData(true);
    if (!silent) setError(null);
    try {
      const [cList, instStatus, meProfile, histRes, sbList, bankRes, siaRes, teamRes, teamSb, notifRes] =
        await Promise.all([
          getChallenges(),
          getMyInstanceStatus(),
          getMe().catch(() => null),
          getMyInstanceHistory(),
          getUserScoreboard(),
          getMyBankState().catch(() => null),
          getMySiaStatus().catch(() => null),
          getMyTeamState().catch(() => null),
          getTeamScoreboard().catch(() => []),
          getMyNotifications().catch(() => ({ notifications: [], unreadCount: 0 })),
        ]);
      setChallenges(cList);
      setInstance(instStatus.instance);
      setBankState(bankRes);
      setSiaStatus(siaRes);
      setTeamState(teamRes);
      setTeamStandings(Array.isArray(teamSb) ? teamSb : []);
      setNotifications(notifRes.notifications);
      setUnreadNotifsCount(notifRes.unreadCount);
      setHistory(histRes.history ?? []);
      setTotalAttempts(histRes.totalAttempts ?? 0);
      setAttemptsByChallenge(histRes.attemptsByChallenge ?? {});
      setScoreboard(sbList);
      const solvedFallback = cList.filter((c) => c.isSolved);
      const fallbackPts = solvedFallback.reduce(
        (sum, c) => sum + (c.earnedPoints ?? c.points ?? 0),
        0
      );
      setMyTotalPoints(meProfile?.totalPoints ?? fallbackPts);
      setMyHistoricalPoints(meProfile?.historicalPoints ?? meProfile?.totalPoints ?? fallbackPts);
      setMyConvertedPoints(meProfile?.convertedPoints ?? 0);
      setMyAdjustmentPoints(meProfile?.adjustmentPoints ?? 0);
      setMyTeamPoints(meProfile?.teamPoints ?? 0);
      setMyTeamWinsCount(meProfile?.teamWinsCount ?? 0);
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
    void fetchLessons(false);
  }, [fetchData, fetchLessons]);

  // Lexon parametrat opsionalë të URL-së kur kthehet nga faqja /lessons/[id]
  // (p.sh. /dashboard?tab=LABS&category=XSS ose /dashboard?sia=jwt-casino-red).
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab')?.toUpperCase();
    if (tabParam === 'LABS' || tabParam === 'TEAM' || tabParam === 'LESSONS') {
      setActiveStudentTab(tabParam);
    }
    const catParam = params.get('category');
    if (catParam) {
      setCategoryFilter(catParam);
    }
    const siaParam = params.get('sia');
    if (siaParam) {
      openSiaModal(siaParam === 'open' ? null : siaParam);
    }
  }, [openSiaModal]);

  // Kur hapet /dashboard?tab=LABS&challenge=<slug>, e fokuson sfidën vetëm një herë pas ngarkimit.
  useEffect(() => {
    if (appliedChallengeQueryRef.current || typeof window === 'undefined' || challenges.length === 0) {
      return;
    }
    const chSlug = new URLSearchParams(window.location.search).get('challenge');
    if (!chSlug) {
      appliedChallengeQueryRef.current = true;
      return;
    }
    const matched = challenges.find((c) => c.slug === chSlug);
    if (matched) {
      appliedChallengeQueryRef.current = true;
      setSelectedChallenge(matched.id);
      setSearchQuery(matched.name);
    }
  }, [challenges]);

  useEffect(() => {
    const intervalMs =
      instance?.status === 'PROVISIONING' ? FAST_POLL_INTERVAL_MS : NORMAL_POLL_INTERVAL_MS;
    pollRef.current = setInterval(() => fetchData(true), intervalMs);
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [fetchData, instance?.status]);

  // Rifreskon sfidat, pikët dhe progresin e mësimeve kur studenti rikthehet në këtë tab.
  useEffect(() => {
    const handleFocus = () => {
      void fetchData(true);
      void fetchLessons(true);
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        handleFocus();
      }
    };
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [fetchData, fetchLessons]);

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

  const handleUploadTeamPdf = async (e: React.FormEvent) => {
    e.preventDefault();
    setTeamActionError(null);
    setTeamActionNotice(null);

    if (!teamState?.team) {
      setTeamActionError('Nuk jeni caktuar ende në një grup (Red, Purple ose Blue Team).');
      return;
    }
    if (!pdfTitle.trim()) {
      setTeamActionError('Shkruani titullin e projekt-sfidës.');
      return;
    }
    if (!pdfFile) {
      setTeamActionError('Zgjidhni një skedar PDF (maksimumi 10 MB).');
      return;
    }
    const isPdfName = pdfFile.name.toLowerCase().endsWith('.pdf');
    if (pdfFile.type && pdfFile.type !== 'application/pdf' && !isPdfName) {
      setTeamActionError('Lejohen vetëm skedarë në formatin PDF.');
      return;
    }
    if (pdfFile.size > 10 * 1024 * 1024) {
      setTeamActionError('Skedari PDF tejkalon kufirin maksimal prej 10 MB.');
      return;
    }

    setUploadingPdf(true);
    try {
      const fileBase64 = await readFileAsBase64(pdfFile);
      const res = await uploadTeamProjectPdf({
        title: pdfTitle.trim(),
        description: pdfDesc.trim() || undefined,
        challengeId: pdfChallengeId || null,
        fileName: pdfFile.name,
        fileBase64,
      });
      setTeamActionNotice(res.message);
      setPdfTitle('');
      setPdfDesc('');
      setPdfChallengeId('');
      setPdfFile(null);
      if (pdfInputRef.current) pdfInputRef.current.value = '';
      await fetchData(true);
    } catch (err: any) {
      setTeamActionError(
        err?.response?.data?.error || 'Dështoi ngarkimi i projekt-sfidës PDF.'
      );
    } finally {
      setUploadingPdf(false);
    }
  };

  const handleViewTeamPdf = async (projectId: string, fileName: string, download = false) => {
    setOpeningPdfId(projectId);
    setTeamActionError(null);
    try {
      await openTeamProjectPdf(projectId, fileName, download);
    } catch (err: any) {
      setTeamActionError(err?.response?.data?.error || 'Dështoi hapja e skedarit PDF.');
    } finally {
      setOpeningPdfId(null);
    }
  };

  const handleDeleteTeamProject = async (projectId: string) => {
    setDeletingProjectId(projectId);
    setTeamActionError(null);
    setTeamActionNotice(null);
    try {
      const res = await deleteTeamProject(projectId);
      setTeamActionNotice(res.message);
      await fetchData(true);
    } catch (err: any) {
      setTeamActionError(err?.response?.data?.error || 'Dështoi fshirja e projektit PDF.');
    } finally {
      setDeletingProjectId(null);
    }
  };

  const allowedLevels = useMemo(() => getAllowedLevelsForUser(userLevel), [userLevel]);

  // Mirror backend difficulty gating and 3-group sorting in UI:
  // 0 = Të pazgjidhurat & të hapura në fillim
  // 1 = Të mbyllurat nga mësimi ose të bllokuarat në mes
  // 2 = Të zgjidhurat në fund
  const safeChallenges = useMemo(() => {
    if (!Array.isArray(challenges)) return [];
    const maxRank = getDifficultyRank(userLevel);
    const groupOf = (c: Challenge) => {
      if (c.isSolved) return 2;
      if (c.isBlocked || (!isAdmin && !isTester && c.isLockedByLesson)) return 1;
      return 0;
    };
    return challenges
      .filter((c) => {
        if (c.isEnabled === false) return false;
        if (!isAdmin && !isTester && getDifficultyRank(c.difficulty) > maxRank) return false;
        return true;
      })
      .sort((a, b) => {
        const groupDiff = groupOf(a) - groupOf(b);
        if (groupDiff !== 0) return groupDiff;
        const catDiff = (a.category || '').localeCompare(b.category || '');
        if (catDiff !== 0) return catDiff;
        const rankDiff = getDifficultyRank(a.difficulty) - getDifficultyRank(b.difficulty);
        if (rankDiff !== 0) return rankDiff;
        return (a.name || '').localeCompare(b.name || '', undefined, {
          numeric: true,
          sensitivity: 'base',
        });
      });
  }, [challenges, userLevel, isAdmin, isTester]);

  const hasTeamScopedChallenges = useMemo(
    () => safeChallenges.some((c) => Boolean(c.targetTeam)),
    [safeChallenges]
  );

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
      const teamMatch =
        teamScopeFilter === 'ALL' ||
        (teamScopeFilter === 'MY_TEAM' ? Boolean(ch.targetTeam) : !ch.targetTeam);
      const textMatch =
        !q ||
        ch.name.toLowerCase().includes(q) ||
        ch.description.toLowerCase().includes(q) ||
        ch.category.toLowerCase().includes(q) ||
        (ch.targetTeam && ch.targetTeam.toLowerCase().includes(q)) ||
        getSafeChallengeLinks(ch.links).some((l) => l.label.toLowerCase().includes(q)) ||
        ch.difficulty.toLowerCase().includes(q);
      return catMatch && teamMatch && textMatch;
    });
  }, [safeChallenges, categoryFilter, teamScopeFilter, searchQuery]);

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
  const activeChallengeDesc = instance
    ? challenges.find((c) => c.id === instance.challengeId)?.description
    : undefined;
  const pendingBankCreditActions =
    bankState?.creditRequests.filter(
      (c) =>
        c.status === 'CONDITION_SET' || (c.status === 'AWAITING_PROOF' && !c.proofText)
    ).length ?? 0;
  const visibleHistory = showAllHistory ? history : history.slice(0, 8);

  return (
    <div className="space-y-6">
      {/* NetAcad Student Learning Hero Banner */}
      <section className="netacad-hero-pattern rounded-2xl p-5 sm:p-6 lg:p-7 text-white shadow-academy-lg">
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-center">
          <div className="xl:col-span-5 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[#38BDF8]">
                <span className="w-2 h-2 rounded-full bg-[#00B55E]" />
                Qendra e Laboratorëve Virtualë
              </div>
              {teamState?.team && TEAM_META[teamState.team] ? (
                <span
                  className={clsx(
                    'inline-flex items-center gap-1.5 text-[11px] font-bold px-3 py-1 rounded-full border',
                    TEAM_META[teamState.team].badge
                  )}
                >
                  <span className={clsx('w-2 h-2 rounded-full', TEAM_META[teamState.team].dot)} />
                  {TEAM_META[teamState.team].label}
                </span>
              ) : (
                <span className="inline-flex items-center text-[11px] font-semibold px-3 py-1 rounded-full bg-white/10 border border-white/15 text-slate-300">
                  Pa Grup Ekipi
                </span>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Mirë se vini, {user?.displayName || user?.username || 'Student'}!
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Zgjidh një sfidë nga katalogu më poshtë për të hapur mjedisin tënd të dedikuar të
              laboratorit me akses të autorizuar.
            </p>
          </div>

          <div className="xl:col-span-7 space-y-3">
            {/* Clean 4-tile Metrics Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div className="bg-white/10 backdrop-blur border border-white/15 rounded-xl px-3.5 py-2.5">
                <span className="text-slate-300 text-[11px] block">Pikët e Mia</span>
                <span className="text-base sm:text-lg font-extrabold text-[#00B55E] tabular-nums">
                  {myTotalPoints.toLocaleString()} pts
                </span>
                <span className="text-[10px] text-slate-300 block truncate">
                  {mySolvedCount} zgjidhje
                  {myRank !== null ? ` · #${myRank}` : ''}
                  {myTeamPoints > 0 ? ` · Ekipi +${myTeamPoints}` : ''}
                  {myAdjustmentPoints !== 0
                    ? ` · ${myAdjustmentPoints > 0 ? `+${myAdjustmentPoints}` : myAdjustmentPoints}`
                    : ''}
                </span>
                {myConvertedPoints > 0 && (
                  <span className="text-[10px] text-slate-300 block truncate">
                    Hist: {myHistoricalPoints.toLocaleString()} (Konv: {myConvertedPoints.toLocaleString()})
                  </span>
                )}
              </div>

              <div className="bg-white/10 backdrop-blur border border-white/15 rounded-xl px-3.5 py-2.5">
                <span className="text-slate-300 text-[11px] block">Kategoria Jote</span>
                <span className="text-base font-extrabold text-[#38BDF8]">{userLevel}</span>
                <span className="text-[10px] text-slate-300 block mt-0.5 truncate">
                  {isAdmin
                    ? 'Akses i plotë'
                    : isTester
                    ? 'CTFTester · Akses Testues'
                    : allowedLevels.length === 1
                    ? 'Vetëm Easy'
                    : `Hapen: ${allowedLevels[0]}–${allowedLevels[allowedLevels.length - 1]}`}
                </span>
              </div>

              <div className="bg-white/10 backdrop-blur border border-white/15 rounded-xl px-3.5 py-2.5">
                <span className="text-slate-300 text-[11px] block">Sfida Aktive</span>
                <span className="text-base sm:text-lg font-bold text-white">
                  {safeChallenges.length}
                </span>
                <span className="text-[10px] text-slate-300 block mt-0.5">
                  Të disponueshme
                </span>
              </div>

              <div className="bg-white/10 backdrop-blur border border-white/15 rounded-xl px-3.5 py-2.5">
                <span className="text-slate-300 text-[11px] block">Statusi</span>
                <span className="text-sm sm:text-base font-bold text-[#00B55E] truncate block">
                  {hasActiveInstance ? instance?.status : 'Gati për Nisje'}
                </span>
                <span className="text-[10px] text-slate-300 block mt-0.5">
                  {hasActiveInstance ? 'Sesioni aktiv' : 'Asnjë lab hapur'}
                </span>
              </div>
            </div>

            {/* Bank, Sia AI, Team, Notifications/Report & Leaderboard Quick Actions */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <button
                type="button"
                onClick={() => setBankModalOpen(true)}
                className="sm:col-span-3 text-left bg-white/10 hover:bg-white/15 backdrop-blur border border-white/20 hover:border-amber-300/60 rounded-xl px-3.5 py-2.5 transition-all group"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[11px] uppercase tracking-wider text-amber-200 font-bold flex items-center gap-1.5">
                    <span>🏦</span>
                    <span>Banka</span>
                    {pendingBankCreditActions > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-purple-500 text-white text-[9px] font-extrabold">
                        !
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] font-bold text-[#38BDF8] group-hover:underline">
                    →
                  </span>
                </div>
                {bankState ? (
                  <div className="mt-1 flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-mono text-amber-200 font-bold truncate">
                      Cu: {bankState.account.copper.toLocaleString('en-US', { maximumFractionDigits: 2 })}
                    </span>
                    <span className="text-[10px] text-[#00B55E] font-bold">
                      ${bankState.account.portfolioUsd.toFixed(2)}
                    </span>
                  </div>
                ) : (
                  <div className="mt-1 text-[11px] text-slate-300 truncate">
                    Bakër · Argjend · Ar
                  </div>
                )}
              </button>

              <button
                type="button"
                onClick={() => openSiaModal(null)}
                className="sm:col-span-3 text-left bg-white/10 hover:bg-white/15 backdrop-blur border border-white/20 hover:border-[#38BDF8]/60 rounded-xl px-3.5 py-2.5 transition-all group"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[11px] uppercase tracking-wider text-[#38BDF8] font-bold flex items-center gap-1.5">
                    <span>🤖</span>
                    <span>{siaStatus?.botName || 'Sia AI'}</span>
                  </div>
                  <span className="text-[11px] font-bold text-[#00B55E] group-hover:underline">
                    Pyet →
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-slate-200 flex items-center justify-between gap-2">
                  <span className="truncate">Asistente AI</span>
                  <span
                    className={clsx(
                      'font-mono text-[10px] font-bold shrink-0',
                      !siaStatus
                        ? 'text-rose-300'
                        : !siaStatus.isEnabled || !siaStatus.cloudflareConfigured
                        ? 'text-amber-300'
                        : !siaStatus.isUnlimitedRole && siaStatus.remainingToday <= 0
                        ? 'text-rose-300'
                        : 'text-emerald-300'
                    )}
                  >
                    {!siaStatus
                      ? 'Offline'
                      : !siaStatus.isEnabled
                      ? 'Çaktivizuar'
                      : !siaStatus.cloudflareConfigured
                      ? 'Pa konfiguruar'
                      : siaStatus.isUnlimitedRole
                      ? 'Admin · Online'
                      : `${siaStatus.remainingToday}/${siaStatus.dailyLimit} sot`}
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() =>
                  setActiveStudentTab((prev) => (prev === 'TEAM' ? 'LABS' : 'TEAM'))
                }
                className={clsx(
                  'sm:col-span-2 rounded-xl px-3 py-2.5 border transition-colors flex items-center justify-between gap-1.5 text-xs font-bold',
                  activeStudentTab === 'TEAM'
                    ? 'bg-white text-[#0B253A] border-white'
                    : 'bg-white/10 hover:bg-white/20 text-white border-white/20'
                )}
              >
                <span className="truncate">
                  {teamState?.team && TEAM_META[teamState.team]
                    ? `🛡 ${TEAM_META[teamState.team].shortLabel}`
                    : '🛡 Ekipi'}
                </span>
                <span className="px-1.5 py-0.5 rounded-lg bg-[#049FD9] text-white font-mono text-[10px]">
                  {teamState?.projects.length ?? 0}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setUpdatesModalTab('NOTIFICATIONS');
                  setUpdatesModalOpen(true);
                }}
                className="sm:col-span-2 rounded-xl px-3 py-2.5 border bg-white/10 hover:bg-white/20 text-white border-white/20 transition-colors flex items-center justify-between gap-1.5 text-xs font-bold"
              >
                <span className="truncate">📢 Njoftime</span>
                {unreadNotifsCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-lg bg-amber-400 text-slate-950 font-mono text-[10px] font-extrabold">
                    {unreadNotifsCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setShowLeaderboard((prev) => !prev)}
                className={clsx(
                  'sm:col-span-2 rounded-xl px-3 py-2.5 border transition-colors flex items-center justify-between gap-1.5 text-xs font-bold',
                  showLeaderboard
                    ? 'bg-white text-[#0B253A] border-white'
                    : 'bg-white/10 hover:bg-white/20 text-white border-white/20'
                )}
              >
                <span>{showLeaderboard ? '✕' : '🏆'}</span>
                <span className="px-1.5 py-0.5 rounded-lg bg-[#007B3D] text-white font-mono text-[11px]">
                  {myRank !== null ? `#${myRank}` : 'Lista'}
                </span>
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
          <Scoreboard
            entries={scoreboard}
            currentUserId={user?.id}
            teamStandings={teamStandings}
            currentUserTeam={teamState?.team ?? null}
          />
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

      {/* Unread Announcements Banner */}
      {unreadNotifsCount > 0 && (
        <section className="space-y-2">
          {notifications
            .filter((n) => !n.isRead)
            .slice(0, 2)
            .map((n) => {
              const sev = NOTIFICATION_SEVERITY_META[n.severity];
              return (
                <div
                  key={n.id}
                  className={clsx(
                    'rounded-xl border px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-3 shadow-sm',
                    sev.bg,
                    sev.border
                  )}
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-slate-900">📢 {n.title}</span>
                      <span className={clsx('text-[10px] font-bold px-2 py-0.5 rounded-full border', sev.badge)}>
                        {formatNotificationTargetLabel(n)}
                      </span>
                    </div>
                    <p className="text-slate-700">{n.message}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        void markNotificationRead(n.id).then(() => fetchData(true));
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 font-semibold"
                    >
                      ✓ Lexuar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setUpdatesModalTab('NOTIFICATIONS');
                        setUpdatesModalOpen(true);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#005073] text-white hover:bg-[#003E59] font-semibold"
                    >
                      Shiko të gjitha ({unreadNotifsCount})
                    </button>
                  </div>
                </div>
              );
            })}
        </section>
      )}

      {/* Main Student Workspace Tabs */}
      <div className="bg-white border border-slate-200 rounded-2xl p-2 shadow-academy-sm flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveStudentTab('LESSONS')}
            className={clsx(
              'inline-flex items-center gap-2 text-xs font-bold px-4 py-2 rounded-xl transition-colors',
              activeStudentTab === 'LESSONS'
                ? 'bg-[#0B253A] text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            )}
          >
            <span>📚 Mësimet</span>
            <span
              className={clsx(
                'text-[10px] font-mono px-2 py-0.5 rounded-full',
                activeStudentTab === 'LESSONS'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-100 text-slate-600'
              )}
            >
              {lessons.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveStudentTab('LABS')}
            className={clsx(
              'inline-flex items-center gap-2 text-xs font-bold px-4 py-2 rounded-xl transition-colors',
              activeStudentTab === 'LABS'
                ? 'bg-[#0B253A] text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            )}
          >
            <span>🎯 Sfidat &amp; Laboratorët</span>
            <span
              className={clsx(
                'text-[10px] font-mono px-2 py-0.5 rounded-full',
                activeStudentTab === 'LABS'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-100 text-slate-600'
              )}
            >
              {safeChallenges.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveStudentTab('TEAM')}
            className={clsx(
              'inline-flex items-center gap-2 text-xs font-bold px-4 py-2 rounded-xl transition-colors',
              activeStudentTab === 'TEAM'
                ? 'bg-[#0B253A] text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            )}
          >
            <span>🛡 Ekipi Im &amp; Projektet PDF</span>
            {teamState?.team && TEAM_META[teamState.team] && (
              <span
                className={clsx(
                  'text-[10px] font-bold px-2 py-0.5 rounded-full border',
                  TEAM_META[teamState.team].badge
                )}
              >
                {TEAM_META[teamState.team].shortLabel}
              </span>
            )}
            <span
              className={clsx(
                'text-[10px] font-mono px-2 py-0.5 rounded-full',
                activeStudentTab === 'TEAM'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-100 text-slate-600'
              )}
            >
              {teamState?.projects.length ?? 0}
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 px-1">
          {teamState?.team && TEAM_META[teamState.team] && (
            <div className="text-xs text-slate-600 px-2 flex flex-wrap items-center gap-3">
              <span>
                Anëtarë: <strong>{teamState.stats.memberCount}</strong>
              </span>
              <span className="text-emerald-700 font-bold">
                Fitore: {teamState.stats.winsCount}
              </span>
              <span className="text-[#005073] font-bold">
                Pikë ekipi: {teamState.stats.totalPointsAwarded.toLocaleString()} pts
              </span>
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              setUpdatesModalTab('REPORT');
              setUpdatesModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 text-xs font-bold px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white transition-colors"
          >
            <span>🚨 Raporto Shkelje / Bug</span>
          </button>
        </div>
      </div>

      {/* Active instance section */}
      {activeStudentTab === 'LESSONS' && (
        <LessonsTab
          lessons={lessons}
          isLoading={lessonsLoading}
          error={lessonsError}
          onLessonUpdated={(lessonId, isCompleted, progress) =>
            setLessons((prev) =>
              prev.map((l) =>
                l.id === lessonId
                  ? {
                      ...l,
                      isCompleted,
                      ...(progress
                        ? {
                            progressPercent: progress.progressPercent,
                            isUnlocked: progress.isUnlocked,
                            curriculumRead: progress.curriculumRead,
                            wikiRead: progress.wikiRead,
                            tutorialRead: progress.tutorialRead,
                            rewardAwarded: progress.rewardAwarded,
                            rewardedAt: progress.rewardedAt,
                            sections: progress.sections,
                          }
                        : {}),
                    }
                  : l
              )
            )
          }
          onGoToChallenges={(cat, challengeSlug) => {
            if (cat) setCategoryFilter(cat);
            if (challengeSlug) {
              const matched = challenges.find((c) => c.slug === challengeSlug);
              if (matched) setSelectedChallenge(matched.id);
            }
            setActiveStudentTab('LABS');
          }}
          onRetry={() => void fetchLessons(false)}
        />
      )}

      {activeStudentTab === 'LABS' &&
        (hasActiveInstance && instance ? (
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

                <div className="flex items-center gap-2 self-start sm:self-center">
                  <button
                    type="button"
                    onClick={() => openSiaModal(instance.challenge?.slug ?? null)}
                    className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-lg bg-[#049FD9] hover:bg-[#0284C7] text-white transition-colors"
                  >
                    <span>🤖</span>
                    <span>Pyet Sia-n</span>
                  </button>
                  <span className="font-mono text-xs font-bold text-[#005073] bg-sky-50 border border-sky-200 px-3 py-1.5 rounded-lg">
                    Sesioni #{instance.attemptNumber ?? 1}
                  </span>
                </div>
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
                <p className="text-xs text-slate-500 max-w-4xl leading-relaxed">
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
              challengeDescription={activeChallengeDesc}
              onStop={handleStop}
              onExtend={handleExtend}
              onVerified={() => fetchData(true)}
              onAskSia={() => openSiaModal(instance.challenge?.slug ?? null)}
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

          {/* Category & Team Scope filter pills */}
          {(categories.length > 2 || hasTeamScopedChallenges) && (
            <div className="flex items-center justify-between gap-2 flex-wrap">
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

              {hasTeamScopedChallenges && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  {(
                    [
                      { key: 'ALL', label: 'Të Gjitha' },
                      { key: 'MY_TEAM', label: 'Vetëm Ekipi Im' },
                      { key: 'PUBLIC', label: 'Publike' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setTeamScopeFilter(opt.key)}
                      className={clsx(
                        'text-xs font-semibold px-3 py-1.5 rounded-full border transition-all',
                        teamScopeFilter === opt.key
                          ? 'bg-[#005073] text-white border-[#005073] shadow-sm'
                          : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:text-slate-900'
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {filteredChallenges.length === 0 ? (
            <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-12 text-center">
              <p className="text-sm font-medium text-slate-500">
                Nuk u gjet asnjë sfidë aktive për kategorinë tuaj ({userLevel}) me këtë filtër.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4 sm:gap-5">
              {filteredChallenges.map((ch) => {
                const isExpanded = Boolean(expandedDescIds[ch.id]);
                const hasLongDesc = (ch.description || '').length > 140;
                return (
                <div
                  key={ch.id}
                  className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-academy-sm hover:shadow-academy-md hover:-translate-y-0.5 transition-all duration-200 flex flex-col"
                >
                  {/* NetAcad-style Top Visual Card Strip */}
                  <div className={clsx('h-2 w-full bg-gradient-to-r', getCategoryAccent(ch.category))} />

                  <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between space-y-4">
                    <div className="space-y-3">
                      {/* Category & Difficulty */}
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-xs font-bold text-[#005073] uppercase tracking-wider">
                          {ch.category}
                        </span>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {notifications.some(
                            (n) => n.targetType === 'CHALLENGE' && n.targetChallengeId === ch.id
                          ) && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                              📢 Njoftim
                            </span>
                          )}
                          {ch.targetTeam && TEAM_META[ch.targetTeam] && (
                            <span
                              className={clsx(
                                'text-[10px] font-bold px-2.5 py-0.5 rounded-full border',
                                TEAM_META[ch.targetTeam].badge
                              )}
                            >
                              {TEAM_META[ch.targetTeam].shortLabel}
                            </span>
                          )}
                          {ch.isBlocked ? (
                            <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-300">
                              🚫 E Bllokuar (0 pikë)
                            </span>
                          ) : ch.isSolved ? (
                            <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-[#007B3D] border border-emerald-300">
                              ✓ E Zgjidhur (+{ch.earnedPoints ?? ch.points})
                            </span>
                          ) : !isAdmin && !isTester && ch.isLockedByLesson ? (
                            <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300">
                              🔒 Kërkon mësim ({ch.lessonProgressPercent ?? 0}% / &gt;75%)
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
                        <p
                          className={clsx(
                            'text-slate-600 text-xs leading-relaxed',
                            !isExpanded && 'line-clamp-3'
                          )}
                        >
                          {ch.description}
                        </p>
                        {hasLongDesc && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedDescIds((prev) => ({
                                ...prev,
                                [ch.id]: !prev[ch.id],
                              }))
                            }
                            className="text-[11px] font-semibold text-[#005073] hover:underline mt-1"
                          >
                            {isExpanded ? 'Mbyll përshkrimin' : 'Lexo më shumë'}
                          </button>
                        )}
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
                        const isLockedByLesson = Boolean(
                          !isAdmin && !isTester && !ch.isSolved && ch.isLockedByLesson
                        );
                        const isSealed = Boolean(
                          ch.isSealed || ch.isSolved || isBlocked || ch.reviewRequest?.status === 'PENDING'
                        );
                        return (
                          <div className="flex items-center gap-2">
                            {isLockedByLesson && ch.requiredLessonId ? (
                              <a
                                href={`/lessons/${ch.requiredLessonId}`}
                                className="flex-1 font-bold text-xs py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-white shadow-sm transition-all flex items-center justify-center gap-1.5"
                                title={
                                  ch.requiredLessonTitle
                                    ? `Përfundo >75% të mësimit: ${ch.requiredLessonTitle}`
                                    : 'Përfundo >75% të mësimit për të hapur sfidën'
                                }
                              >
                                <span>📚 Shko te Mësimi ({ch.lessonProgressPercent ?? 0}%) →</span>
                              </a>
                            ) : (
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
                                    <span>
                                      {ch.runtimeType === 'DOCKER'
                                        ? 'Po niset laboratori...'
                                        : 'Po niset në Proxmox...'}
                                    </span>
                                  </>
                                ) : (
                                  <span>Fillo Laboratorin →</span>
                                )}
                              </button>
                            )}

                            {!isLockedByLesson &&
                              (isBlocked ||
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
                                  : ch.reviewRequest?.status === 'REJECTED'
                                  ? '↻ Ridërgo Provën'
                                  : ch.verificationType === 'MANUAL'
                                  ? 'Dërgo Provën'
                                  : 'Dorëzo Flag'}
                              </button>
                            )}
                            <button
                              type="button"
                              title="Pyet asistenten Sia AI për këtë sfidë"
                              onClick={() => openSiaModal(ch.slug)}
                              className="font-semibold text-xs py-2.5 px-2.5 rounded-xl border border-emerald-200 bg-emerald-50 text-[#007B3D] hover:bg-[#007B3D] hover:text-white transition-colors whitespace-nowrap"
                            >
                              🤖 Sia
                            </button>
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </section>
      ))}

      {/* Student Team & PDF Project Workspace */}
      {activeStudentTab === 'TEAM' && (
        <section className="space-y-5">
          {teamStandings.length > 0 && (
            <TeamStandingsPanel
              standings={teamStandings}
              highlightTeam={teamState?.team ?? null}
            />
          )}

          {teamActionNotice && (
            <div className="border border-emerald-200 bg-emerald-50 rounded-xl px-4 py-3 text-emerald-800 text-xs flex items-center justify-between gap-2">
              <span>✓ {teamActionNotice}</span>
              <button
                type="button"
                onClick={() => setTeamActionNotice(null)}
                className="font-bold"
              >
                ✕
              </button>
            </div>
          )}

          {teamActionError && (
            <div className="border border-rose-200 bg-rose-50 rounded-xl px-4 py-3 text-rose-800 text-xs flex items-center justify-between gap-2">
              <span>⚠ {teamActionError}</span>
              <button
                type="button"
                onClick={() => setTeamActionError(null)}
                className="font-bold"
              >
                ✕
              </button>
            </div>
          )}

          {!teamState?.team ? (
            <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-8 text-center shadow-academy-sm space-y-2">
              <h3 className="text-base font-bold text-slate-900">
                Ende nuk jeni caktuar në një Ekip (Red / Purple / Blue Team)
              </h3>
              <p className="text-xs text-slate-600 max-w-xl mx-auto leading-relaxed">
                Administratori bën ndarjen e studentëve në grupet <strong>Red Team</strong>,{' '}
                <strong>Purple Team</strong> dhe <strong>Blue Team</strong>. Sapo t&apos;ju
                caktohet ekipi, këtu do të shihni anëtarët dhe do të mund të ngarkoni
                projekt-sfidat në formatin PDF.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
              {/* Left Column: Members + PDF Upload */}
              <div className="xl:col-span-4 space-y-4">
                <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-academy-sm">
                  <div
                    className={clsx(
                      'px-4 py-3 text-white flex items-center justify-between',
                      TEAM_META[teamState.team].headerBg
                    )}
                  >
                    <div>
                      <h3 className="text-sm font-extrabold">
                        {TEAM_META[teamState.team].label}
                      </h3>
                      <p className="text-[11px] opacity-90">
                        {teamState.members.length} anëtarë · Pikët ndahen kur sfida fitohet
                      </p>
                    </div>
                    <span className="text-xs font-bold bg-white/20 px-2.5 py-1 rounded-lg">
                      {teamState.stats.totalPointsAwarded.toLocaleString()} pts
                    </span>
                  </div>

                  <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                    {teamState.members.map((m) => (
                      <div
                        key={m.id}
                        className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate">
                            {m.displayName}{' '}
                            {m.id === user?.id && (
                              <span className="text-[10px] text-[#007B3D]">(Ju)</span>
                            )}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500">
                            @{m.username} · {m.level}
                          </div>
                        </div>
                        <span className="font-bold text-[#007B3D] tabular-nums shrink-0">
                          {(m.totalPoints ?? 0).toLocaleString()} pts
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Upload PDF Project Challenge Form */}
                <form
                  onSubmit={handleUploadTeamPdf}
                  className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-academy-sm space-y-3 text-xs"
                >
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      📄 Ngarko Projekt-Sfidë (PDF)
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Grupi ngarkon projektin ose zgjidhjen në PDF. Administratori e shqyrton,
                      krijon/lidh sfidën dhe vulos fitoren ose humbjen.
                    </p>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Titulli i Projekt-Sfidës *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={200}
                      value={pdfTitle}
                      onChange={(e) => setPdfTitle(e.target.value)}
                      placeholder="p.sh. Analiza e Sigurisë Web - Lab 1"
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs focus:border-[#007B3D]"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Përshkrimi (Opsionale)
                    </label>
                    <textarea
                      rows={2}
                      maxLength={2000}
                      value={pdfDesc}
                      onChange={(e) => setPdfDesc(e.target.value)}
                      placeholder="Përmbledhje e shkurtër e sfidës ose zgjidhjes..."
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs focus:border-[#007B3D]"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Lidhja me Sfidë Ekzistuese (Opsionale)
                    </label>
                    <select
                      value={pdfChallengeId}
                      onChange={(e) => setPdfChallengeId(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs"
                    >
                      <option value="">— Pa lidhje (Admini krijon/lidh sfidën) —</option>
                      {teamState.availableChallenges.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.points} pts · {c.difficulty})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Skedari PDF * (maks. 10 MB)
                    </label>
                    <input
                      ref={pdfInputRef}
                      type="file"
                      accept=".pdf,application/pdf"
                      required
                      onChange={(e) => setPdfFile(e.target.files?.[0] || null)}
                      className="w-full text-xs text-slate-700 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-sky-50 file:text-[#005073] hover:file:bg-sky-100"
                    />
                    {pdfFile && (
                      <p className="text-[11px] text-slate-500 mt-1">
                        Zgjedhur: <strong>{pdfFile.name}</strong> ({formatFileSize(pdfFile.size)})
                      </p>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={uploadingPdf}
                    className="w-full bg-[#007B3D] hover:bg-[#006632] text-white font-bold py-2.5 px-4 rounded-xl transition-colors disabled:opacity-50"
                  >
                    {uploadingPdf ? 'Duke ngarkuar PDF...' : '📤 Ngarko Projektin PDF'}
                  </button>
                </form>
              </div>

              {/* Right Column: Team Uploaded Projects & Verdict Status */}
              <div className="xl:col-span-8 bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-academy-sm">
                <div className="px-4 sm:px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Projekt-Sfidat PDF të Ekipit ({teamState.projects.length})
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Këtu shfaqen të gjitha dokumentet PDF të ngarkuara nga ekipi dhe vula e
                      administratorit (E FITUAR / E HUMBUR).
                    </p>
                  </div>
                </div>

                {teamState.projects.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    Ekipi juaj nuk ka ngarkuar ende asnjë projekt PDF. Përdorni formularin majtas
                    për të dorëzuar të parin.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {teamState.projects.map((proj) => {
                      const badge = getTeamVerdictBadge(proj.status);
                      return (
                        <div key={proj.id} className="p-4 sm:p-5 space-y-3 text-xs">
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <h4 className="text-sm font-bold text-slate-900">{proj.title}</h4>
                                <span
                                  className={clsx(
                                    'text-[10px] font-bold px-2.5 py-0.5 rounded-full border',
                                    badge.cls
                                  )}
                                >
                                  {badge.label}
                                </span>
                                {proj.challenge && (
                                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-sky-50 text-[#005073] border border-sky-200">
                                    Sfida: {proj.challenge.name} ({proj.challenge.points} pts)
                                  </span>
                                )}
                              </div>
                              {proj.description && (
                                <p className="text-slate-600 leading-relaxed">{proj.description}</p>
                              )}
                              <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-1">
                                <span>
                                  📄 <strong>{proj.pdfFileName}</strong> (
                                  {formatFileSize(proj.pdfSizeBytes)})
                                </span>
                                {proj.uploadedBy && (
                                  <span>
                                    Ngarkoi: {proj.uploadedBy.displayName} (@
                                    {proj.uploadedBy.username})
                                  </span>
                                )}
                                <span>Më: {formatDateTimeShort(proj.createdAt)}</span>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                              <button
                                type="button"
                                disabled={openingPdfId === proj.id}
                                onClick={() => handleViewTeamPdf(proj.id, proj.pdfFileName, false)}
                                className="px-3 py-1.5 rounded-lg border border-sky-200 bg-sky-50 text-[#005073] hover:bg-[#005073] hover:text-white font-bold transition-colors disabled:opacity-50"
                              >
                                {openingPdfId === proj.id ? 'Po hapet...' : '👁 Shiko PDF'}
                              </button>
                              <button
                                type="button"
                                disabled={openingPdfId === proj.id}
                                onClick={() => handleViewTeamPdf(proj.id, proj.pdfFileName, true)}
                                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 font-semibold transition-colors disabled:opacity-50"
                              >
                                ⬇ Shkarko
                              </button>
                              {proj.status === 'PENDING' && (
                                <button
                                  type="button"
                                  disabled={deletingProjectId === proj.id}
                                  onClick={() => handleDeleteTeamProject(proj.id)}
                                  className="px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white font-semibold transition-colors disabled:opacity-50"
                                >
                                  {deletingProjectId === proj.id ? '...' : 'Fshij'}
                                </button>
                              )}
                            </div>
                          </div>

                          {proj.status === 'WON' && (
                            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 space-y-1.5">
                              <div className="flex flex-wrap items-center justify-between gap-2 text-emerald-900 font-bold">
                                <span>
                                  🏆 Sfida u vulos E FITUAR (+
                                  {proj.totalPointsAwarded.toLocaleString()} pikë total ·{' '}
                                  {proj.pointsPerMember.toLocaleString()} pikë / anëtar)
                                </span>
                                {proj.reviewedAt && (
                                  <span className="text-[10px] font-normal text-emerald-700">
                                    Vulosur më {formatDateTimeShort(proj.reviewedAt)}
                                  </span>
                                )}
                              </div>
                              {proj.adminNotes && (
                                <p className="text-[11px] text-emerald-800">
                                  Shënim nga Admini: {proj.adminNotes}
                                </p>
                              )}
                              {proj.awards && proj.awards.length > 0 && (
                                <div className="flex flex-wrap gap-1.5 pt-1">
                                  {proj.awards.map((a) => (
                                    <span
                                      key={a.id}
                                      className={clsx(
                                        'text-[11px] font-semibold px-2 py-0.5 rounded-lg border',
                                        a.userId === user?.id
                                          ? 'bg-[#007B3D] text-white border-[#007B3D]'
                                          : 'bg-white text-emerald-800 border-emerald-200'
                                      )}
                                    >
                                      {a.user?.displayName || a.userId.slice(0, 6)}: +{a.points}{' '}
                                      pts
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}

                          {proj.status === 'LOST' && (
                            <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3 text-rose-900">
                              <div className="font-bold">
                                ✕ Sfida u vulos E HUMBUR (0 pikë të shpërndara)
                              </div>
                              {proj.adminNotes && (
                                <p className="text-[11px] text-rose-800 mt-1">
                                  Shënim nga Admini: {proj.adminNotes}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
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
                  {visibleHistory.map((item) => (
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
            {history.length > 8 && (
              <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs">
                <span className="text-slate-500">
                  Po shfaqen {visibleHistory.length} nga {history.length} tentativa
                </span>
                <button
                  type="button"
                  onClick={() => setShowAllHistory((v) => !v)}
                  className="font-bold text-[#005073] hover:underline"
                >
                  {showAllHistory ? 'Shfaq më pak' : `Shfaq të gjitha (${history.length})`}
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Challenge Submission Modal from Catalog */}
      {verifyModalChallengeId && (() => {
        const modalCh = challenges.find((c) => c.id === verifyModalChallengeId);
        if (!modalCh) return null;
        return (
          <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
            <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full p-5 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">{modalCh.name}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {modalCh.category} · {modalCh.difficulty} ·{' '}
                    {modalCh.isBlocked
                      ? '0'
                      : modalCh.effectiveBasePoints ?? modalCh.points}{' '}
                    pikë
                    {!modalCh.isBlocked && (modalCh.penaltyPoints ?? 0) > 0
                      ? ` (-${modalCh.penaltyPoints} penalizim nga ${modalCh.points})`
                      : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setVerifyModalChallengeId(null);
                      openSiaModal(modalCh.slug);
                    }}
                    className="text-xs font-bold px-3 py-1 rounded-lg bg-emerald-50 text-[#007B3D] border border-emerald-200 hover:bg-[#007B3D] hover:text-white transition-colors"
                  >
                    🤖 Pyet Sia-n
                  </button>
                  <button
                    type="button"
                    onClick={() => setVerifyModalChallengeId(null)}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-900 px-2.5 py-1 rounded-lg border border-slate-200"
                  >
                    ✕
                  </button>
                </div>
              </div>

              {modalCh.description && (
                <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
                  {modalCh.description}
                </p>
              )}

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

      <BankUserModal
        isOpen={bankModalOpen}
        onClose={() => setBankModalOpen(false)}
        onDataChanged={() => void fetchData(true)}
      />

      <SiaUserModal
        isOpen={siaModalOpen}
        initialChallengeSlug={siaInitialSlug}
        onClose={() => setSiaModalOpen(false)}
        onStatusLoaded={handleSiaStatusLoaded}
      />

      <StudentUpdatesAndReportModal
        isOpen={updatesModalOpen}
        initialTab={updatesModalTab}
        challenges={safeChallenges}
        onClose={() => setUpdatesModalOpen(false)}
        onDataChanged={() => void fetchData(true)}
      />
    </div>
  );
}
