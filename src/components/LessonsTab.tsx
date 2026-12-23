'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { toggleLessonComplete, type LessonItem, type LessonProgressSummary } from '@/lib/lessonsApi';
import { getDifficultyBadgeStyles } from '@/lib/difficulty';
import { TEAM_META } from '@/lib/teamMeta';
import { estimateReadingMinutes } from './LessonMarkdown';

interface LessonsTabProps {
  lessons: LessonItem[];
  isLoading: boolean;
  error: string | null;
  onLessonUpdated: (lessonId: string, isCompleted: boolean, progress?: LessonProgressSummary) => void;
  onGoToChallenges: (category?: string, challengeSlug?: string | null) => void;
  onRetry: () => void;
}

function formatBytes(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// Pamja e listës së mësimeve brenda tab-it "📚 Mësimet" në Dashboard.
// Klikimi "Lexo Mësimin" hap faqen e dedikuar /lessons/[id] (stili Protocol Explorer / OS Visualized).
export default function LessonsTab({
  lessons,
  isLoading,
  error,
  onLessonUpdated,
  onGoToChallenges,
  onRetry,
}: LessonsTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const l of lessons) {
      if (l.category) set.add(l.category);
    }
    return ['ALL', ...Array.from(set).sort()];
  }, [lessons]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return lessons.filter((l) => {
      if (categoryFilter !== 'ALL' && l.category !== categoryFilter) return false;
      if (onlyUnread && l.isCompleted) return false;
      if (!q) return true;
      return (
        l.title.toLowerCase().includes(q) ||
        l.summary.toLowerCase().includes(q) ||
        l.category.toLowerCase().includes(q) ||
        (l.challengeName || '').toLowerCase().includes(q) ||
        (l.challengeSlug || '').toLowerCase().includes(q)
      );
    });
  }, [lessons, searchQuery, categoryFilter, onlyUnread]);

  const completedCount = useMemo(
    () => lessons.filter((l) => l.isCompleted || l.isUnlocked).length,
    [lessons]
  );
  const rewardedCount = useMemo(
    () => lessons.filter((l) => l.rewardAwarded).length,
    [lessons]
  );
  const progressPct = lessons.length > 0 ? Math.round((completedCount / lessons.length) * 100) : 0;

  const handleToggleComplete = async (lesson: LessonItem) => {
    setTogglingId(lesson.id);
    setActionError(null);
    try {
      const targetRead = !lesson.curriculumRead;
      const res = await toggleLessonComplete(lesson.id, targetRead);
      onLessonUpdated(lesson.id, res.isCompleted, res.progress);
    } catch (err: any) {
      setActionError(err?.response?.data?.error || 'Nuk u përditësua statusi i mësimit.');
    } finally {
      setTogglingId(null);
    }
  };

  if (isLoading && lessons.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
        Duke ngarkuar materialet teorike...
      </div>
    );
  }

  if (error && lessons.length === 0) {
    return (
      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-bold text-amber-900">
            📚 Materialet teorike nuk u ngarkuan për momentin
          </h3>
          <p className="text-xs text-amber-800 mt-1">{error}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onRetry}
            className="text-xs font-bold px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white"
          >
            Provo përsëri
          </button>
          <button
            type="button"
            onClick={() => onGoToChallenges()}
            className="text-xs font-bold px-3.5 py-2 rounded-xl bg-[#0B253A] hover:bg-[#133856] text-white"
          >
            🎯 Shko te Sfidat
          </button>
        </div>
      </div>
    );
  }

  return (
    <section className="space-y-4">
      {/* Header & Progress */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-academy-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-lg font-extrabold text-[#0B253A]">
            📚 Materiale Teorike &amp; Mësime
          </h2>
          <p className="text-xs text-slate-600">
            Lexo Kurrikulën, Wiki &amp; Tutorialet dhe zgjidh Ushtrimet/Testin. Kur progresi kalon <strong>75%</strong>, fiton <strong>+100 pikë</strong> (1 herë për mësim) dhe hapet sfida!
          </p>
        </div>

        <div className="flex items-center gap-4">
          <div className="w-52">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 mb-1">
              <span>Përfunduar (&gt;75%)</span>
              <span className="font-mono text-[#007B3D]">
                {completedCount}/{lessons.length} ({progressPct}%)
              </span>
            </div>
            <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full bg-[#007B3D] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            {rewardedCount > 0 && (
              <div className="text-[10px] font-bold text-amber-700 mt-1 text-right">
                🏆 +{rewardedCount * 100} pikë të fituara
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => onGoToChallenges()}
            className="shrink-0 text-xs font-bold px-4 py-2 rounded-xl bg-[#0B253A] hover:bg-[#133856] text-white transition-colors"
          >
            🎯 Kalo te Sfidat →
          </button>
        </div>
      </div>

      {actionError && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold rounded-xl px-4 py-2.5">
          {actionError}
        </div>
      )}

      {/* Search & Filters */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-academy-sm flex flex-col md:flex-row md:items-center gap-3">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Kërko sipas titullit, kategorisë ose sfidës..."
          className="flex-1 text-xs border border-slate-200 rounded-xl px-3.5 py-2 focus:outline-none focus:ring-2 focus:ring-[#005073]/25"
        />

        <div className="flex flex-wrap items-center gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={clsx(
                'text-[11px] font-bold px-3 py-1.5 rounded-lg border transition-colors',
                categoryFilter === cat
                  ? 'bg-[#005073] text-white border-[#005073]'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              )}
            >
              {cat === 'ALL' ? 'Të gjitha' : cat}
            </button>
          ))}
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 shrink-0 cursor-pointer">
          <input
            type="checkbox"
            checked={onlyUnread}
            onChange={(e) => setOnlyUnread(e.target.checked)}
            className="rounded border-slate-300"
          />
          <span>Vetëm të palexuara</span>
        </label>
      </div>

      {/* Lessons Grid */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center text-sm text-slate-500">
          Nuk u gjet asnjë mësim për filtrat e zgjedhur.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((lesson) => {
            const diffBadge = getDifficultyBadgeStyles(lesson.difficulty);
            const teamMeta = lesson.targetTeam ? TEAM_META[lesson.targetTeam] : null;
            const readMins = estimateReadingMinutes(lesson.content);
            const lessonPct = Math.max(0, Math.min(100, lesson.progressPercent ?? (lesson.isCompleted ? 100 : 0)));
            const unlocked = Boolean(lesson.isUnlocked || lesson.isCompleted || lesson.rewardAwarded);
            return (
              <div
                key={lesson.id}
                className={clsx(
                  'bg-white border rounded-2xl p-5 shadow-academy-sm flex flex-col gap-3 transition-all hover:shadow-md hover:border-[#049FD9]/50',
                  unlocked ? 'border-emerald-200' : 'border-slate-200'
                )}
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-sky-50 text-[#005073] border border-sky-200">
                    {lesson.category}
                  </span>
                  <span
                    className={clsx(
                      'text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border',
                      diffBadge
                    )}
                  >
                    {lesson.difficulty}
                  </span>
                  {teamMeta && (
                    <span
                      className={clsx(
                        'text-[10px] font-bold px-2 py-0.5 rounded-full border',
                        teamMeta.badge
                      )}
                    >
                      {teamMeta.shortLabel}
                    </span>
                  )}
                  {lesson.rewardAwarded ? (
                    <span className="ml-auto text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-300">
                      🏆 +100 pikë
                    </span>
                  ) : unlocked ? (
                    <span className="ml-auto text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                      ✓ Sfida u hap
                    </span>
                  ) : null}
                </div>

                <div>
                  <Link
                    href={`/lessons/${lesson.id}`}
                    className="block text-sm font-extrabold text-[#0B253A] hover:text-[#005073] leading-snug transition-colors"
                  >
                    {lesson.title}
                  </Link>
                  {lesson.summary && (
                    <p className="text-xs text-slate-600 mt-1.5 line-clamp-3 leading-relaxed">
                      {lesson.summary}
                    </p>
                  )}
                </div>

                {/* Shiriti i progresit për mësim (pragu >75%) */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px] font-bold">
                    <span className={unlocked ? 'text-emerald-700' : 'text-slate-500'}>
                      {unlocked ? 'Kaluat pragun >75%' : 'Progresi (duhet >75%)'}
                    </span>
                    <span className="font-mono text-slate-700">{lessonPct}%</span>
                  </div>
                  <div className="relative h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={clsx(
                        'h-full transition-all duration-300',
                        unlocked ? 'bg-[#007B3D]' : 'bg-[#049FD9]'
                      )}
                      style={{ width: `${lessonPct}%` }}
                    />
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-amber-500/80"
                      style={{ left: '75%' }}
                      title="Pragu: >75%"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200 font-semibold">
                    ⏱ ~{readMins} min
                  </span>
                  {lesson.challengeName && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold">
                      🎯 {lesson.challengeName}
                    </span>
                  )}
                  {lesson.hasPdf && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 font-semibold">
                      📄 PDF {formatBytes(lesson.pdfSizeBytes)}
                    </span>
                  )}
                  {lesson.links.length > 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200 font-semibold">
                      🔗 {lesson.links.length} link
                    </span>
                  )}
                </div>

                <div className="mt-auto pt-2 border-t border-slate-100 flex items-center gap-2">
                  <Link
                    href={`/lessons/${lesson.id}`}
                    className="flex-1 text-center text-xs font-bold px-3 py-2 rounded-xl bg-[#005073] hover:bg-[#0B253A] text-white transition-colors"
                  >
                    {unlocked ? 'Rishiko Mësimin →' : 'Vazhdo Mësimin →'}
                  </Link>
                  <button
                    type="button"
                    disabled={togglingId === lesson.id}
                    onClick={() => void handleToggleComplete(lesson)}
                    className={clsx(
                      'text-xs font-bold px-3 py-2 rounded-xl border transition-colors disabled:opacity-50',
                      lesson.curriculumRead
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    )}
                    title={lesson.curriculumRead ? 'Kurrikula e lexuar (kliko për të hequr)' : 'Shëno Kurrikulën si të lexuar'}
                  >
                    {lesson.curriculumRead ? '✓' : 'Shëno'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
