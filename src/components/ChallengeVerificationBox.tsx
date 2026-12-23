'use client';

import React, { useEffect, useState } from 'react';
import type {
  Challenge,
  GameTheoryScoreBreakdown,
  VerificationRequestSummary,
} from '@/types';
import {
  checkChallengeAuto,
  submitChallengeFlag,
  submitChallengeManualReview,
} from '@/lib/backendApi';
import { safeHttpUrl } from '@/lib/challengeLinks';
import {
  formatDateTimeShort,
  formatVerificationMethod,
  formatVerificationTypeLabel,
} from '@/lib/formatHistory';
import clsx from 'clsx';

interface ChallengeVerificationBoxProps {
  challenge: Partial<Challenge> & { id: string; name?: string; points?: number };
  isRunningInstance?: boolean;
  isSolved?: boolean;
  isBlocked?: boolean;
  blockReason?: string | null;
  penaltyPoints?: number;
  effectiveBasePoints?: number;
  solvedAt?: string | null;
  earnedPoints?: number | null;
  scoreBreakdown?: GameTheoryScoreBreakdown | Record<string, any> | null;
  verificationMethod?: string | null;
  reviewRequest?: VerificationRequestSummary | null;
  onVerified?: () => void;
}

export default function ChallengeVerificationBox({
  challenge,
  isRunningInstance = false,
  isSolved = false,
  isBlocked = false,
  blockReason,
  penaltyPoints = 0,
  effectiveBasePoints,
  solvedAt,
  earnedPoints,
  scoreBreakdown,
  verificationMethod,
  reviewRequest,
  onVerified,
}: ChallengeVerificationBoxProps) {
  const mode = challenge.verificationType || 'FLAG';
  const autoType = challenge.autoCheckType || 'HTTP_API';

  const [flagInput, setFlagInput] = useState('');
  const [submittingFlag, setSubmittingFlag] = useState(false);

  const [checkingAuto, setCheckingAuto] = useState(false);

  const [manualUrl, setManualUrl] = useState(reviewRequest?.submissionUrl || '');
  const [manualNotes, setManualNotes] = useState(reviewRequest?.notes || '');
  const [submittingManual, setSubmittingManual] = useState(false);
  const [liveScoreBreakdown, setLiveScoreBreakdown] = useState<
    GameTheoryScoreBreakdown | Record<string, any> | null
  >(null);

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(
    null
  );

  useEffect(() => {
    setFeedback(null);
    setFlagInput('');
    setLiveScoreBreakdown(null);
    setManualUrl(reviewRequest?.submissionUrl || '');
    setManualNotes(reviewRequest?.notes || '');
  }, [challenge.id, reviewRequest?.id, reviewRequest?.status]);

  const handleFlagSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!flagInput.trim()) {
      setFeedback({ type: 'error', text: 'Shkruani Flag-un përpara se ta dorëzoni.' });
      return;
    }
    setSubmittingFlag(true);
    setFeedback(null);
    try {
      const res = await submitChallengeFlag(challenge.id, flagInput.trim());
      if (res.solved) {
        if (res.scoreBreakdown) setLiveScoreBreakdown(res.scoreBreakdown);
        setFeedback({ type: 'success', text: res.message });
        setFlagInput('');
        onVerified?.();
      } else {
        setFeedback({ type: 'error', text: res.message });
      }
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.response?.data?.error || 'Dështoi verifikimi i flag-ut.';
      setFeedback({ type: 'error', text: msg });
      if (err?.response?.data?.blocked) {
        // Refresh challenge catalog immediately so the card flips to "E Bllokuar (0 pikë)"
        onVerified?.();
      }
    } finally {
      setSubmittingFlag(false);
    }
  };

  const handleAutoCheck = async () => {
    setCheckingAuto(true);
    setFeedback(null);
    try {
      const res = await checkChallengeAuto(challenge.id);
      if (res.solved) {
        if (res.scoreBreakdown) setLiveScoreBreakdown(res.scoreBreakdown);
        setFeedback({ type: 'success', text: res.message });
        onVerified?.();
      } else {
        setFeedback({ type: 'info', text: res.message });
      }
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        'Kontrolli automatik dështoi. Provoni përsëri.';
      setFeedback({ type: 'error', text: msg });
      if (err?.response?.data?.blocked) {
        // Refresh challenge catalog immediately so the card flips to "E Bllokuar (0 pikë)"
        onVerified?.();
      }
    } finally {
      setCheckingAuto(false);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualNotes.trim() || manualNotes.trim().length < 3) {
      setFeedback({
        type: 'error',
        text: 'Shkruani kodin e konfirmimit ose përshkrimin e zgjidhjes (min. 3 karaktere).',
      });
      return;
    }
    setSubmittingManual(true);
    setFeedback(null);
    try {
      const res = await submitChallengeManualReview(challenge.id, {
        submissionUrl: manualUrl.trim() || undefined,
        notes: manualNotes.trim(),
      });
      setFeedback({ type: 'success', text: res.message });
      onVerified?.();
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        'Dështoi dërgimi i kërkesës për vlerësim.';
      setFeedback({ type: 'error', text: msg });
      if (err?.response?.data?.blocked) {
        // Refresh challenge catalog immediately so the card flips to "E Bllokuar (0 pikë)"
        onVerified?.();
      }
    } finally {
      setSubmittingManual(false);
    }
  };

  if (isSolved) {
    const bd = (scoreBreakdown || liveScoreBreakdown) as any;
    const hasGameTheory = bd && bd.model === 'GAME_THEORY_DYNAMIC';
    return (
      <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-4 space-y-2">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#007B3D] text-white text-xs font-bold">
              ✓
            </span>
            <span className="text-sm font-extrabold text-[#007B3D]">
              Sfidë e Kryer &amp; e Vulosur! (+{earnedPoints ?? challenge.points ?? 0} pikë)
            </span>
          </div>
          {verificationMethod && (
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white text-[#007B3D] border border-emerald-200">
              {formatVerificationMethod(verificationMethod)}
            </span>
          )}
        </div>
        {solvedAt && (
          <p className="text-xs text-emerald-800 pl-8">
            Regjistruar më <span className="font-mono font-semibold">{formatDateTimeShort(solvedAt)}</span>
          </p>
        )}
        {hasGameTheory && (
          <div className="ml-8 bg-white/80 border border-emerald-200 rounded-lg px-3 py-2 text-[11px] text-emerald-950 space-y-1">
            <div className="font-bold text-[#005073]">
              ⚖ Llogaritja me Teorinë e Lojërave ({bd.awardedPoints}/{bd.basePoints} pikë bazë
              {Number(bd.adminPenaltyPoints || 0) > 0
                ? ` · nga ${bd.originalBasePoints} me -${bd.adminPenaltyPoints} penalizim`
                : ''}
              )
            </div>
            <div className="flex flex-wrap gap-2 text-[10px] font-semibold text-slate-700">
              <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200">
                {bd.isFirstSolver
                  ? '★ Zgjidhësi i Parë (100%)'
                  : `${bd.priorSolversCount} zgjidhje më parë (${Math.round(bd.competitionFactor * 100)}%)`}
              </span>
              <span className="px-2 py-0.5 rounded bg-sky-50 border border-sky-200">
                Tentativa: {Math.max(1, Number(bd.attemptsCount || 1))} ({Math.round(bd.attemptFactor * 100)}%)
              </span>
              <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200">
                Koha e shtuar: {bd.extensionsCount ?? 0}x (+{bd.extraMinutes ?? 0}m · {Math.round(bd.timeFactor * 100)}%)
              </span>
              {bd.guessFactor !== undefined && Number(bd.guessFactor) < 1 && (
                <span className="px-2 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-800">
                  Saktësia e Flag-ut: {Math.round(Number(bd.guessFactor) * 100)}%
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (isBlocked) {
    return (
      <div className="bg-rose-50 border border-rose-300 rounded-xl p-4 space-y-2">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-rose-600 text-white text-xs font-bold">
              🚫
            </span>
            <span className="text-sm font-extrabold text-rose-800">
              Sfidë e Bllokuar (Tentativë Mashtrimi) · 0 pikë
            </span>
          </div>
          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white text-rose-700 border border-rose-200">
            E Vulosur si e Bllokuar
          </span>
        </div>
        <p className="text-xs text-rose-900 pl-8 leading-relaxed">
          {blockReason ||
            'Kjo sfidë u vulos si e bllokuar me 0 pikë nga sistemi Anti-Cheat. Administratori është njoftuar dhe vendos nëse dhe kur mund të zhbllokohet.'}
        </p>
      </div>
    );
  }

  const displayPoints =
    effectiveBasePoints !== undefined
      ? effectiveBasePoints
      : Math.max(0, (challenge.points ?? 0) - penaltyPoints);

  return (
    <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <span className="text-xs font-bold text-[#0B253A] uppercase tracking-wider">
          Verifikimi i Sfidës &amp; Fitorja e Pikëve
        </span>
        <div className="flex items-center gap-1.5 flex-wrap">
          {penaltyPoints > 0 && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
              Penalizim: -{penaltyPoints} pts (nga {challenge.points ?? displayPoints + penaltyPoints})
            </span>
          )}
          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white text-[#005073] border border-sky-200">
            {formatVerificationTypeLabel(mode, autoType, challenge.dynamicFlag)}
            {displayPoints ? ` · +${displayPoints} pikë` : ''}
          </span>
        </div>
      </div>

      {/* METHOD 1: FLAG CTF (Static or Dynamic) */}
      {mode === 'FLAG' && (
        <form onSubmit={handleFlagSubmit} className="space-y-2.5">
          {challenge.dynamicFlag && (
            <p className="text-[11px] text-slate-600">
              Kjo sfidë gjeneron një <strong className="text-[#005073]">Flag Dinamik unik</strong>{' '}
              për instancën tuaj (p.sh. <code className="font-mono">CTF&#123;...&#125;</code>).
            </p>
          )}
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              placeholder="Shkruani Flag-un (p.sh. CTF{...})"
              value={flagInput}
              onChange={(e) => setFlagInput(e.target.value)}
              className="flex-1 bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs font-mono text-slate-900 focus:border-[#007B3D] focus:ring-2 focus:ring-[#007B3D]/15"
            />
            <button
              type="submit"
              disabled={submittingFlag}
              className="bg-[#007B3D] hover:bg-[#006632] text-white font-bold text-xs px-4 py-2.5 rounded-xl whitespace-nowrap transition-colors disabled:opacity-50"
            >
              {submittingFlag ? 'Duke verifikuar...' : 'Dorëzo Flag-un'}
            </button>
          </div>
        </form>
      )}

      {/* METHOD 2: AUTO CHECK (HTTP_API / WEBHOOK / EXEC_COMMAND) */}
      {mode === 'AUTO_CHECK' && (
        <div className="space-y-2.5">
          {autoType === 'WEBHOOK' ? (
            <div className="space-y-2">
              <p className="text-xs text-slate-600 leading-relaxed">
                Ky laborator verifikohet automatikisht sapo sistemi i sfidës të dërgojë sinjalin e
                zgjidhjes (<span className="font-mono font-semibold">Webhook</span>) te Core-Backend.
              </p>
              <button
                type="button"
                onClick={handleAutoCheck}
                disabled={checkingAuto}
                className="bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs px-4 py-2 rounded-xl transition-colors disabled:opacity-50"
              >
                {checkingAuto ? 'Duke kontrolluar...' : '↻ Rifresko Statusin e Zgjidhjes'}
              </button>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-slate-600 leading-relaxed">
                {autoType === 'EXEC_COMMAND'
                  ? 'Sistemi ekzekuton kontrollin automatik brenda laboratorit tuaj aktiv për të konfirmuar kryerjen e detyrës.'
                  : 'Sistemi kontrollon automatikisht gjendjen e aplikacionit/API-t të laboratorit (p.sh. Juice Shop ose endpoint-i i detyrës).'}
              </p>
              <button
                type="button"
                onClick={handleAutoCheck}
                disabled={checkingAuto || !isRunningInstance}
                className={clsx(
                  'font-bold text-xs px-4 py-2.5 rounded-xl whitespace-nowrap transition-colors shrink-0',
                  isRunningInstance
                    ? 'bg-[#007B3D] hover:bg-[#006632] text-white'
                    : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                )}
              >
                {checkingAuto
                  ? 'Duke kontrolluar...'
                  : isRunningInstance
                  ? '⚡ Kontrollo & Verifiko Tani'
                  : 'Nisni Lab-in për Kontroll'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* METHOD 3: MANUAL EVALUATION BY ADMIN */}
      {mode === 'MANUAL' && (
        <div className="space-y-3">
          {challenge.manualInstructions && (
            <div className="bg-white border border-slate-200 rounded-xl p-3 text-xs text-slate-700 leading-relaxed">
              <span className="font-bold text-[#005073] block mb-0.5">Udhëzime për Verifikimin:</span>
              {challenge.manualInstructions}
            </div>
          )}

          {reviewRequest && (
            <div
              className={clsx(
                'rounded-xl px-3.5 py-2.5 border text-xs space-y-1',
                reviewRequest.status === 'PENDING'
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : reviewRequest.status === 'REJECTED'
                  ? 'bg-rose-50 border-rose-200 text-rose-900'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-900'
              )}
            >
              <div className="font-bold">
                {reviewRequest.status === 'PENDING'
                  ? '⏳ Kërkesa juaj është në pritje të vlerësimit nga Admini'
                  : reviewRequest.status === 'REJECTED'
                  ? '✕ Kërkon Rishikim — Admini e ktheu provën mbrapsht'
                  : '✓ Aprovuar'}
              </div>
              {reviewRequest.reviewerNotes && (
                <div className="text-[11px]">
                  <strong>Shënim i Adminit:</strong> {reviewRequest.reviewerNotes}
                </div>
              )}
            </div>
          )}

          {reviewRequest?.status === 'PENDING' ? (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 text-xs text-amber-950 space-y-2">
              <div className="font-bold">
                🔒 Sfida u dorëzua dhe u vulos! Laboratori është mbyllur dhe nuk mund të rihapet
                derisa administratori të përfundojë vlerësimin.
              </div>
              <div className="bg-white/80 border border-amber-200 rounded-lg p-2.5 text-slate-700 whitespace-pre-wrap">
                {reviewRequest.notes}
              </div>
              {(() => {
                const safeSubmissionUrl = safeHttpUrl(reviewRequest.submissionUrl);
                if (!safeSubmissionUrl) return null;
                return (
                  <a
                    href={safeSubmissionUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#005073] hover:underline"
                  >
                    Linku i dorëzuar ↗
                  </a>
                );
              })()}
            </div>
          ) : (
            <form onSubmit={handleManualSubmit} className="space-y-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Link i Provës / Formularit (opsionale)
                </label>
                <input
                  type="url"
                  placeholder="https://..."
                  value={manualUrl}
                  onChange={(e) => setManualUrl(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 focus:border-[#007B3D] focus:ring-2 focus:ring-[#007B3D]/15"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Përshkrimi / Kodi i Konfirmimit / Prova e Zgjidhjes *
                </label>
                <textarea
                  rows={2}
                  required
                  placeholder="Shkruani çfarë plotësuat te formulari ose hapat/provat që konfirmojnë zgjidhjen..."
                  value={manualNotes}
                  onChange={(e) => setManualNotes(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:border-[#007B3D] focus:ring-2 focus:ring-[#007B3D]/15"
                />
              </div>
              <button
                type="submit"
                disabled={submittingManual}
                className="bg-[#005073] hover:bg-[#0B253A] text-white font-bold text-xs px-4 py-2 rounded-xl transition-colors disabled:opacity-50"
              >
                {submittingManual ? 'Duke dërguar...' : 'Dërgo & Vulos Sfidën për Vlerësim'}
              </button>
            </form>
          )}
        </div>
      )}

      {feedback && (
        <div
          className={clsx(
            'rounded-xl px-3.5 py-2.5 text-xs font-semibold border',
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : feedback.type === 'info'
              ? 'bg-sky-50 border-sky-200 text-[#005073]'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          )}
        >
          {feedback.type === 'success' ? '✓ ' : feedback.type === 'info' ? 'ℹ ' : '⚠ '}
          {feedback.text}
        </div>
      )}
    </div>
  );
}
