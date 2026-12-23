'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import clsx from 'clsx';
import { useAuth } from '@/context/AuthContext';
import { getPublicSystemStatus } from '@/lib/backendApi';
import {
  fetchLessonPdfBlobUrl,
  getStudentLesson,
  getStudentLessons,
  markLessonSectionRead,
  openLessonPdf,
  toggleLessonComplete,
  type LessonItem,
  type LessonProgressSummary,
} from '@/lib/lessonsApi';
import { getDifficultyBadgeStyles } from '@/lib/difficulty';
import { TEAM_META } from '@/lib/teamMeta';
import {
  LessonMarkdownBody,
  estimateReadingMinutes,
  extractLessonSections,
} from '@/components/LessonMarkdown';
import LessonWikiPanel from '@/components/LessonWikiPanel';
import LessonTutorialPlayer from '@/components/LessonTutorialPlayer';
import LessonExercisesPanel from '@/components/LessonExercisesPanel';
import LessonQuizPanel from '@/components/LessonQuizPanel';
import type { MaintenanceStatus } from '@/types';

type MainLessonSection = 'CURRICULUM' | 'WIKI' | 'TUTORIALS' | 'EXERCISES' | 'TEST';
type ReaderViewMode = 'THEORY' | 'STEPS' | 'RESOURCES';

const MAIN_SECTION_TABS: Array<{ key: MainLessonSection; label: string; icon: string }> = [
  { key: 'CURRICULUM', label: 'Kurrikula', icon: '📖' },
  { key: 'WIKI', label: 'Wiki', icon: '📝' },
  { key: 'TUTORIALS', label: 'Tutoriale', icon: '🎬' },
  { key: 'EXERCISES', label: 'Ushtrime', icon: '🧮' },
  { key: 'TEST', label: 'Test', icon: '✅' },
];

