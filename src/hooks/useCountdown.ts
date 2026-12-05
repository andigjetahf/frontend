import { useEffect, useRef, useState } from 'react';

const DEFAULT_TTL_MINUTES = 60;

interface CountdownResult {
  timeLeft: string;
  isExpired: boolean;
  percentLeft: number;
}

function formatTime(ms: number): string {
  if (ms <= 0) return '00:00:00';
  const totalSeconds = Math.ceil(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds]
    .map((v) => String(v).padStart(2, '0'))
    .join(':');
}

export function useCountdown(
  expiresAt: string,
  startedAt?: string | null,
  serverNow?: string | null,
  ttlMinutes = DEFAULT_TTL_MINUTES
): CountdownResult {
  const expiresMsRef = useRef(new Date(expiresAt).getTime());
  const clockOffsetRef = useRef(
    serverNow ? new Date(serverNow).getTime() - Date.now() : 0
  );

  const getRemaining = () => expiresMsRef.current - (Date.now() + clockOffsetRef.current);

  const [remaining, setRemaining] = useState<number>(getRemaining);

  useEffect(() => {
    expiresMsRef.current = new Date(expiresAt).getTime();
    if (serverNow) {
      const serverMs = new Date(serverNow).getTime();
      if (!isNaN(serverMs)) {
        clockOffsetRef.current = serverMs - Date.now();
      }
    }
    setRemaining(getRemaining());

    const interval = setInterval(() => {
      const r = getRemaining();
      setRemaining(r);
      if (r <= 0) clearInterval(interval);
    }, 1000);

    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expiresAt, serverNow]);

  const isExpired = remaining <= 0;
  const timeLeft = formatTime(remaining);

  const fallbackTotalMs = ttlMinutes * 60 * 1000;
  const startedMs = startedAt ? new Date(startedAt).getTime() : NaN;
  const expiresMs = new Date(expiresAt).getTime();
  const totalSpanMs =
    !isNaN(startedMs) && !isNaN(expiresMs) && expiresMs > startedMs
      ? expiresMs - startedMs
      : fallbackTotalMs;

  const percentLeft = isExpired
    ? 0
    : Math.min(100, Math.max(0, (remaining / totalSpanMs) * 100));

  return { timeLeft, isExpired, percentLeft };
}
