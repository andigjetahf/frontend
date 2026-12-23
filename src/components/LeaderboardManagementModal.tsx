'use client';

import React, { useEffect, useState } from 'react';
import type { AdminUser, PointAdjustmentItem, ScoreboardEntry } from '@/types';
import {
  deleteAdminPointAdjustment,
  getAdminPointAdjustments,
  getAdminUsers,
} from '@/lib/backendApi';
import { formatDateTimeShort } from '@/lib/formatHistory';
import { TEAM_META } from '@/lib/teamMeta';
import PointAdjustmentDialog from './PointAdjustmentDialog';
import clsx from 'clsx';

interface LeaderboardManagementModalProps {
  isOpen: boolean;
  entries: ScoreboardEntry[];
  onClose: () => void;
  onRefresh: () => void;
}

export default function LeaderboardManagementModal({
  isOpen,
  entries,
  onClose,
  onRefresh,
}: LeaderboardManagementModalProps) {
  const [adjustments, setAdjustments] = useState<PointAdjustmentItem[]>([]);
  const [allUsers, setAllUsers] = useState<AdminUser[]>([]);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [adjustTarget, setAdjustTarget] = useState<{
    id: string;
    username: string;
    displayName: string;
    totalPoints?: number;
    submissionPoints?: number;
    teamPoints?: number;
    convertedPoints?: number;
    adjustmentPoints?: number;
  } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadAdjustments = async () => {
    const [list, usersList] = await Promise.all([
      getAdminPointAdjustments(),
      getAdminUsers().catch(() => [] as AdminUser[]),
    ]);
    setAdjustments(list);
    setAllUsers(usersList);
    if (usersList.length > 0 && !selectedUserId) {
      setSelectedUserId(usersList[0].id);
    }
  };

  useEffect(() => {
    if (isOpen) {
      void loadAdjustments();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleDeleteAdjustment = async (id: string) => {
    await deleteAdminPointAdjustment(id);
    setNotice('Rregullimi i pikëve u hoq.');
    onRefresh();
    await loadAdjustments();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-2 sm:p-3">
      <div className="bg-white border border-slate-200 rounded-xl sm:rounded-2xl w-full max-w-none h-[calc(100vh-1rem)] sm:h-[calc(100vh-1.5rem)] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-6 py-4 bg-[#0B253A] text-white flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="px-2.5 py-1 rounded-md bg-amber-500 text-white text-[11px] font-bold tracking-wider">
              LEADERBOARD
            </span>
            <div>
              <h2 className="text-base sm:text-lg font-bold">
                Renditja e Studentëve (Leaderboard) &amp; Kontrolli i Pikëve
              </h2>
              <p className="text-xs text-slate-300">
                Shiko pikët nga sfidat (Teoria e Lojërave), penalizimet dhe pikët totale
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

        {/* Toolbar */}
        <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="text-slate-600">
            Studentë në renditje: <strong>{entries.length}</strong>
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {allUsers.length > 0 && (
              <div className="flex items-center gap-1.5">
                <select
                  value={selectedUserId}
                  onChange={(e) => setSelectedUserId(e.target.value)}
                  className="bg-white border border-slate-300 rounded-xl px-2.5 py-1.5 text-xs text-slate-800 max-w-[220px]"
                >
                  {allUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.displayName} (@{u.username}) · {u.totalPoints ?? 0} akt.
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    const found = allUsers.find((u) => u.id === selectedUserId);
                    if (found) {
                      setAdjustTarget({
                        id: found.id,
                        username: found.username,
                        displayName: found.displayName,
                        totalPoints: found.totalPoints ?? 0,
                        submissionPoints: found.submissionPoints ?? found.totalPoints ?? 0,
                        teamPoints: found.teamPoints ?? 0,
                        convertedPoints: found.convertedPoints ?? 0,
                        adjustmentPoints: found.adjustmentPoints ?? 0,
                      });
                    }
                  }}
                  className="font-bold px-3 py-1.5 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-600 hover:text-white transition-colors"
                >
                  ⚖ Penalizo / Ndrysho Pikët
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                onRefresh();
                void loadAdjustments();
              }}
              className="font-semibold text-slate-600 hover:text-[#005073] bg-white px-3.5 py-1.5 rounded-xl border border-slate-200"
            >
              ↻ Rifresko
            </button>
          </div>
        </div>

        {notice && (
          <div className="mx-6 mt-4 p-3 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs flex items-center justify-between">
            <span>✓ {notice}</span>
            <button type="button" onClick={() => setNotice(null)} className="font-bold">
              ✕
            </button>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-academy-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                    {[
                      'Poz.',
                      'Studenti',
                      'Të Zgjidhura',
                      'Pikë nga Sfidat',
                      'Rregullime / Shkelje',
                      'Pikët Historike',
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
                  {entries.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center text-slate-500 py-10 text-sm">
                        Ende nuk ka pikë të regjistruara.
                      </td>
                    </tr>
                  ) : (
                    entries.map((entry) => {
                      const adj = entry.adjustmentPoints ?? 0;
                      return (
                        <tr
                          key={entry.userId}
                          className={clsx(
                            'transition-colors',
                            entry.rank === 1 ? 'bg-amber-50/40 hover:bg-amber-50/70' : 'hover:bg-slate-50'
                          )}
                        >
                          <td className="px-4 py-3 font-bold text-slate-700">#{entry.rank}</td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-bold text-slate-900">{entry.displayName}</span>
                              {entry.team && TEAM_META[entry.team] && (
                                <span
                                  className={clsx(
                                    'text-[10px] font-bold px-1.5 py-0.5 rounded-full border',
                                    TEAM_META[entry.team].badge
                                  )}
                                >
                                  {TEAM_META[entry.team].shortLabel}
                                </span>
                              )}
                            </div>
                            <div className="font-mono text-[11px] text-slate-500">
                              @{entry.username}
                            </div>
                          </td>
                          <td className="px-4 py-3 font-bold text-[#005073]">
                            {entry.solvedCount}
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-700">
                            <div>
                              {(entry.submissionPoints ?? entry.totalPoints).toLocaleString()} pts
                            </div>
                            {(entry.teamPoints ?? 0) > 0 && (
                              <div className="text-[10px] text-emerald-700 font-semibold">
                                Ekipi: +{(entry.teamPoints ?? 0).toLocaleString()} pts
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 font-mono">
                            {adj === 0 ? (
                              <span className="text-slate-400">0</span>
                            ) : (
                              <span
                                className={clsx(
                                  'font-bold px-2 py-0.5 rounded-full text-[11px]',
                                  adj < 0
                                    ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                    : 'bg-emerald-50 text-[#007B3D] border border-emerald-200'
                                )}
                              >
                                {adj > 0 ? `+${adj}` : adj} pts
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-sm font-extrabold text-[#007B3D] tabular-nums">
                            <div>{entry.totalPoints.toLocaleString()} pts</div>
                            {(entry.convertedPoints ?? 0) > 0 && (
                              <div className="text-[10px] font-semibold text-slate-500">
                                Aktive: {(entry.activePoints ?? 0).toLocaleString()} · Konv:{' '}
                                {(entry.convertedPoints ?? 0).toLocaleString()}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() =>
                                setAdjustTarget({
                                  id: entry.userId,
                                  username: entry.username,
                                  displayName: entry.displayName,
                                  totalPoints: entry.activePoints ?? entry.totalPoints,
                                  submissionPoints:
                                    entry.submissionPoints ?? entry.activePoints ?? entry.totalPoints,
                                  teamPoints: entry.teamPoints ?? 0,
                                  convertedPoints: entry.convertedPoints ?? 0,
                                  adjustmentPoints: adj,
                                })
                              }
                              className="px-2.5 py-1 rounded-lg border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-600 hover:text-white font-semibold transition-colors"
                            >
                              ⚖ Ndrysho Pikët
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

          {adjustments.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Regjistri i Penalizimeve &amp; Rregullimeve Totale
              </h3>
              <div className="border border-slate-200 rounded-2xl divide-y divide-slate-100 text-xs">
                {adjustments.map((adj) => (
                  <div
                    key={adj.id}
                    className="px-4 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div>
                      <span
                        className={clsx(
                          'font-bold font-mono mr-2',
                          adj.deltaPoints < 0 ? 'text-rose-600' : 'text-[#007B3D]'
                        )}
                      >
                        {adj.deltaPoints >= 0 ? `+${adj.deltaPoints}` : adj.deltaPoints} pts
                      </span>
                      <span className="font-semibold text-slate-900">
                        {adj.user?.displayName || adj.user?.username}
                      </span>
                      <span className="text-slate-500 ml-2">— {adj.reason}</span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono text-[11px] text-slate-400">
                        {formatDateTimeShort(adj.createdAt)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteAdjustment(adj.id)}
                        className="text-rose-700 font-semibold hover:underline"
                      >
                        Hiq
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <PointAdjustmentDialog
        isOpen={Boolean(adjustTarget)}
        user={adjustTarget}
        onClose={() => setAdjustTarget(null)}
        onSaved={(msg) => {
          setNotice(msg);
          onRefresh();
          void loadAdjustments();
        }}
      />
    </div>
  );
}
