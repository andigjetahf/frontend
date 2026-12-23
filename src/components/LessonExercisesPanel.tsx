'use client';

import React, { useCallback, useEffect, useState } from 'react';
import clsx from 'clsx';
import {
  checkLessonExercise,
  getLessonExercises,
  type LessonExerciseItem,
  type LessonProgressSummary,
} from '@/lib/lessonsApi';
import { LessonMarkdownBody } from './LessonMarkdown';

interface LessonExercisesPanelProps {
  lessonId: string;
  onProgressUpdated?: (progress: LessonProgressSummary, rewardJustAwarded?: boolean) => void;
}

// Paneli i ushtrimeve praktike (përllogaritje ose syntax check) me ruajtje statusi progresi në CT 106.
export default function LessonExercisesPanel({
  lessonId,
  onProgressUpdated,
}: LessonExercisesPanelProps) {
  const [exercises, setExercises] = useState<LessonExerciseItem[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [hintsOpen, setHintsOpen] = useState<Record<string, boolean>>({});
  const [feedback, setFeedback] = useState<Record<string, { ok: boolean; msg: string }>>({});
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadExercises = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getLessonExercises(lessonId);
      const list = Array.isArray(res.exercises) ? res.exercises : [];
      setExercises(list);
      const initAnswers: Record<string, string> = {};
      for (const ex of list) {
        if (ex.lastAnswer) initAnswers[ex.id] = ex.lastAnswer;
      }
      setAnswers(initAnswers);
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Nuk u ngarkuan ushtrimet.');
    } finally {
      setLoading(false);
    }
  }, [lessonId]);

  useEffect(() => {
    setFeedback({});
    setHintsOpen({});
    void loadExercises();
  }, [loadExercises]);

  const handleCheck = async (ex: LessonExerciseItem) => {
    const val = (answers[ex.id] || '').trim();
    if (!val) {
      setFeedback((prev) => ({
        ...prev,
        [ex.id]: { ok: false, msg: 'Shkruaj një përgjigje para se të kontrollosh.' },
      }));
      return;
    }

    setCheckingId(ex.id);
    try {
      const res = await checkLessonExercise(lessonId, ex.id, val);
      setFeedback((prev) => ({
        ...prev,
        [ex.id]: { ok: res.isCorrect, msg: res.message },
      }));
      setExercises((prev) =>
        prev.map((item) =>
          item.id === ex.id
            ? {
                ...item,
                isSolved: res.isSolved,
                attemptsCount: res.attemptsCount,
                explanation: res.explanation ?? item.explanation,
                lastAnswer: val,
              }
            : item
        )
      );
      if (res.progress && onProgressUpdated) {
        onProgressUpdated(res.progress, res.rewardJustAwarded);
      }
    } catch (err: any) {
      setFeedback((prev) => ({
        ...prev,
        [ex.id]: {
          ok: false,
          msg: err?.response?.data?.error || 'Dështoi kontrolli i ushtrimit.',
        },
      }));
    } finally {
      setCheckingId(null);
    }
  };

  const solvedCount = exercises.filter((e) => e.isSolved).length;

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-xs text-slate-500">
        Duke ngarkuar ushtrimet...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-academy-sm flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-[#0B253A]">
            🧮 Ushtrime Praktike (Përllogaritje &amp; Syntax Check)
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Provo njohuritë me ushtrime të shkurtra — zgjidhja rrit progresin e mësimit (mbi 75% fiton +100 pikë &amp; hap sfidën).
          </p>
        </div>
        <span className="text-xs font-mono font-bold px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200">
          Zgjidhur: {solvedCount}/{exercises.length}
        </span>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold rounded-xl px-4 py-2.5">
          {error}
        </div>
      )}

      {exercises.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center text-xs text-slate-500">
          Ky mësim nuk ka ende ushtrime të shtuara nga Administratori.
        </div>
      ) : (
        <div className="space-y-4">
          {exercises.map((ex, idx) => {
            const fb = feedback[ex.id];
            const isCalc = ex.exerciseType === 'CALCULATION';
            return (
              <div
                key={ex.id}
                className={clsx(
                  'bg-white border rounded-2xl p-5 shadow-academy-sm space-y-3',
                  ex.isSolved ? 'border-emerald-300' : 'border-slate-200'
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-lg bg-[#0B253A] text-white font-mono text-[11px] font-bold flex items-center justify-center">
                      {idx + 1}
                    </span>
                    <span
                      className={clsx(
                        'text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border',
                        isCalc
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : 'bg-sky-50 text-[#005073] border-sky-200'
                      )}
                    >
                      {isCalc ? 'Përllogaritje' : 'Syntax Check'}
                    </span>
                    {ex.isSolved && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                        ✓ E zgjidhur
                      </span>
                    )}
                  </div>
                  {(ex.attemptsCount ?? 0) > 0 && (
                    <span className="text-[11px] text-slate-400 font-mono">
                      Tentativa: {ex.attemptsCount}
                    </span>
                  )}
                </div>

                <h3 className="text-sm font-extrabold text-[#0B253A]">{ex.title}</h3>
                <LessonMarkdownBody content={ex.prompt} />

                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  <input
                    value={answers[ex.id] || ''}
                    onChange={(e) =>
                      setAnswers((prev) => ({ ...prev, [ex.id]: e.target.value }))
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleCheck(ex);
                      }
                    }}
                    placeholder={
                      isCalc ? 'Shkruaj vlerën numerike...' : 'Shkruaj komandën / sintaksën...'
                    }
                    className="flex-1 text-xs font-mono border border-slate-300 rounded-xl px-3.5 py-2.5 bg-slate-50 focus:bg-white focus:border-[#049FD9]"
                  />
                  <button
                    type="button"
                    disabled={checkingId === ex.id}
                    onClick={() => void handleCheck(ex)}
                    className="px-4 py-2.5 rounded-xl bg-[#005073] hover:bg-[#0B253A] text-white text-xs font-bold disabled:opacity-50 shrink-0"
                  >
                    {checkingId === ex.id ? 'Duke kontrolluar...' : 'Kontrollo'}
                  </button>
                  {ex.hint && (
                    <button
                      type="button"
                      onClick={() =>
                        setHintsOpen((prev) => ({ ...prev, [ex.id]: !prev[ex.id] }))
                      }
                      className="px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold shrink-0"
                    >
                      💡 Hint
                    </button>
                  )}
                </div>

                {hintsOpen[ex.id] && ex.hint && (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2 text-xs text-amber-900">
                    <strong>Hint:</strong> {ex.hint}
                  </div>
                )}

                {fb && (
                  <div
                    className={clsx(
                      'rounded-xl border px-3.5 py-2 text-xs font-semibold',
                      fb.ok
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-rose-50 border-rose-200 text-rose-700'
                    )}
                  >
                    {fb.msg}
                  </div>
                )}

                {ex.isSolved && ex.explanation && (
                  <div className="rounded-xl bg-sky-50 border border-sky-200 px-3.5 py-2.5 text-xs text-[#0B253A]">
                    <strong>Shpjegim:</strong> {ex.explanation}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