function formatBytes(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// Ndihmon për ngjyrën e pikës së vështirësisë te Explorer Sidebar (si protocol layers).
function getDifficultyDot(difficulty?: string | null): string {
  switch ((difficulty || '').toLowerCase()) {
    case 'easy':
      return 'bg-emerald-500';
    case 'medium':
      return 'bg-amber-500';
    case 'hard':
      return 'bg-rose-500';
    case 'expert':
      return 'bg-purple-500';
    case 'legendary':
      return 'bg-orange-500';
    default:
      return 'bg-slate-400';
  }
}

export default function LessonReaderPage() {
  const params = useParams<{ id: string }>();
  const lessonId = String(params?.id || '');
  const router = useRouter();
  const { user, isLoading: authLoading, isAdmin, isTester, logout } = useAuth();

  const [maintenance, setMaintenance] = useState<MaintenanceStatus | null>(null);
  const [lessons, setLessons] = useState<LessonItem[]>([]);
  const [activeLesson, setActiveLesson] = useState<LessonItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // UI workspace state (stili Protocol Explorer / OS Visualized)
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [mainSection, setMainSection] = useState<MainLessonSection>('CURRICULUM');
  const [viewMode, setViewMode] = useState<ReaderViewMode>('THEORY');
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [togglingComplete, setTogglingComplete] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [rewardNotice, setRewardNotice] = useState<string | null>(null);
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);
  const [pdfPreviewLoading, setPdfPreviewLoading] = useState(false);
  const [pdfPreviewError, setPdfPreviewError] = useState<string | null>(null);
  const [openingPdf, setOpeningPdf] = useState(false);
  const markedSectionsRef = React.useRef<Set<string>>(new Set());

  // Kontroll autentikimi
  useEffect(() => {
    if (!authLoading && !user) {
      router.replace('/login');
    }
  }, [authLoading, user, router]);

  // Kontroll Maintenance Mode (njësoj si te /dashboard)
  const refreshMaintenance = useCallback(async () => {
    try {
      const st = await getPublicSystemStatus();
      setMaintenance(st);
    } catch {
      // non-fatal
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    void refreshMaintenance();
    const timer = setInterval(() => void refreshMaintenance(), 15_000);
    return () => clearInterval(timer);
  }, [user, refreshMaintenance]);

  // Ngarkon listën e mësimeve (për Explorer Sidebar + Prev/Next) dhe mësimin aktiv
  const loadLessonWorkspace = useCallback(async () => {
    if (!user || !lessonId) return;
    setLoading(true);
    setError(null);
    setActionError(null);
    try {
      const [listRes, singleRes] = await Promise.all([
        getStudentLessons(),
        getStudentLesson(lessonId).catch(() => null),
      ]);
      const all = Array.isArray(listRes?.lessons) ? listRes.lessons : [];
      setLessons(all);

      const matched = singleRes || all.find((l) => l.id === lessonId) || null;
      if (!matched) {
        setActiveLesson(null);
        setError('Mësimi nuk u gjet ose nuk është i hapur për nivelin/ekipin tuaj.');
      } else {
        setActiveLesson(matched);
      }
    } catch (err: any) {
      setError(
        err?.response?.data?.error ||
          'Shërbimi i Mësimeve (CT 106) nuk është i arritshëm për momentin.'
      );
    } finally {
      setLoading(false);
    }
  }, [user, lessonId]);

  useEffect(() => {
    setMainSection('CURRICULUM');
    setViewMode('THEORY');
    setActiveStepIdx(0);
    setSidebarOpen(false);
    setRewardNotice(null);
    markedSectionsRef.current = new Set();
    void loadLessonWorkspace();
  }, [loadLessonWorkspace]);

  // Aplikon progresin e ri të kthyer nga CT 106 te mësimi aktiv dhe lista anësore.
  const applyProgressUpdate = useCallback(
    (progress: LessonProgressSummary, rewardJustAwarded?: boolean, warning?: string) => {
      setActiveLesson((prev) =>
        prev
          ? {
              ...prev,
              isCompleted: progress.isUnlocked,
              isUnlocked: progress.isUnlocked,
              progressPercent: progress.progressPercent,
              curriculumRead: progress.curriculumRead,
              wikiRead: progress.wikiRead,
              tutorialRead: progress.tutorialRead,
              rewardAwarded: progress.rewardAwarded,
              rewardedAt: progress.rewardedAt,
              sections: progress.sections,
            }
          : prev
      );
      setLessons((prev) =>
        prev.map((l) =>
          l.id === lessonId
            ? {
                ...l,
                isCompleted: progress.isUnlocked,
                isUnlocked: progress.isUnlocked,
                progressPercent: progress.progressPercent,
                curriculumRead: progress.curriculumRead,
                wikiRead: progress.wikiRead,
                tutorialRead: progress.tutorialRead,
                rewardAwarded: progress.rewardAwarded,
                rewardedAt: progress.rewardedAt,
                sections: progress.sections,
              }
            : l
        )
      );
      if (rewardJustAwarded) {
        setRewardNotice(
          '🏆 Urime! Kaluat mbi 75% të mësimit — fituat +100 pikë dhe sfida u hap!'
        );
      } else if (warning) {
        setActionError(warning);
      }
    },
    [lessonId]
  );

  // Shënon automatikisht si të lexuar seksionin Kurrikula, Wiki ose Tutorial kur studenti e hap atë.
  useEffect(() => {
    if (!activeLesson || loading) return;
    let sectionKey: 'CURRICULUM' | 'WIKI' | 'TUTORIAL' | null = null;
    if (mainSection === 'CURRICULUM' && !activeLesson.curriculumRead) {
      sectionKey = 'CURRICULUM';
    } else if (
      mainSection === 'WIKI' &&
      activeLesson.sections?.wiki?.active &&
      !activeLesson.wikiRead
    ) {
      sectionKey = 'WIKI';
    } else if (mainSection === 'TUTORIALS' && !activeLesson.tutorialRead) {
      sectionKey = 'TUTORIAL';
    }

    if (!sectionKey) return;
    const dedupeKey = `${activeLesson.id}:${sectionKey}`;
    if (markedSectionsRef.current.has(dedupeKey)) return;
    markedSectionsRef.current.add(dedupeKey);

    void markLessonSectionRead(activeLesson.id, sectionKey)
      .then((res) => {
        if (res.progress) {
          applyProgressUpdate(res.progress, res.rewardJustAwarded, res.rewardWarning);
        }
      })
      .catch(() => {
        markedSectionsRef.current.delete(dedupeKey);
      });
  }, [activeLesson, loading, mainSection, applyProgressUpdate]);

  // Pastron Blob URL të PDF-së kur ndërrohet mësimi (revokimi kryhet nga cleanup effect më poshtë)
  useEffect(() => {
    setPdfPreviewUrl(null);
    setPdfPreviewError(null);
  }, [lessonId]);

  useEffect(() => {
    return () => {
      if (pdfPreviewUrl) URL.revokeObjectURL(pdfPreviewUrl);
    };
  }, [pdfPreviewUrl]);

  // Ngarkon automatikisht preview-n e PDF-së kur studenti kalon te tab-i "PDF & Burime"
  useEffect(() => {
    if (
      mainSection !== 'CURRICULUM' ||
      viewMode !== 'RESOURCES' ||
      !activeLesson?.hasPdf ||
      pdfPreviewUrl ||
      pdfPreviewLoading
    ) {
      return;
    }
    let cancelled = false;
    setPdfPreviewLoading(true);
    setPdfPreviewError(null);
    fetchLessonPdfBlobUrl(activeLesson.id)
      .then((url) => {
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        setPdfPreviewUrl(url);
      })
      .catch((err: any) => {
        if (!cancelled) {
          setPdfPreviewError(err?.response?.data?.error || 'Nuk u ngarkua dot pamja e PDF-së.');
        }
      })
      .finally(() => {
        if (!cancelled) setPdfPreviewLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [viewMode, activeLesson?.id, activeLesson?.hasPdf, pdfPreviewUrl, pdfPreviewLoading]);

  // Nxjerr seksionet automatikisht nga Markdown për TOC + pamjen interaktive "Hap pas hapi"
  const sections = useMemo(
    () => extractLessonSections(activeLesson?.content || ''),
    [activeLesson?.content]
  );

  const readMinutes = useMemo(
    () => estimateReadingMinutes(activeLesson?.content || ''),
    [activeLesson?.content]
  );

  // Grupimi sipas kategorisë për Sidebar Explorer
  const groupedLessons = useMemo(() => {
    const q = sidebarSearch.trim().toLowerCase();
    const map = new Map<string, LessonItem[]>();
    for (const l of lessons) {
      if (
        q &&
        !l.title.toLowerCase().includes(q) &&
        !l.category.toLowerCase().includes(q) &&
        !(l.challengeName || '').toLowerCase().includes(q)
      ) {
        continue;
      }
      const key = l.category || 'Të tjera';
      const arr = map.get(key) || [];
      arr.push(l);
      map.set(key, arr);
    }
    return Array.from(map.entries());
  }, [lessons, sidebarSearch]);

  const currentIndex = useMemo(
    () => lessons.findIndex((l) => l.id === lessonId),
    [lessons, lessonId]
  );
  const prevLesson = currentIndex > 0 ? lessons[currentIndex - 1] : null;
  const nextLesson =
    currentIndex >= 0 && currentIndex < lessons.length - 1 ? lessons[currentIndex + 1] : null;

  const completedCount = useMemo(
    () => lessons.filter((l) => l.isCompleted).length,
    [lessons]
  );
  const progressPct = lessons.length > 0 ? Math.round((completedCount / lessons.length) * 100) : 0;

  const handleToggleComplete = async () => {
    if (!activeLesson) return;
    setTogglingComplete(true);
    setActionError(null);
    try {
      const targetRead = !activeLesson.curriculumRead;
      const res = await toggleLessonComplete(activeLesson.id, targetRead);
      if (res.progress) {
        applyProgressUpdate(res.progress, res.rewardJustAwarded, res.rewardWarning);
      } else {
        setActiveLesson((prev) => (prev ? { ...prev, isCompleted: res.isCompleted } : prev));
        setLessons((prev) =>
          prev.map((l) => (l.id === activeLesson.id ? { ...l, isCompleted: res.isCompleted } : l))
        );
      }
    } catch (err: any) {
      setActionError(err?.response?.data?.error || 'Nuk u përditësua statusi i mësimit.');
    } finally {
      setTogglingComplete(false);
    }
  };

  const handleOpenPdf = async (download: boolean) => {
    if (!activeLesson) return;
    setOpeningPdf(true);
    setActionError(null);
    try {
      await openLessonPdf(activeLesson.id, activeLesson.pdfFileName || 'mesim.pdf', download);
    } catch (err: any) {
      setActionError(err?.response?.data?.error || 'Dështoi hapja e skedarit PDF.');
    } finally {
      setOpeningPdf(false);
    }
  };

  const jumpToSection = (sectionId: string, stepIndex: number) => {
    setActiveStepIdx(stepIndex);
    const needsSwitch = mainSection !== 'CURRICULUM' || viewMode === 'RESOURCES';
    if (needsSwitch) {
      setMainSection('CURRICULUM');
      setViewMode('THEORY');
      setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
      return;
    }
    if (viewMode === 'THEORY') {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const buildChallengeHref = (lesson: LessonItem) => {
    const qs = new URLSearchParams({ tab: 'LABS' });
    if (lesson.category) qs.set('category', lesson.category);
    if (lesson.challengeSlug) qs.set('challenge', lesson.challengeSlug);
    return `/dashboard?${qs.toString()}`;
  };

  const buildSiaHref = (lesson: LessonItem) => {
    const qs = new URLSearchParams({ sia: lesson.challengeSlug || 'open' });
    return `/dashboard?${qs.toString()}`;
  };

  // Loading & auth gate
  if (authLoading || !user) {
    return (
      <div className="min-h-screen bg-[#F4F7FA] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-9 h-9 border-[3px] border-[#007B3D] border-t-transparent rounded-full animate-spin" />
          <span className="text-xs font-semibold text-slate-600">Duke hapur mësimin...</span>
        </div>
      </div>
    );
  }

  // Maintenance gate (njësoj si /dashboard)
  const blockedByMaintenance = Boolean(maintenance?.maintenanceEnabled && !isAdmin && !isTester);
  if (blockedByMaintenance) {
    return (
      <div className="min-h-screen bg-[#F4F7FA] flex items-center justify-center p-4">
        <div className="w-full max-w-lg bg-white border border-amber-300 rounded-2xl shadow-lg p-7 text-center space-y-4">
          <div className="inline-flex px-3 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold uppercase">
            🛠 Mirëmbajtje Aktive
          </div>
          <h1 className="text-xl font-extrabold text-[#0B253A]">Platforma po bën rregullime</h1>
          <p className="text-xs text-slate-600 leading-relaxed">
            {maintenance?.maintenanceMessage ||
              'Vetëm Administratori dhe Testerët mund të hyjnë derisa rregullimet të përfundojnë.'}
          </p>
          <div className="flex items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => void refreshMaintenance()}
              className="px-4 py-2 rounded-xl bg-[#007B3D] text-white text-xs font-bold"
            >
              ↻ Kontrollo përsëri
            </button>
            <button
              type="button"
              onClick={logout}
              className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold"
            >
              Dil
            </button>
          </div>
        </div>
      </div>
    );
  }

  const diffBadge = activeLesson ? getDifficultyBadgeStyles(activeLesson.difficulty) : '';
  const teamMeta = activeLesson?.targetTeam ? TEAM_META[activeLesson.targetTeam] : null;
  const activeStep = sections[activeStepIdx] || sections[0] || null;
  const hasResources = Boolean(activeLesson && (activeLesson.hasPdf || activeLesson.links.length > 0));

  return (
    <div className="min-h-screen bg-[#F4F7FA] flex flex-col">
      {/* Sticky Explorer Top Bar (stili IDE / Protocol Explorer) */}
      <header className="sticky top-0 z-40 bg-[#0B253A] text-white border-b border-slate-800 shadow-sm">
        <div className="h-0.5 w-full bg-gradient-to-r from-[#007B3D] via-[#049FD9] to-[#00B55E]" />
        <div className="h-14 px-3 sm:px-5 flex md:grid md:grid-cols-[1fr_auto_1fr] items-center justify-between gap-3">
          {/* Left: Sidebar toggle + Back */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 justify-self-start">
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              className="lg:hidden px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold shrink-0"
              aria-label="Hap listën e mësimeve"
            >
              ☰
            </button>

            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold transition-colors shrink-0"
            >
              <span>←</span>
              <span className="hidden sm:inline">Dashboard</span>
            </Link>
          </div>

          {/* Center: 5 butonat kryesorë në qendër */}
          <nav
            aria-label="Seksionet e mësimit"
            className="hidden md:flex items-center gap-1 p-1 rounded-xl bg-white/10 border border-white/10 justify-self-center"
          >
            {MAIN_SECTION_TABS.map((tab) => {
              const active = mainSection === tab.key;
              const sec = activeLesson?.sections;
              const isDone =
                tab.key === 'CURRICULUM'
                  ? Boolean(sec?.curriculum.done)
                  : tab.key === 'WIKI'
                  ? Boolean(sec?.wiki.active && sec?.wiki.done)
                  : tab.key === 'TUTORIALS'
                  ? Boolean(sec?.tutorial.done)
                  : tab.key === 'EXERCISES'
                  ? Boolean(sec?.exercises.active && sec?.exercises.done)
                  : Boolean(sec?.quiz.active && sec?.quiz.done);
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setMainSection(tab.key)}
                  className={clsx(
                    'inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-lg transition-all whitespace-nowrap',
                    active
                      ? 'bg-[#049FD9] text-[#0B253A] shadow-sm'
                      : 'text-slate-200 hover:bg-white/10 hover:text-white'
                  )}
                >
                  <span>{tab.icon}</span>
                  <span>{tab.label}</span>
                  {isDone && (
                    <span
                      className={clsx(
                        'text-[10px] font-extrabold',
                        active ? 'text-[#0B253A]' : 'text-emerald-300'
                      )}
                    >
                      ✓
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right: Progress + Prev/Next + Actions */}
          <div className="flex items-center gap-2 shrink-0 justify-self-end">
            {lessons.length > 0 && (
              <div className="hidden xl:flex items-center gap-2.5 px-3 py-1 rounded-lg bg-white/5 border border-white/10">
                <div className="w-20 h-1.5 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full bg-[#00B55E] transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <span className="text-[11px] font-mono text-emerald-300 font-bold">
                  {completedCount}/{lessons.length}
                </span>
              </div>
            )}

            <div className="hidden sm:flex items-center rounded-lg border border-white/15 overflow-hidden">
              <button
                type="button"
                disabled={!prevLesson}
                onClick={() => prevLesson && router.push(`/lessons/${prevLesson.id}`)}
                className="px-2.5 py-1.5 text-xs font-bold hover:bg-white/10 disabled:opacity-35 disabled:cursor-not-allowed"
                title={prevLesson ? `Mëparshmi: ${prevLesson.title}` : 'Nuk ka mësim më të hershëm'}
              >
                ‹
              </button>
              <button
                type="button"
                disabled={!nextLesson}
                onClick={() => nextLesson && router.push(`/lessons/${nextLesson.id}`)}
                className="px-2.5 py-1.5 text-xs font-bold border-l border-white/15 hover:bg-white/10 disabled:opacity-35 disabled:cursor-not-allowed"
                title={nextLesson ? `Tjetri: ${nextLesson.title}` : 'Ky është mësimi i fundit'}
              >
                ›
              </button>
            </div>

            {activeLesson && (
              <>
                <button
                  type="button"
                  disabled={togglingComplete}
                  onClick={() => void handleToggleComplete()}
                  className={clsx(
                    'text-xs font-bold px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50',
                    activeLesson.curriculumRead
                      ? 'bg-[#007B3D] text-white hover:bg-emerald-700'
                      : 'bg-white/10 text-white hover:bg-white/20 border border-white/20'
                  )}
                  title="Shëno ose hiq statusin e leximit për seksionin Kurrikula"
                >
                  {activeLesson.curriculumRead ? '✓ Kurrikula' : 'Shëno Kurrikulën'}
                </button>
                <Link
                  href={buildChallengeHref(activeLesson)}
                  className="hidden sm:inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-lg bg-[#049FD9] hover:bg-sky-500 text-[#0B253A] transition-colors"
                >
                  <span>🎯</span>
                  <span>Provo Sfidën</span>
                </Link>
              </>
            )}
          </div>
        </div>

        {/* Rreshti mobile/tablet për 5 butonat kryesorë (qendërzuar pa prerje në scroll) */}
        <nav
          aria-label="Seksionet e mësimit"
          className="md:hidden px-3 pb-2.5 overflow-x-auto"
        >
          <div className="flex items-center gap-1.5 w-fit mx-auto">
            {MAIN_SECTION_TABS.map((tab) => {
              const active = mainSection === tab.key;
              const sec = activeLesson?.sections;
              const isDone =
                tab.key === 'CURRICULUM'
                  ? Boolean(sec?.curriculum.done)
                  : tab.key === 'WIKI'
                  ? Boolean(sec?.wiki.active && sec?.wiki.done)
                  : tab.key === 'TUTORIALS'
                  ? Boolean(sec?.tutorial.done)
                  : tab.key === 'EXERCISES'
                  ? Boolean(sec?.exercises.active && sec?.exercises.done)
                  : Boolean(sec?.quiz.active && sec?.quiz.done);
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setMainSection(tab.key)}
                  className={clsx(
                    'inline-flex items-center gap-1 text-xs font-bold px-3 py-1.5 rounded-lg whitespace-nowrap shrink-0 transition-all',
                    active
                      ? 'bg-[#049FD9] text-[#0B253A]'
                      : 'bg-white/10 text-slate-200 hover:bg-white/20'
                  )}
                >
                  <span>{tab.icon}</span>
                  <span>{tab.label}</span>
                  {isDone && (
                    <span
                      className={clsx(
                        'text-[10px] font-extrabold',
                        active ? 'text-[#0B253A]' : 'text-emerald-300'
                      )}
                    >
                      ✓
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      {/* Main 3-Panel Workspace */}
      <div className="flex-1 flex relative">
        {/* Mobile backdrop */}
        {sidebarOpen && (
          <div
            className="fixed inset-0 z-30 bg-slate-900/50 lg:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        {/* LEFT PANEL: Curriculum Explorer Sidebar */}
        <aside
          className={clsx(
            'fixed lg:sticky top-[58px] left-0 z-30 h-[calc(100vh-58px)] w-72 bg-white border-r border-slate-200 flex flex-col transition-transform duration-200 lg:translate-x-0 shrink-0',
            sidebarOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
          )}
        >
          <div className="p-3.5 border-b border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                Kurrikula · Mësimet
              </span>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                {progressPct}%
              </span>
            </div>
            <input
              type="text"
              value={sidebarSearch}
              onChange={(e) => setSidebarSearch(e.target.value)}
              placeholder="Filtro mësimet..."
              className="w-full text-xs border border-slate-200 rounded-lg px-3 py-1.5 bg-slate-50 focus:bg-white focus:border-[#049FD9] transition-colors"
            />
          </div>

          <nav className="flex-1 overflow-y-auto p-2.5 space-y-4">
            {groupedLessons.length === 0 ? (
              <div className="text-xs text-slate-400 text-center py-8">
                Asnjë mësim nuk përputhet.
              </div>
            ) : (
              groupedLessons.map(([category, items]) => (
                <div key={category} className="space-y-1">
                  <div className="px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 flex items-center justify-between">
                    <span className="truncate">{category}</span>
                    <span className="font-mono text-slate-400">
                      {items.filter((i) => i.isCompleted).length}/{items.length}
                    </span>
                  </div>
                  {items.map((item) => {
                    const isActive = item.id === lessonId;
                    return (
                      <Link
                        key={item.id}
                        href={`/lessons/${item.id}`}
                        className={clsx(
                          'group flex items-start gap-2.5 px-2.5 py-2 rounded-xl text-xs transition-all border',
                          isActive
                            ? 'bg-sky-50 border-sky-200 text-[#0B253A] font-bold shadow-xs'
                            : 'border-transparent text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                        )}
                      >
                        <span
                          className={clsx(
                            'mt-0.5 w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold shrink-0 border',
                            item.isCompleted
                              ? 'bg-emerald-500 border-emerald-500 text-white'
                              : isActive
                              ? 'border-[#049FD9] bg-white text-[#049FD9]'
                              : 'border-slate-300 bg-white'
                          )}
                        >
                          {item.isCompleted ? '✓' : ''}
                        </span>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="leading-snug line-clamp-2">{item.title}</div>
                          <div className="flex items-center gap-1.5 text-[10px] text-slate-400 font-normal">
                            <span
                              className={clsx('w-1.5 h-1.5 rounded-full', getDifficultyDot(item.difficulty))}
                            />
                            <span>{item.difficulty}</span>
                            {typeof item.progressPercent === 'number' && (
                              <span
                                className={clsx(
                                  'font-mono font-bold',
                                  item.isCompleted ? 'text-emerald-600' : 'text-sky-600'
                                )}
                              >
                                · {item.progressPercent}%
                              </span>
                            )}
                            {item.hasPdf && <span>· PDF</span>}
                            {item.challengeSlug && <span>· Lab</span>}
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              ))
            )}
          </nav>

          <div className="p-3 border-t border-slate-200 bg-slate-50/70">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 mb-1.5">
              <span>Progresi total</span>
              <span className="font-mono text-[#007B3D]">
                {completedCount}/{lessons.length}
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
              <div
                className="h-full bg-[#007B3D] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </aside>

        {/* CENTER STAGE + RIGHT INSPECTOR */}
        <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 py-6">
          {loading ? (
            <div className="max-w-4xl mx-auto bg-white border border-slate-200 rounded-2xl p-12 text-center space-y-3">
              <div className="w-8 h-8 border-[3px] border-[#007B3D] border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-xs font-semibold text-slate-500">Duke ngarkuar materialin teorik...</p>
            </div>
          ) : error || !activeLesson ? (
            <div className="max-w-2xl mx-auto bg-white border border-amber-200 rounded-2xl p-8 text-center space-y-4 shadow-sm">
              <div className="text-3xl">📚</div>
              <h1 className="text-lg font-extrabold text-[#0B253A]">
                Mësimi nuk u ngarkua
              </h1>
              <p className="text-xs text-slate-600">{error || 'Mësimi nuk ekziston.'}</p>
              <div className="flex items-center justify-center gap-2">
                <Link
                  href="/dashboard"
                  className="px-4 py-2 rounded-xl bg-[#0B253A] text-white text-xs font-bold"
                >
                  ← Kthehu te Dashboard
                </Link>
                <button
                  type="button"
                  onClick={() => void loadLessonWorkspace()}
                  className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-bold"
                >
                  ↻ Provo përsëri
                </button>
              </div>
            </div>
          ) : (
            <div className="max-w-[1280px] mx-auto grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_290px] gap-6 items-start">
              {/* CENTER: Structured Lesson Stage */}
              <article className="min-w-0 space-y-5">
                {rewardNotice && (
                  <div className="bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-bold rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 shadow-sm">
                    <span>{rewardNotice}</span>
                    <Link
                      href={buildChallengeHref(activeLesson)}
                      className="px-3 py-1 rounded-lg bg-[#007B3D] text-white hover:bg-emerald-700"
                    >
                      🎯 Hap Sfidën →
                    </Link>
                  </div>
                )}

                {actionError && (
                  <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold rounded-xl px-4 py-2.5">
                    {actionError}
                  </div>
                )}

                {/* Lesson Hero Card */}
                <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-academy-sm">
                  <div className="h-1.5 w-full bg-gradient-to-r from-[#0B253A] via-[#049FD9] to-[#007B3D]" />
                  <div className="p-5 sm:p-7 space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wide px-2.5 py-0.5 rounded-full bg-sky-50 text-[#005073] border border-sky-200">
                        {activeLesson.category}
                      </span>
                      <span
                        className={clsx(
                          'text-[11px] font-bold uppercase px-2.5 py-0.5 rounded-full border',
                          diffBadge
                        )}
                      >
                        {activeLesson.difficulty}
                      </span>
                      {teamMeta && (
                        <span
                          className={clsx(
                            'text-[11px] font-bold px-2.5 py-0.5 rounded-full border',
                            teamMeta.badge
                          )}
                        >
                          {teamMeta.shortLabel}
                        </span>
                      )}
                      <span className="text-[11px] font-semibold text-slate-400">
                        · ~{readMinutes} min lexim
                      </span>
                      {activeLesson.isCompleted && (
                        <span className="ml-auto text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                          ✓ E përfunduar
                        </span>
                      )}
                    </div>

                    <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0B253A] tracking-tight leading-tight">
                      {activeLesson.title}
                    </h1>

                    {activeLesson.summary && (
                      <p className="text-sm text-slate-600 leading-relaxed max-w-3xl">
                        {activeLesson.summary}
                      </p>
                    )}

                    {/* Progresi i mësimit (pragu strikt >75% -> +100 pikë & hap sfidën) */}
                    <div className="pt-2 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-slate-700">
                          {activeLesson.rewardAwarded
                            ? '🏆 Fituat +100 pikë — Sfida është e hapur!'
                            : activeLesson.isUnlocked
                            ? '✓ Kaluat pragun >75% — Sfida është e hapur!'
                            : 'Progresi i mësimit (duhet mbi 75% për +100 pikë & hapjen e sfidës)'}
                        </span>
                        <span
                          className={clsx(
                            'font-mono font-extrabold',
                            activeLesson.isUnlocked ? 'text-[#007B3D]' : 'text-[#005073]'
                          )}
                        >
                          {activeLesson.progressPercent ?? 0}%
                        </span>
                      </div>
                      <div className="relative h-2.5 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={clsx(
                            'h-full transition-all duration-300',
                            activeLesson.isUnlocked ? 'bg-[#007B3D]' : 'bg-[#049FD9]'
                          )}
                          style={{
                            width: `${Math.max(0, Math.min(100, activeLesson.progressPercent ?? 0))}%`,
                          }}
                        />
                        <div
                          className="absolute top-0 bottom-0 w-0.5 bg-amber-500"
                          style={{ left: '75%' }}
                          title="Pragu për shpërblim & hapje sfide: >75%"
                        />
                      </div>
                    </div>

                    {/* View Switcher (shfaqet vetëm te Kurrikula) */}
                    {mainSection === 'CURRICULUM' && (
                      <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                        <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200">
                          <button
                            type="button"
                            onClick={() => setViewMode('THEORY')}
                            className={clsx(
                              'text-xs font-bold px-3.5 py-1.5 rounded-lg transition-all',
                              viewMode === 'THEORY'
                                ? 'bg-[#0B253A] text-white shadow-sm'
                                : 'text-slate-600 hover:text-slate-900'
                            )}
                          >
                            📖 Teoria
                          </button>
                          <button
                            type="button"
                            onClick={() => setViewMode('STEPS')}
                            className={clsx(
                              'text-xs font-bold px-3.5 py-1.5 rounded-lg transition-all',
                              viewMode === 'STEPS'
                                ? 'bg-[#0B253A] text-white shadow-sm'
                                : 'text-slate-600 hover:text-slate-900'
                            )}
                          >
                            🧭 Hap pas hapi
                            {sections.length > 0 && (
                              <span className="ml-1.5 font-mono text-[10px] opacity-80">
                                {sections.length}
                              </span>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setViewMode('RESOURCES')}
                            className={clsx(
                              'text-xs font-bold px-3.5 py-1.5 rounded-lg transition-all',
                              viewMode === 'RESOURCES'
                                ? 'bg-[#0B253A] text-white shadow-sm'
                                : 'text-slate-600 hover:text-slate-900'
                            )}
                          >
                            📄 PDF &amp; Burime
                          </button>
                        </div>

                        {activeLesson.challengeName && (
                          <Link
                            href={buildChallengeHref(activeLesson)}
                            className="text-xs font-bold text-[#005073] hover:text-[#0B253A] inline-flex items-center gap-1.5"
                          >
                            <span>🎯 Sfida: {activeLesson.challengeName}</span>
                            <span>→</span>
                          </Link>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* SEKSIONI 1: KURRIKULA (Teoria / Hap pas hapi / PDF & Burime) */}
                {mainSection === 'CURRICULUM' && (
                  <>
                {/* VIEW 1: Full Theory Reader */}
                {viewMode === 'THEORY' && (
                  <div
                    id="sec-intro"
                    className="scroll-mt-24 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-academy-sm"
                  >
                    <LessonMarkdownBody content={activeLesson.content} />
                  </div>
                )}

                {/* VIEW 2: Interactive Step-by-Step Explorer (Protocol Explorer / OS Visualized style) */}
                {viewMode === 'STEPS' && (
                  <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-academy-sm">
                    {/* Timeline / Stepper Bar */}
                    <div className="bg-[#0B1929] text-white px-5 py-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-mono px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 font-bold">
                            HAPI {sections.length > 0 ? activeStepIdx + 1 : 0} / {sections.length}
                          </span>
                          <span className="font-bold text-slate-100 truncate">
                            {activeStep?.title || 'Përmbajtja'}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={activeStepIdx <= 0}
                            onClick={() => setActiveStepIdx((i) => Math.max(0, i - 1))}
                            className="px-3 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold disabled:opacity-35"
                          >
                            ← Prapa
                          </button>
                          <button
                            type="button"
                            disabled={activeStepIdx >= sections.length - 1}
                            onClick={() =>
                              setActiveStepIdx((i) => Math.min(sections.length - 1, i + 1))
                            }
                            className="px-3 py-1 rounded-lg bg-[#049FD9] hover:bg-sky-400 text-[#0B253A] text-xs font-bold disabled:opacity-35"
                          >
                            Para →
                          </button>
                          <button
                            type="button"
                            onClick={() => setActiveStepIdx(0)}
                            className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold"
                            title="Fillo nga hapi i parë"
                          >
                            ↺
                          </button>
                        </div>
                      </div>

                      {/* Step progress pills */}
                      {sections.length > 1 && (
                        <div className="flex items-center gap-1.5">
                          {sections.map((s, idx) => (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => setActiveStepIdx(idx)}
                              title={`${idx + 1}. ${s.title}`}
                              className={clsx(
                                'h-2 rounded-full transition-all flex-1',
                                idx === activeStepIdx
                                  ? 'bg-[#049FD9]'
                                  : idx < activeStepIdx
                                  ? 'bg-emerald-500/80'
                                  : 'bg-white/15 hover:bg-white/30'
                              )}
                            />
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="p-6 sm:p-8 min-h-[260px] space-y-4">
                      {activeStep ? (
                        <>
                          <h2 className="text-xl font-extrabold text-[#0B253A] flex items-center gap-2.5">
                            <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-sky-100 text-[#005073] font-mono text-xs font-bold">
                              {activeStepIdx + 1}
                            </span>
                            <span>{activeStep.title}</span>
                          </h2>
                          {activeStep.body ? (
                            <LessonMarkdownBody content={activeStep.body} />
                          ) : (
                            <p className="text-xs text-slate-500">
                              Kalo te hapi tjetër për të vazhduar me detajet e këtij seksioni.
                            </p>
                          )}
                        </>
                      ) : (
                        <p className="text-sm text-slate-500">Ky mësim nuk ka seksione të ndara.</p>
                      )}
                    </div>
                  </div>
                )}

                {/* VIEW 3: PDF Preview & External Resources */}
                {viewMode === 'RESOURCES' && (
                  <div className="space-y-4">
                    {activeLesson.hasPdf && (
                      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-academy-sm">
                        <div className="px-5 py-3.5 bg-rose-50/70 border-b border-rose-200 flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="text-xs font-extrabold text-rose-900">
                              📄 {activeLesson.pdfFileName}
                            </div>
                            <div className="text-[11px] text-rose-700">
                              Madhësia: {formatBytes(activeLesson.pdfSizeBytes)}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={openingPdf}
                              onClick={() => void handleOpenPdf(false)}
                              className="text-xs font-bold px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white"
                            >
                              Hap në tab të ri
                            </button>
                            <button
                              type="button"
                              disabled={openingPdf}
                              onClick={() => void handleOpenPdf(true)}
                              className="text-xs font-bold px-3 py-1.5 rounded-lg bg-white border border-rose-300 text-rose-700 hover:bg-rose-50"
                            >
                              Shkarko PDF
                            </button>
                          </div>
                        </div>

                        {pdfPreviewLoading ? (
                          <div className="p-10 text-center text-xs text-slate-500">
                            Duke ngarkuar dokumentin PDF...
                          </div>
                        ) : pdfPreviewError ? (
                          <div className="p-6 text-center text-xs text-rose-600">
                            {pdfPreviewError}
                          </div>
                        ) : pdfPreviewUrl ? (
                          <iframe
                            src={pdfPreviewUrl}
                            title={activeLesson.pdfFileName || 'PDF'}
                            className="w-full h-[640px] bg-slate-100"
                          />
                        ) : null}
                      </div>
                    )}

                    <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-academy-sm space-y-3">
                      <h3 className="text-sm font-extrabold text-[#0B253A]">
                        🔗 Burime &amp; Lexime Shtesë
                      </h3>
                      {activeLesson.links.length > 0 ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {activeLesson.links.map((link, idx) => (
                            <a
                              key={idx}
                              href={link.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-3 rounded-xl border border-slate-200 hover:border-[#049FD9] hover:bg-sky-50/40 transition-all flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-[#0B253A] truncate">
                                  {link.label}
                                </div>
                                <div className="text-[10px] text-slate-400 truncate font-mono">
                                  {link.url}
                                </div>
                              </div>
                              <span className="text-[#049FD9] font-bold shrink-0">↗</span>
                            </a>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-500">
                          {hasResources
                            ? 'Nuk ka linqe të jashtme shtesë për këtë mësim.'
                            : 'Nuk ka PDF apo linqe të jashtme për këtë mësim.'}
                        </p>
                      )}
                    </div>
                  </div>
                )}
                  </>
                )}

                {/* SEKSIONI 2: WIKI */}
                {mainSection === 'WIKI' && (
                  <LessonWikiPanel lessonId={activeLesson.id} isAdmin={isAdmin} />
                )}

                {/* SEKSIONI 3: TUTORIALE (Animacione me vektorë SVG) */}
                {mainSection === 'TUTORIALS' && (
                  <LessonTutorialPlayer
                    lessonId={activeLesson.id}
                    category={activeLesson.category}
                    challengeSlug={activeLesson.challengeSlug}
                  />
                )}

                {/* SEKSIONI 4: USHTRIME (Përllogaritje & Syntax Check) */}
                {mainSection === 'EXERCISES' && (
                  <LessonExercisesPanel
                    lessonId={activeLesson.id}
                    onProgressUpdated={(progress, rewarded) =>
                      applyProgressUpdate(progress, rewarded)
                    }
                  />
                )}

                {/* SEKSIONI 5: TEST (Pyetje me alternativa) */}
                {mainSection === 'TEST' && (
                  <LessonQuizPanel
                    lessonId={activeLesson.id}
                    onProgressUpdated={(progress, rewarded) =>
                      applyProgressUpdate(progress, rewarded)
                    }
                  />
                )}

                {/* Bottom Lesson Navigation Bar */}
                <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-academy-sm flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                  {prevLesson ? (
                    <Link
                      href={`/lessons/${prevLesson.id}`}
                      className="flex-1 sm:max-w-[260px] p-3 rounded-xl border border-slate-200 hover:border-[#049FD9] hover:bg-sky-50/40 transition-all"
                    >
                      <div className="text-[10px] font-bold uppercase text-slate-400">
                        ← Mësimi i mëparshëm
                      </div>
                      <div className="text-xs font-bold text-[#0B253A] truncate mt-0.5">
                        {prevLesson.title}
                      </div>
                    </Link>
                  ) : (
                    <div className="hidden sm:block" />
                  )}

                  <button
                    type="button"
                    disabled={togglingComplete}
                    onClick={() => void handleToggleComplete()}
                    className={clsx(
                      'px-5 py-2.5 rounded-xl text-xs font-bold border transition-colors shrink-0',
                      activeLesson.curriculumRead
                        ? 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700'
                        : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
                    )}
                    title="Shëno ose hiq statusin e leximit për seksionin Kurrikula"
                  >
                    {activeLesson.curriculumRead
                      ? '✓ Kurrikula e shënuar e lexuar'
                      : 'Shëno Kurrikulën si të lexuar'}
                  </button>

                  {nextLesson ? (
                    <Link
                      href={`/lessons/${nextLesson.id}`}
                      className="flex-1 sm:max-w-[260px] p-3 rounded-xl border border-slate-200 hover:border-[#007B3D] hover:bg-emerald-50/40 transition-all text-right"
                    >
                      <div className="text-[10px] font-bold uppercase text-slate-400">
                        Mësimi tjetër →
                      </div>
                      <div className="text-xs font-bold text-[#0B253A] truncate mt-0.5">
                        {nextLesson.title}
                      </div>
                    </Link>
                  ) : (
                    <Link
                      href={buildChallengeHref(activeLesson)}
                      className="flex-1 sm:max-w-[260px] p-3 rounded-xl bg-[#0B253A] hover:bg-[#133856] text-white transition-all text-right"
                    >
                      <div className="text-[10px] font-bold uppercase text-sky-300">
                        Përfundove teoritë!
                      </div>
                      <div className="text-xs font-bold mt-0.5">🎯 Shko te Sfidat →</div>
                    </Link>
                  )}
                </div>
              </article>

              {/* RIGHT PANEL: Inspector (Outline + Linked Lab + PDF + Sia AI) */}
              <aside className="space-y-4 xl:sticky xl:top-[82px]">
                {/* Table of Contents */}
                {sections.length > 0 && (
                  <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-academy-sm space-y-2.5">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                      Në këtë mësim
                    </div>
                    <ul className="space-y-1">
                      {sections.map((s, idx) => (
                        <li key={s.id}>
                          <button
                            type="button"
                            onClick={() => jumpToSection(s.id, idx)}
                            className={clsx(
                              'w-full text-left text-xs px-2.5 py-1.5 rounded-lg transition-colors line-clamp-2',
                              s.level === 3 && 'pl-5 text-[11px]',
                              viewMode === 'STEPS' && idx === activeStepIdx
                                ? 'bg-sky-50 text-[#005073] font-bold'
                                : 'text-slate-600 hover:bg-slate-50 hover:text-[#0B253A]'
                            )}
                          >
                            {s.title}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Linked Challenge Inspector Card */}
                <div className="bg-[#0B253A] text-white rounded-2xl p-4 shadow-sm space-y-3">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
                    🎯 Laboratori Praktik
                  </div>
                  <p className="text-xs text-slate-200 leading-relaxed">
                    {activeLesson.challengeName
                      ? `Ky mësim lidhet direkt me sfidën "${activeLesson.challengeName}".`
                      : `Praktiko konceptet e kategorisë "${activeLesson.category}" në laboratorët live.`}
                  </p>
                  <Link
                    href={buildChallengeHref(activeLesson)}
                    className="block w-full text-center text-xs font-bold px-3 py-2 rounded-xl bg-[#007B3D] hover:bg-emerald-600 text-white transition-colors"
                  >
                    Provo Sfidën →
                  </Link>
                </div>

                {/* Quick PDF Card */}
                {activeLesson.hasPdf && (
                  <div className="bg-white border border-rose-200 rounded-2xl p-4 shadow-academy-sm space-y-2.5">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-rose-700">
                      📄 Skedar PDF
                    </div>
                    <div className="text-xs font-mono text-slate-700 truncate">
                      {activeLesson.pdfFileName}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {formatBytes(activeLesson.pdfSizeBytes)}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setMainSection('CURRICULUM');
                          setViewMode('RESOURCES');
                        }}
                        className="flex-1 text-xs font-bold py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white"
                      >
                        Shiko
                      </button>
                      <button
                        type="button"
                        disabled={openingPdf}
                        onClick={() => void handleOpenPdf(true)}
                        className="flex-1 text-xs font-bold py-1.5 rounded-lg border border-rose-300 text-rose-700 hover:bg-rose-50"
                      >
                        Shkarko
                      </button>
                    </div>
                  </div>
                )}

                {/* Quick External Links */}
                {activeLesson.links.length > 0 && (
                  <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-academy-sm space-y-2">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                      🔗 Referenca
                    </div>
                    <div className="space-y-1.5">
                      {activeLesson.links.map((l, idx) => (
                        <a
                          key={idx}
                          href={l.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block text-xs font-semibold text-[#005073] hover:text-[#0B253A] truncate"
                        >
                          {l.label} ↗
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {/* Sia AI Context Link */}
                <div className="bg-emerald-50/80 border border-emerald-200 rounded-2xl p-4 space-y-2.5">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800">
                    🤖 Mentori Sia AI
                  </div>
                  <p className="text-[11.5px] text-emerald-900 leading-relaxed">
                    {activeLesson.shareWithSia
                      ? 'Sia AI e njeh këtë mësim dhe mund të ta shpjegojë me shembuj të thjeshtë.'
                      : 'Pyet Sia AI për konceptet e sigurisë që lidhen me këtë temë.'}
                  </p>
                  <Link
                    href={buildSiaHref(activeLesson)}
                    className="block w-full text-center text-xs font-bold px-3 py-2 rounded-xl bg-white border border-emerald-300 text-emerald-800 hover:bg-emerald-100 transition-colors"
                  >
                    Pyet Sia AI →
                  </Link>
                </div>
              </aside>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
