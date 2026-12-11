'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  COIN_LABELS_SQ,
  convertBankCoins,
  getMyBankState,
  repayBankCredit,
  requestBankCredit,
  respondToBankCreditOffer,
  submitBankCreditProof,
} from '@/lib/bankApi';
import { TEAM_META } from '@/lib/teamMeta';
import type {
  BankCoinType,
  BankCreditRequestItem,
  BankCreditStatus,
  BankTransactionItem,
  BankUserStateResponse,
} from '@/types';

interface BankUserModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDataChanged?: () => void;
}

type BankUserTab = 'overview' | 'exchange' | 'credits' | 'history';

const COINS: BankCoinType[] = ['COPPER', 'SILVER', 'GOLD', 'PLATINUM'];

const COIN_META: Record<
  BankCoinType,
  { symbol: string; label: string; bg: string; border: string; text: string; badge: string }
> = {
  COPPER: {
    symbol: 'Cu',
    label: 'Bakër',
    bg: 'bg-amber-50',
    border: 'border-amber-200',
    text: 'text-amber-900',
    badge: 'bg-amber-600 text-white',
  },
  SILVER: {
    symbol: 'Ag',
    label: 'Argjend',
    bg: 'bg-slate-50',
    border: 'border-slate-300',
    text: 'text-slate-800',
    badge: 'bg-slate-600 text-white',
  },
  GOLD: {
    symbol: 'Au',
    label: 'Ar',
    bg: 'bg-yellow-50',
    border: 'border-yellow-300',
    text: 'text-yellow-900',
    badge: 'bg-yellow-600 text-white',
  },
  PLATINUM: {
    symbol: 'Pt',
    label: 'Platin',
    bg: 'bg-sky-50',
    border: 'border-sky-300',
    text: 'text-sky-900',
    badge: 'bg-sky-700 text-white',
  },
};

function fmtCoin(val: number): string {
  if (!Number.isFinite(val)) return '0';
  if (Math.abs(val) >= 1000) return val.toLocaleString('en-US', { maximumFractionDigits: 2 });
  if (Math.abs(val) >= 1) return val.toLocaleString('en-US', { maximumFractionDigits: 4 });
  return val.toLocaleString('en-US', { maximumFractionDigits: 6 });
}

