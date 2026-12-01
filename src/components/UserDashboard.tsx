'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Challenge, Instance, PlacementRecommendation } from '@/types';
import {
  getChallenges,
  getMyInstanceStatus,
  getPlacementRecommendation,
  startInstance,
  stopInstance,
  extendInstance,
} from '@/lib/backendApi';
import { useAuth } from '@/context/AuthContext';
import InstanceCard from './InstanceCard';
import clsx from 'clsx';

const FAST_POLL_INTERVAL_MS = 4_000;
const NORMAL_POLL_INTERVAL_MS = 10_000;

const PROVISION_STEPS = [
  { step: 1, label: 'Klonimi i Shabllonit' },
  { step: 2, label: 'Hardware & DHCP' },
  { step: 3, label: 'Nisja (Start)' },
  { step: 4, label: 'Proxmox HA' },
  { step: 5, label: 'Zbulimi i IP-së' },
];

function extractStepNumber(stageText?: string | null): number {
  if (!stageText) return 1;
  const m = stageText.match(/(\d)\/5/);
  return m ? Math.min(5, Math.max(1, parseInt(m[1], 10))) : 1;
}

function DifficultyBadge({ difficulty }: { difficulty: string }) {
  const styles: Record<string, string> = {
    EASY: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    MEDIUM: 'bg-amber-50 text-amber-700 border-amber-200',
    HARD: 'bg-rose-50 text-rose-700 border-rose-200',
    INSANE: 'bg-purple-50 text-purple-700 border-purple-200',
  };
  const key = difficulty.toUpperCase();
  return (
    <span
      className={clsx(
        'text-[11px] font-bold border rounded-full px-2.5 py-0.5 uppercase tracking-wide',
        styles[key] ?? 'bg-slate-100 text-slate-700 border-slate-200'
      )}
    >
      {difficulty}
    </span>
  );
}

function getCategoryAccent(category: string): string {
  const lower = category.toLowerCase();
  if (lower.includes('network')) return 'from-[#005073] to-[#049FD9]';
  if (lower.includes('privilege')) return 'from-[#0B253A] to-[#007B3D]';
  if (lower.includes('reverse') || lower.includes('crypto')) return 'from-[#1E293B] to-[#4F46E5]';
  return 'from-[#007B3D] to-[#1D9A58]';
}

