'use client';

import React, { useCallback, useEffect, useState } from 'react';
import clsx from 'clsx';
import {
  createAdminExercise,
  createAdminQuizQuestion,
  deleteAdminExercise,
  deleteAdminQuizQuestion,
  deleteAdminWikiEntry,
  getAdminLessonExercises,
  getAdminLessonQuiz,
  getAdminWikiEntries,
  retryAdminWikiReward,
  reviewAdminWikiEntry,
  updateAdminExercise,
  updateAdminQuizQuestion,
  type LessonExerciseItem,
  type LessonItem,
  type LessonQuizQuestionItem,
  type LessonWikiEntry,
} from '@/lib/lessonsApi';
import { LessonMarkdownBody } from './LessonMarkdown';

// ============================================================================
// TAB: ADMIN — MIRATIMI I ARTIKUJVE WIKI
// ============================================================================

export function AdminWikiModerationTab({
  onPendingCountChange,
}: {
  onPendingCountChange?: (count: number) => void;
}) {
  const [statusFilter, setStatusFilter] = useState<'PENDING' | 'APPROVED' | 'MERGED' | 'REJECTED' | 'ALL'>('PENDING');
  const [entries, setEntries] = useState<LessonWikiEntry[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [rewardPts, setRewardPts] = useState(200);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftEdits, setDraftEdits] = useState<Record<string, { title: string; content: string }>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadWiki = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getAdminWikiEntries(statusFilter);
      setEntries(Array.isArray(res.entries) ? res.entries : []);
      if (typeof res.wikiApprovalRewardPoints === 'number') {
        setRewardPts(res.wikiApprovalRewardPoints);
      }
      const pCount = Number(res.pendingCount ?? 0);
      setPendingCount(pCount);
      onPendingCountChange?.(pCount);
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Nuk u ngarkuan artikujt Wiki.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, onPendingCountChange]);

  useEffect(() => {
    void loadWiki();
  }, [loadWiki]);

  const handleReview = async (entryId: string, decision: 'APPROVE' | 'REJECT') => {
    setBusyId(entryId);
    setError(null);
    setNotice(null);
    try {
      const edited = editingId === entryId ? draftEdits[entryId] : undefined;
      const res = await reviewAdminWikiEntry(entryId, {
        decision,
        adminNote: notes[entryId]?.trim() || undefined,
        ...(decision === 'APPROVE' && edited
          ? { title: edited.title, content: edited.content }
          : {}),
      });
      setNotice(res.rewardWarning ? `${res.message} (${res.rewardWarning})` : res.message);
      if (editingId === entryId) {
        setEditingId(null);
      }
      await loadWiki();
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi shqyrtimi i shënimit Wiki.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRetryReward = async (entryId: string) => {
    setBusyId(entryId);
    setError(null);
    setNotice(null);
    try {
      const res = await retryAdminWikiReward(entryId);
      setNotice(res.message);
      await loadWiki();
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi riprovimi i shpërblimit.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (entry: LessonWikiEntry) => {
    if (!window.confirm(`Ta fshij artikullin Wiki "${entry.title}"?`)) return;
    setBusyId(entry.id);
    setError(null);
    try {
      await deleteAdminWikiEntry(entry.id);
      setNotice('Shënimi Wiki u fshi.');
      await loadWiki();
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi fshirja e shënimit Wiki.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {(
            [
              { key: 'PENDING', label: `Në pritje (${pendingCount})` },
              { key: 'APPROVED', label: 'Miratuar' },
              { key: 'MERGED', label: 'Bashkuar' },
              { key: 'REJECTED', label: 'Refuzuar' },
              { key: 'ALL', label: 'Të gjitha' },
            ] as const
          ).map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setStatusFilter(f.key)}
              className={clsx(
                'px-3 py-1.5 rounded-lg font-bold border transition-colors',
                statusFilter === f.key
                  ? 'bg-[#0B253A] text-white border-[#0B253A]'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => void loadWiki()}
          className="text-xs font-bold px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700"
        >
          ↻ Rifresko
        </button>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold rounded-xl px-4 py-2.5">
          {error}
        </div>
      )}
      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold rounded-xl px-4 py-2.5">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="text-center py-8 text-xs text-slate-500">Duke ngarkuar propozimet Wiki...</div>
      ) : entries.length === 0 ? (
        <div className="border border-dashed border-slate-300 rounded-2xl p-8 text-center text-xs text-slate-500">
          Nuk ka artikuj Wiki në këtë kategori.
        </div>
      ) : (
        <div className="space-y-3">
          {entries.map((entry) => (
            <div
              key={entry.id}
              className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 text-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={clsx(
                        'px-2 py-0.5 rounded-full text-[10px] font-bold uppercase',
                        entry.status === 'APPROVED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : entry.status === 'MERGED'
                          ? 'bg-sky-100 text-[#005073]'
                          : entry.status === 'REJECTED'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-amber-100 text-amber-800'
                      )}
                    >
                      {entry.status === 'APPROVED'
                        ? 'Miratuar'
                        : entry.status === 'MERGED'
                        ? 'Bashkuar'
                        : entry.status === 'REJECTED'
                        ? 'Refuzuar'
                        : 'Në pritje'}
                    </span>
                    {entry.editedByAdmin && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-800">
                        Edituar nga Admini
                      </span>
                    )}
                    {entry.rewardAwarded && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                        🏆 +{entry.rewardPoints || rewardPts} pikë
                      </span>
                    )}
                    {entry.parentEntryId && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-[#005073]">
                        Propozim editimi
                      </span>
                    )}
                    {entry.lesson && (
                      <span className="text-[11px] font-semibold text-slate-500">
                        · {entry.lesson.title}
                      </span>
                    )}
                  </div>
                  <div className="text-sm font-extrabold text-[#0B253A]">{entry.title}</div>
                  <div className="text-[11px] text-slate-500">
                    Autori: <strong>{entry.authorDisplayName}</strong> (@{entry.authorUsername})
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busyId === entry.id}
                  onClick={() => void handleDelete(entry)}
                  className="text-xs font-bold px-2.5 py-1 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
                >
                  Fshi
                </button>
              </div>

              {entry.parentEntry && (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1">
                  <div className="text-[10px] font-bold uppercase text-slate-400">
                    Versioni aktual publik (do zëvendësohet nëse miratohet):
                  </div>
                  <div className="font-bold text-slate-700">{entry.parentEntry.title}</div>
                  <p className="text-[11px] text-slate-500 line-clamp-3 whitespace-pre-wrap">
                    {entry.parentEntry.content}
                  </p>
                </div>
              )}

              {editingId === entry.id ? (
                <div className="rounded-xl bg-amber-50/50 border border-amber-200 p-3 space-y-2">
                  <div className="text-[10px] font-bold uppercase text-amber-800">
                    Editim i vogël para publikimit (autori origjinal ruan kreditin &amp; +{rewardPts} pikë):
                  </div>
                  <input
                    value={draftEdits[entry.id]?.title ?? entry.title}
                    onChange={(e) =>
                      setDraftEdits((prev) => ({
                        ...prev,
                        [entry.id]: {
                          title: e.target.value,
                          content: prev[entry.id]?.content ?? entry.content,
                        },
                      }))
                    }
                    className="w-full border border-slate-300 rounded-lg px-3 py-1.5 bg-white font-bold text-xs"
                  />
                  <textarea
                    rows={6}
                    value={draftEdits[entry.id]?.content ?? entry.content}
                    onChange={(e) =>
                      setDraftEdits((prev) => ({
                        ...prev,
                        [entry.id]: {
                          title: prev[entry.id]?.title ?? entry.title,
                          content: e.target.value,
                        },
                      }))
                    }
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white font-mono text-xs"
                  />
                </div>
              ) : (
                <div className="rounded-xl bg-sky-50/40 border border-sky-100 p-3">
                  <LessonMarkdownBody content={entry.content} />
                </div>
              )}

              {entry.status === 'PENDING' && (
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                  <input
                    value={notes[entry.id] || ''}
                    onChange={(e) => setNotes((prev) => ({ ...prev, [entry.id]: e.target.value }))}
                    placeholder="Shënim opsional për autorin..."
                    className="flex-1 border border-slate-300 rounded-xl px-3 py-1.5 bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (editingId === entry.id) {
                        setEditingId(null);
                      } else {
                        setDraftEdits((prev) => ({
                          ...prev,
                          [entry.id]: { title: entry.title, content: entry.content },
                        }));
                        setEditingId(entry.id);
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-bold"
                  >
                    {editingId === entry.id ? 'Anulo editimin' : '✎ Edito'}
                  </button>
                  <button
                    type="button"
                    disabled={busyId === entry.id}
                    onClick={() => void handleReview(entry.id, 'APPROVE')}
                    className="px-4 py-1.5 rounded-xl bg-[#007B3D] hover:bg-emerald-700 text-white font-bold disabled:opacity-50"
                  >
                    ✓ {editingId === entry.id ? 'Ruaj & Mirato' : 'Mirato'} (+{rewardPts} pikë)
                  </button>
                  <button
                    type="button"
                    disabled={busyId === entry.id}
                    onClick={() => void handleReview(entry.id, 'REJECT')}
                    className="px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold disabled:opacity-50"
                  >
                    ✕ Refuzo
                  </button>
                </div>
              )}

              {(entry.status === 'APPROVED' || entry.status === 'MERGED') &&
                !entry.rewardAwarded &&
                entry.authorId !== 'system-starter' &&
                entry.authorId !== 'archived-user' && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={busyId === entry.id}
                      onClick={() => void handleRetryReward(entry.id)}
                      className="text-[11px] font-bold px-3 py-1 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 disabled:opacity-50"
                    >
                      ↻ Riprovo shpërblimin (+{rewardPts} pikë)
                    </button>
                  </div>
                )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// TAB: ADMIN — MENAXHIMI I USHTRIMEVE (Përllogaritje & Syntax Check)
// ============================================================================

interface ExerciseFormState {
  id: string | null;
  title: string;
  prompt: string;
  exerciseType: 'CALCULATION' | 'SYNTAX_CHECK';
  validationMode: 'EXACT' | 'NUMBER' | 'CONTAINS' | 'REGEX';
  expectedAnswer: string;
  hint: string;
  explanation: string;
  sortOrder: number;
  isPublished: boolean;
}

const EMPTY_EXERCISE: ExerciseFormState = {
  id: null,
  title: '',
  prompt: '',
  exerciseType: 'SYNTAX_CHECK',
  validationMode: 'EXACT',
  expectedAnswer: '',
  hint: '',
  explanation: '',
  sortOrder: 0,
  isPublished: true,
};

export function AdminExercisesTab({ lessons }: { lessons: LessonItem[] }) {
  const [selectedLessonId, setSelectedLessonId] = useState(lessons[0]?.id || '');
  const [exercises, setExercises] = useState<LessonExerciseItem[]>([]);
  const [form, setForm] = useState<ExerciseFormState | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedLessonId && lessons[0]?.id) {
      setSelectedLessonId(lessons[0].id);
    }
  }, [lessons, selectedLessonId]);

  const loadExercises = useCallback(async () => {
    if (!selectedLessonId) return;
    setLoading(true);
    setError(null);
    try {
      const list = await getAdminLessonExercises(selectedLessonId);
      setExercises(list);
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Nuk u ngarkuan ushtrimet.');
    } finally {
      setLoading(false);
    }
  }, [selectedLessonId]);

  useEffect(() => {
    setForm(null);
    void loadExercises();
  }, [loadExercises]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form || !selectedLessonId) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const payload = {
        title: form.title,
        prompt: form.prompt,
        exerciseType: form.exerciseType,
        validationMode: form.validationMode,
        expectedAnswer: form.expectedAnswer,
        hint: form.hint,
        explanation: form.explanation,
        sortOrder: Number(form.sortOrder) || 0,
        isPublished: form.isPublished,
      };
      if (form.id) {
        await updateAdminExercise(form.id, payload);
        setNotice('Ushtrimi u përditësua.');
      } else {
        await createAdminExercise(selectedLessonId, payload);
        setNotice('Ushtrimi i ri u shtua.');
      }
      setForm(null);
      await loadExercises();
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi ruajtja e ushtrimit.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (ex: LessonExerciseItem) => {
    if (!window.confirm(`Ta fshij ushtrimin "${ex.title}"?`)) return;
    try {
      await deleteAdminExercise(ex.id);
      setNotice('Ushtrimi u fshi.');
      await loadExercises();
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi fshirja e ushtrimit.');
    }
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <select
          value={selectedLessonId}
          onChange={(e) => setSelectedLessonId(e.target.value)}
          className="flex-1 min-w-[240px] border border-slate-300 rounded-xl px-3 py-2 bg-white font-semibold"
        >
          {lessons.map((l) => (
            <option key={l.id} value={l.id}>
              [{l.category}] {l.title}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={!selectedLessonId}
          onClick={() => setForm({ ...EMPTY_EXERCISE })}
          className="px-4 py-2 rounded-xl bg-[#007B3D] hover:bg-emerald-700 text-white font-bold disabled:opacity-50"
        >
          + Ushtrim i Ri
        </button>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 font-semibold rounded-xl px-4 py-2">
          {error}
        </div>
      )}
      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 font-semibold rounded-xl px-4 py-2">
          {notice}
        </div>
      )}
      {/* Tregues pedagogjik jo-bllokues (Faza Alpha): rekomandohen min. 3 ushtrime + Anti-Spoiler */}
      {!loading && selectedLessonId && (
        <div
          className={clsx(
            'rounded-xl border px-3.5 py-2 text-[11px] font-semibold flex flex-wrap items-center justify-between gap-2',
            exercises.length >= 3
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          )}
        >
          <span>
            {exercises.length >= 3
              ? `✓ Standardi pedagogjik i plotësuar: ${exercises.length}/3+ ushtrime.`
              : `⚠ Standardi pedagogjik (jo-bllokues): ${exercises.length}/3 ushtrime (mungojnë ${3 - exercises.length}).`}
          </span>
          <span className="text-[10px] font-bold">
            🛡️ Anti-Spoiler: përdor fragmente të ngjashme, jo identike me sfidën
          </span>
        </div>
      )}

      {form && (
        <form
          onSubmit={handleSave}
          className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-[#0B253A]">
              {form.id ? 'Edito Ushtrimin' : 'Krijo Ushtrim të Ri'}
            </h3>
            <button
              type="button"
              onClick={() => setForm(null)}
              className="text-slate-500 font-bold"
            >
              Anulo
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="space-y-1 md:col-span-2">
              <span className="font-bold text-slate-700">Titulli *</span>
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 bg-white"
              />
            </label>
            <label className="space-y-1 md:col-span-2">
              <span className="font-bold text-slate-700">Kërkesa (Markdown-lite) *</span>
              <textarea
                required
                rows={3}
                value={form.prompt}
                onChange={(e) => setForm({ ...form, prompt: e.target.value })}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 bg-white"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold text-slate-700">Lloji</span>
              <select
                value={form.exerciseType}
                onChange={(e) => {
                  const t = e.target.value as 'CALCULATION' | 'SYNTAX_CHECK';
                  setForm({
                    ...form,
                    exerciseType: t,
                    validationMode: t === 'CALCULATION' ? 'NUMBER' : 'EXACT',
                  });
                }}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 bg-white"
              >
                <option value="SYNTAX_CHECK">Syntax Check</option>
                <option value="CALCULATION">Përllogaritje</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-bold text-slate-700">Mënyra e verifikimit</span>
              <select
                value={form.validationMode}
                onChange={(e) =>
                  setForm({
                    ...form,
                    validationMode: e.target.value as ExerciseFormState['validationMode'],
                  })
                }
                className="w-full border border-slate-300 rounded-xl px-3 py-2 bg-white"
              >
                <option value="EXACT">Përputhje e saktë (EXACT)</option>
                <option value="NUMBER">Numër (NUMBER)</option>
                <option value="CONTAINS">Përmban tekstin (CONTAINS)</option>
                <option value="REGEX">Regex (REGEX)</option>
              </select>
            </label>
            <label className="space-y-1 md:col-span-2">
              <span className="font-bold text-slate-700">Përgjigjja e pritur / Regex *</span>
              <input
                required
                value={form.expectedAnswer}
                onChange={(e) => setForm({ ...form, expectedAnswer: e.target.value })}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 bg-white font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold text-slate-700">Hint (opsional)</span>
              <input
                value={form.hint}
                onChange={(e) => setForm({ ...form, hint: e.target.value })}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 bg-white"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold text-slate-700">Shpjegim pas zgjidhjes</span>
              <input
                value={form.explanation}
                onChange={(e) => setForm({ ...form, explanation: e.target.value })}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 bg-white"
              />
            </label>
          </div>
          <div className="flex items-center justify-between pt-2">
            <label className="inline-flex items-center gap-2 font-semibold">
              <input
                type="checkbox"
                checked={form.isPublished}
                onChange={(e) => setForm({ ...form, isPublished: e.target.checked })}
              />
              <span>Publikuar</span>
            </label>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-[#0B253A] text-white font-bold disabled:opacity-50"
            >
              {saving ? 'Duke ruajtur...' : 'Ruaj Ushtrimin'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="text-center py-6 text-slate-500">Duke ngarkuar...</div>
      ) : exercises.length === 0 ? (
        <div className="border border-dashed border-slate-300 rounded-2xl p-8 text-center text-slate-500">
          Ky mësim nuk ka ende ushtrime.
        </div>
      ) : (
        <div className="divide-y divide-slate-200 border border-slate-200 rounded-2xl overflow-hidden">
          {exercises.map((ex) => (
            <div key={ex.id} className="p-3.5 bg-white flex items-center justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-1.5 text-[10px] font-bold">
                  <span className="px-2 py-0.5 rounded-full bg-sky-50 text-[#005073] border border-sky-200">
                    {ex.exerciseType}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-mono">
                    {ex.validationMode}
                  </span>
                  <span className="text-slate-400">Tentativa: {ex._count?.attempts ?? 0}</span>
                </div>
                <div className="font-extrabold text-[#0B253A] truncate">{ex.title}</div>
                <div className="text-[11px] font-mono text-slate-500 truncate">
                  Përgjigje: {ex.expectedAnswer}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setForm({
                      id: ex.id,
                      title: ex.title,
                      prompt: ex.prompt,
                      exerciseType:
                        ex.exerciseType === 'CALCULATION' ? 'CALCULATION' : 'SYNTAX_CHECK',
                      validationMode:
                        ex.validationMode === 'NUMBER' ||
                        ex.validationMode === 'CONTAINS' ||
                        ex.validationMode === 'REGEX'
                          ? ex.validationMode
                          : 'EXACT',
                      expectedAnswer: ex.expectedAnswer || '',
                      hint: ex.hint || '',
                      explanation: ex.explanation || '',
                      sortOrder: ex.sortOrder ?? 0,
                      isPublished: ex.isPublished !== false,
                    })
                  }
                  className="px-3 py-1 rounded-lg border border-slate-300 font-bold text-slate-700 hover:bg-slate-50"
                >
                  Edito
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(ex)}
                  className="px-3 py-1 rounded-lg border border-rose-200 font-bold text-rose-600 hover:bg-rose-50"
                >
                  Fshi
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// TAB: ADMIN — MENAXHIMI I TESTEVE (PYETJE ME ALTERNATIVA)
// ============================================================================

interface QuizFormState {
  id: string | null;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  sortOrder: number;
  isPublished: boolean;
}

const EMPTY_QUIZ: QuizFormState = {
  id: null,
  question: '',
  options: ['', '', '', ''],
  correctIndex: 0,
  explanation: '',
  sortOrder: 0,
  isPublished: true,
};

export function AdminQuizTab({ lessons }: { lessons: LessonItem[] }) {
  const [selectedLessonId, setSelectedLessonId] = useState(lessons[0]?.id || '');
  const [questions, setQuestions] = useState<LessonQuizQuestionItem[]>([]);
  const [form, setForm] = useState<QuizFormState | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedLessonId && lessons[0]?.id) {
      setSelectedLessonId(lessons[0].id);
    }
  }, [lessons, selectedLessonId]);

  const loadQuiz = useCallback(async () => {
    if (!selectedLessonId) return;
    setLoading(true);
    setError(null);
    try {
      const list = await getAdminLessonQuiz(selectedLessonId);
      setQuestions(list);
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Nuk u ngarkuan pyetjet.');
    } finally {
      setLoading(false);
    }
  }, [selectedLessonId]);

  useEffect(() => {
    setForm(null);
    void loadQuiz();
  }, [loadQuiz]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form || !selectedLessonId) return;
    const cleaned = form.options.map((o) => o.trim()).filter(Boolean);
    if (cleaned.length < 2) {
      setError('Shkruani minimumi 2 alternativa.');
      return;
    }
    const safeCorrect = Math.min(Math.max(0, form.correctIndex), cleaned.length - 1);
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const payload = {
        question: form.question,
        options: cleaned,
        correctIndex: safeCorrect,
        explanation: form.explanation,
        sortOrder: Number(form.sortOrder) || 0,
        isPublished: form.isPublished,
      };
      if (form.id) {
        await updateAdminQuizQuestion(form.id, payload);
        setNotice('Pyetja u përditësua.');
      } else {
        await createAdminQuizQuestion(selectedLessonId, payload);
        setNotice('Pyetja e re u shtua.');
      }
      setForm(null);
      await loadQuiz();
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi ruajtja e pyetjes.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (q: LessonQuizQuestionItem) => {
    if (!window.confirm('Ta fshij këtë pyetje testi?')) return;
    try {
      await deleteAdminQuizQuestion(q.id);
      setNotice('Pyetja u fshi.');
      await loadQuiz();
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi fshirja e pyetjes.');
    }
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <select
          value={selectedLessonId}
          onChange={(e) => setSelectedLessonId(e.target.value)}
          className="flex-1 min-w-[240px] border border-slate-300 rounded-xl px-3 py-2 bg-white font-semibold"
        >
          {lessons.map((l) => (
            <option key={l.id} value={l.id}>
              [{l.category}] {l.title}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={!selectedLessonId}
          onClick={() => setForm({ ...EMPTY_QUIZ, options: ['', '', '', ''] })}
          className="px-4 py-2 rounded-xl bg-[#007B3D] hover:bg-emerald-700 text-white font-bold disabled:opacity-50"
        >
          + Pyetje e Re
        </button>
      </div>
      {/* Tregues pedagogjik jo-bllokues (Faza Alpha): rekomandohen min. 10 pyetje testi + Anti-Spoiler */}
      {!loading && selectedLessonId && (
        <div
          className={clsx(
            'rounded-xl border px-3.5 py-2 text-[11px] font-semibold flex flex-wrap items-center justify-between gap-2',
            questions.length >= 10
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          )}
        >
          <span>
            {questions.length >= 10
              ? `✓ Standardi pedagogjik i plotësuar: ${questions.length}/10+ pyetje testi.`
              : `⚠ Standardi pedagogjik (jo-bllokues): ${questions.length}/10 pyetje testi (mungojnë ${10 - questions.length}).`}
          </span>
          <span className="text-[10px] font-bold">
            🛡️ Anti-Spoiler: testo konceptet, mos zbulo zgjidhjen e sfidës
          </span>
        </div>
      )}

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 font-semibold rounded-xl px-4 py-2">
          {error}
        </div>
      )}
      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 font-semibold rounded-xl px-4 py-2">
          {notice}
        </div>
      )}

      {form && (
        <form
          onSubmit={handleSave}
          className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-[#0B253A]">
              {form.id ? 'Edito Pyetjen' : 'Krijo Pyetje të Re'}
            </h3>
            <button
              type="button"
              onClick={() => setForm(null)}
              className="text-slate-500 font-bold"
            >
              Anulo
            </button>
          </div>
          <label className="space-y-1 block">
            <span className="font-bold text-slate-700">Pyetja *</span>
            <textarea
              required
              rows={2}
              value={form.question}
              onChange={(e) => setForm({ ...form, question: e.target.value })}
              className="w-full border border-slate-300 rounded-xl px-3 py-2 bg-white"
            />
          </label>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-700">Alternativat (zgjidh të saktën)</span>
              {form.options.length < 6 && (
                <button
                  type="button"
                  onClick={() => setForm({ ...form, options: [...form.options, ''] })}
                  className="text-[#005073] font-bold hover:underline"
                >
                  + Shto alternativë
                </button>
              )}
            </div>
            {form.options.map((opt, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="radio"
                  name="quiz-correct"
                  checked={form.correctIndex === idx}
                  onChange={() => setForm({ ...form, correctIndex: idx })}
                  title="Shëno si përgjigje të saktë"
                />
                <input
                  value={opt}
                  onChange={(e) => {
                    const next = [...form.options];
                    next[idx] = e.target.value;
                    setForm({ ...form, options: next });
                  }}
                  placeholder={`Alternativa ${String.fromCharCode(65 + idx)}`}
                  className="flex-1 border border-slate-300 rounded-lg px-3 py-1.5 bg-white"
                />
                {form.options.length > 2 && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = form.options.filter((_, i) => i !== idx);
                      setForm({
                        ...form,
                        options: next,
                        correctIndex: Math.min(form.correctIndex, next.length - 1),
                      });
                    }}
                    className="text-rose-600 font-bold px-2"
                  >
                    ×
                  </button>
                )}
              </div>
            ))}
          </div>
          <label className="space-y-1 block">
            <span className="font-bold text-slate-700">Shpjegimi pas dorëzimit (opsional)</span>
            <input
              value={form.explanation}
              onChange={(e) => setForm({ ...form, explanation: e.target.value })}
              className="w-full border border-slate-300 rounded-xl px-3 py-2 bg-white"
            />
          </label>
          <div className="flex items-center justify-between pt-2">
            <label className="inline-flex items-center gap-2 font-semibold">
              <input
                type="checkbox"
                checked={form.isPublished}
                onChange={(e) => setForm({ ...form, isPublished: e.target.checked })}
              />
              <span>Publikuar</span>
            </label>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-[#0B253A] text-white font-bold disabled:opacity-50"
            >
              {saving ? 'Duke ruajtur...' : 'Ruaj Pyetjen'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="text-center py-6 text-slate-500">Duke ngarkuar...</div>
      ) : questions.length === 0 ? (
        <div className="border border-dashed border-slate-300 rounded-2xl p-8 text-center text-slate-500">
          Ky mësim nuk ka ende pyetje testi.
        </div>
      ) : (
        <div className="divide-y divide-slate-200 border border-slate-200 rounded-2xl overflow-hidden">
          {questions.map((q, idx) => (
            <div key={q.id} className="p-3.5 bg-white flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <div className="font-extrabold text-[#0B253A]">
                  {idx + 1}. {q.question}
                </div>
                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  {q.options.map((opt, oIdx) => (
                    <span
                      key={oIdx}
                      className={clsx(
                        'px-2 py-0.5 rounded-md border',
                        oIdx === q.correctIndex
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-800 font-bold'
                          : 'bg-slate-50 border-slate-200 text-slate-600'
                      )}
                    >
                      {String.fromCharCode(65 + oIdx)}: {opt}
                    </span>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setForm({
                      id: q.id,
                      question: q.question,
                      options: q.options.length >= 2 ? [...q.options] : ['', ''],
                      correctIndex: q.correctIndex ?? 0,
                      explanation: q.explanation || '',
                      sortOrder: q.sortOrder ?? 0,
                      isPublished: q.isPublished !== false,
                    })
                  }
                  className="px-3 py-1 rounded-lg border border-slate-300 font-bold text-slate-700 hover:bg-slate-50"
                >
                  Edito
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(q)}
                  className="px-3 py-1 rounded-lg border border-rose-200 font-bold text-rose-600 hover:bg-rose-50"
                >
                  Fshi
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