function fmtUsd(val: number): string {
  if (!Number.isFinite(val)) return '$0.00';
  return `$${val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function fmtDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('sq-AL', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function creditStatusBadge(status: BankCreditStatus): { label: string; cls: string } {
  switch (status) {
    case 'PENDING':
      return { label: 'Në Pritje', cls: 'bg-amber-100 text-amber-800 border-amber-200' };
    case 'CONDITION_SET':
      return {
        label: 'Ofertë / Kusht nga Banka',
        cls: 'bg-purple-100 text-purple-800 border-purple-200',
      };
    case 'CONDITION_ACCEPTED':
      return {
        label: 'Zgjedhja u Dërgua te Banka',
        cls: 'bg-sky-100 text-sky-800 border-sky-200',
      };
    case 'AWAITING_PROOF':
      return {
        label: 'Pret për Provë',
        cls: 'bg-indigo-100 text-indigo-800 border-indigo-200',
      };
    case 'DISBURSEMENT_SCHEDULED':
      return {
        label: 'Kalim Automatik i Planifikuar',
        cls: 'bg-cyan-100 text-cyan-800 border-cyan-200',
      };
    case 'APPROVED':
      return { label: 'E Miratuar (Kaluar)', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' };
    case 'REJECTED':
      return { label: 'E Refuzuar', cls: 'bg-red-100 text-red-700 border-red-200' };
    case 'REPAID':
      return { label: 'E Shlyer', cls: 'bg-slate-100 text-slate-700 border-slate-200' };
  }
}

function txTypeLabel(tx: BankTransactionItem): string {
  switch (tx.type) {
    case 'DAILY_POINTS_CONVERSION':
      return 'Konvertim Ditor 24:00';
    case 'COIN_EXCHANGE':
      return 'Këmbim Monedhash';
    case 'CREDIT_DISBURSED':
      return 'Disbursim Kredie';
    case 'CREDIT_REPAYMENT':
      return 'Shlyerje Kredie';
    case 'ADMIN_ADJUSTMENT':
      return 'Rregullim nga Admini';
  }
}

function getBalanceForCoin(state: BankUserStateResponse | null, coin: BankCoinType): number {
  if (!state) return 0;
  switch (coin) {
    case 'COPPER':
      return state.account.copper;
    case 'SILVER':
      return state.account.silver;
    case 'GOLD':
      return state.account.gold;
    case 'PLATINUM':
      return state.account.platinum;
  }
}

function getDebtForCoin(state: BankUserStateResponse | null, coin: BankCoinType): number {
  if (!state) return 0;
  switch (coin) {
    case 'COPPER':
      return state.account.debtCopper;
    case 'SILVER':
      return state.account.debtSilver;
    case 'GOLD':
      return state.account.debtGold;
    case 'PLATINUM':
      return state.account.debtPlatinum;
  }
}

function extractApiError(err: any, fallback: string): string {
  const dataErr = err?.response?.data?.error;
  if (typeof dataErr === 'string' && dataErr.trim()) return dataErr.trim();
  const dataMsg = err?.response?.data?.message;
  if (typeof dataMsg === 'string' && dataMsg.trim()) return dataMsg.trim();
  if (typeof err?.message === 'string' && err.message.trim()) return `${fallback} (${err.message})`;
  return fallback;
}

export default function BankUserModal({ isOpen, onClose, onDataChanged }: BankUserModalProps) {
  const [tab, setTab] = useState<BankUserTab>('overview');
  const [state, setState] = useState<BankUserStateResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Exchange state
  const [fromCoin, setFromCoin] = useState<BankCoinType>('COPPER');
  const [toCoin, setToCoin] = useState<BankCoinType>('SILVER');
  const [exchangeAmount, setExchangeAmount] = useState('');
  const [exchanging, setExchanging] = useState(false);

  // Credit request state
  const [creditCoin, setCreditCoin] = useState<BankCoinType>('SILVER');
  const [creditAmount, setCreditAmount] = useState('');
  const [creditReason, setCreditReason] = useState('');
  const [submittingCredit, setSubmittingCredit] = useState(false);
  const [conditionNotes, setConditionNotes] = useState<Record<string, string>>({});
  const [proofTexts, setProofTexts] = useState<Record<string, string>>({});
  const [repayAmounts, setRepayAmounts] = useState<Record<string, string>>({});
  const [creditActionId, setCreditActionId] = useState<string | null>(null);

  // Countdown to rate lock end / 24:00 settlement
  const [countdownText, setCountdownText] = useState<string>('');

  const loadState = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getMyBankState();
      setState(data);
    } catch (err: any) {
      setError(extractApiError(err, 'Dështoi ngarkimi i Bankës.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setNotice(null);
    loadState();
  }, [isOpen, loadState]);

  useEffect(() => {
    if (!isOpen || !state?.rates?.lockedUntil) {
      setCountdownText('');
      return;
    }
    const updateCountdown = () => {
      const target = new Date(state.rates.lockedUntil).getTime();
      const diff = target - Date.now();
      if (diff <= 0) {
        setCountdownText('Përditësimi 24:00 po ekzekutohet');
        return;
      }
      const hours = Math.floor(diff / 3600000);
      const mins = Math.floor((diff % 3600000) / 60000);
      const secs = Math.floor((diff % 60000) / 1000);
      setCountdownText(
        `${String(hours).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`
      );
    };
    updateCountdown();
    const t = setInterval(updateCountdown, 1000);
    return () => clearInterval(t);
  }, [isOpen, state?.rates?.lockedUntil]);

  const exchangePreview = useMemo(() => {
    const amt = Number(exchangeAmount);
    if (!state || !Number.isFinite(amt) || amt <= 0 || fromCoin === toCoin) {
      return null;
    }
    const fromRate = state.rates.ratesUsdPerGram[fromCoin];
    const toRate = state.rates.ratesUsdPerGram[toCoin];
    if (!fromRate || !toRate) return null;
    const usdValue = amt * fromRate;
    const toAmount = usdValue / toRate;
    return { usdValue, toAmount };
  }, [exchangeAmount, fromCoin, toCoin, state]);

  const handleSwapCoins = () => {
    const prevFrom = fromCoin;
    setFromCoin(toCoin);
    setToCoin(prevFrom);
  };

  const handleExchangeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const amount = Number(exchangeAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Vendosni një sasi pozitive për konvertim.');
      return;
    }
    if (fromCoin === toCoin) {
      setError('Zgjidhni dy monedha të ndryshme.');
      return;
    }
    setExchanging(true);
    try {
      const res = await convertBankCoins({ fromCoin, toCoin, amount });
      setNotice(res.message || 'Konvertimi u krye me sukses.');
      setExchangeAmount('');
      await loadState();
      onDataChanged?.();
    } catch (err: any) {
      setError(extractApiError(err, 'Konvertimi dështoi.'));
    } finally {
      setExchanging(false);
    }
  };

  const handleCreditRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const amount = Number(creditAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Vendosni një shumë pozitive kredie.');
      return;
    }
    if (creditReason.trim().length < 3) {
      setError('Ju lutem shkruani arsyen e kërkesës për kredi.');
      return;
    }
    setSubmittingCredit(true);
    try {
      const res = await requestBankCredit({
        coin: creditCoin,
        amount,
        reason: creditReason.trim(),
      });
      setNotice(res.message || 'Kërkesa për kredi u dërgua te administratori.');
      setCreditAmount('');
      setCreditReason('');
      await loadState();
      onDataChanged?.();
    } catch (err: any) {
      setError(extractApiError(err, 'Kërkesa për kredi dështoi.'));
    } finally {
      setSubmittingCredit(false);
    }
  };

  const handleCreditDecision = async (
    reqItem: BankCreditRequestItem,
    decision: 'INTEREST' | 'ACTIVITY' | 'DECLINE'
  ) => {
    setError(null);
    setNotice(null);
    setCreditActionId(reqItem.id);
    try {
      const res = await respondToBankCreditOffer(reqItem.id, {
        decision,
        responseNote: conditionNotes[reqItem.id]?.trim() || undefined,
      });
      setNotice(res.message || 'Zgjedhja u dërgua te Banka.');
      await loadState();
      onDataChanged?.();
    } catch (err: any) {
      setError(extractApiError(err, 'Dështoi dërgimi i zgjedhjes suaj.'));
    } finally {
      setCreditActionId(null);
    }
  };

  const handleSubmitProof = async (reqItem: BankCreditRequestItem) => {
    setError(null);
    setNotice(null);
    const proofText = (proofTexts[reqItem.id] || '').trim();
    if (proofText.length < 3) {
      setError('Shkruani provën ose detajet e kryerjes së veprimtarisë (min. 3 karaktere).');
      return;
    }
    setCreditActionId(reqItem.id);
    try {
      const res = await submitBankCreditProof(reqItem.id, proofText);
      setNotice(res.message || 'Prova u dërgua te Banka.');
      setProofTexts((prev) => ({ ...prev, [reqItem.id]: '' }));
      await loadState();
      onDataChanged?.();
    } catch (err: any) {
      setError(extractApiError(err, 'Dështoi dërgimi i provës.'));
    } finally {
      setCreditActionId(null);
    }
  };

  const handleRepayCredit = async (reqItem: BankCreditRequestItem) => {
    setError(null);
    setNotice(null);
    const raw = repayAmounts[reqItem.id]?.trim();
    const amount = raw ? Number(raw) : undefined;
    if (raw && (!Number.isFinite(amount) || (amount ?? 0) <= 0)) {
      setError('Shuma e shlyerjes duhet të jetë pozitive.');
      return;
    }
    setCreditActionId(reqItem.id);
    try {
      const res = await repayBankCredit(reqItem.id, amount);
      setNotice(res.message || 'Shlyerja e kredisë u regjistrua.');
      setRepayAmounts((prev) => ({ ...prev, [reqItem.id]: '' }));
      await loadState();
      onDataChanged?.();
    } catch (err: any) {
      setError(extractApiError(err, 'Shlyerja e kredisë dështoi.'));
    } finally {
      setCreditActionId(null);
    }
  };

  if (!isOpen) return null;

  const conditionAlerts =
    state?.creditRequests.filter(
      (c) => c.status === 'CONDITION_SET' || (c.status === 'AWAITING_PROOF' && !c.proofText)
    ).length ?? 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-2 sm:p-3">
      <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200 shadow-2xl w-full max-w-none h-[calc(100vh-1rem)] sm:h-[calc(100vh-1.5rem)] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#0B253A] via-[#0F3554] to-[#005073] text-white px-6 py-4 flex items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="text-xl">🏦</span>
              <h2 className="text-lg font-extrabold tracking-tight">Banka e CyberRange</h2>
              {state?.rates && (
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-white/15 border border-white/20">
                  Kursi 24h · {state.rates.rateDate}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-200 mt-1">
              Konvertimi automatik i pikëve në Bakër çdo ditë në orën 24:00 (00:00 Europe/Tirane),
              këmbimi i metaleve sipas bursës botërore dhe kreditë.
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-slate-200 hover:text-white hover:bg-white/10 rounded-lg px-3 py-1.5 text-sm font-bold transition-colors"
          >
            ✕ Mbyll
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="bg-slate-50 border-b border-slate-200 px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'overview', label: 'Portofoli & Kursi 24h' },
                { id: 'exchange', label: 'Konverto Monedha' },
                {
                  id: 'credits',
                  label:
                    conditionAlerts > 0
                      ? `Kredi & Kushte (${conditionAlerts} kusht)`
                      : 'Kredi & Kushte',
                },
                { id: 'history', label: 'Historia e Bankës & Pikëve' },
              ] as { id: BankUserTab; label: string }[]
            ).map((t) => (
              <button
                key={t.id}
                onClick={() => {
                  setTab(t.id);
                  setError(null);
                  setNotice(null);
                }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  tab === t.id
                    ? 'bg-[#005073] text-white shadow-sm'
                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {countdownText && (
            <div className="text-[11px] font-semibold text-slate-600 flex items-center gap-1.5">
              <span>Konvertimi i radhës 24:00 / kursi:</span>
              <span className="font-mono font-bold text-[#005073] bg-sky-50 border border-sky-200 px-2 py-0.5 rounded">
                {countdownText}
              </span>
            </div>
          )}
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
              {error}
            </div>
          )}
          {notice && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
              {notice}
            </div>
          )}

          {loading && !state ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Duke ngarkuar të dhënat e Bankës...
            </div>
          ) : !state ? (
            <div className="py-8 text-center">
              <p className="text-sm text-slate-600 mb-3">
                Shërbimi i Bankës nuk u arrit për momentin.
              </p>
              <button
                onClick={loadState}
                className="px-4 py-2 rounded-lg bg-[#005073] text-white text-xs font-bold"
              >
                Riprovo
              </button>
            </div>
          ) : (
            <>
              {/* TAB 1: OVERVIEW */}
              {tab === 'overview' && (
                <div className="space-y-5">
                  {/* Top Summary Cards */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                        Vlera e Portofolit (Bursa Botërore)
                      </div>
                      <div className="text-2xl font-extrabold text-emerald-900 mt-1 tabular-nums">
                        {fmtUsd(state.account.portfolioUsd)}
                      </div>
                      <div className="text-xs text-emerald-700 mt-1">
                        Detyrim aktiv kredie: {fmtUsd(state.account.debtUsd)}
                      </div>
                    </div>

                    <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-4">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#005073]">
                        Pikët e Pa-Konvertuara (Sot)
                      </div>
                      <div className="text-2xl font-extrabold text-[#0B253A] mt-1 tabular-nums">
                        {(state.pointsSummary?.activePoints ?? 0).toLocaleString()} pts
                      </div>
                      <div className="text-xs text-slate-600 mt-1">
                        Në orën 24:00 konvertohen automatikisht (1 Pikë ={' '}
                        {state.rates.copperPerPoint} Bakër) dhe pikët e shfaqura zerohen.
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Historiku Total i Pikëve
                      </div>
                      <div className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">
                        {(state.pointsSummary?.historicalPoints ?? 0).toLocaleString()} pts
                      </div>
                      <div className="text-xs text-slate-600 mt-1">
                        Konvertuar deri tani:{' '}
                        <span className="font-bold">
                          {(
                            state.pointsSummary?.convertedPoints ??
                            state.account.totalConvertedPoints
                          ).toLocaleString()}{' '}
                          pts
                        </span>
                        {(state.pointsSummary?.teamPoints ?? 0) > 0 && (
                          <span className="block text-[11px] font-semibold text-indigo-700 mt-0.5">
                            Nga Ekipi: +{(state.pointsSummary?.teamPoints ?? 0).toLocaleString()} pts
                            {(state.pointsSummary?.teamWinsCount ?? 0) > 0
                              ? ` (${state.pointsSummary?.teamWinsCount} fitore)`
                              : ''}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* 4 Metal Cards */}
                  <div>
                    <div className="flex items-center justify-between mb-2.5">
                      <h3 className="text-sm font-extrabold text-[#0B253A]">
                        Bilanci & Kursi Ditor (24h i Ngurtësuar)
                      </h3>
                      <span className="text-[11px] text-slate-500">
                        Burimi: <span className="font-semibold">{state.rates.source}</span> ·
                        Përditësuar: {fmtDateTime(state.rates.fetchedAt)}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                      {COINS.map((coin) => {
                        const meta = COIN_META[coin];
                        const bal = getBalanceForCoin(state, coin);
                        const debt = getDebtForCoin(state, coin);
                        const rateUsd = state.rates.ratesUsdPerGram[coin] ?? 0;
                        const usdValue = bal * rateUsd;

                        return (
                          <div
                            key={coin}
                            className={`rounded-xl border p-4 ${meta.bg} ${meta.border}`}
                          >
                            <div className="flex items-center justify-between">
                              <span className={`text-sm font-extrabold ${meta.text}`}>
                                {meta.label}
                              </span>
                              <span
                                className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded ${meta.badge}`}
                              >
                                {meta.symbol}
                              </span>
                            </div>
                            <div className={`text-2xl font-extrabold mt-2 tabular-nums ${meta.text}`}>
                              {fmtCoin(bal)}
                            </div>
                            <div className="text-xs font-semibold text-slate-600 mt-0.5 tabular-nums">
                              ≈ {fmtUsd(usdValue)}
                            </div>
                            <div className="mt-3 pt-2.5 border-t border-black/10 text-[11px] text-slate-600 space-y-0.5">
                              <div className="flex justify-between">
                                <span>Kursi 24h:</span>
                                <span className="font-mono font-bold">
                                  ${rateUsd.toFixed(rateUsd < 1 ? 5 : 2)} / g
                                </span>
                              </div>
                              {debt > 0 && (
                                <div className="flex justify-between text-red-700 font-bold">
                                  <span>Borxh aktiv:</span>
                                  <span>{fmtCoin(debt)}</span>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: EXCHANGE */}
              {tab === 'exchange' && (
                <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
                  <form
                    onSubmit={handleExchangeSubmit}
                    className="lg:col-span-3 rounded-xl border border-slate-200 bg-slate-50/70 p-5 space-y-4"
                  >
                    <div>
                      <h3 className="text-sm font-extrabold text-[#0B253A]">
                        Konvertim i Menjëhershëm sipas Kursit 24h
                      </h3>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Këmbeni Bakër, Argjend, Ar ose Platin duke përdorur vlerën e bursës botërore
                        të bllokuar për 24 orë.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-3 items-end">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Nga Monedha (Bilanci: {fmtCoin(getBalanceForCoin(state, fromCoin))})
                        </label>
                        <select
                          value={fromCoin}
                          onChange={(e) => setFromCoin(e.target.value as BankCoinType)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800"
                        >
                          {COINS.map((c) => (
                            <option key={c} value={c}>
                              {COIN_LABELS_SQ[c]} ({COIN_META[c].symbol}) — Bilanc:{' '}
                              {fmtCoin(getBalanceForCoin(state, c))}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex justify-center">
                        <button
                          type="button"
                          onClick={handleSwapCoins}
                          title="Ndërro monedhat"
                          className="px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold"
                        >
                          ⇄
                        </button>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Në Monedhën
                        </label>
                        <select
                          value={toCoin}
                          onChange={(e) => setToCoin(e.target.value as BankCoinType)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800"
                        >
                          {COINS.map((c) => (
                            <option key={c} value={c}>
                              {COIN_LABELS_SQ[c]} ({COIN_META[c].symbol})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-bold text-slate-700">
                          Sasia në {COIN_LABELS_SQ[fromCoin]}
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            setExchangeAmount(String(getBalanceForCoin(state, fromCoin)))
                          }
                          className="text-[11px] font-bold text-[#005073] hover:underline"
                        >
                          Përdor Maksimumin ({fmtCoin(getBalanceForCoin(state, fromCoin))})
                        </button>
                      </div>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={exchangeAmount}
                        onChange={(e) => setExchangeAmount(e.target.value)}
                        placeholder="p.sh. 100"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono"
                      />
                    </div>

                    {exchangePreview && (
                      <div className="rounded-lg bg-white border border-sky-200 p-3 text-xs space-y-1">
                        <div className="flex justify-between text-slate-600">
                          <span>Vlera në treg (USD):</span>
                          <span className="font-bold text-slate-900">
                            {fmtUsd(exchangePreview.usdValue)}
                          </span>
                        </div>
                        <div className="flex justify-between text-[#005073] font-bold text-sm">
                          <span>Merrni ({COIN_LABELS_SQ[toCoin]}):</span>
                          <span className="font-mono">
                            {fmtCoin(exchangePreview.toAmount)} {COIN_META[toCoin].symbol}
                          </span>
                        </div>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={exchanging || fromCoin === toCoin}
                      className="w-full py-2.5 rounded-xl bg-[#007B3D] hover:bg-[#006632] disabled:opacity-50 text-white text-sm font-bold shadow-sm transition-colors"
                    >
                      {exchanging ? 'Duke konvertuar...' : 'Ekzekuto Konvertimin'}
                    </button>
                  </form>

                  <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                      Kursi Referues i Ditës (USD / gram)
                    </h4>
                    <div className="divide-y divide-slate-100">
                      {COINS.map((c) => (
                        <div key={c} className="py-2.5 flex items-center justify-between text-xs">
                          <div>
                            <span className="font-bold text-slate-800">{COIN_LABELS_SQ[c]}</span>
                            <span className="text-slate-400 ml-1.5 font-mono">
                              ({COIN_META[c].symbol})
                            </span>
                          </div>
                          <span className="font-mono font-bold text-[#005073]">
                            ${(state.rates.ratesUsdPerGram[c] ?? 0).toFixed(c === 'COPPER' ? 5 : 2)}
                          </span>
                        </div>
                      ))}
                    </div>
                    <p className="text-[11px] text-slate-500 pt-1">
                      Çmimet përditësohen automatikisht në orën 24:00 (00:00 Europe/Tirane) dhe
                      mbahen të pandryshuara për 24 orë.
                    </p>
                  </div>
                </div>
              )}

              {/* TAB 3: CREDITS */}
              {tab === 'credits' && (
                <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
                  <form
                    onSubmit={handleCreditRequestSubmit}
                    className="lg:col-span-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3.5 h-fit"
                  >
                    <h3 className="text-sm font-extrabold text-[#0B253A]">
                      Kërko Kredi nga Banka
                    </h3>
                    <p className="text-xs text-slate-600">
                      Kërkesa i shkon drejtpërdrejt administratorit. Admini mund ta pranojë,
                      refuzojë ose të vendosë një kusht përpara miratimit.
                    </p>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Monedha
                      </label>
                      <select
                        value={creditCoin}
                        onChange={(e) => setCreditCoin(e.target.value as BankCoinType)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold"
                      >
                        {COINS.map((c) => (
                          <option key={c} value={c}>
                            {COIN_LABELS_SQ[c]} ({COIN_META[c].symbol})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Shuma</label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={creditAmount}
                        onChange={(e) => setCreditAmount(e.target.value)}
                        placeholder="p.sh. 50"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Arsyeja / Plani i Shlyerjes
                      </label>
                      <textarea
                        rows={3}
                        value={creditReason}
                        onChange={(e) => setCreditReason(e.target.value)}
                        placeholder="Përshkruani pse ju nevojitet kredia..."
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={submittingCredit}
                      className="w-full py-2.5 rounded-xl bg-[#005073] hover:bg-[#003E59] disabled:opacity-50 text-white text-xs font-bold shadow-sm transition-colors"
                    >
                      {submittingCredit ? 'Duke dërguar...' : 'Dërgo Kërkesën për Kredi'}
                    </button>
                  </form>

                  <div className="lg:col-span-3 space-y-3">
                    <h3 className="text-sm font-extrabold text-[#0B253A]">
                      Kërkesat e Mia për Kredi ({state.creditRequests.length})
                    </h3>

                    {state.creditRequests.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500">
                        Nuk keni asnjë kërkesë kredie ende.
                      </div>
                    ) : (
                      state.creditRequests.map((reqItem) => {
                        const badge = creditStatusBadge(reqItem.status);
                        const totalDue = reqItem.totalDueAmount ?? 0;
                        const remaining = Math.max(0, totalDue - (reqItem.repaidAmount || 0));
                        const busy = creditActionId === reqItem.id;
                        const hasInterestOffer = Boolean(reqItem.offerInterestEnabled);
                        const hasActivityOffer = Boolean(
                          reqItem.offerActivityEnabled || reqItem.conditionText
                        );

                        return (
                          <div
                            key={reqItem.id}
                            className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5 shadow-sm"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-extrabold text-[#0B253A]">
                                  {fmtCoin(reqItem.amount)} {COIN_LABELS_SQ[reqItem.coin]}
                                </span>
                                <span
                                  className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${badge.cls}`}
                                >
                                  {badge.label}
                                </span>
                                {reqItem.approvalMode === 'UNCONDITIONAL' &&
                                  reqItem.status === 'APPROVED' && (
                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                                      Pa Kusht · Pa Detyrim
                                    </span>
                                  )}
                              </div>
                              <span className="text-[11px] text-slate-400">
                                {fmtDateTime(reqItem.createdAt)}
                              </span>
                            </div>

                            <p className="text-xs text-slate-700">
                              <span className="font-semibold">Arsyeja:</span> {reqItem.reason}
                            </p>

                            {reqItem.adminNote && (
                              <p className="text-xs text-slate-600 bg-slate-50 rounded-lg px-3 py-2 border border-slate-200">
                                <span className="font-semibold">Shënim nga Banka:</span>{' '}
                                {reqItem.adminNote}
                              </p>
                            )}

                            {(hasInterestOffer || hasActivityOffer) && (
                              <div className="rounded-lg bg-purple-50 border border-purple-200 p-3 space-y-2.5 text-xs text-purple-950">
                                <div className="font-extrabold">Kushtet / Oferta e Bankës:</div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                  {hasInterestOffer && (
                                    <div className="rounded-lg bg-white border border-purple-200 p-2.5 space-y-1">
                                      <div className="font-bold text-[#005073]">
                                        Opsioni 1: Me Normë Interesi ({reqItem.interestRatePercent ?? 0}%)
                                      </div>
                                      <div>
                                        Totali për shlyerje:{' '}
                                        <span className="font-bold">
                                          {fmtCoin(
                                            reqItem.amount *
                                              (1 + (reqItem.interestRatePercent ?? 0) / 100)
                                          )}{' '}
                                          {COIN_LABELS_SQ[reqItem.coin]}
                                        </span>
                                      </div>
                                      <div className="text-[11px] text-slate-600">
                                        Kalimi automatik i shumës:{' '}
                                        {(reqItem.autoDisburseDelayMinutes ?? 0) > 0
                                          ? `pas ${reqItem.autoDisburseDelayMinutes} minutash`
                                          : 'menjëherë pas pranimit të Bankës'}
                                      </div>
                                      {reqItem.repaymentDueDate && (
                                        <div className="text-[11px] text-slate-600">
                                          Afati i shlyerjes: {fmtDateTime(reqItem.repaymentDueDate)}
                                        </div>
                                      )}
                                    </div>
                                  )}

                                  {hasActivityOffer && reqItem.conditionText && (
                                    <div className="rounded-lg bg-white border border-purple-200 p-2.5 space-y-1">
                                      <div className="font-bold text-purple-800">
                                        Opsioni {hasInterestOffer ? '2' : '1'}: Kryerje Veprimtarie
                                      </div>
                                      <div>{reqItem.conditionText}</div>
                                      {(reqItem.conditionDueDate || reqItem.conditionChallengeSlug) && (
                                        <div className="text-[11px] text-purple-800 flex flex-wrap gap-3">
                                          {reqItem.conditionDueDate && (
                                            <span>Afati: {fmtDateTime(reqItem.conditionDueDate)}</span>
                                          )}
                                          {reqItem.conditionChallengeSlug && (
                                            <span>
                                              Sfida: <code>{reqItem.conditionChallengeSlug}</code>
                                            </span>
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>

                                {reqItem.userChoice && (
                                  <div className="text-[11px] font-bold text-sky-900 bg-sky-50 border border-sky-200 rounded px-2.5 py-1.5">
                                    Zgjedhja juaj:{' '}
                                    {reqItem.userChoice === 'INTEREST'
                                      ? `Norma e interesit (${reqItem.interestRatePercent ?? 0}%)`
                                      : reqItem.userChoice === 'ACTIVITY'
                                      ? 'Kryerja e veprimtarisë'
                                      : 'E refuzuar'}
                                  </div>
                                )}

                                {reqItem.status === 'CONDITION_SET' && (
                                  <div className="pt-1 space-y-2">
                                    <input
                                      type="text"
                                      value={conditionNotes[reqItem.id] || ''}
                                      onChange={(e) =>
                                        setConditionNotes((prev) => ({
                                          ...prev,
                                          [reqItem.id]: e.target.value,
                                        }))
                                      }
                                      placeholder="Koment shtesë për Bankën (opsional)..."
                                      className="w-full rounded-lg border border-purple-300 bg-white px-2.5 py-1.5 text-xs"
                                    />
                                    <div className="flex flex-wrap gap-2">
                                      {hasInterestOffer && (
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() => handleCreditDecision(reqItem, 'INTEREST')}
                                          className="px-3.5 py-1.5 rounded-lg bg-[#005073] hover:bg-[#003E59] text-white text-xs font-bold disabled:opacity-50"
                                        >
                                          {busy
                                            ? '...'
                                            : `✓ Zgjidh Interesin (${reqItem.interestRatePercent ?? 0}%)`}
                                        </button>
                                      )}
                                      {hasActivityOffer && (
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() => handleCreditDecision(reqItem, 'ACTIVITY')}
                                          className="px-3.5 py-1.5 rounded-lg bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold disabled:opacity-50"
                                        >
                                          {busy ? '...' : '✓ Zgjidh Veprimtarinë'}
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => handleCreditDecision(reqItem, 'DECLINE')}
                                        className="px-3.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold disabled:opacity-50"
                                      >
                                        ✕ Refuzo
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}

                            {reqItem.status === 'DISBURSEMENT_SCHEDULED' && (
                              <div className="rounded-lg bg-cyan-50 border border-cyan-200 p-3 text-xs text-cyan-950">
                                <span className="font-bold">Kalimi automatik u programua:</span>{' '}
                                shuma do të shtohet automatikisht në llogarinë tuaj më{' '}
                                <span className="font-mono font-bold">
                                  {fmtDateTime(reqItem.autoDisburseAt)}
                                </span>
                                .
                              </div>
                            )}

                            {reqItem.status === 'AWAITING_PROOF' && (
                              <div className="rounded-lg bg-indigo-50 border border-indigo-200 p-3 space-y-2 text-xs text-indigo-950">
                                <div className="font-bold">
                                  Banka po pret provën tuaj para se të kalojë shumën:
                                </div>
                                {reqItem.proofText && (
                                  <div className="bg-white border border-indigo-200 rounded px-2.5 py-1.5 text-slate-800">
                                    <span className="font-semibold">Prova e dërguar:</span>{' '}
                                    {reqItem.proofText}{' '}
                                    <span className="text-[10px] text-slate-400">
                                      ({fmtDateTime(reqItem.proofSubmittedAt)})
                                    </span>
                                  </div>
                                )}
                                <div className="flex flex-col sm:flex-row gap-2">
                                  <input
                                    type="text"
                                    value={proofTexts[reqItem.id] || ''}
                                    onChange={(e) =>
                                      setProofTexts((prev) => ({
                                        ...prev,
                                        [reqItem.id]: e.target.value,
                                      }))
                                    }
                                    placeholder="Shkruani provën ose detajet e përfundimit..."
                                    className="flex-1 rounded-lg border border-indigo-300 bg-white px-2.5 py-1.5 text-xs"
                                  />
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleSubmitProof(reqItem)}
                                    className="px-3.5 py-1.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold disabled:opacity-50"
                                  >
                                    {busy ? '...' : 'Dërgo Provën'}
                                  </button>
                                </div>
                              </div>
                            )}

                            {reqItem.status === 'APPROVED' && totalDue <= 0 && (
                              <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-900 font-semibold">
                                ✓ Shuma u shtua në llogarinë tuaj pa detyrim shlyerjeje.
                              </div>
                            )}

                            {reqItem.status === 'APPROVED' && remaining > 0 && (
                              <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                                <div>
                                  <span className="font-bold text-emerald-900">
                                    Mbetur për shlyerje: {fmtCoin(remaining)}{' '}
                                    {COIN_LABELS_SQ[reqItem.coin]}
                                  </span>
                                  <span className="text-emerald-700 ml-2">
                                    (Totali me interes: {fmtCoin(totalDue)} · Shlyer:{' '}
                                    {fmtCoin(reqItem.repaidAmount || 0)})
                                  </span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <input
                                    type="number"
                                    step="any"
                                    min="0"
                                    value={repayAmounts[reqItem.id] || ''}
                                    onChange={(e) =>
                                      setRepayAmounts((prev) => ({
                                        ...prev,
                                        [reqItem.id]: e.target.value,
                                      }))
                                    }
                                    placeholder={`Max ${fmtCoin(remaining)}`}
                                    className="w-28 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-xs font-mono"
                                  />
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleRepayCredit(reqItem)}
                                    className="px-3 py-1.5 rounded-lg bg-[#007B3D] hover:bg-[#006632] text-white text-xs font-bold disabled:opacity-50"
                                  >
                                    {busy ? '...' : 'Shlyej'}
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {/* TAB 4: HISTORY */}
              {tab === 'history' && (
                <div className="space-y-5">
                  {/* Daily 24:00 Point Conversions */}
                  <div className="rounded-xl border border-slate-200 overflow-hidden">
                    <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
                      <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                        Konvertimet Ditore të Pikëve (24:00)
                      </h4>
                      <span className="text-[11px] text-slate-500">
                        {state.pointHistory?.conversions.length ?? 0} regjistrime
                      </span>
                    </div>
                    {!state.pointHistory || state.pointHistory.conversions.length === 0 ? (
                      <div className="p-4 text-xs text-slate-500">
                        Ende nuk ka konvertime ditore të regjistruara. Pikët aktive konvertohen
                        çdo natë në orën 24:00.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50/70 text-slate-500 border-b border-slate-200">
                            <tr>
                              <th className="px-4 py-2 font-bold">Data</th>
                              <th className="px-4 py-2 font-bold">Pikë të Konvertuara</th>
                              <th className="px-4 py-2 font-bold">Bakër i Përfituar</th>
                              <th className="px-4 py-2 font-bold">Koha</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {state.pointHistory.conversions.map((conv) => (
                              <tr key={conv.id}>
                                <td className="px-4 py-2 font-mono font-semibold">
                                  {conv.settlementDate}
                                </td>
                                <td className="px-4 py-2 tabular-nums">
                                  {conv.pointsConverted.toLocaleString()} pts
                                </td>
                                <td className="px-4 py-2 font-bold text-amber-800 tabular-nums">
                                  +{fmtCoin(conv.copperAwarded)} Bakër
                                </td>
                                <td className="px-4 py-2 text-slate-500">
                                  {fmtDateTime(conv.createdAt)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Bank Transactions */}
                  <div className="rounded-xl border border-slate-200 overflow-hidden">
                    <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
                      <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                        Lëvizjet në Bankë
                      </h4>
                      <span className="text-[11px] text-slate-500">
                        {state.transactions.length} transaksione
                      </span>
                    </div>
                    {state.transactions.length === 0 ? (
                      <div className="p-4 text-xs text-slate-500">
                        Nuk ka transaksione bankare ende.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50/70 text-slate-500 border-b border-slate-200">
                            <tr>
                              <th className="px-4 py-2 font-bold">Lloji</th>
                              <th className="px-4 py-2 font-bold">Detajet</th>
                              <th className="px-4 py-2 font-bold">Shënimi</th>
                              <th className="px-4 py-2 font-bold">Data</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {state.transactions.map((tx) => (
                              <tr key={tx.id}>
                                <td className="px-4 py-2 font-bold text-[#0B253A]">
                                  {txTypeLabel(tx)}
                                </td>
                                <td className="px-4 py-2 font-mono">
                                  {tx.fromCoin && tx.fromAmount > 0 && (
                                    <span className="text-slate-600">
                                      {fmtCoin(tx.fromAmount)}{' '}
                                      {COIN_LABELS_SQ[tx.fromCoin as BankCoinType] || tx.fromCoin}{' '}
                                      →{' '}
                                    </span>
                                  )}
                                  {tx.toCoin && tx.toAmount > 0 && (
                                    <span className="font-bold text-emerald-700">
                                      +{fmtCoin(tx.toAmount)}{' '}
                                      {COIN_LABELS_SQ[tx.toCoin as BankCoinType] || tx.toCoin}
                                    </span>
                                  )}
                                </td>
                                <td className="px-4 py-2 text-slate-600">{tx.note || '—'}</td>
                                <td className="px-4 py-2 text-slate-500">
                                  {fmtDateTime(tx.createdAt)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Full Historical Points Breakdown (preserved after 24:00 reset) */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="rounded-xl border border-slate-200 overflow-hidden">
                      <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200">
                        <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                          Sfidat e Zgjidhura ({state.pointHistory?.submissions.length ?? 0})
                        </h4>
                      </div>
                      <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
                        {!state.pointHistory || state.pointHistory.submissions.length === 0 ? (
                          <div className="p-4 text-xs text-slate-500">Asnjë sfidë e zgjidhur.</div>
                        ) : (
                          state.pointHistory.submissions.map((sub) => (
                            <div
                              key={sub.id}
                              className="px-4 py-2.5 flex items-center justify-between text-xs"
                            >
                              <div>
                                <div className="font-bold text-slate-800">{sub.challengeName}</div>
                                <div className="text-[11px] text-slate-500">
                                  {fmtDateTime(sub.solvedAt)} · {sub.verificationMethod}
                                </div>
                              </div>
                              <span className="font-bold text-[#007B3D] tabular-nums">
                                +{sub.points} pts
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 overflow-hidden">
                      <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200">
                        <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                          Rregullime Pikësh ({state.pointHistory?.adjustments.length ?? 0})
                        </h4>
                      </div>
                      <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
                        {!state.pointHistory || state.pointHistory.adjustments.length === 0 ? (
                          <div className="p-4 text-xs text-slate-500">
                            Nuk ka rregullime pikësh nga administratori.
                          </div>
                        ) : (
                          state.pointHistory.adjustments.map((adj) => (
                            <div
                              key={adj.id}
                              className="px-4 py-2.5 flex items-center justify-between text-xs"
                            >
                              <div>
                                <div className="font-semibold text-slate-800">{adj.reason}</div>
                                <div className="text-[11px] text-slate-500">
                                  {fmtDateTime(adj.createdAt)}
                                </div>
                              </div>
                              <span
                                className={`font-bold tabular-nums ${
                                  adj.deltaPoints >= 0 ? 'text-emerald-700' : 'text-red-600'
                                }`}
                              >
                                {adj.deltaPoints >= 0 ? `+${adj.deltaPoints}` : adj.deltaPoints} pts
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 overflow-hidden">
                      <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200">
                        <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                          Pikët e Ekipit ({state.pointHistory?.teamAwards?.length ?? 0})
                        </h4>
                      </div>
                      <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
                        {!state.pointHistory?.teamAwards ||
                        state.pointHistory.teamAwards.length === 0 ? (
                          <div className="p-4 text-xs text-slate-500">
                            Nuk ka shpërblime ekipi ende.
                          </div>
                        ) : (
                          state.pointHistory.teamAwards.map((ta) => (
                            <div
                              key={ta.id}
                              className="px-4 py-2.5 flex items-center justify-between text-xs gap-2"
                            >
                              <div className="min-w-0">
                                <div className="font-bold text-slate-800 truncate">
                                  {ta.projectTitle}
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  {TEAM_META[ta.team]?.label || ta.team} ·{' '}
                                  {fmtDateTime(ta.createdAt)}
                                </div>
                              </div>
                              <span className="font-bold text-indigo-700 tabular-nums shrink-0">
                                +{ta.points} pts
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
