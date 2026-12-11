'use client';

import React from 'react';
import type { ScoreboardEntry, TeamStandingsItem, TeamType } from '@/types';
import { TEAM_META } from '@/lib/teamMeta';
import TeamStandingsPanel from './TeamStandingsPanel';
import clsx from 'clsx';

interface Props {
  entries: ScoreboardEntry[];
  currentUserId?: string;
  teamStandings?: TeamStandingsItem[];
  currentUserTeam?: TeamType | null;
}

function RankBadge({ rank }: { rank: number }) {
  if (rank === 1) {
    return (
      <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-amber-100 text-amber-800 border border-amber-300 font-bold text-xs">
        1
      </span>
    );
  }
  if (rank === 2) {
    return (
      <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-slate-100 text-slate-700 border border-slate-300 font-bold text-xs">
        2
      </span>
    );
  }
  if (rank === 3) {
    return (
      <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-orange-100 text-orange-800 border border-orange-300 font-bold text-xs">
        3
      </span>
    );
  }
  return <span className="font-mono text-slate-500 text-xs font-semibold pl-2">#{rank}</span>;
}

export default function Scoreboard({
  entries,
  currentUserId,
  teamStandings,
  currentUserTeam,
}: Props) {
  const safeEntries = Array.isArray(entries) ? entries : [];
  const hasTeams = Array.isArray(teamStandings) && teamStandings.length > 0;

  if (safeEntries.length === 0) {
    return (
      <div className="space-y-4">
        {hasTeams && (
          <TeamStandingsPanel standings={teamStandings} highlightTeam={currentUserTeam} />
        )}
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center shadow-academy-sm">
          <p className="text-sm font-medium text-slate-500">
            Ende nuk ka pikë të regjistruara. Bëhu i pari që zgjidh një sfidë!
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {hasTeams && (
        <TeamStandingsPanel standings={teamStandings} highlightTeam={currentUserTeam} />
      )}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-academy-sm">
      <div className="overflow-x-auto">
        <table className="w-full text-left">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              {['Pozicioni', 'Studenti', 'Të Zgjidhura', 'Pikët Historike', 'Pasuria në Bankë'].map((h) => (
                <th
                  key={h}
                  className="text-[11px] font-bold text-slate-500 uppercase tracking-wider px-5 py-3.5"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {safeEntries.map((entry) => {
              const isMe = Boolean(currentUserId && entry.userId === currentUserId);
              return (
                <tr
                  key={entry.userId}
                  className={clsx(
                    'transition-colors',
                    isMe
                      ? 'bg-emerald-50/75 hover:bg-emerald-50 ring-1 ring-inset ring-[#007B3D]/30'
                      : entry.rank === 1
                      ? 'bg-amber-50/40 hover:bg-amber-50/70'
                      : 'hover:bg-slate-50'
                  )}
                >
                  <td className="px-5 py-3.5 w-20">
                    <RankBadge rank={entry.rank} />
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="flex flex-col">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-semibold text-slate-900">
                          {entry.displayName}
                        </span>
                        {isMe && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#007B3D] text-white">
                            Ju
                          </span>
                        )}
                        {entry.team && TEAM_META[entry.team] && (
                          <span
                            className={clsx(
                              'text-[10px] font-bold px-2 py-0.5 rounded-full border',
                              TEAM_META[entry.team].badge
                            )}
                          >
                            {TEAM_META[entry.team].shortLabel}
                          </span>
                        )}
                      </div>
                      <span className="font-mono text-xs text-slate-500">@{entry.username}</span>
                    </div>
                  </td>
                <td className="px-5 py-3.5">
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-sky-50 text-[#005073] border border-sky-200 tabular-nums">
                    {entry.solvedCount}
                  </span>
                </td>
                  <td className="px-5 py-3.5">
                    <span className="text-sm font-bold text-[#007B3D] tabular-nums">
                      {entry.totalPoints.toLocaleString()} pts
                    </span>
                    {(entry.teamPoints ?? 0) > 0 && (
                      <span className="block text-[10px] text-slate-500 tabular-nums">
                        Sfidat: {(entry.submissionPoints ?? 0).toLocaleString()} · Ekipi: +
                        {(entry.teamPoints ?? 0).toLocaleString()}
                      </span>
                    )}
                    {(entry.convertedPoints ?? 0) > 0 && (
                      <span className="block text-[10px] text-slate-500 tabular-nums">
                        Aktive: {(entry.activePoints ?? 0).toLocaleString()} · Konv:{' '}
                        {(entry.convertedPoints ?? 0).toLocaleString()}
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-3.5 text-xs">
                    {entry.bank ? (
                      <div>
                        <span className="font-bold text-[#0B253A] tabular-nums">
                          ${entry.bank.portfolioUsd.toFixed(2)}
                        </span>
                        <span className="block text-[10px] font-mono text-slate-500">
                          Cu {entry.bank.copper.toLocaleString('en-US', { maximumFractionDigits: 1 })} ·
                          Ag {entry.bank.silver.toLocaleString('en-US', { maximumFractionDigits: 2 })} ·
                          Au {entry.bank.gold.toLocaleString('en-US', { maximumFractionDigits: 3 })} ·
                          Pt {entry.bank.platinum.toLocaleString('en-US', { maximumFractionDigits: 3 })}
                        </span>
                      </div>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      </div>
    </div>
  );
}
