'use client';

import React, { useEffect } from 'react';
import { useCountdown } from '@/hooks/useCountdown';
import clsx from 'clsx';

interface Props {
  expiresAt: string;
  startedAt?: string | null;
  serverNow?: string | null;
  ttlMinutes?: number;
  onExpired?: () => void;
}

export default function CountdownTimer({
  expiresAt,
  startedAt,
  serverNow,
  ttlMinutes,
  onExpired,
}: Props) {
  const { timeLeft, isExpired, percentLeft } = useCountdown(
    expiresAt,
    startedAt,
    serverNow,
    ttlMinutes
  );

  useEffect(() => {
    if (isExpired && onExpired) onExpired();
  }, [isExpired, onExpired]);

  const barColor =
    percentLeft > 50
      ? 'bg-[#007B3D]'
      : percentLeft > 20
      ? 'bg-amber-500'
      : 'bg-rose-600';

  const textColor =
    percentLeft > 50
      ? 'text-[#007B3D]'
      : percentLeft > 20
      ? 'text-amber-600'
      : 'text-rose-600';

  return (
    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex flex-col gap-2 w-full">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-600 uppercase tracking-wider">
          Koha e Mbetur e Sesionit
        </span>
        <span
          className={clsx(
            'font-mono text-sm font-bold tabular-nums',
            textColor,
            isExpired && 'animate-pulse'
          )}
        >
          {isExpired ? 'SKADUAR' : timeLeft}
        </span>
      </div>

      <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
        <div
          className={clsx('h-full rounded-full transition-all duration-1000 ease-linear', barColor)}
          style={{ width: `${percentLeft}%` }}
        />
      </div>

      <div className="flex items-center justify-between text-[11px] text-slate-500">
        <span>Auto-cleanup aktiv pas skadimit</span>
        <span className={clsx('font-semibold', textColor)}>
          {Math.round(percentLeft)}% mbetur
        </span>
      </div>
    </div>
  );
}
