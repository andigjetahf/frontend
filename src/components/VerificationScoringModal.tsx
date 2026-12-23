'use client';

import React, { useEffect, useMemo, useState } from 'react';
import type {
  AdminChallenge,
  AdminUser,
  ChallengeBlockItem,
  PointAdjustmentItem,
  SubmissionItem,
  VerificationRequestItem,
} from '@/types';
import {
  approveVerificationRequest,
  awardAdminSubmission,
  deleteAdminPointAdjustment,
  deleteAdminSubmission,
  getAdminChallenges,
  getAdminPointAdjustments,
  getAdminUsers,
  rejectVerificationRequest,
  unblockChallengeForUser,
  updateAdminSubmissionPoints,
} from '@/lib/backendApi';
import { formatDateTimeShort, formatVerificationMethod } from '@/lib/formatHistory';
import PointAdjustmentDialog from './PointAdjustmentDialog';
import clsx from 'clsx';

type VerificationTab = 'REVIEWS' | 'SUBMISSIONS' | 'BLOCKS' | 'DIRECT_AWARD';

interface VerificationScoringModalProps {
  isOpen: boolean;
  initialTab?: VerificationTab;
  requests: VerificationRequestItem[];
  counts: { pending: number; approved: number; rejected: number };
  submissions: SubmissionItem[];
  challengeBlocks?: ChallengeBlockItem[];
  blockedCount?: number;
  onClose: () => void;
  onRefresh: () => void;
}

