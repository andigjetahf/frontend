'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { Challenge, Instance, PlacementRecommendation } from '@/types';
import {
  getChallenges,
  getMyInstanceStatus,
  getPlacementRecommendation,
  startInstance,
  stopInstance,
  extendInstance,
} from '@/lib/backendApi';
import InstanceCard from './InstanceCard';
import clsx from 'clsx';

const FAST_POLL_INTERVAL_MS = 4_000;
const NORMAL_POLL_INTERVAL_MS = 10_000;

function DifficultyBadge({ difficulty }: { difficulty: string }) {
  const styles: Record<string, string> = {
    EASY: 'text-cyber-green border-cyber-green/40',
    MEDIUM: 'text-cyber-yellow border-cyber-yellow/40',
    HARD: 'text-cyber-red border-cyber-red/40',
    INSANE: 'text-purple-400 border-purple-400/40',
  };
  const key = difficulty.toUpperCase();
  return (
    <span
      className={clsx(
        'font-mono text-xs border rounded px-2 py-0.5 uppercase',
        styles[key] ?? 'text-gray-400 border-gray-600'
      )}
    >
      {difficulty}
    </span>
  );
}

export default function UserDashboard() {
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [instance, setInstance] = useState<Instance | null>(null);
  const [placement, setPlacement] = useState<PlacementRecommendation | null>(null);
  const [loadingData, setLoadingData] = useState(true);
  const [starting, setStarting] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [extending, setExtending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedChallenge, setSelectedChallenge] = useState<string | null>(null);
  const pollRef = useRef<NodeJS.Timeout | null>(null);

  const fetchData = useCallback(async (silent = false) => {
    if (!silent) setLoadingData(true);
    if (!silent) setError(null);
    try {
      const [cList, instStatus, rec] = await Promise.all([
        getChallenges(),
        getMyInstanceStatus(),
        getPlacementRecommendation(),
      ]);
      setChallenges(cList);
      setInstance(instStatus.instance);
      setPlacement(rec);
      if (instStatus.lastError && !instStatus.instance) {
        setError(instStatus.lastError);
      }
    } catch {
      if (!silent) setError('Failed to load data from backend.');
    } finally {
      if (!silent) setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    const intervalMs =
      instance?.status === 'PROVISIONING' ? FAST_POLL_INTERVAL_MS : NORMAL_POLL_INTERVAL_MS;
    pollRef.current = setInterval(() => fetchData(true), intervalMs);
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [fetchData, instance?.status]);

  const handleStart = async (challengeId: string) => {
    setStarting(true);
    setError(null);
    setSelectedChallenge(challengeId);
    try {
      const inst = await startInstance(challengeId);
      setInstance(inst);
    } catch (err: any) {
      const msg =
        err?.response?.data?.details ||
        err?.response?.data?.error ||
        err?.message ||
        'Failed to start instance. Please try again.';
      setError(msg);
    } finally {
      setStarting(false);
      setSelectedChallenge(null);
    }
  };

  const handleStop = async () => {
    setStopping(true);
    setError(null);
    try {
      await stopInstance();
      await fetchData(true);
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Failed to stop instance.');
    } finally {
      setStopping(false);
    }
  };

  const handleExtend = async () => {
    setExtending(true);
    setError(null);
    try {
      const updated = await extendInstance();
      setInstance(updated);
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Failed to extend instance.');
    } finally {
      setExtending(false);
    }
  };

  if (loadingData) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-4">
        <div className="w-8 h-8 border-2 border-cyber-green border-t-transparent rounded-full animate-spin" />
        <span className="font-mono text-cyber-green text-sm animate-pulse">
          Initializing terminal...
        </span>
      </div>
    );
  }

  const hasActiveInstance =
    instance &&
    (instance.status === 'RUNNING' ||
      instance.status === 'PROVISIONING' ||
      instance.status === 'STOPPING');

  const safeChallenges = Array.isArray(challenges) ? challenges : [];

  return (
    <div className="space-y-8">
      {/* Error */}
      {error && (
        <div className="border border-cyber-red/40 bg-cyber-red/10 rounded p-3 font-mono text-cyber-red text-sm">
          ⚠ {error}
        </div>
      )}

      {/* Pre-determined Node Banner from Core-Backend */}
      {placement && (
        <div className="border border-cyber-cyan/30 bg-dark-card rounded-lg px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 font-mono text-xs">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-cyber-green animate-pulse" />
            <span className="text-gray-400 uppercase tracking-wider">
              Nyja Proxmox e Parapërcaktuar për Ju:
            </span>
            <span className="px-2 py-0.5 rounded border border-cyber-cyan/50 bg-cyber-cyan/10 text-cyber-cyan font-bold">
              {placement.recommendedNode}
            </span>
          </div>
          <span className="text-gray-500 text-[11px]">{placement.reason}</span>
        </div>
      )}

      {/* Active instance section */}
      {hasActiveInstance && instance ? (
        <section>
          <h2 className="font-mono text-cyber-green text-xs uppercase tracking-widest mb-3">
            ▶ Active Environment
          </h2>
          {instance.status === 'PROVISIONING' ? (
            <div className="border border-cyber-cyan/40 bg-dark-card rounded-lg p-6 flex flex-col items-center gap-4 text-center">
              <div className="w-10 h-10 border-2 border-cyber-cyan border-t-transparent rounded-full animate-spin" />
              <div className="space-y-1">
                <p className="font-mono text-cyber-cyan text-sm font-bold animate-pulse">
                  Duke krijuar, startuar &amp; konfiguruar HA në Proxmox...
                </p>
                {instance.vmid && (
                  <p className="font-mono text-[11px] text-cyber-yellow">
                    PROXMOX [{instance.proxmoxNode || 'pms1'}] · VMID: {instance.vmid}
                  </p>
                )}
              </div>
              {instance.connectionUrl && (
                <div className="w-full max-w-xl bg-dark-bg border border-dark-border rounded px-3 py-2 font-mono text-xs text-gray-200">
                  {instance.connectionUrl}
                </div>
              )}
              <p className="font-mono text-gray-500 text-xs max-w-xl leading-relaxed">
                Klonimi në servera me performancë të ulët mund të zgjasë 15–30 minuta. Nuk ka më timeout:
                sapo të përfundojë klonimi, makina do të startohet automatikisht, do të futet në High Availability (HA)
                dhe do t&apos;ju shfaqet IP-ja këtu.
              </p>
              <button
                onClick={handleStop}
                disabled={stopping}
                className="font-mono text-xs uppercase tracking-widest px-4 py-1.5 rounded border border-cyber-red/50 text-cyber-red hover:bg-cyber-red hover:text-dark-bg transition-all"
              >
                {stopping ? '[ DUKE ANULUAR... ]' : '[ ANULO / STOP ]'}
              </button>
            </div>
          ) : (
            <InstanceCard
              instance={instance}
              onStop={handleStop}
              onExtend={handleExtend}
              stopping={stopping}
              extending={extending}
            />
          )}
        </section>
      ) : (
        /* Challenge cards */
        <section>
          <h2 className="font-mono text-cyber-green text-xs uppercase tracking-widest mb-3">
            ▶ Available Challenges
          </h2>
          {safeChallenges.length === 0 ? (
            <p className="font-mono text-gray-500 text-sm">
              No challenges available. Check back later.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {safeChallenges.map((ch) => (
                <div
                  key={ch.id}
                  className="
                    border border-dark-border bg-dark-card rounded-lg p-4 space-y-3
                    hover:border-cyber-green/40 transition-colors duration-150
                  "
                >
                  {/* Category tag */}
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs text-cyber-cyan uppercase tracking-wider">
                      {ch.category}
                    </span>
                    <DifficultyBadge difficulty={ch.difficulty} />
                  </div>

                  {/* Name + Description */}
                  <div>
                    <h3 className="font-mono font-bold text-gray-200 text-sm mb-1">
                      {ch.name}
                    </h3>
                    <p className="font-mono text-gray-500 text-xs line-clamp-3">
                      {ch.description}
                    </p>
                  </div>

                  {/* Specs + Points */}
                  <div className="flex items-center justify-between pt-1 flex-wrap gap-2">
                    <span className="font-mono text-cyber-green text-sm font-bold">
                      {ch.points} pts
                    </span>
                    <span className="font-mono text-[10px] text-gray-400 border border-dark-border rounded px-2 py-0.5 bg-dark-bg">
                      {ch.runtimeType === 'PROXMOX_VM'
                        ? 'VM'
                        : ch.runtimeType === 'DOCKER'
                        ? 'Docker'
                        : 'LXC'}{' '}
                      ·{' '}
                      {ch.proxmoxNode === 'AUTO' && placement
                        ? `AUTO (${placement.recommendedNode})`
                        : ch.proxmoxNode || 'pms1'}{' '}
                      · {ch.cpuCores || 1}C/{ch.ramMB || 1024}MB · {ch.connectionType || 'HTTP'}
                    </span>
                  </div>

                  {/* Launch button */}
                  <button
                    onClick={() => handleStart(ch.id)}
                    disabled={starting}
                    className={clsx(
                      'w-full font-mono text-xs uppercase tracking-widest py-2 rounded border transition-all duration-150',
                      starting && selectedChallenge === ch.id
                        ? 'border-cyber-green/50 text-cyber-green animate-pulse cursor-wait'
                        : starting
                        ? 'border-dark-border text-gray-600 cursor-not-allowed'
                        : 'border-cyber-green/50 text-cyber-green hover:bg-cyber-green hover:text-dark-bg'
                    )}
                  >
                    {starting && selectedChallenge === ch.id
                      ? '[ LAUNCHING IN PROXMOX... ]'
                      : '[ START ENVIRONMENT ]'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
