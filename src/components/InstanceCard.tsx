'use client';

import React, { useState } from 'react';
import type { Instance, InstanceStatus } from '@/types';
import { getSafeChallengeLinks } from '@/lib/challengeLinks';
import { formatTimeOnly } from '@/lib/formatHistory';
import CountdownTimer from './CountdownTimer';
import ChallengeVerificationBox from './ChallengeVerificationBox';
import clsx from 'clsx';

interface Props {
  instance: Instance;
  challengeDescription?: string;
  onStop: () => void;
  onExtend: () => void;
  onVerified?: () => void;
  onAskSia?: () => void;
  stopping?: boolean;
  extending?: boolean;
}

function StatusBadge({ status }: { status: InstanceStatus }) {
  const styles: Record<InstanceStatus, string> = {
    PROVISIONING: 'bg-sky-500/20 text-sky-200 border-sky-400/40 animate-pulse',
    RUNNING: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40',
    STOPPING: 'bg-amber-500/20 text-amber-200 border-amber-400/40 animate-pulse',
    STOPPED: 'bg-slate-700 text-slate-300 border-slate-600',
    EXPIRED: 'bg-rose-500/20 text-rose-200 border-rose-400/40',
    FAILED: 'bg-rose-500/20 text-rose-200 border-rose-400/40',
  };
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider border rounded-full px-2.5 py-0.5',
        styles[status]
      )}
    >
      <span
        className={clsx(
          'w-1.5 h-1.5 rounded-full',
          status === 'RUNNING' ? 'bg-emerald-400 animate-pulse' : 'bg-current'
        )}
      />
      {status}
    </span>
  );
}