export default function VerificationScoringModal({
  isOpen,
  initialTab = 'REVIEWS',
  requests,
  counts,
  submissions,
  challengeBlocks = [],
  blockedCount = 0,
  onClose,
  onRefresh,
}: VerificationScoringModalProps) {
  const [activeTab, setActiveTab] = useState<VerificationTab>(initialTab);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'>(
    'ALL'
  );
  const [blockFilter, setBlockFilter] = useState<'ALL' | 'BLOCKED' | 'NORMAL'>('ALL');
  const [subSearch, setSubSearch] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setNotice(null);
      setError(null);
    }
  }, [isOpen, initialTab]);

  // Unblock / Anti-Cheat decision dialog
  const [unblockTarget, setUnblockTarget] = useState<ChallengeBlockItem | null>(null);
  const [unblockAction, setUnblockAction] = useState<'UNBLOCK' | 'KEEP_BLOCKED'>('UNBLOCK');
  const [unblockPenalty, setUnblockPenalty] = useState<number>(0);
  const [unblockTotalDeduct, setUnblockTotalDeduct] = useState<number>(0);
  const [unblockReason, setUnblockReason] = useState<string>('');
  const [unblockSaving, setUnblockSaving] = useState(false);

  // Approve / Reject dialog
  const [reviewModal, setReviewModal] = useState<{
    item: VerificationRequestItem;
    action: 'APPROVE' | 'REJECT';
  } | null>(null);
  const [reviewPoints, setReviewPoints] = useState(500);
  const [reviewNotes, setReviewNotes] = useState('');
  const [reviewSaving, setReviewSaving] = useState(false);

  // Edit Submission Points dialog
  const [editSubTarget, setEditSubTarget] = useState<SubmissionItem | null>(null);
  const [editSubPoints, setEditSubPoints] = useState(0);
  const [editSubNotes, setEditSubNotes] = useState('');
  const [editSubSaving, setEditSubSaving] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  // Direct Award & Adjustments tab state
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [challenges, setChallenges] = useState<AdminChallenge[]>([]);
  const [adjustments, setAdjustments] = useState<PointAdjustmentItem[]>([]);
  const [loadedDirectData, setLoadedDirectData] = useState(false);

  const [awardUserId, setAwardUserId] = useState('');
  const [awardChallengeId, setAwardChallengeId] = useState('');
  const [awardPoints, setAwardPoints] = useState(500);
  const [awardNotes, setAwardNotes] = useState('');
  const [awardSaving, setAwardSaving] = useState(false);

  const [adjustUserTarget, setAdjustUserTarget] = useState<AdminUser | null>(null);

  const loadDirectTabResources = async () => {
    try {
      const [uList, cList, adjList] = await Promise.all([
        getAdminUsers(),
        getAdminChallenges(),
        getAdminPointAdjustments(),
      ]);
      setUsers(uList);
      setChallenges(cList);
      setAdjustments(adjList);
      if (uList.length > 0 && !awardUserId) setAwardUserId(uList[0].id);
      if (cList.length > 0 && !awardChallengeId) {
        setAwardChallengeId(cList[0].id);
        setAwardPoints(cList[0].points ?? 500);
      }
      setLoadedDirectData(true);
    } catch {
      setError('Dështoi ngarkimi i studentëve dhe sfidave.');
    }
  };

  useEffect(() => {
    if (isOpen && activeTab === 'DIRECT_AWARD' && !loadedDirectData) {
      void loadDirectTabResources();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, activeTab, loadedDirectData]);

  const filteredRequests = useMemo(() => {
    if (statusFilter === 'ALL') return requests;
    return requests.filter((r) => r.status === statusFilter);
  }, [requests, statusFilter]);

  const filteredSubmissions = useMemo(() => {
    const q = subSearch.trim().toLowerCase();
    if (!q) return submissions;
    return submissions.filter(
      (s) =>
        (s.user?.username || '').toLowerCase().includes(q) ||
        (s.user?.displayName || '').toLowerCase().includes(q) ||
        (s.challenge?.name || '').toLowerCase().includes(q) ||
        (s.verificationMethod || '').toLowerCase().includes(q)
    );
  }, [submissions, subSearch]);

  const filteredBlocks = useMemo(() => {
    if (blockFilter === 'ALL') return challengeBlocks;
    return challengeBlocks.filter((b) => b.status === blockFilter);
  }, [challengeBlocks, blockFilter]);

  if (!isOpen) return null;

  const openUnblockModal = (item: ChallengeBlockItem) => {
    const basePts = item.challenge?.points ?? 500;
    const suggestedPenalty =
      basePts > 0 ? Math.min(basePts, Math.round(basePts * 0.25)) : 0;
    setUnblockTarget(item);
    setUnblockAction('UNBLOCK');
    setUnblockPenalty(suggestedPenalty);
    setUnblockTotalDeduct(0);
    setUnblockReason('');
    setError(null);
  };

  const handleUnblockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unblockTarget) return;
    setUnblockSaving(true);
    setError(null);
    try {
      const res = await unblockChallengeForUser(unblockTarget.id, {
        action: unblockAction,
        penaltyPoints: unblockAction === 'UNBLOCK' ? unblockPenalty : 0,
        deductTotalPoints: unblockTotalDeduct,
        reason: unblockReason.trim() || undefined,
      });
      setNotice(res.message);
      setUnblockTarget(null);
      onRefresh();
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi aplikimi i vendimit Anti-Cheat.');
    } finally {
      setUnblockSaving(false);
    }
  };

  const openApproveReject = (item: VerificationRequestItem, action: 'APPROVE' | 'REJECT') => {
    setReviewModal({ item, action });
    setReviewPoints(item.suggestedGameTheoryPoints ?? item.challenge?.points ?? 500);
    setReviewNotes('');
    setError(null);
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewModal) return;
    setReviewSaving(true);
    setError(null);
    try {
      const suggestedPoints = reviewModal.item.suggestedGameTheoryPoints;
      const res =
        reviewModal.action === 'APPROVE'
          ? await approveVerificationRequest(reviewModal.item.id, {
              points: reviewPoints,
              useGameTheory:
                suggestedPoints !== undefined && reviewPoints === suggestedPoints,
              reviewerNotes: reviewNotes.trim() || undefined,
            })
          : await rejectVerificationRequest(reviewModal.item.id, {
              reviewerNotes: reviewNotes.trim() || undefined,
            });
      setNotice(res.message);
      setReviewModal(null);
      onRefresh();
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi vendimi i vlerësimit.');
    } finally {
      setReviewSaving(false);
    }
  };

  const handleSaveSubmissionPoints = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editSubTarget) return;
    setEditSubSaving(true);
    setError(null);
    try {
      const res = await updateAdminSubmissionPoints(editSubTarget.id, {
        points: editSubPoints,
        notes: editSubNotes.trim() || undefined,
      });
      setNotice(res.message);
      setEditSubTarget(null);
      onRefresh();
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi ndryshimi i pikëve.');
    } finally {
      setEditSubSaving(false);
    }
  };

  const handleRevokeSubmission = async (id: string) => {
    setRevokingId(id);
    setError(null);
    try {
      await deleteAdminSubmission(id);
      setNotice('Zgjidhja u hoq dhe sfida u zhbllokua për studentin.');
      onRefresh();
    } catch {
      setError('Dështoi heqja e zgjidhjes.');
    } finally {
      setRevokingId(null);
    }
  };

  const handleDirectAwardSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!awardUserId || !awardChallengeId) return;
    setAwardSaving(true);
    setError(null);
    try {
      const res = await awardAdminSubmission({
        userId: awardUserId,
        challengeId: awardChallengeId,
        points: awardPoints,
        notes: awardNotes.trim() || undefined,
      });
      setNotice(res.message);
      setAwardNotes('');
      onRefresh();
      await loadDirectTabResources();
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi dhënia e pikëve.');
    } finally {
      setAwardSaving(false);
    }
  };

  const handleDeleteAdjustment = async (id: string) => {
    try {
      await deleteAdminPointAdjustment(id);
      setNotice('Rregullimi i pikëve u hoq.');
      onRefresh();
      await loadDirectTabResources();
    } catch {
      setError('Dështoi heqja e rregullimit.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-2 sm:p-3">
      <div className="bg-white border border-slate-200 rounded-xl sm:rounded-2xl w-full max-w-none h-[calc(100vh-1rem)] sm:h-[calc(100vh-1.5rem)] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-6 py-4 bg-[#0B253A] text-white flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="px-2.5 py-1 rounded-md bg-[#007B3D] text-white text-[11px] font-bold tracking-wider">
              ZGJIDHJE &amp; PIKË
            </span>
            <div>
              <h2 className="text-base sm:text-lg font-bold">
                Zgjidhjet, Vlerësimi Manual &amp; Ndryshimi i Pikëve
              </h2>
              <p className="text-xs text-slate-300">
                Aprovo/refuzo kërkesat, rishiko pikët e Teorisë së Lojërave ose apliko penalizime
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-300 hover:text-white text-xs font-semibold border border-white/20 px-3 py-1.5 rounded-lg hover:bg-white/10 transition-colors"
          >
            ✕ Mbylle
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setActiveTab('REVIEWS')}
              className={clsx(
                'text-xs font-bold px-3.5 py-2 rounded-xl border transition-colors',
                activeTab === 'REVIEWS'
                  ? 'bg-[#0B253A] text-white border-[#0B253A]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
              )}
            >
              Kërkesat për Vlerësim ({counts.pending} në pritje)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('SUBMISSIONS')}
              className={clsx(
                'text-xs font-bold px-3.5 py-2 rounded-xl border transition-colors',
                activeTab === 'SUBMISSIONS'
                  ? 'bg-[#0B253A] text-white border-[#0B253A]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
              )}
            >
              Regjistri i Zgjidhjeve ({submissions.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('BLOCKS')}
              className={clsx(
                'text-xs font-bold px-3.5 py-2 rounded-xl border transition-colors',
                activeTab === 'BLOCKS'
                  ? 'bg-rose-600 text-white border-rose-600'
                  : blockedCount > 0
                  ? 'bg-rose-50 text-rose-800 border-rose-200 hover:bg-rose-100'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
              )}
            >
              🚫 Bllokime Mashtrimi ({blockedCount})
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('DIRECT_AWARD');
                if (!loadedDirectData) void loadDirectTabResources();
              }}
              className={clsx(
                'text-xs font-bold px-3.5 py-2 rounded-xl border transition-colors',
                activeTab === 'DIRECT_AWARD'
                  ? 'bg-[#007B3D] text-white border-[#007B3D]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
              )}
            >
              + Jep Pikë / Penalizime Totale
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              onRefresh();
              if (activeTab === 'DIRECT_AWARD') void loadDirectTabResources();
            }}
            className="text-xs font-semibold text-slate-600 hover:text-[#005073] bg-white px-3 py-2 rounded-xl border border-slate-200"
          >
            ↻ Rifresko
          </button>
        </div>

        {/* Notices */}
        {notice && (
          <div className="mx-6 mt-4 p-3 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs flex items-center justify-between">
            <span>✓ {notice}</span>
            <button type="button" onClick={() => setNotice(null)} className="font-bold">
              ✕
            </button>
          </div>
        )}
        {error && (
          <div className="mx-6 mt-4 p-3 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-xs flex items-center justify-between">
            <span>⚠ {error}</span>
            <button type="button" onClick={() => setError(null)} className="font-bold">
              ✕
            </button>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {activeTab === 'REVIEWS' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { key: 'ALL', label: `Të Gjitha (${requests.length})` },
                    { key: 'PENDING', label: `Në Pritje (${counts.pending})` },
                    { key: 'APPROVED', label: `Aprovuar (${counts.approved})` },
                    { key: 'REJECTED', label: `Refuzuar (${counts.rejected})` },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.key}
                    type="button"
                    onClick={() => setStatusFilter(st.key)}
                    className={clsx(
                      'text-xs font-semibold px-3 py-1.5 rounded-lg border transition-colors',
                      statusFilter === st.key
                        ? 'bg-[#005073] text-white border-[#005073]'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    )}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-academy-sm">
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
                      {filteredRequests.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="text-center text-slate-500 py-10">
                            Nuk ka kërkesa në këtë kategori.
                          </td>
                        </tr>
                      ) : (
                        filteredRequests.map((req) => {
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
                                <span className="text-[11px] font-bold text-[#007B3D] block">
                                  Bazë: {req.challenge?.points ?? 500} pikë
                                </span>
                                {req.suggestedGameTheoryPoints !== undefined &&
                                  req.status === 'PENDING' && (
                                    <span className="text-[10px] font-semibold text-[#005073] block">
                                      Sugjerim (Teoria e Lojërave): {req.suggestedGameTheoryPoints}{' '}
                                      pts
                                    </span>
                                  )}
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
                                      onClick={() => openApproveReject(req, 'APPROVE')}
                                      className="text-[11px] font-bold px-2.5 py-1 rounded-lg border border-emerald-200 bg-emerald-50 text-[#007B3D] hover:bg-[#007B3D] hover:text-white transition-colors"
                                    >
                                      ✓ Aprovo
                                    </button>
                                  )}
                                  {req.status === 'PENDING' && (
                                    <button
                                      type="button"
                                      onClick={() => openApproveReject(req, 'REJECT')}
                                      className="text-[11px] font-bold px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white transition-colors"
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
            </div>
          )}

          {activeTab === 'SUBMISSIONS' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <input
                  type="text"
                  placeholder="Filtro sipas studentit, sfidës ose metodës..."
                  value={subSearch}
                  onChange={(e) => setSubSearch(e.target.value)}
                  className="w-full sm:w-80 bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs text-slate-800 focus:border-[#007B3D]"
                />
                <span className="text-xs text-slate-500">
                  Mund të ndryshoni pikët e fituara për çdo sfidë në rast shkeljeje ose vlerësimi të
                  saktë.
                </span>
              </div>

              <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-academy-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-left">
                    <thead className="bg-slate-50 border-b border-slate-200">
                      <tr>
                        {[
                          'Studenti',
                          'Sfida',
                          'Mënyra & Teoria e Lojërave',
                          'Flag / Shënim',
                          'Pikët e Marra',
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
                      {filteredSubmissions.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="text-center text-slate-500 py-10">
                            Nuk ka zgjidhje të regjistruara.
                          </td>
                        </tr>
                      ) : (
                        filteredSubmissions.map((sub) => {
                          const bd = sub.scoreBreakdown as any;
                          const riskScore = Number(bd?.cheatRisk?.score ?? 0);
                          return (
                            <tr key={sub.id} className="hover:bg-slate-50 transition-colors">
                              <td className="px-4 py-3">
                                <div className="font-bold text-slate-900">
                                  {sub.user?.displayName || sub.user?.username || sub.userId.slice(0, 8)}
                                </div>
                                <div className="font-mono text-[11px] text-slate-500">
                                  @{sub.user?.username}
                                </div>
                              </td>
                              <td className="px-4 py-3">
                                <div className="font-semibold text-slate-800">
                                  {sub.challenge?.name || sub.challengeId.slice(0, 8)}
                                </div>
                                {sub.challenge?.points !== undefined && (
                                  <span className="text-[10px] text-slate-500">
                                    Bazë: {sub.challenge.points} pts
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-3">
                                <div className="flex flex-wrap items-center gap-1">
                                  <span className="inline-block text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-sky-50 text-[#005073] border border-sky-200">
                                    {formatVerificationMethod(sub.verificationMethod)}
                                  </span>
                                  {riskScore >= 25 && (
                                    <span
                                      className={clsx(
                                        'inline-block text-[10px] font-bold px-2 py-0.5 rounded-full border',
                                        riskScore >= 70
                                          ? 'bg-rose-100 text-rose-800 border-rose-300'
                                          : riskScore >= 45
                                          ? 'bg-amber-100 text-amber-800 border-amber-300'
                                          : 'bg-slate-100 text-slate-700 border-slate-300'
                                      )}
                                    >
                                      ⚠ Risk {riskScore}/100
                                    </span>
                                  )}
                                </div>
                                {bd?.model === 'GAME_THEORY_DYNAMIC' && (
                                  <div className="text-[10px] text-slate-500 mt-1 space-y-0.5">
                                    <div>
                                      {bd.isFirstSolver
                                        ? '★ I pari'
                                        : `${bd.priorSolversCount} para tij`}{' '}
                                      · Tentativa: {Math.max(1, Number(bd.attemptsCount || 1))} ·
                                      Zgjatje: {bd.extensionsCount ?? 0}
                                      {bd.guessFactor !== undefined && Number(bd.guessFactor) < 1
                                        ? ` · Saktësia: ${Math.round(Number(bd.guessFactor) * 100)}%`
                                        : ''}
                                      {bd.adminOverridePoints != null
                                        ? ` · Admin Override`
                                        : ''}
                                    </div>
                                    {Array.isArray(bd.cheatRisk?.signals) &&
                                      bd.cheatRisk.signals.length > 0 && (
                                        <div className="text-rose-700 font-semibold">
                                          {bd.cheatRisk.signals.join(' · ')}
                                        </div>
                                      )}
                                  </div>
                                )}
                              </td>
                              <td
                                className="px-4 py-3 font-mono text-[11px] text-slate-600 max-w-xs truncate"
                                title={sub.notes || sub.flag}
                              >
                                <div>{sub.flag}</div>
                                {sub.notes && (
                                  <div className="text-[10px] font-sans text-slate-500 truncate">
                                    {sub.notes}
                                  </div>
                                )}
                              </td>
                              <td className="px-4 py-3 font-bold text-[#007B3D] tabular-nums whitespace-nowrap">
                                {sub.points} pts
                              </td>
                              <td className="px-4 py-3 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                                {formatDateTimeShort(sub.solvedAt)}
                              </td>
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditSubTarget(sub);
                                      setEditSubPoints(sub.points);
                                      setEditSubNotes('');
                                    }}
                                    className="text-[11px] font-semibold px-2.5 py-1 rounded-lg border border-sky-200 bg-sky-50 text-[#005073] hover:bg-[#005073] hover:text-white transition-colors"
                                  >
                                    ✎ Ndrysho Pikët
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleRevokeSubmission(sub.id)}
                                    disabled={revokingId === sub.id}
                                    className="text-[11px] font-semibold px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white transition-colors disabled:opacity-50"
                                  >
                                    {revokingId === sub.id ? '...' : 'Hiq'}
                                  </button>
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
            </div>
          )}

          {activeTab === 'BLOCKS' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      { key: 'ALL', label: `Të Gjitha (${challengeBlocks.length})` },
                      { key: 'BLOCKED', label: `Të Bllokuara (${blockedCount})` },
                      {
                        key: 'NORMAL',
                        label: `Zhbllokuara me Penalizim (${challengeBlocks.filter((b) => b.status === 'NORMAL').length})`,
                      },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setBlockFilter(f.key)}
                      className={clsx(
                        'text-xs font-semibold px-3 py-1.5 rounded-lg border transition-colors',
                        blockFilter === f.key
                          ? 'bg-rose-600 text-white border-rose-600'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      )}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <span className="text-[11px] text-slate-500">
                  Kur studenti tenton mashtrim (Teoria e Lojërave CRITICAL, brute-force, dorëzim pa
                  lab aktiv ose flag i studentit tjetër), sfida vuloset e BLLOKUAR dhe njoftimi
                  ruhet këtu që Admini të vendosë kur dhe si të veprojë.
                </span>
              </div>

              <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-academy-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-left">
                    <thead className="bg-slate-50 border-b border-slate-200">
                      <tr>
                        {[
                          'Studenti',
                          'Sfida & Pikët',
                          'Arsyeja e Sistemit',
                          'Statusi / Penalizimi',
                          'Koha',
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
                      {filteredBlocks.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="text-center text-slate-500 py-10">
                            Nuk ka tentativa mashtrimi ose bllokime të regjistruara.
                          </td>
                        </tr>
                      ) : (
                        filteredBlocks.map((item) => {
                          const isBlk = item.status === 'BLOCKED';
                          const origPts = item.challenge?.points ?? 0;
                          return (
                            <tr
                              key={item.id}
                              className={clsx(
                                'transition-colors',
                                isBlk ? 'bg-rose-50/40 hover:bg-rose-50/70' : 'hover:bg-slate-50'
                              )}
                            >
                              <td className="px-4 py-3">
                                <div className="font-bold text-slate-900">
                                  {item.user?.displayName || item.user?.username || item.userId.slice(0, 8)}
                                </div>
                                <div className="font-mono text-[11px] text-slate-500">
                                  @{item.user?.username}
                                </div>
                              </td>
                              <td className="px-4 py-3">
                                <div className="font-semibold text-slate-800">
                                  {item.challenge?.name || item.challengeId.slice(0, 8)}
                                </div>
                                <span className="text-[10px] text-slate-500">
                                  Origjinale: {origPts} pikë
                                </span>
                              </td>
                              <td className="px-4 py-3 max-w-md text-slate-700 whitespace-pre-wrap">
                                {item.reason || 'Tentativë mashtrimi (dorëzim pa hapur sfidën).'}
                              </td>
                              <td className="px-4 py-3">
                                {isBlk ? (
                                  <div>
                                    <span className="inline-block text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full border bg-rose-100 text-rose-800 border-rose-300">
                                      🚫 E BLLOKUAR · 0 PIKË
                                    </span>
                                    {item.penaltyPoints > 0 && (
                                      <span className="block text-[10px] text-rose-700 mt-0.5">
                                        Penalizim i mëparshëm: -{item.penaltyPoints} pts
                                      </span>
                                    )}
                                  </div>
                                ) : (
                                  <div>
                                    <span className="inline-block text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full border bg-amber-50 text-amber-800 border-amber-200">
                                      ✓ Zhbllokuar (-{item.penaltyPoints} pts)
                                    </span>
                                    <span className="block text-[10px] font-semibold text-[#007B3D] mt-0.5">
                                      Bazë e re: {item.effectiveBasePoints} / {origPts} pikë
                                    </span>
                                  </div>
                                )}
                              </td>
                              <td className="px-4 py-3 font-mono text-[11px] text-slate-600 tabular-nums whitespace-nowrap">
                                {formatDateTimeShort(isBlk ? item.blockedAt : item.unblockedAt || item.updatedAt)}
                              </td>
                              <td className="px-4 py-3">
                                {isBlk ? (
                                  <button
                                    type="button"
                                    onClick={() => openUnblockModal(item)}
                                    className="text-[11px] font-bold px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-600 hover:text-white transition-colors whitespace-nowrap"
                                  >
                                    ⚖ Vendos / Zhblloko
                                  </button>
                                ) : (
                                  <span className="text-[11px] text-slate-400 font-semibold">
                                    E hapur për studentin
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'DIRECT_AWARD' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
              {/* Direct Challenge Award */}
              <form
                onSubmit={handleDirectAwardSubmit}
                className="border border-slate-200 rounded-2xl p-5 bg-slate-50/70 space-y-4"
              >
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    + Jep Pikë Direkt për një Sfidë
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Shënoni sfidën të zgjidhur (e vulosur) dhe jepni pikët studenti.
                  </p>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Studenti *</label>
                  <select
                    required
                    value={awardUserId}
                    onChange={(e) => setAwardUserId(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2"
                  >
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.displayName} (@{u.username}) — {u.totalPoints ?? 0} pts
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
                      const found = challenges.find((c) => c.id === id);
                      if (found) setAwardPoints(found.points ?? 500);
                    }}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2"
                  >
                    {challenges.map((c) => (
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
                    max={50000}
                    required
                    value={awardPoints}
                    onChange={(e) => setAwardPoints(parseInt(e.target.value, 10) || 0)}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 font-bold text-[#007B3D]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Shënim</label>
                  <input
                    type="text"
                    placeholder="p.sh. Formulari u plotësua te Google Forms"
                    value={awardNotes}
                    onChange={(e) => setAwardNotes(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2"
                  />
                </div>

                <button
                  type="submit"
                  disabled={awardSaving || !awardUserId || !awardChallengeId}
                  className="w-full py-2.5 px-4 bg-[#007B3D] hover:bg-[#006632] text-white font-bold rounded-xl disabled:opacity-50"
                >
                  {awardSaving ? 'Duke regjistruar...' : `Regjistro Zgjidhjen (+${awardPoints} pts)`}
                </button>
              </form>

              {/* Penalize / Adjust Total Points */}
              <div className="border border-slate-200 rounded-2xl p-5 bg-white space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      ⚖ Penalizime &amp; Ndryshim i Pikëve Totale
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Zgjidh një përdorues për të zbritur pikë në rast shkeljeje ose shtuar bonus.
                    </p>
                  </div>
                </div>

                <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
                  {users.map((u) => (
                    <div
                      key={u.id}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-slate-50"
                    >
                      <div>
                        <div className="font-bold text-slate-900">{u.displayName}</div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          @{u.username} · {u.totalPoints ?? 0} pts
                          {(u.adjustmentPoints ?? 0) !== 0
                            ? ` (rregullim: ${
                                (u.adjustmentPoints ?? 0) > 0
                                  ? `+${u.adjustmentPoints}`
                                  : u.adjustmentPoints
                              })`
                            : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setAdjustUserTarget(u)}
                        className="px-2.5 py-1 rounded-lg border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-600 hover:text-white font-bold text-[11px] transition-colors shrink-0"
                      >
                        ⚖ Ndrysho Pikët
                      </button>
                    </div>
                  ))}
                </div>

                {adjustments.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="font-bold text-slate-700 text-[11px] uppercase tracking-wider">
                      Historiku i Penalizimeve / Rregullimeve
                    </div>
                    <div className="max-h-44 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
                      {adjustments.slice(0, 20).map((adj) => (
                        <div
                          key={adj.id}
                          className="px-3 py-2 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <span
                              className={clsx(
                                'font-bold font-mono mr-2',
                                adj.deltaPoints < 0 ? 'text-rose-600' : 'text-[#007B3D]'
                              )}
                            >
                              {adj.deltaPoints >= 0 ? `+${adj.deltaPoints}` : adj.deltaPoints} pts
                            </span>
                            <span className="font-semibold text-slate-800">
                              {adj.user?.displayName || adj.user?.username}
                            </span>
                            <div className="text-[10px] text-slate-500 truncate">
                              {adj.reason} · {formatDateTimeShort(adj.createdAt)}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteAdjustment(adj.id)}
                            className="text-[10px] font-semibold text-rose-700 hover:underline shrink-0"
                          >
                            Hiq
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Approve / Reject Modal */}
      {reviewModal && (
        <div className="fixed inset-0 z-[70] bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleReviewSubmit}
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
                  <label className="font-semibold text-slate-700">Pikët që do t&apos;i jepen</label>
                  {reviewModal.item.suggestedGameTheoryPoints !== undefined && (
                    <button
                      type="button"
                      onClick={() =>
                        setReviewPoints(reviewModal.item.suggestedGameTheoryPoints ?? reviewPoints)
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
                  value={reviewPoints}
                  onChange={(e) => setReviewPoints(parseInt(e.target.value, 10) || 0)}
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
                value={reviewNotes}
                onChange={(e) => setReviewNotes(e.target.value)}
                placeholder={
                  reviewModal.action === 'APPROVE'
                    ? 'Zgjidhja u konfirmua me sukses.'
                    : 'Shkruani çfarë duhet rregulluar që studenti ta rishikojë...'
                }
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
                disabled={reviewSaving}
                className={clsx(
                  'px-4 py-2 rounded-xl text-white font-bold disabled:opacity-50',
                  reviewModal.action === 'APPROVE'
                    ? 'bg-[#007B3D] hover:bg-[#006632]'
                    : 'bg-rose-600 hover:bg-rose-700'
                )}
              >
                {reviewSaving
                  ? 'Duke ruajtur...'
                  : reviewModal.action === 'APPROVE'
                  ? `Aprovo (+${reviewPoints} pts)`
                  : 'Konfirmo Refuzimin'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Challenge Submission Points Dialog */}
      {editSubTarget && (
        <div className="fixed inset-0 z-[70] bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveSubmissionPoints}
            className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 text-xs"
          >
            <h3 className="text-base font-bold text-slate-900">
              ✎ Ndrysho Pikët e Marra për Sfidën
            </h3>
            <p className="text-slate-600">
              Studenti: <strong>{editSubTarget.user?.displayName || editSubTarget.user?.username}</strong>{' '}
              · Sfida: <strong>{editSubTarget.challenge?.name}</strong>
            </p>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Pikët e reja *</label>
              <input
                type="number"
                min={0}
                max={50000}
                required
                value={editSubPoints}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  setEditSubPoints(isNaN(val) ? 0 : Math.max(0, val));
                }}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 font-bold text-[#007B3D]"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Arsyeja e ndryshimit (p.sh. Shkelje / Verifikim)
              </label>
              <input
                type="text"
                value={editSubNotes}
                onChange={(e) => setEditSubNotes(e.target.value)}
                placeholder="p.sh. Penalizim për shkelje rregullash..."
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditSubTarget(null)}
                className="px-4 py-2 border border-slate-300 rounded-xl text-slate-700 font-semibold"
              >
                Anulo
              </button>
              <button
                type="submit"
                disabled={editSubSaving}
                className="px-4 py-2 bg-[#007B3D] hover:bg-[#006632] text-white font-bold rounded-xl disabled:opacity-50"
              >
                {editSubSaving ? 'Duke ruajtur...' : 'Ruaj Pikët'}
              </button>
            </div>
          </form>
        </div>
      )}

      <PointAdjustmentDialog
        isOpen={Boolean(adjustUserTarget)}
        user={adjustUserTarget}
        onClose={() => setAdjustUserTarget(null)}
        onSaved={(msg) => {
          setNotice(msg);
          onRefresh();
          void loadDirectTabResources();
        }}
      />

      {/* Admin Anti-Cheat Decision Modal */}
      {unblockTarget && (
        <div className="fixed inset-0 z-[70] bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleUnblockSubmit}
            className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  ⚖ Vendimi i Administratorit (Anti-Cheat)
                </h3>
                <p className="text-slate-500 mt-0.5">
                  Studenti: <strong>{unblockTarget.user?.displayName || unblockTarget.user?.username}</strong> ·{' '}
                  Sfida: <strong>{unblockTarget.challenge?.name}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUnblockTarget(null)}
                className="text-slate-500 hover:text-slate-900 px-2 py-1 rounded-lg border border-slate-200"
              >
                ✕
              </button>
            </div>

            <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 text-rose-900">
              {unblockTarget.reason}
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1.5">
                Zgjidhni veprimin për sfidën
              </label>
              {/* Admin chooses freely whether to unblock (0+ challenge penalty) or keep sealed, plus optional total points deduction */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setUnblockAction('UNBLOCK')}
                  className={clsx(
                    'py-2 px-3 rounded-xl border font-bold text-center transition-colors',
                    unblockAction === 'UNBLOCK'
                      ? 'bg-[#007B3D] text-white border-[#007B3D]'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  )}
                >
                  🔓 Zhblloko Sfidën
                </button>
                <button
                  type="button"
                  onClick={() => setUnblockAction('KEEP_BLOCKED')}
                  className={clsx(
                    'py-2 px-3 rounded-xl border font-bold text-center transition-colors',
                    unblockAction === 'KEEP_BLOCKED'
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  )}
                >
                  🚫 Lëre të Bllokuar
                </button>
              </div>
            </div>

            {(() => {
              const origPts = unblockTarget.challenge?.points ?? 500;
              const prevPenalty = unblockTarget.penaltyPoints ?? 0;
              const nextTotalPenalty = Math.min(origPts, prevPenalty + Math.max(0, unblockPenalty));
              const nextBase = Math.max(0, origPts - nextTotalPenalty);
              return (
                <>
                  {unblockAction === 'UNBLOCK' && (
                    <>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Heqje pikësh nga sfida (0 = pa penalizim te sfida · max{' '}
                          {Math.max(0, origPts - prevPenalty)})
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={Math.max(0, origPts - prevPenalty)}
                          required
                          value={unblockPenalty}
                          onChange={(e) => {
                            const val = parseInt(e.target.value, 10);
                            setUnblockPenalty(isNaN(val) ? 0 : Math.max(0, val));
                          }}
                          className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 font-bold text-rose-700"
                        />
                      </div>

                      <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 space-y-1 text-emerald-950">
                        <div className="font-bold">
                          Pikët e reja bazë pas zhbllokimit: {nextBase} pikë (nga {origPts})
                        </div>
                        <div className="text-[11px] text-emerald-800">
                          Kur studenti ta hapë dhe ta zgjidhë sfidën, mbi këto {nextBase} pikë do të
                          llogaritet automatikisht Teoria e Lojërave.
                        </div>
                      </div>
                    </>
                  )}

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Zbritje nga pikët totale të studentit (0 = mos hiq pikë totale)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={50000}
                      value={unblockTotalDeduct}
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10);
                        setUnblockTotalDeduct(isNaN(val) ? 0 : Math.max(0, val));
                      }}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 font-bold text-rose-700"
                    />
                  </div>
                </>
              );
            })()}

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Shënim i Administratorit (opsionale)
              </label>
              <input
                type="text"
                placeholder="p.sh. Paralajmërim / Zhbllokuar pa penalizim / Zbritje pikësh"
                value={unblockReason}
                onChange={(e) => setUnblockReason(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setUnblockTarget(null)}
                className="px-4 py-2 border border-slate-300 rounded-xl text-slate-700 font-semibold hover:bg-slate-50"
              >
                Anulo
              </button>
              <button
                type="submit"
                disabled={unblockSaving}
                className={clsx(
                  'px-4 py-2 text-white font-bold rounded-xl disabled:opacity-50',
                  unblockAction === 'KEEP_BLOCKED'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-[#007B3D] hover:bg-[#006632]'
                )}
              >
                {unblockSaving
                  ? 'Duke ruajtur...'
                  : unblockAction === 'KEEP_BLOCKED'
                  ? 'Konfirmo (Mbetet e Bllokuar)'
                  : 'Konfirmo Zhbllokimin'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
