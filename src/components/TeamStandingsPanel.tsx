'use client';

import React from 'react';
import type { TeamStandingsItem, TeamType } from '@/types';
import { TEAM_META } from '@/lib/teamMeta';
import clsx from 'clsx';

interface TeamStandingsPanelProps {
  standings: TeamStandingsItem[];
  highlightTeam?: TeamType | null;
}

export default function TeamStandingsPanel({
  standings,
  highlightTeam,
}: TeamStandingsPanelProps) {
  const safe = Array.isArray(standings) ? standings : [];
  if (safe.length === 0) return null;

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
      {safe.map((item, idx) => {
        const meta = TEAM_META[item.team];
        const isMine = highlightTeam === item.team;
        return (
          <div
            key={item.team}
            className={clsx(
              'bg-white border rounded-2xl overflow-hidden shadow-academy-sm transition-all',
              meta.cardBorder,
              isMine && 'ring-2 ring-offset-1 ring-[#007B3D]'
            )}
          >
            <div className={clsx('h-1.5 w-full', meta.accentBar)} />
            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className={clsx('w-2.5 h-2.5 rounded-full', meta.dot)} />
                  <h3 className="text-sm font-extrabold text-slate-900">{item.label}</h3>
                  {isMine && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-[#007B3D] border border-emerald-200">
                      Grupi Yt
                    </span>
                  )}
                </div>
                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 border border-slate-200">
                  #{idx + 1}
                </span>
              </div>

              <div className="grid grid-cols-4 gap-2 text-center text-xs">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-2">
                  <span className="block text-[10px] text-slate-500">Anëtarë</span>
                  <span className="font-bold text-slate-900">{item.memberCount}</span>
                </div>
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2">
                  <span className="block text-[10px] text-emerald-700">Fitore</span>
                  <span className="font-bold text-[#007B3D]">{item.winsCount}</span>
                </div>
                <div className="bg-rose-50 border border-rose-200 rounded-xl p-2">
                  <span className="block text-[10px] text-rose-700">Humbje</span>
                  <span className="font-bold text-rose-700">{item.lossesCount}</span>
                </div>
                <div className={clsx('border rounded-xl p-2', meta.softBg, meta.cardBorder)}>
                  <span className="block text-[10px] text-slate-500">Pikë</span>
                  <span className={clsx('font-extrabold tabular-nums', meta.text)}>
                    {item.totalPointsAwarded.toLocaleString()}
                  </span>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
