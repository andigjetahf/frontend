'use client';

import React, { useState } from 'react';
import type { Instance, InstanceStatus } from '@/types';
import CountdownTimer from './CountdownTimer';
import clsx from 'clsx';

interface Props {
  instance: Instance;
  onStop: () => void;
  onExtend: () => void;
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
  onStop,
  onExtend,
  stopping = false,
  extending = false,
}: Props) {
  const [copied, setCopied] = useState(false);

  const isRunning = instance.status === 'RUNNING';
  const isStopping = instance.status === 'STOPPING' || stopping;

  const connStr = instance.connectionUrl || instance.hostUrl || '';
  const isSshOrTcp =
    connStr.startsWith('ssh') ||
    connStr.startsWith('nc ') ||
    connStr.startsWith('tcp://') ||
    instance.challenge?.connectionType === 'SSH' ||
    instance.challenge?.connectionType === 'TCP';

  const resolvedPort = instance.internalPort ?? instance.challenge?.internalPort;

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
                <span className="text-[#38BDF8] font-semibold">{instance.challenge.points} pikë</span>
              </p>
            )}
          </div>
        </div>

        {instance.vmid && (
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono text-xs text-amber-200 border border-amber-400/30 px-2.5 py-1 rounded-lg bg-amber-500/15">
              {instance.proxmoxNode || 'pms1'} · VMID {instance.vmid}
            </span>
            <span className="text-[11px] font-bold text-emerald-300 border border-emerald-400/30 px-2.5 py-1 rounded-lg bg-emerald-500/15">
              HA ACTIVE
            </span>
          </div>
        )}
      </div>

      {/* Body */}
      <div className="p-6 space-y-5">
        {/* Hardware Spec Badges */}
        {instance.challenge && (instance.challenge.cpuCores || instance.challenge.ramMB) && (
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 border border-slate-200 rounded-lg px-3 py-1 bg-slate-50 text-slate-700 font-medium">
              Runtime:{' '}
              <strong className="text-[#005073]">
                {instance.challenge.runtimeType === 'PROXMOX_VM'
                  ? 'Proxmox VM'
                  : instance.challenge.runtimeType === 'DOCKER'
                  ? 'Docker Container'
                  : 'Proxmox LXC (CT)'}
              </strong>
            </span>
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
                {instance.challenge.diskGB} GB ({instance.challenge.storagePool || 'local-lvm'})
              </span>
            )}
          </div>
        )}

        {/* Lab Connection Access Box */}
        {isRunning && (instance.hostUrl || instance.connectionUrl) && (
          <div className="bg-emerald-50/60 border border-emerald-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs font-bold text-[#007B3D] uppercase tracking-wider">
                {connStr.startsWith('ssh')
                  ? 'Lidhja me Terminal (SSH)'
                  : instance.challenge?.connectionType === 'TCP' || connStr.startsWith('nc ')
                  ? 'Lidhja TCP Port'
                  : 'Aksesi Web i Laboratorit (HTTP)'}
              </span>
              {instance.ipAddress && (
                <span className="font-mono text-xs text-slate-600 bg-white border border-slate-200 px-2.5 py-0.5 rounded-md">
                  IP: <strong className="text-slate-900">{instance.ipAddress}</strong>
                  {resolvedPort ? ` : ${resolvedPort}` : ''}
                </span>
              )}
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
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-3">
                <a
                  href={instance.hostUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono text-sm font-semibold text-[#005073] hover:text-[#049FD9] hover:underline break-all flex-1"
                >
                  {instance.hostUrl}
                </a>
                <a
                  href={instance.hostUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 text-xs font-bold text-white bg-[#007B3D] hover:bg-[#006632] px-4 py-2.5 rounded-lg transition-all whitespace-nowrap shadow-sm"
                >
                  <span>Hap Laboratorin</span>
                  <span>↗</span>
                </a>
              </div>
            )}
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
        {(isRunning || instance.status === 'PROVISIONING') && instance.expiresAt && (
          <CountdownTimer expiresAt={instance.expiresAt} />
        )}

        {/* Actions */}
        <div className="flex flex-col sm:flex-row gap-3 pt-1">
          <button
            onClick={onExtend}
            disabled={extending || isStopping || !isRunning}
            className={clsx(
              'flex-1 font-semibold text-xs py-2.5 px-4 rounded-xl border transition-all',
              isRunning && !extending && !isStopping
                ? 'border-sky-300 text-[#005073] bg-sky-50 hover:bg-[#005073] hover:text-white'
                : 'border-slate-200 text-slate-400 bg-slate-50 cursor-not-allowed'
            )}
          >
            {extending ? 'Duke zgjatur...' : '+ Zgjat Kohën (+30 Min)'}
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
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 border-t border-slate-100 pt-3">
          <span>Nisur më: {new Date(instance.createdAt).toLocaleTimeString()}</span>
          <span className="font-mono text-[11px] text-slate-400">ID: {instance.id.slice(0, 8)}</span>
        </div>
      </div>
    </div>
  );
}
