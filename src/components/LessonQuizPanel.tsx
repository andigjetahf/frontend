'use client';

import React, { useCallback, useEffect, useState } from 'react';
import clsx from 'clsx';
import {
  getLessonQuiz,
  submitLessonQuiz,
  type LessonProgressSummary,
  type LessonQuizResponse,
  type LessonQuizSubmitResult,
} from '@/lib/lessonsApi';

interface LessonQuizPanelProps {
  lessonId: string;
  onProgressUpdated?: (progress: LessonProgressSummary, rewardJustAwarded?: boolean) => void;
}

// Paneli i testit me alternativa për mësimin aktual (ndikon te progresi >75% -> +100 pikë & hap sfidën).
export default function LessonQuizPanel({ lessonId, onProgressUpdated }: LessonQuizPanelProps) {
  const [data, setData] = useState<LessonQuizResponse | null>(null);
  const [selected, setSelected] = useState<Record<string, number>>({});
  const [result, setResult] = useState<LessonQuizSubmitResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadQuiz = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getLessonQuiz(lessonId);
      setData(res);
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Nuk u ngarkua testi.');
    } finally {
      setLoading(false);
    }
  }, [lessonId]);

  useEffect(() => {
    setSelected({});
    setResult(null);
    void loadQuiz();
  }, [loadQuiz]);

  const handleSubmit = async () => {
    if (!data || data.questions.length === 0) return;
    setSubmitting(true);
    setError(null);
    try {
      const answers = data.questions
        .filter((q) => selected[q.id] !== undefined)
        .map((q) => ({ questionId: q.id, selectedIndex: selected[q.id] }));
      const graded = await submitLessonQuiz(lessonId, answers);
      setResult(graded);
      if (graded.progress && onProgressUpdated) {
        onProgressUpdated(graded.progress, graded.rewardJustAwarded);
      }
      await loadQuiz();
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi dorëzimi i testit.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-xs text-slate-500">
        Duke ngarkuar pyetjet e testit...
      </div>
    );
  }

  const questions = data?.questions || [];
  const progress = data?.progress;
  const resultMap = new Map((result?.results || []).map((r) => [r.questionId, r]));
  const answeredCount = questions.filter((q) => selected[q.id] !== undefined).length;

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-academy-sm flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-[#0B253A]">
            ✅ Testi i Njohurive (Me Alternativa)
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Pragu i kalimit është 70%. Kalimi i testit rrit progresin e mësimit (mbi 75% fiton +100 pikë &amp; hap sfidën).
          </p>
        </div>
        {progress && progress.attemptsCount > 0 && (
          <div className="flex items-center gap-2 text-xs">
            <span
              className={clsx(
                'font-bold px-3 py-1 rounded-full border',
                progress.passed
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              )}
            >
              {progress.passed ? '✓ E kaluar' : 'Në progres'}
            </span>
            <span className="font-mono font-bold text-slate-700">
              Rekordi: {progress.bestScore}/{progress.totalQuestions}
            </span>
          </div>
        )}
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold rounded-xl px-4 py-2.5">
          {error}
        </div>
      )}

      {result && (
        <div
          className={clsx(
            'rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3',
            result.passed
              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
              : 'bg-amber-50 border-amber-300 text-amber-900'
          )}
        >
          <div>
            <div className="text-sm font-extrabold">
              {result.passed ? '🎉 Urime! E kalove testin!' : 'Edhe pak! Provo përsëri.'}
            </div>
            <div className="text-xs mt-0.5">
              Rezultati: <strong>{result.score} / {result.totalQuestions}</strong> (
              {Math.round((result.score / Math.max(1, result.totalQuestions)) * 100)}%)
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setSelected({});
              setResult(null);
            }}
            className="text-xs font-bold px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 hover:bg-slate-50"
          >
            ↻ Riprovo Testin
          </button>
        </div>
      )}

      {questions.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center text-xs text-slate-500">
          Ky mësim nuk ka ende pyetje testi të shtuara nga Administratori.
        </div>
      ) : (
        <div className="space-y-4">
          {questions.map((q, qIdx) => {
            const graded = resultMap.get(q.id);
            return (
              <div
                key={q.id}
                className="bg-white border border-slate-200 rounded-2xl p-5 shadow-academy-sm space-y-3"
              >
                <div className="flex items-start gap-2.5">
                  <span className="w-6 h-6 rounded-lg bg-[#0B253A] text-white font-mono text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                    {qIdx + 1}
                  </span>
                  <h3 className="text-sm font-extrabold text-[#0B253A] leading-snug">
                    {q.question}
                  </h3>
                </div>

                <div className="space-y-2 pl-0 sm:pl-8">
                  {q.options.map((opt, oIdx) => {
                    const isSelected = selected[q.id] === oIdx;
                    const isCorrectOpt = graded && graded.correctIndex === oIdx;
                    const isWrongSelected = graded && isSelected && !graded.isCorrect;

                    return (
                      <button
                        key={oIdx}
                        type="button"
                        disabled={Boolean(result)}
                        onClick={() => setSelected((prev) => ({ ...prev, [q.id]: oIdx }))}
                        className={clsx(
                          'w-full text-left text-xs px-3.5 py-2.5 rounded-xl border transition-all flex items-center gap-2.5',
                          isCorrectOpt
                            ? 'bg-emerald-50 border-emerald-400 text-emerald-900 font-bold'
                            : isWrongSelected
                            ? 'bg-rose-50 border-rose-400 text-rose-900 font-bold'
                            : isSelected
                            ? 'bg-sky-50 border-[#049FD9] text-[#0B253A] font-bold'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        )}
                      >
                        <span
                          className={clsx(
                            'w-5 h-5 rounded-full border flex items-center justify-center text-[10px] font-mono font-bold shrink-0',
                            isCorrectOpt
                              ? 'bg-emerald-500 border-emerald-500 text-white'
                              : isWrongSelected
                              ? 'bg-rose-500 border-rose-500 text-white'
                              : isSelected
                              ? 'bg-[#049FD9] border-[#049FD9] text-white'
                              : 'bg-white border-slate-300 text-slate-500'
                          )}
                        >
                          {String.fromCharCode(65 + oIdx)}
                        </span>
                        <span className="flex-1">{opt}</span>
                      </button>
                    );
                  })}
                </div>

                {graded?.explanation && (
                  <div className="sm:ml-8 rounded-xl bg-sky-50 border border-sky-200 px-3.5 py-2 text-xs text-[#0B253A]">
                    <strong>Shpjegim:</strong> {graded.explanation}
                  </div>
                )}
              </div>
            );
          })}

          {!result && (
            <div className="flex items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl p-4">
              <span className="text-xs text-slate-600">
                Përgjigjur: <strong>{answeredCount}/{questions.length}</strong>
              </span>
              <button
                type="button"
                disabled={submitting || answeredCount === 0}
                onClick={() => void handleSubmit()}
                className="px-5 py-2.5 rounded-xl bg-[#007B3D] hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50"
              >
                {submitting ? 'Duke vlerësuar...' : 'Dorëzo Testin'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