export default function UserDashboard() {
  const { user } = useAuth();
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [instance, setInstance] = useState<Instance | null>(null);
  const [placement, setPlacement] = useState<PlacementRecommendation | null>(null);
  const [loadingData, setLoadingData] = useState(true);
  const [starting, setStarting] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [extending, setExtending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedChallenge, setSelectedChallenge] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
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
      if (!silent) setError('Nuk u arrit lidhja me backend-in.');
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
        'Dështoi nisja e laboratorit. Ju lutem provoni përsëri.';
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
      setError(err?.response?.data?.error || 'Dështoi ndalimi i laboratorit.');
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
      setError(err?.response?.data?.error || 'Dështoi zgjatja e kohës së sesionit.');
    } finally {
      setExtending(false);
    }
  };

  const safeChallenges = useMemo(() => (Array.isArray(challenges) ? challenges : []), [challenges]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const c of safeChallenges) {
      if (c.category) set.add(c.category);
    }
    return ['ALL', ...Array.from(set)];
  }, [safeChallenges]);

  const filteredChallenges = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return safeChallenges.filter((ch) => {
      const catMatch = categoryFilter === 'ALL' || ch.category === categoryFilter;
      const textMatch =
        !q ||
        ch.name.toLowerCase().includes(q) ||
        ch.description.toLowerCase().includes(q) ||
        ch.category.toLowerCase().includes(q);
      return catMatch && textMatch;
    });
  }, [safeChallenges, categoryFilter, searchQuery]);

  if (loadingData) {
    return (
      <div className="flex flex-col items-center justify-center h-72 gap-4">
        <div className="w-10 h-10 border-[3px] border-[#007B3D] border-t-transparent rounded-full animate-spin" />
        <span className="text-sm font-medium text-slate-600">
          Po ngarkohen laboratorët dhe nyjet Proxmox...
        </span>
      </div>
    );
  }

  const hasActiveInstance =
    instance &&
    (instance.status === 'RUNNING' ||
      instance.status === 'PROVISIONING' ||
      instance.status === 'STOPPING');

  const activeStep = extractStepNumber(instance?.connectionUrl);

  return (
    <div className="space-y-8">
      {/* NetAcad Student Learning Hero Banner */}
      <section className="netacad-hero-pattern rounded-2xl p-6 sm:p-8 text-white shadow-academy-lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[#38BDF8]">
              <span className="w-2 h-2 rounded-full bg-[#00B55E]" />
              Qendra e Laboratorëve Virtualë · Datacenter CHF1
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Mirë se vini, {user?.displayName || user?.username || 'Student'}!
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Zgjidh një sfidë nga katalogu më poshtë për të hapur një mjedis të izoluar laboratori
              në Proxmox VE me akses të dedikuar në rrjet.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col gap-3 shrink-0">
            {placement && (
              <div className="bg-white/10 backdrop-blur border border-white/15 rounded-xl px-4 py-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-300 font-semibold">
                  Nyja e Parapërcaktuar për Ju
                </div>
                <div className="flex items-center gap-2 mt-1">
                  <span className="font-mono text-sm font-bold px-2.5 py-0.5 rounded-md bg-[#007B3D] text-white">
                    {placement.recommendedNode}
                  </span>
                  <span className="text-xs text-slate-300 truncate max-w-[230px]" title={placement.reason}>
                    {placement.reason}
                  </span>
                </div>
              </div>
            )}

            <div className="bg-white/10 backdrop-blur border border-white/15 rounded-xl px-4 py-2.5 flex items-center justify-between gap-6 text-xs">
              <div>
                <span className="text-slate-300 block">Sfida të Disponueshme</span>
                <span className="text-lg font-bold text-white">{safeChallenges.length}</span>
              </div>
              <div className="h-8 w-px bg-white/15" />
              <div>
                <span className="text-slate-300 block">Statusi i Laboratorit</span>
                <span className="text-sm font-bold text-[#00B55E]">
                  {hasActiveInstance ? instance?.status : 'Gati për Nisje'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Error alert */}
      {error && (
        <div className="border border-rose-200 bg-rose-50 rounded-xl p-4 text-rose-800 text-sm flex items-start gap-3 shadow-sm">
          <svg className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <div>
            <p className="font-semibold">Njoftim i Sistemit</p>
            <p className="text-xs mt-0.5">{error}</p>
          </div>
        </div>
      )}

      {/* Active instance section */}
      {hasActiveInstance && instance ? (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#007B3D]" />
              Laboratori im Aktiv
            </h2>
          </div>

          {instance.status === 'PROVISIONING' ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-academy-md space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-5">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-sky-50 border border-sky-200 flex items-center justify-center shrink-0">
                    <div className="w-6 h-6 border-[3px] border-[#049FD9] border-t-transparent rounded-full animate-spin" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-lg">
                      Duke krijuar, startuar &amp; konfiguruar HA në Proxmox...
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {instance.challenge?.name ?? 'Virtual Lab Environment'}
                    </p>
                  </div>
                </div>

                {instance.vmid && (
                  <span className="font-mono text-xs font-bold text-[#005073] bg-sky-50 border border-sky-200 px-3 py-1.5 rounded-lg self-start sm:self-center">
                    {instance.proxmoxNode || 'pms1'} · VMID {instance.vmid}
                  </span>
                )}
              </div>

              {/* NetAcad Visual 5-Step Progress Stepper */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                {PROVISION_STEPS.map((s) => {
                  const isDone = activeStep > s.step;
                  const isCurrent = activeStep === s.step;
                  return (
                    <div
                      key={s.step}
                      className={clsx(
                        'rounded-xl border p-3 transition-all',
                        isDone
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : isCurrent
                          ? 'bg-sky-50 border-[#049FD9] text-[#0B253A] ring-2 ring-[#049FD9]/15'
                          : 'bg-slate-50 border-slate-200 text-slate-400'
                      )}
                    >
                      <div className="flex items-center justify-between text-[11px] font-bold mb-1">
                        <span>Hapi {s.step}</span>
                        <span>{isDone ? '✓' : isCurrent ? '•••' : '○'}</span>
                      </div>
                      <div className="text-xs font-semibold leading-snug">{s.label}</div>
                    </div>
                  );
                })}
              </div>

              {instance.connectionUrl && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 font-mono text-xs text-slate-700">
                  {instance.connectionUrl}
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
                <p className="text-xs text-slate-500 max-w-2xl leading-relaxed">
                  Klonimi në servera me performancë të ulët mund të zgjasë 15–30 minuta. Nuk ka
                  timeout: sapo të përfundojë klonimi, makina do të startohet automatikisht, do të
                  futet në High Availability (HA) dhe do t&apos;ju shfaqet IP-ja këtu.
                </p>

                <button
                  onClick={handleStop}
                  disabled={stopping}
                  className="px-4 py-2.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white font-semibold text-xs whitespace-nowrap transition-colors"
                >
                  {stopping ? 'Duke anuluar...' : 'Anulo / Ndalo'}
                </button>
              </div>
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
        /* NetAcad Course/Lab Catalog View */
        <section className="space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-slate-900 tracking-tight">
                Katalogu i Sfidave &amp; Laboratorëve
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Kliko mbi një laborator për të klonuar dhe nisur instancën tënde të dedikuar.
              </p>
            </div>

            <div className="relative w-full md:w-72">
              <input
                type="text"
                placeholder="Kërko sfidë ose kategori..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-xl pl-9 pr-3.5 py-2 text-sm text-slate-800 placeholder-slate-400 focus:border-[#007B3D] focus:ring-2 focus:ring-[#007B3D]/15"
              />
              <svg
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M11 19a8 8 0 100-16 8 8 0 000 16z" />
              </svg>
            </div>
          </div>

          {/* Category filter pills */}
          {categories.length > 2 && (
            <div className="flex items-center gap-2 flex-wrap">
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setCategoryFilter(cat)}
                  className={clsx(
                    'text-xs font-semibold px-3.5 py-1.5 rounded-full border transition-all',
                    categoryFilter === cat
                      ? 'bg-[#0B253A] text-white border-[#0B253A] shadow-sm'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:text-slate-900'
                  )}
                >
                  {cat === 'ALL' ? 'Të Gjitha Kategoritë' : cat}
                </button>
              ))}
            </div>
          )}

          {filteredChallenges.length === 0 ? (
            <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-12 text-center">
              <p className="text-sm font-medium text-slate-500">
                Nuk u gjet asnjë sfidë e disponueshme me këtë filtër.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
              {filteredChallenges.map((ch) => (
                <div
                  key={ch.id}
                  className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-academy-sm hover:shadow-academy-md hover:-translate-y-0.5 transition-all duration-200 flex flex-col"
                >
                  {/* NetAcad-style Top Visual Card Strip */}
                  <div className={clsx('h-2 w-full bg-gradient-to-r', getCategoryAccent(ch.category))} />

                  <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                    <div className="space-y-3">
                      {/* Category & Difficulty */}
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#005073] uppercase tracking-wider">
                          {ch.category}
                        </span>
                        <DifficultyBadge difficulty={ch.difficulty} />
                      </div>

                      {/* Title & Description */}
                      <div>
                        <h3 className="font-bold text-slate-900 text-lg leading-snug mb-1.5">
                          {ch.name}
                        </h3>
                        <p className="text-slate-600 text-xs leading-relaxed line-clamp-3">
                          {ch.description}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-4 pt-2 border-t border-slate-100">
                      {/* Specs + Points */}
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-sm font-extrabold text-[#007B3D]">
                          {ch.points} pikë
                        </span>
                        <span className="text-[11px] font-medium text-slate-600 border border-slate-200 rounded-lg px-2.5 py-1 bg-slate-50">
                          {ch.runtimeType === 'PROXMOX_VM'
                            ? 'QEMU VM'
                            : ch.runtimeType === 'DOCKER'
                            ? 'Docker'
                            : 'Proxmox LXC'}{' '}
                          ·{' '}
                          {ch.proxmoxNode === 'AUTO' && placement
                            ? `AUTO (${placement.recommendedNode})`
                            : ch.proxmoxNode || 'pms1'}{' '}
                          · {ch.cpuCores || 1}C / {ch.ramMB || 1024}MB · {ch.connectionType || 'HTTP'}
                        </span>
                      </div>

                      {/* Launch button */}
                      <button
                        onClick={() => handleStart(ch.id)}
                        disabled={starting}
                        className={clsx(
                          'w-full font-semibold text-xs py-2.5 px-4 rounded-xl transition-all flex items-center justify-center gap-2',
                          starting && selectedChallenge === ch.id
                            ? 'bg-[#0B253A] text-white cursor-wait'
                            : starting
                            ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                            : 'bg-[#007B3D] hover:bg-[#006632] text-white shadow-sm'
                        )}
                      >
                        {starting && selectedChallenge === ch.id ? (
                          <>
                            <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                            <span>Po niset në Proxmox...</span>
                          </>
                        ) : (
                          <span>Fillo Laboratorin →</span>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
