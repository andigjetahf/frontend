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
    PROVISIONING: 'border-cyber-cyan text-cyber-cyan animate-pulse',
    RUNNING: 'border-cyber-green text-cyber-green',
    STOPPING: 'border-cyber-yellow text-cyber-yellow animate-pulse',
    STOPPED: 'border-gray-500 text-gray-500',
    EXPIRED: 'border-cyber-red text-cyber-red',
    FAILED: 'border-cyber-red text-cyber-red',
  };
  return (
    <span
      className={clsx(
        'font-mono text-xs uppercase tracking-widest border rounded px-2 py-0.5',
        styles[status]
      )}
    >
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
    <div className="border border-cyber-green/30 bg-dark-card rounded-lg p-5 shadow-cyber space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-3">
          <span className="font-mono font-bold text-gray-200 text-base">
            {instance.challenge?.name ?? 'Challenge Environment'}
          </span>
          <StatusBadge status={instance.status} />
        </div>
        {instance.challenge && (
          <span className="font-mono text-xs text-gray-500">
            {instance.challenge.category} ·{' '}
            <span className="text-cyber-cyan">{instance.challenge.points} pts</span>
          </span>
        )}
      </div>

      {/* Hardware & Runtime Pill */}
      {instance.challenge && (instance.challenge.cpuCores || instance.challenge.ramMB) && (
        <div className="flex flex-wrap gap-2 text-[11px] font-mono text-gray-400">
          <span className="border border-dark-border rounded px-2 py-0.5 bg-dark-bg">
            Runtime:{' '}
            <span className="text-cyber-cyan font-bold">
              {instance.challenge.runtimeType === 'PROXMOX_VM'
                ? 'Proxmox VM'
                : instance.challenge.runtimeType === 'DOCKER'
                ? 'Docker'
                : 'Proxmox LXC (CT)'}
            </span>
          </span>
          {instance.challenge.cpuCores && (
            <span className="border border-dark-border rounded px-2 py-0.5 bg-dark-bg">
              {instance.challenge.cpuCores} vCPU
            </span>
          )}
          {instance.challenge.ramMB && (
            <span className="border border-dark-border rounded px-2 py-0.5 bg-dark-bg">
              {instance.challenge.ramMB} MB RAM
            </span>
          )}
          {instance.challenge.diskGB && (
            <span className="border border-dark-border rounded px-2 py-0.5 bg-dark-bg">
              {instance.challenge.diskGB} GB ({instance.challenge.storagePool || 'local-lvm'})
            </span>
          )}
        </div>
      )}

      {/* Host URL / Connection */}
      {isRunning && (instance.hostUrl || instance.connectionUrl) && (
        <div className="bg-dark-bg border border-dark-border rounded p-3 space-y-2">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <p className="font-mono text-xs text-gray-500 uppercase tracking-widest">
              {connStr.startsWith('ssh')
                ? 'Lidhja me Terminal (SSH)'
                : instance.challenge?.connectionType === 'TCP' || connStr.startsWith('nc ')
                ? 'Lidhja TCP Port'
                : 'Target URL / Lidhja HTTP'}
            </p>
            {instance.vmid && (
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-[10px] text-cyber-yellow border border-cyber-yellow/40 px-2 py-0.5 rounded bg-cyber-yellow/10">
                  PROXMOX [{instance.proxmoxNode || 'pms1'}] · VMID: {instance.vmid}
                </span>
                <span className="font-mono text-[10px] text-cyber-green border border-cyber-green/40 px-1.5 py-0.5 rounded bg-cyber-green/10 font-bold">
                  HA ACTIVE
                </span>
              </div>
            )}
          </div>
          {isSshOrTcp ? (
            <div className="bg-black/60 p-2 rounded border border-cyber-cyan/30 flex items-center justify-between gap-2">
              <code className="font-mono text-cyber-green text-xs select-all break-all">
                {connStr}
              </code>
              <button
                type="button"
                onClick={handleCopy}
                className="font-mono text-[10px] text-gray-400 hover:text-cyber-green px-2 py-0.5 rounded border border-dark-border whitespace-nowrap"
              >
                {copied ? '[ KOPIJUAR ✓ ]' : '[ COPY ]'}
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <a
                href={instance.hostUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono text-cyber-cyan text-sm hover:underline break-all flex-1"
              >
                {instance.hostUrl}
              </a>
              <a
                href={instance.hostUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono text-xs text-dark-bg bg-cyber-cyan font-bold px-3 py-1 rounded uppercase hover:bg-cyber-cyan/90 transition-all whitespace-nowrap"
              >
                HAP LAB ↗
              </a>
            </div>
          )}
          {instance.ipAddress && (
            <p className="font-mono text-[11px] text-gray-400">
              IP e Dedikuar: <span className="text-white font-bold">{instance.ipAddress}</span>
              {resolvedPort && <span className="text-gray-500"> (Porta: {resolvedPort})</span>}
            </p>
          )}
        </div>
      )}

      {/* Stats */}
      {instance.stats && (
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-dark-bg border border-dark-border rounded p-3">
            <p className="font-mono text-xs text-gray-500 uppercase tracking-widest mb-1">
              CPU Usage
            </p>
            <div className="flex items-center gap-2">
              <div className="flex-1 h-1.5 bg-dark-border rounded-full overflow-hidden">
                <div
                  className={clsx(
                    'h-full rounded-full',
                    instance.stats.cpuPercent > 80
                      ? 'bg-cyber-red'
                      : instance.stats.cpuPercent > 50
                      ? 'bg-cyber-yellow'
                      : 'bg-cyber-green'
                  )}
                  style={{ width: `${Math.min(100, instance.stats.cpuPercent)}%` }}
                />
              </div>
              <span className="font-mono text-xs text-gray-300 tabular-nums w-12 text-right">
                {instance.stats.cpuPercent.toFixed(1)}%
              </span>
            </div>
          </div>

          <div className="bg-dark-bg border border-dark-border rounded p-3">
            <p className="font-mono text-xs text-gray-500 uppercase tracking-widest mb-1">
              RAM Usage
            </p>
            <div className="flex items-center gap-2">
              <div className="flex-1 h-1.5 bg-dark-border rounded-full overflow-hidden">
                <div
                  className={clsx(
                    'h-full rounded-full',
                    instance.stats.memoryMB / instance.stats.memoryLimitMB > 0.8
                      ? 'bg-cyber-red'
                      : instance.stats.memoryMB / instance.stats.memoryLimitMB > 0.5
                      ? 'bg-cyber-yellow'
                      : 'bg-cyber-cyan'
                  )}
                  style={{
                    width: `${Math.min(
                      100,
                      (instance.stats.memoryMB / instance.stats.memoryLimitMB) * 100
                    )}%`,
                  }}
                />
              </div>
              <span className="font-mono text-xs text-gray-300 tabular-nums w-20 text-right">
                {instance.stats.memoryMB}
                <span className="text-gray-500">/{instance.stats.memoryLimitMB}MB</span>
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Countdown */}
      {(isRunning || instance.status === 'PROVISIONING') && instance.expiresAt && (
        <CountdownTimer expiresAt={instance.expiresAt} />
      )}

      {/* Actions */}
      <div className="flex gap-3 pt-1">
        <button
          onClick={onExtend}
          disabled={extending || isStopping || !isRunning}
          className={clsx(
            'flex-1 font-mono text-xs uppercase tracking-widest py-2 rounded border transition-all duration-150',
            isRunning && !extending && !isStopping
              ? 'border-cyber-cyan/50 text-cyber-cyan hover:bg-cyber-cyan hover:text-dark-bg'
              : 'border-dark-border text-gray-600 cursor-not-allowed'
          )}
        >
          {extending ? '[ EXTENDING... ]' : '[ +30 MIN ]'}
        </button>
        <button
          onClick={onStop}
          disabled={isStopping || !isRunning}
          className={clsx(
            'flex-1 font-mono text-xs uppercase tracking-widest py-2 rounded border transition-all duration-150',
            isRunning && !isStopping
              ? 'border-cyber-red/50 text-cyber-red hover:bg-cyber-red hover:text-dark-bg'
              : 'border-dark-border text-gray-600 cursor-not-allowed'
          )}
        >
          {isStopping ? '[ STOPPING... ]' : '[ STOP ]'}
        </button>
      </div>

      {/* Meta */}
      <div className="flex gap-4 text-xs font-mono text-gray-600 border-t border-dark-border pt-3">
        <span>STARTED: {new Date(instance.createdAt).toLocaleTimeString()}</span>
        <span>|</span>
        <span>ID: {instance.id.slice(0, 8)}…</span>
      </div>
    </div>
  );
}