export default function InstanceCard({
  instance,
  challengeDescription,
  onStop,
  onExtend,
  onVerified,
  onAskSia,
  stopping = false,
  extending = false,
}: Props) {
  const [copied, setCopied] = useState(false);

  const isRunning = instance.status === 'RUNNING';
  const isStopping = instance.status === 'STOPPING' || stopping;
  const maxExtensions = instance.maxExtensions ?? 2;
  const extensionsUsed = instance.extensionsCount ?? 0;
  const extensionsRemaining = Math.max(0, maxExtensions - extensionsUsed);
  const canExtend = isRunning && !extending && !isStopping && extensionsRemaining > 0;

  const connStr = instance.connectionUrl || instance.hostUrl || '';
  const isSshOrTcp =
    connStr.startsWith('ssh') ||
    connStr.startsWith('nc ') ||
    connStr.startsWith('tcp://') ||
    instance.challenge?.connectionType === 'SSH' ||
    instance.challenge?.connectionType === 'TCP';

  const resolvedPort = instance.internalPort ?? instance.challenge?.internalPort;
  const localWebUrl =
    !isSshOrTcp && instance.ipAddress
      ? `http://${instance.ipAddress}${resolvedPort && resolvedPort !== 80 ? `:${resolvedPort}` : ''}`
      : '';
  const primaryWebUrl = !isSshOrTcp
    ? instance.hostUrl || instance.connectionUrl || localWebUrl
    : '';
  let dnsHostname = '';
  if (primaryWebUrl) {
    try {
      const parsed = new URL(primaryWebUrl);
      if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(parsed.hostname)) {
        dnsHostname = parsed.hostname;
      }
    } catch {
      // ignore invalid url
    }
  }

  const handleCopy = () => {
    navigator.clipboard.writeText(connStr);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-academy-md">
      {/* Dark Navy NetAcad Lab Workbench Header */}
      <div className="bg-[#0B253A] px-6 py-4 flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="w-9 h-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-[#00B55E]">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14M12 5l7 7-7 7" />
            </svg>
          </div>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h3 className="font-bold text-white text-base sm:text-lg">
                {instance.challenge?.name ?? 'Virtual Lab Environment'}
              </h3>
              <StatusBadge status={instance.status} />
            </div>
            {instance.challenge && (
              <p className="text-xs text-slate-300 mt-0.5">
                {instance.challenge.category} ·{' '}
                <span className="text-[#38BDF8] font-semibold">
                  {instance.effectiveBasePoints ?? instance.challenge.points} pikë
                </span>
                {(instance.penaltyPoints ?? 0) > 0 && (
                  <span className="ml-1.5 text-[11px] text-amber-300 font-semibold">
                    (nga {instance.challenge.points} · -{instance.penaltyPoints} penalizim)
                  </span>
                )}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {onAskSia && (
            <button
              type="button"
              onClick={onAskSia}
              className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-lg bg-[#049FD9] hover:bg-[#0284C7] text-white transition-colors shadow-sm"
            >
              <span>🤖</span>
              <span>Pyet Sia-n</span>
            </button>
          )}
          <span className="font-mono text-xs text-sky-200 border border-sky-400/30 px-2.5 py-1 rounded-lg bg-sky-500/15">
            Tentativa #{instance.attemptNumber ?? 1}
          </span>
          <span className="text-[11px] font-bold text-emerald-300 border border-emerald-400/30 px-2.5 py-1 rounded-lg bg-emerald-500/15">
            SESION I DEDIKUAR
          </span>
        </div>
      </div>

      {/* Body */}
      <div className="p-4 sm:p-6 space-y-4 sm:space-y-5">
        {/* Challenge Description & Hardware Spec Badges */}
        {(challengeDescription || (instance.challenge && (instance.challenge.cpuCores || instance.challenge.ramMB))) && (
          <div className="space-y-2.5">
            {challengeDescription && (
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
                {challengeDescription}
              </p>
            )}
            {instance.challenge && (instance.challenge.cpuCores || instance.challenge.ramMB) && (
              <div className="flex flex-wrap gap-2 text-xs">
                {instance.challenge.cpuCores && (
                  <span className="border border-slate-200 rounded-lg px-3 py-1 bg-slate-50 text-slate-700 font-medium">
                    {instance.challenge.cpuCores} vCPU
                  </span>
                )}
                {instance.challenge.ramMB && (
                  <span className="border border-slate-200 rounded-lg px-3 py-1 bg-slate-50 text-slate-700 font-medium">
                    {instance.challenge.ramMB} MB RAM
                  </span>
                )}
                {instance.challenge.diskGB && (
                  <span className="border border-slate-200 rounded-lg px-3 py-1 bg-slate-50 text-slate-700 font-medium">
                    {instance.challenge.diskGB} GB Disk
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {/* Lab Connection Access Box */}
        {isRunning && (primaryWebUrl || connStr || instance.ipAddress) && (
          <div className="bg-emerald-50/60 border border-emerald-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs font-bold text-[#007B3D] uppercase tracking-wider">
                {connStr.startsWith('ssh')
                  ? 'Lidhja me Terminal (SSH)'
                  : instance.challenge?.connectionType === 'TCP' || connStr.startsWith('nc ')
                  ? 'Lidhja TCP Port'
                  : 'Aksesi Web i Laboratorit (HTTP)'}
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                {dnsHostname && (
                  <span className="font-mono text-xs text-[#005073] bg-sky-50 border border-sky-200 px-2.5 py-0.5 rounded-md">
                    DNS: <strong>{dnsHostname}</strong>
                  </span>
                )}
                {instance.ipAddress && (
                  <span className="font-mono text-xs text-slate-600 bg-white border border-slate-200 px-2.5 py-0.5 rounded-md">
                    IP Lokale: <strong className="text-slate-900">{instance.ipAddress}</strong>
                    {resolvedPort ? `:${resolvedPort}` : ''}
                  </span>
                )}
              </div>
            </div>

            {isSshOrTcp ? (
              <div className="bg-[#0B253A] p-3 rounded-xl flex items-center justify-between gap-3">
                <code className="font-mono text-emerald-300 text-xs sm:text-sm select-all break-all">
                  {connStr}
                </code>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="text-xs font-semibold text-white bg-white/10 hover:bg-white/20 px-3 py-1.5 rounded-lg whitespace-nowrap transition-colors"
                >
                  {copied ? '✓ U kopjua' : 'Kopjo Komandën'}
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-3">
                  <a
                    href={primaryWebUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono text-sm font-semibold text-[#005073] hover:text-[#049FD9] hover:underline break-all flex-1"
                  >
                    {primaryWebUrl}
                  </a>
                  <a
                    href={primaryWebUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 text-xs font-bold text-white bg-[#007B3D] hover:bg-[#006632] px-4 py-2.5 rounded-lg transition-all whitespace-nowrap shadow-sm"
                  >
                    <span>Hap Laboratorin</span>
                    <span>↗</span>
                  </a>
                </div>
                {localWebUrl && localWebUrl !== primaryWebUrl && (
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white/80 border border-emerald-200/80 text-xs">
                    <span className="text-slate-500 font-semibold">Lidhja direkte lokale (LAN):</span>
                    <a
                      href={localWebUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono font-semibold text-slate-700 hover:text-[#007B3D] hover:underline break-all"
                    >
                      {localWebUrl} ↗
                    </a>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Challenge Extra Links (Forms / Documentation) */}
        {getSafeChallengeLinks(instance.challenge?.links).length > 0 && (
          <div className="bg-sky-50/70 border border-sky-200 rounded-xl p-4 space-y-2.5">
            <span className="text-xs font-bold text-[#005073] uppercase tracking-wider block">
              Formularë &amp; Informacione Shtesë
            </span>
            <div className="flex flex-wrap gap-2">
              {getSafeChallengeLinks(instance.challenge?.links).map((lnk, idx) => (
                <a
                  key={`inst-link-${idx}`}
                  href={lnk.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-lg border border-sky-200 bg-white text-[#005073] hover:bg-[#005073] hover:text-white transition-colors shadow-sm"
                >
                  <span>{lnk.label}</span>
                  <span>↗</span>
                </a>
              ))}
            </div>
          </div>
        )}

        {/* Docker Container Resource Metrics */}
        {instance.stats && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5">
              <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2">
                Përdorimi CPU
              </p>
              <div className="flex items-center gap-3">
                <div className="flex-1 h-2 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className={clsx(
                      'h-full rounded-full',
                      instance.stats.cpuPercent > 80
                        ? 'bg-rose-600'
                        : instance.stats.cpuPercent > 50
                        ? 'bg-amber-500'
                        : 'bg-[#007B3D]'
                    )}
                    style={{ width: `${Math.min(100, instance.stats.cpuPercent)}%` }}
                  />
                </div>
                <span className="font-mono text-xs font-bold text-slate-800 tabular-nums w-12 text-right">
                  {instance.stats.cpuPercent.toFixed(1)}%
                </span>
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5">
              <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2">
                Përdorimi RAM
              </p>
              <div className="flex items-center gap-3">
                <div className="flex-1 h-2 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className={clsx(
                      'h-full rounded-full',
                      instance.stats.memoryMB / instance.stats.memoryLimitMB > 0.8
                        ? 'bg-rose-600'
                        : instance.stats.memoryMB / instance.stats.memoryLimitMB > 0.5
                        ? 'bg-amber-500'
                        : 'bg-[#049FD9]'
                    )}
                    style={{
                      width: `${Math.min(
                        100,
                        (instance.stats.memoryMB / instance.stats.memoryLimitMB) * 100
                      )}%`,
                    }}
                  />
                </div>
                <span className="font-mono text-xs font-semibold text-slate-800 tabular-nums text-right">
                  {instance.stats.memoryMB}
                  <span className="text-slate-500">/{instance.stats.memoryLimitMB}MB</span>
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Session Timer */}
        {isRunning && instance.expiresAt && (
          <CountdownTimer
            expiresAt={instance.expiresAt}
            startedAt={instance.startedAt ?? instance.createdAt}
            serverNow={instance.serverNow}
            ttlMinutes={instance.ttlMinutes}
          />
        )}

        {/* Challenge Verification & Scoring */}
        {instance.challenge && (
          <ChallengeVerificationBox
            challenge={{ ...instance.challenge, id: instance.challengeId }}
            isRunningInstance={isRunning}
            isSolved={Boolean(instance.isSolved)}
            isBlocked={Boolean(instance.isBlocked)}
            penaltyPoints={instance.penaltyPoints ?? instance.challenge.penaltyPoints ?? 0}
            effectiveBasePoints={
              instance.effectiveBasePoints ?? instance.challenge.effectiveBasePoints
            }
            solvedAt={instance.solvedAt}
            earnedPoints={instance.earnedPoints}
            scoreBreakdown={instance.scoreBreakdown}
            verificationMethod={instance.verificationMethod}
            reviewRequest={instance.reviewRequest}
            onVerified={onVerified}
          />
        )}

        {/* Actions */}
        <div className="flex flex-col sm:flex-row gap-3 pt-1">
          <button
            onClick={onExtend}
            disabled={!canExtend}
            className={clsx(
              'flex-1 font-semibold text-xs py-2.5 px-4 rounded-xl border transition-all',
              canExtend
                ? 'border-sky-300 text-[#005073] bg-sky-50 hover:bg-[#005073] hover:text-white'
                : 'border-slate-200 text-slate-400 bg-slate-50 cursor-not-allowed'
            )}
          >
            {extending
              ? 'Duke zgjatur...'
              : extensionsRemaining <= 0
              ? `Limiti i Zgjatjeve u Arrit (${extensionsUsed}/${maxExtensions})`
              : `+ Zgjat Kohën (+30 Min) · ${extensionsRemaining}/${maxExtensions} mbetur`}
          </button>
          <button
            onClick={onStop}
            disabled={isStopping || !isRunning}
            className={clsx(
              'flex-1 font-semibold text-xs py-2.5 px-4 rounded-xl border transition-all',
              isRunning && !isStopping
                ? 'border-rose-300 text-rose-700 bg-rose-50 hover:bg-rose-600 hover:text-white'
                : 'border-slate-200 text-slate-400 bg-slate-50 cursor-not-allowed'
            )}
          >
            {isStopping ? 'Duke ndaluar...' : 'Ndalo Laboratorin'}
          </button>
        </div>

        {/* Meta footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>
              Kërkuar nga ju:{' '}
              <strong className="font-mono text-slate-700">
                {formatTimeOnly(instance.createdAt)}
              </strong>
            </span>
            <span>
              Sfida nisi (gati):{' '}
              <strong className="font-mono text-[#007B3D]">
                {formatTimeOnly(instance.startedAt ?? instance.createdAt)}
              </strong>
            </span>
            <span>
              Skadon më:{' '}
              <strong className="font-mono text-slate-700">
                {formatTimeOnly(instance.expiresAt)}
              </strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
              Tentativa #{instance.attemptNumber ?? 1}
            </span>
            <span className="font-mono text-[11px] text-slate-400">
              ID: {instance.id.slice(0, 8)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
