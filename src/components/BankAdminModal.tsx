'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  adjustAdminUserCoin,
  approveAdminCreditRequest,
  COIN_LABELS_SQ,
  decideAdminCreditDisbursement,
  getAdminBankOverview,
  getAdminBankTransactions,
  getAdminBankUserHistory,
  getAdminBankUsers,
  getAdminCreditRequests,
  refreshBankMarketRates,
  rejectAdminCreditRequest,
  runBankDailySettlementNow,
  setAdminCreditCondition,
} from '@/lib/bankApi';
import { TEAM_META } from '@/lib/teamMeta';
import type {
  BankAdminOverviewResponse,
  BankAdminUserHistoryResponse,
  BankAdminUserRow,
  BankCoinType,
  BankCreditRequestItem,
  BankCreditStatus,
  BankTransactionItem,
} from '@/types';

interface BankAdminModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDataChanged?: () => void;
}

type AdminBankTab = 'overview' | 'credits' | 'users' | 'transactions';

const COINS: BankCoinType[] = ['COPPER', 'SILVER', 'GOLD', 'PLATINUM'];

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
        label: 'Ofertë e Dërguar',
        cls: 'bg-purple-100 text-purple-800 border-purple-200',
      };
    case 'CONDITION_ACCEPTED':
      return {
        label: 'Zgjedhja e Studentit',
        cls: 'bg-sky-100 text-sky-800 border-sky-200',
      };
    case 'AWAITING_PROOF':
      return {
        label: 'Pret për Provë',
        cls: 'bg-indigo-100 text-indigo-800 border-indigo-200',
      };
    case 'DISBURSEMENT_SCHEDULED':
      return {
        label: 'Kalim Automatik',
        cls: 'bg-cyan-100 text-cyan-800 border-cyan-200',
      };
    case 'APPROVED':
      return { label: 'E Miratuar', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' };
    case 'REJECTED':
      return { label: 'E Refuzuar', cls: 'bg-red-100 text-red-700 border-red-200' };
    case 'REPAID':
      return { label: 'E Shlyer', cls: 'bg-slate-100 text-slate-700 border-slate-200' };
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

export default function BankAdminModal({ isOpen, onClose, onDataChanged }: BankAdminModalProps) {
  const [tab, setTab] = useState<AdminBankTab>('overview');
  const [overview, setOverview] = useState<BankAdminOverviewResponse | null>(null);
  const [users, setUsers] = useState<BankAdminUserRow[]>([]);
  const [credits, setCredits] = useState<BankCreditRequestItem[]>([]);
  const [transactions, setTransactions] = useState<BankTransactionItem[]>([]);
  const [creditFilter, setCreditFilter] = useState<string>('ALL');
  const [userSearch, setUserSearch] = useState('');

  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Condition editor state per credit request
  const [conditionEditorId, setConditionEditorId] = useState<string | null>(null);
  const [offerInterestEnabled, setOfferInterestEnabled] = useState(true);
  const [interestRatePercent, setInterestRatePercent] = useState('10');
  const [autoDisburseDelayMinutes, setAutoDisburseDelayMinutes] = useState('0');
  const [repaymentDueDate, setRepaymentDueDate] = useState('');
  const [offerActivityEnabled, setOfferActivityEnabled] = useState(true);
  const [conditionText, setConditionText] = useState('');
  const [conditionDueDate, setConditionDueDate] = useState('');
  const [conditionChallengeSlug, setConditionChallengeSlug] = useState('');
  const [conditionAdminNote, setConditionAdminNote] = useState('');
  const [scheduleDelays, setScheduleDelays] = useState<Record<string, string>>({});

  // Quick admin note for approve/reject
  const [creditNotes, setCreditNotes] = useState<Record<string, string>>({});

  // Adjust user coin state
  const [adjustTarget, setAdjustTarget] = useState<BankAdminUserRow | null>(null);
  const [adjustCoin, setAdjustCoin] = useState<BankCoinType>('COPPER');
  const [adjustMode, setAdjustMode] = useState<'ADD' | 'DEDUCT' | 'SET'>('ADD');
  const [adjustAmount, setAdjustAmount] = useState('');
  const [adjustReason, setAdjustReason] = useState('');

  // Full user history drawer
  const [historyTarget, setHistoryTarget] = useState<BankAdminUserRow | null>(null);
  const [historyData, setHistoryData] = useState<BankAdminUserHistoryResponse | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ov, usr, crd, tx] = await Promise.all([
        getAdminBankOverview(),
        getAdminBankUsers(),
        getAdminCreditRequests('ALL'),
        getAdminBankTransactions(),
      ]);
      setOverview(ov);
      setUsers(usr);
      setCredits(crd);
      setTransactions(tx);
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
    loadAll();
  }, [isOpen, loadAll]);

  const filteredCredits = useMemo(() => {
    if (creditFilter === 'ALL') return credits;
    return credits.filter((c) => c.status === creditFilter);
  }, [credits, creditFilter]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.username.toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q)
    );
  }, [users, userSearch]);

  const handleRefreshRates = async () => {
    setError(null);
    setNotice(null);
    setBusyAction('refresh-rates');
    try {
      const res = await refreshBankMarketRates();
      setNotice(res.message || 'Kursi u përditësua nga bursa botërore.');
      await loadAll();
      onDataChanged?.();
    } catch (err: any) {
      setError(extractApiError(err, 'Përditësimi i kursit dështoi.'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunSettlementNow = async () => {
    setError(null);
    setNotice(null);
    setBusyAction('run-settlement');
    try {
      const res = await runBankDailySettlementNow();
      setNotice(res.message || 'Konvertimi 24:00 u ekzekutua me sukses.');
      await loadAll();
      onDataChanged?.();
    } catch (err: any) {
      setError(extractApiError(err, 'Ekzekutimi i konvertimit dështoi.'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleApproveCredit = async (id: string) => {
    setError(null);
    setNotice(null);
    setBusyAction(`approve-${id}`);
    try {
      const res = await approveAdminCreditRequest(id, creditNotes[id]?.trim() || undefined);
      setNotice(res.message || 'Kredia u miratua dhe u disbursua.');
      await loadAll();
      onDataChanged?.();
    } catch (err: any) {
      setError(extractApiError(err, 'Miratimi i kredisë dështoi.'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleRejectCredit = async (id: string) => {
    setError(null);
    setNotice(null);
    setBusyAction(`reject-${id}`);
    try {
      const res = await rejectAdminCreditRequest(id, creditNotes[id]?.trim() || undefined);
      setNotice(res.message || 'Kërkesa u refuzua.');
      await loadAll();
      onDataChanged?.();
    } catch (err: any) {
      setError(extractApiError(err, 'Refuzimi dështoi.'));
    } finally {
      setBusyAction(null);
    }
  };

  const openConditionEditor = (item: BankCreditRequestItem) => {
    setConditionEditorId(item.id);
    setOfferInterestEnabled(item.offerInterestEnabled ?? true);
    setInterestRatePercent(
      item.interestRatePercent !== undefined && item.interestRatePercent !== null
        ? String(item.interestRatePercent)
        : '10'
    );
    setAutoDisburseDelayMinutes(
      item.autoDisburseDelayMinutes !== undefined && item.autoDisburseDelayMinutes !== null
        ? String(item.autoDisburseDelayMinutes)
        : '0'
    );
    setRepaymentDueDate(item.repaymentDueDate ? item.repaymentDueDate.slice(0, 10) : '');
    setOfferActivityEnabled(item.offerActivityEnabled ?? true);
    setConditionText(item.conditionText || '');
    setConditionDueDate(item.conditionDueDate ? item.conditionDueDate.slice(0, 10) : '');
    setConditionChallengeSlug(item.conditionChallengeSlug || '');
    setConditionAdminNote(item.adminNote || '');
  };

  const handleSubmitCondition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!conditionEditorId) return;
    if (!offerInterestEnabled && !offerActivityEnabled) {
      setError('Aktivizoni të paktën një opsion: Normë Interesi ose Veprimtari.');
      return;
    }
    const parsedRate = Number(interestRatePercent);
    if (offerInterestEnabled && (!Number.isFinite(parsedRate) || parsedRate < 0)) {
      setError('Norma e interesit duhet të jetë >= 0.');
      return;
    }
    const parsedDelay = Number(autoDisburseDelayMinutes || '0');
    if (offerActivityEnabled && conditionText.trim().length < 3) {
      setError('Shkruani veprimtarinë/kushtin (min. 3 karaktere).');
      return;
    }
    setError(null);
    setNotice(null);
    setBusyAction(`condition-${conditionEditorId}`);
    try {
      const res = await setAdminCreditCondition(conditionEditorId, {
        offerInterestEnabled,
        interestRatePercent: offerInterestEnabled ? parsedRate : undefined,
        autoDisburseDelayMinutes: offerInterestEnabled
          ? Math.max(0, Math.round(Number.isFinite(parsedDelay) ? parsedDelay : 0))
          : undefined,
        repaymentDueDate: offerInterestEnabled && repaymentDueDate ? repaymentDueDate : undefined,
        offerActivityEnabled,
        conditionText: offerActivityEnabled ? conditionText.trim() : undefined,
        conditionDueDate: offerActivityEnabled && conditionDueDate ? conditionDueDate : undefined,
        conditionChallengeSlug:
          offerActivityEnabled && conditionChallengeSlug.trim()
            ? conditionChallengeSlug.trim()
            : undefined,
        adminNote: conditionAdminNote.trim() || undefined,
      });
      setNotice(res.message || 'Oferta me kusht u dërgua te studenti.');
      setConditionEditorId(null);
      await loadAll();
      onDataChanged?.();
    } catch (err: any) {
      setError(extractApiError(err, 'Vendosja e kushtit dështoi.'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleDecideDisbursement = async (
    item: BankCreditRequestItem,
    action: 'DISBURSE_NOW' | 'SCHEDULE_AUTO' | 'AWAIT_PROOF'
  ) => {
    setError(null);
    setNotice(null);
    setBusyAction(`disburse-${action}-${item.id}`);
    try {
      const delayRaw = scheduleDelays[item.id];
      const delayMinutes =
        delayRaw !== undefined && delayRaw.trim() !== ''
          ? Math.max(0, Number(delayRaw))
          : item.autoDisburseDelayMinutes ?? 0;

      const res = await decideAdminCreditDisbursement(item.id, {
        action,
        autoDisburseDelayMinutes: action === 'SCHEDULE_AUTO' ? delayMinutes : undefined,
        adminNote: creditNotes[item.id]?.trim() || undefined,
      });
      setNotice(res.message || 'Vendimi u aplikua me sukses.');
      await loadAll();
      onDataChanged?.();
    } catch (err: any) {
      setError(extractApiError(err, 'Veprimi dështoi.'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    const amt = Number(adjustAmount);
    if (!Number.isFinite(amt) || amt < 0) {
      setError('Vendosni një sasi valide.');
      return;
    }
    setError(null);
    setNotice(null);
    setBusyAction(`adjust-${adjustTarget.userId}`);
    try {
      const res = await adjustAdminUserCoin(adjustTarget.userId, {
        coin: adjustCoin,
        mode: adjustMode,
        amount: amt,
        reason: adjustReason.trim() || undefined,
        username: adjustTarget.username,
        displayName: adjustTarget.displayName,
      });
      setNotice(res.message || 'Bilanci i përdoruesit u përditësua.');
      setAdjustTarget(null);
      setAdjustAmount('');
      setAdjustReason('');
      await loadAll();
      onDataChanged?.();
    } catch (err: any) {
      setError(extractApiError(err, 'Rregullimi i bilancit dështoi.'));
    } finally {
      setBusyAction(null);
    }
  };

  const openUserHistory = async (row: BankAdminUserRow) => {
    setHistoryTarget(row);
    setHistoryData(null);
    setHistoryLoading(true);
    try {
      const data = await getAdminBankUserHistory(row.userId);
      setHistoryData(data);
    } catch (err: any) {
      setError(extractApiError(err, 'Dështoi ngarkimi i historikut të përdoruesit.'));
    } finally {
      setHistoryLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 backdrop-blur-sm p-2 sm:p-3">
      <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200 shadow-2xl w-full max-w-none h-[calc(100vh-1rem)] sm:h-[calc(100vh-1.5rem)] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#0B253A] via-[#0F3554] to-[#005073] text-white px-6 py-4 flex items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="text-xl">🏦</span>
              <h2 className="text-lg font-extrabold tracking-tight">
                Menaxhimi i Bankës — Paneli Admin
              </h2>
              {overview && overview.actionableCreditsCount > 0 && (
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950">
                  {overview.actionableCreditsCount} kërkesa aktive
                </span>
              )}
            </div>
            <p className="text-xs text-slate-200 mt-1">
              Menaxho bilancet Bakër/Argjend/Ar/Platin, kreditë me kusht, kursin ditor 24h dhe
              historikun e plotë të përdoruesve.
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-slate-200 hover:text-white hover:bg-white/10 rounded-lg px-3 py-1.5 text-sm font-bold transition-colors"
          >
            ✕ Mbyll
          </button>
        </div>

        {/* Navigation */}
        <div className="bg-slate-50 border-b border-slate-200 px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'overview', label: 'Pasqyra & Kursi 24h' },
                {
                  id: 'credits',
                  label: overview
                    ? `Kërkesat për Kredi (${overview.actionableCreditsCount})`
                    : 'Kërkesat për Kredi',
                },
                { id: 'users', label: `Përdoruesit & Historiku (${users.length})` },
                { id: 'transactions', label: `Transaksionet (${transactions.length})` },
              ] as { id: AdminBankTab; label: string }[]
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

          <button
            onClick={loadAll}
            disabled={loading}
            className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700"
          >
            {loading ? 'Duke rifreskuar...' : '↻ Rifresko'}
          </button>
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

          {loading && !overview ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Duke ngarkuar të dhënat e Bankës...
            </div>
          ) : (
            <>
              {/* TAB 1: OVERVIEW */}
              {tab === 'overview' && overview && (
                <div className="space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                      <div className="text-[11px] font-bold uppercase text-emerald-700">
                        Pasuria Totale (USD)
                      </div>
                      <div className="text-xl font-extrabold text-emerald-900 mt-1 tabular-nums">
                        {fmtUsd(overview.totals.wealthUsd)}
                      </div>
                      <div className="text-[11px] text-emerald-700 mt-1">
                        {overview.totalAccounts} llogari bankare
                      </div>
                    </div>
                    <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
                      <div className="text-[11px] font-bold uppercase text-amber-800">
                        Total Bakër (Cu)
                      </div>
                      <div className="text-xl font-extrabold text-amber-950 mt-1 tabular-nums">
                        {fmtCoin(overview.totals.copper)}
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-300 bg-slate-50 p-4">
                      <div className="text-[11px] font-bold uppercase text-slate-600">
                        Total Argjend (Ag)
                      </div>
                      <div className="text-xl font-extrabold text-slate-900 mt-1 tabular-nums">
                        {fmtCoin(overview.totals.silver)}
                      </div>
                    </div>
                    <div className="rounded-xl border border-yellow-300 bg-yellow-50/70 p-4">
                      <div className="text-[11px] font-bold uppercase text-yellow-800">
                        Total Ar (Au)
                      </div>
                      <div className="text-xl font-extrabold text-yellow-950 mt-1 tabular-nums">
                        {fmtCoin(overview.totals.gold)}
                      </div>
                    </div>
                    <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-4">
                      <div className="text-[11px] font-bold uppercase text-[#005073]">
                        Total Platin (Pt)
                      </div>
                      <div className="text-xl font-extrabold text-[#0B253A] mt-1 tabular-nums">
                        {fmtCoin(overview.totals.platinum)}
                      </div>
                    </div>
                  </div>

                  {/* Market Rate + Settlement Control */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h3 className="text-sm font-extrabold text-[#0B253A]">
                            Kursi Ditor i Metaleve (24h)
                          </h3>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Data: {overview.todayRate.rateDate} · Burimi:{' '}
                            <span className="font-semibold text-slate-700">
                              {overview.todayRate.source}
                            </span>
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={handleRefreshRates}
                          disabled={busyAction === 'refresh-rates'}
                          className="px-3 py-1.5 rounded-lg bg-[#005073] hover:bg-[#003E59] disabled:opacity-50 text-white text-xs font-bold"
                        >
                          {busyAction === 'refresh-rates'
                            ? 'Duke marrë çmimet...'
                            : '↻ Përditëso nga Bursa'}
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-3 text-xs">
                        <div className="rounded-lg bg-amber-50 border border-amber-200 p-3">
                          <div className="text-amber-800 font-bold">Bakër (Cu)</div>
                          <div className="font-mono text-base font-extrabold text-amber-950 mt-0.5">
                            ${overview.todayRate.copperUsdPerGram.toFixed(5)} / g
                          </div>
                        </div>
                        <div className="rounded-lg bg-slate-50 border border-slate-200 p-3">
                          <div className="text-slate-700 font-bold">Argjend (Ag)</div>
                          <div className="font-mono text-base font-extrabold text-slate-900 mt-0.5">
                            ${overview.todayRate.silverUsdPerGram.toFixed(2)} / g
                          </div>
                        </div>
                        <div className="rounded-lg bg-yellow-50 border border-yellow-200 p-3">
                          <div className="text-yellow-800 font-bold">Ar (Au)</div>
                          <div className="font-mono text-base font-extrabold text-yellow-950 mt-0.5">
                            ${overview.todayRate.goldUsdPerGram.toFixed(2)} / g
                          </div>
                        </div>
                        <div className="rounded-lg bg-sky-50 border border-sky-200 p-3">
                          <div className="text-[#005073] font-bold">Platin (Pt)</div>
                          <div className="font-mono text-base font-extrabold text-[#0B253A] mt-0.5">
                            ${overview.todayRate.platinumUsdPerGram.toFixed(2)} / g
                          </div>
                        </div>
                      </div>

                      <div className="text-[11px] text-slate-500 flex flex-wrap justify-between gap-2">
                        <span>Përditësuar: {fmtDateTime(overview.todayRate.fetchedAt)}</span>
                        <span>Bllokuar deri: {fmtDateTime(overview.todayRate.lockedUntil)}</span>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h3 className="text-sm font-extrabold text-[#0B253A]">
                            Konvertimi Ditor 24:00 (Pikë → Bakër)
                          </h3>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Cron automatik në 00:00 Europe/Tirane. Mund ta ekzekutoni manualisht
                            për test ose sinkronizim të menjëhershëm.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={handleRunSettlementNow}
                          disabled={busyAction === 'run-settlement'}
                          className="px-3 py-1.5 rounded-lg bg-[#007B3D] hover:bg-[#006632] disabled:opacity-50 text-white text-xs font-bold shrink-0"
                        >
                          {busyAction === 'run-settlement'
                            ? 'Duke konvertuar...'
                            : '⚡ Ekzekuto 24:00 Tani'}
                        </button>
                      </div>

                      <div className="rounded-xl border border-slate-200 overflow-hidden">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                            <tr>
                              <th className="px-3 py-2 font-bold">Data</th>
                              <th className="px-3 py-2 font-bold">Përdorues</th>
                              <th className="px-3 py-2 font-bold">Pikë → Bakër</th>
                              <th className="px-3 py-2 font-bold">Statusi</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {overview.settlementLogs.length === 0 ? (
                              <tr>
                                <td colSpan={4} className="px-3 py-4 text-center text-slate-500">
                                  Ende nuk ka regjistrime konvertimi.
                                </td>
                              </tr>
                            ) : (
                              overview.settlementLogs.map((log) => (
                                <tr key={log.id}>
                                  <td className="px-3 py-2 font-mono">{log.settlementDate}</td>
                                  <td className="px-3 py-2 tabular-nums">{log.usersProcessed}</td>
                                  <td className="px-3 py-2 font-bold text-amber-800 tabular-nums">
                                    {log.totalPointsConverted.toLocaleString()} →{' '}
                                    {fmtCoin(log.totalCopperIssued)} Cu
                                  </td>
                                  <td className="px-3 py-2">
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                      {log.status}
                                    </span>
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: CREDITS */}
              {tab === 'credits' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {[
                        { id: 'ALL', label: 'Të Gjitha' },
                        { id: 'PENDING', label: 'Në Pritje' },
                        { id: 'CONDITION_SET', label: 'Me Kusht' },
                        { id: 'CONDITION_ACCEPTED', label: 'Zgjedhja e Studentit' },
                        { id: 'AWAITING_PROOF', label: 'Pret Provë' },
                        { id: 'DISBURSEMENT_SCHEDULED', label: 'Kalim Automatik' },
                        { id: 'APPROVED', label: 'Miratuara' },
                        { id: 'REJECTED', label: 'Refuzuara' },
                        { id: 'REPAID', label: 'Shlyera' },
                      ].map((f) => (
                        <button
                          key={f.id}
                          onClick={() => setCreditFilter(f.id)}
                          className={`px-3 py-1 rounded-full text-xs font-bold border ${
                            creditFilter === f.id
                              ? 'bg-[#0B253A] text-white border-[#0B253A]'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {filteredCredits.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300 p-10 text-center text-xs text-slate-500">
                      Nuk ka kërkesa kredie për këtë filtër.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {filteredCredits.map((item) => {
                        const badge = creditStatusBadge(item.status);
                        const canOfferOrUnconditional =
                          item.status === 'PENDING' || item.status === 'CONDITION_SET';
                        const canDisburseDecision =
                          item.status === 'CONDITION_ACCEPTED' ||
                          item.status === 'AWAITING_PROOF' ||
                          item.status === 'DISBURSEMENT_SCHEDULED';
                        const canReject =
                          !item.disbursedAt &&
                          item.status !== 'APPROVED' &&
                          item.status !== 'REPAID' &&
                          item.status !== 'REJECTED';

                        return (
                          <div
                            key={item.id}
                            className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 shadow-sm"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2.5">
                                <span className="text-sm font-extrabold text-[#0B253A]">
                                  {item.displayName}
                                </span>
                                <span className="text-xs font-mono text-slate-500">
                                  @{item.username}
                                </span>
                                <span className="text-sm font-extrabold text-[#005073] bg-sky-50 border border-sky-200 px-2.5 py-0.5 rounded-lg">
                                  {fmtCoin(item.amount)} {COIN_LABELS_SQ[item.coin]}
                                </span>
                                <span
                                  className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${badge.cls}`}
                                >
                                  {badge.label}
                                </span>
                                {item.approvalMode === 'UNCONDITIONAL' && item.status === 'APPROVED' && (
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                                    Pa Kusht · Pa Borxh
                                  </span>
                                )}
                              </div>
                              <span className="text-[11px] text-slate-400">
                                {fmtDateTime(item.createdAt)}
                              </span>
                            </div>

                            <div className="text-xs text-slate-700">
                              <span className="font-bold">Arsyeja e studentit:</span> {item.reason}
                            </div>

                            {(item.offerInterestEnabled || item.offerActivityEnabled || item.conditionText) && (
                              <div className="rounded-lg bg-purple-50 border border-purple-200 p-3 text-xs text-purple-950 space-y-1.5">
                                {item.offerInterestEnabled && (
                                  <div>
                                    <span className="font-bold">Opsioni me Interes:</span>{' '}
                                    {item.interestRatePercent ?? 0}% (Detyrimi:{' '}
                                    {fmtCoin(
                                      item.amount * (1 + (item.interestRatePercent ?? 0) / 100)
                                    )}{' '}
                                    {COIN_LABELS_SQ[item.coin]}) · Kalim automatik:{' '}
                                    {(item.autoDisburseDelayMinutes ?? 0) > 0
                                      ? `pas ${item.autoDisburseDelayMinutes} min`
                                      : 'menjëherë'}
                                  </div>
                                )}
                                {(item.offerActivityEnabled || item.conditionText) &&
                                  item.conditionText && (
                                    <div>
                                      <span className="font-bold">Opsioni me Veprimtari:</span>{' '}
                                      {item.conditionText}
                                      {item.conditionDueDate && (
                                        <span className="ml-2 text-purple-700">
                                          (Afati: {fmtDateTime(item.conditionDueDate)})
                                        </span>
                                      )}
                                    </div>
                                  )}
                                {item.userChoice && (
                                  <div className="font-bold text-sky-900 bg-sky-50 border border-sky-200 rounded px-2.5 py-1">
                                    Zgjedhja e Studentit:{' '}
                                    {item.userChoice === 'INTEREST'
                                      ? `Norma e Interesit (${item.interestRatePercent ?? 0}%)`
                                      : item.userChoice === 'ACTIVITY'
                                      ? 'Veprimtaria / Detyra'
                                      : 'Refuzoi Ofertën'}
                                    {item.userResponseNote ? ` — "${item.userResponseNote}"` : ''}
                                  </div>
                                )}
                              </div>
                            )}

                            {item.proofText && (
                              <div className="rounded-lg bg-indigo-50 border border-indigo-200 p-3 text-xs text-indigo-950">
                                <span className="font-bold">Prova e dorëzuar nga studenti:</span>{' '}
                                {item.proofText}{' '}
                                <span className="text-[11px] text-indigo-700">
                                  ({fmtDateTime(item.proofSubmittedAt)})
                                </span>
                              </div>
                            )}

                            {item.status === 'DISBURSEMENT_SCHEDULED' && (
                              <div className="text-xs font-semibold text-cyan-800">
                                Kalimi automatik planifikuar më: {fmtDateTime(item.autoDisburseAt)}
                              </div>
                            )}

                            {item.status === 'APPROVED' && (
                              <div className="text-xs font-semibold text-emerald-800">
                                {(item.totalDueAmount ?? 0) > 0
                                  ? `Detyrimi me interes: ${fmtCoin(item.repaidAmount || 0)} / ${fmtCoin(
                                      item.totalDueAmount ?? item.amount
                                    )} ${COIN_LABELS_SQ[item.coin]}`
                                  : 'E kaluar pa detyrim shlyerjeje (pa borxh).'}
                              </div>
                            )}

                            {(canOfferOrUnconditional || canDisburseDecision || canReject) && (
                              <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
                                <input
                                  type="text"
                                  value={creditNotes[item.id] || ''}
                                  onChange={(e) =>
                                    setCreditNotes((prev) => ({
                                      ...prev,
                                      [item.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="Shënim i adminit (opsional)..."
                                  className="flex-1 min-w-[180px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                                />

                                {item.status === 'PENDING' && (
                                  <button
                                    type="button"
                                    onClick={() => handleApproveCredit(item.id)}
                                    disabled={busyAction === `approve-${item.id}`}
                                    className="px-3 py-1.5 rounded-lg bg-[#007B3D] hover:bg-[#006632] text-white text-xs font-bold disabled:opacity-50"
                                  >
                                    ✓ Prano Pa Kusht (Pa Borxh)
                                  </button>
                                )}

                                {canOfferOrUnconditional && (
                                  <button
                                    type="button"
                                    onClick={() => openConditionEditor(item)}
                                    className="px-3 py-1.5 rounded-lg bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold"
                                  >
                                    ⚖ Prano Me Kusht (Interes / Veprimtari)
                                  </button>
                                )}

                                {canDisburseDecision && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handleDecideDisbursement(item, 'DISBURSE_NOW')}
                                      disabled={busyAction === `disburse-DISBURSE_NOW-${item.id}`}
                                      className="px-3 py-1.5 rounded-lg bg-[#007B3D] hover:bg-[#006632] text-white text-xs font-bold disabled:opacity-50"
                                    >
                                      ⚡ Dërgo Shumën Menjëherë
                                    </button>
                                    {item.status !== 'DISBURSEMENT_SCHEDULED' && (
                                      <div className="inline-flex items-center gap-1">
                                        <input
                                          type="number"
                                          min="0"
                                          value={
                                            scheduleDelays[item.id] ??
                                            String(item.autoDisburseDelayMinutes ?? 0)
                                          }
                                          onChange={(e) =>
                                            setScheduleDelays((prev) => ({
                                              ...prev,
                                              [item.id]: e.target.value,
                                            }))
                                          }
                                          title="Minuta pritje para kalimit automatik"
                                          className="w-16 rounded-lg border border-cyan-300 px-2 py-1 text-xs font-mono"
                                        />
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleDecideDisbursement(item, 'SCHEDULE_AUTO')
                                          }
                                          disabled={
                                            busyAction === `disburse-SCHEDULE_AUTO-${item.id}`
                                          }
                                          className="px-3 py-1.5 rounded-lg bg-cyan-700 hover:bg-cyan-800 text-white text-xs font-bold disabled:opacity-50"
                                        >
                                          ⏱ Kalo Automatikisht (min)
                                        </button>
                                      </div>
                                    )}
                                    {item.status !== 'AWAITING_PROOF' && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleDecideDisbursement(item, 'AWAIT_PROOF')
                                        }
                                        disabled={busyAction === `disburse-AWAIT_PROOF-${item.id}`}
                                        className="px-3 py-1.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold disabled:opacity-50"
                                      >
                                        🧾 Prit për Provë
                                      </button>
                                    )}
                                  </>
                                )}

                                {canReject && (
                                  <button
                                    type="button"
                                    onClick={() => handleRejectCredit(item.id)}
                                    disabled={busyAction === `reject-${item.id}`}
                                    className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold disabled:opacity-50"
                                  >
                                    ✕ Refuzo
                                  </button>
                                )}
                              </div>
                            )}

                            {conditionEditorId === item.id && (
                              <form
                                onSubmit={handleSubmitCondition}
                                className="rounded-xl bg-purple-50/70 border border-purple-300 p-4 space-y-3"
                              >
                                <div className="flex items-center justify-between">
                                  <h4 className="text-xs font-extrabold text-purple-950">
                                    Kredia me Kusht — Oferto Interes dhe/ose Veprimtari (
                                    {item.username})
                                  </h4>
                                  <button
                                    type="button"
                                    onClick={() => setConditionEditorId(null)}
                                    className="text-xs text-purple-700 font-bold"
                                  >
                                    Mbyll
                                  </button>
                                </div>

                                {/* Option A: Interest Rate */}
                                <div className="rounded-lg border border-sky-200 bg-white p-3 space-y-2">
                                  <label className="flex items-center gap-2 text-xs font-extrabold text-[#005073]">
                                    <input
                                      type="checkbox"
                                      checked={offerInterestEnabled}
                                      onChange={(e) => setOfferInterestEnabled(e.target.checked)}
                                    />
                                    <span>Opsioni 1: Me Normë Interesi & Kalim Automatik</span>
                                  </label>
                                  {offerInterestEnabled && (
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                      <div>
                                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                                          Norma e interesit (%)
                                        </label>
                                        <input
                                          type="number"
                                          step="any"
                                          min="0"
                                          value={interestRatePercent}
                                          onChange={(e) => setInterestRatePercent(e.target.value)}
                                          className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                                        />
                                      </div>
                                      <div>
                                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                                          Kalimi automatik (minuta, 0 = tani)
                                        </label>
                                        <input
                                          type="number"
                                          min="0"
                                          value={autoDisburseDelayMinutes}
                                          onChange={(e) =>
                                            setAutoDisburseDelayMinutes(e.target.value)
                                          }
                                          className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                                        />
                                      </div>
                                      <div>
                                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                                          Afati i shlyerjes (opsional)
                                        </label>
                                        <input
                                          type="date"
                                          value={repaymentDueDate}
                                          onChange={(e) => setRepaymentDueDate(e.target.value)}
                                          className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                                        />
                                      </div>
                                    </div>
                                  )}
                                </div>

                                {/* Option B: Activity Condition */}
                                <div className="rounded-lg border border-purple-200 bg-white p-3 space-y-2">
                                  <label className="flex items-center gap-2 text-xs font-extrabold text-purple-900">
                                    <input
                                      type="checkbox"
                                      checked={offerActivityEnabled}
                                      onChange={(e) => setOfferActivityEnabled(e.target.checked)}
                                    />
                                    <span>Opsioni 2: Kryerje Veprimtarie brenda një Kohe</span>
                                  </label>
                                  {offerActivityEnabled && (
                                    <>
                                      <textarea
                                        rows={2}
                                        value={conditionText}
                                        onChange={(e) => setConditionText(e.target.value)}
                                        placeholder="p.sh. Duhet të zgjidhësh të paktën 2 sfida Medium brenda 7 ditësh..."
                                        className="w-full rounded-lg border border-purple-300 bg-white px-3 py-2 text-xs"
                                      />
                                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                        <div>
                                          <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                                            Afati kohor i veprimtarisë
                                          </label>
                                          <input
                                            type="date"
                                            value={conditionDueDate}
                                            onChange={(e) => setConditionDueDate(e.target.value)}
                                            className="w-full rounded-lg border border-purple-300 bg-white px-2.5 py-1.5 text-xs"
                                          />
                                        </div>
                                        <div>
                                          <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                                            Slug i sfidës (opsional)
                                          </label>
                                          <input
                                            type="text"
                                            value={conditionChallengeSlug}
                                            onChange={(e) =>
                                              setConditionChallengeSlug(e.target.value)
                                            }
                                            placeholder="p.sh. web-sqli-101"
                                            className="w-full rounded-lg border border-purple-300 bg-white px-2.5 py-1.5 text-xs"
                                          />
                                        </div>
                                      </div>
                                    </>
                                  )}
                                </div>

                                <input
                                  type="text"
                                  value={conditionAdminNote}
                                  onChange={(e) => setConditionAdminNote(e.target.value)}
                                  placeholder="Shënim shtesë për studentin (opsional)"
                                  className="w-full rounded-lg border border-purple-300 bg-white px-2.5 py-1.5 text-xs"
                                />

                                <button
                                  type="submit"
                                  disabled={busyAction === `condition-${item.id}`}
                                  className="px-4 py-1.5 rounded-lg bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold"
                                >
                                  Dërgo Ofertën me Kusht te Studenti
                                </button>
                              </form>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: USERS & HISTORY */}
              {tab === 'users' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Kërko përdorues sipas emrit ose username..."
                      className="w-full sm:w-80 rounded-xl border border-slate-300 px-3.5 py-2 text-xs"
                    />
                  </div>

                  {/* Users Table */}
                  <div className="rounded-xl border border-slate-200 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                        <tr>
                          <th className="px-3 py-2.5 font-bold">Përdoruesi</th>
                          <th className="px-3 py-2.5 font-bold">Pikë (Aktive / Hist.)</th>
                          <th className="px-3 py-2.5 font-bold">Bakër</th>
                          <th className="px-3 py-2.5 font-bold">Argjend</th>
                          <th className="px-3 py-2.5 font-bold">Ar</th>
                          <th className="px-3 py-2.5 font-bold">Platin</th>
                          <th className="px-3 py-2.5 font-bold">Vlera USD</th>
                          <th className="px-3 py-2.5 font-bold text-right">Veprime</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredUsers.map((u) => (
                          <tr key={u.userId} className="hover:bg-slate-50">
                            <td className="px-3 py-2.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-bold text-[#0B253A]">{u.displayName}</span>
                                {u.team && TEAM_META[u.team] && (
                                  <span
                                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full border ${TEAM_META[u.team].badge}`}
                                  >
                                    {TEAM_META[u.team].shortLabel}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] font-mono text-slate-500">
                                @{u.username} · {u.level}
                              </div>
                            </td>
                            <td className="px-3 py-2.5 tabular-nums">
                              <div className="font-bold text-[#007B3D]">
                                {u.activePoints.toLocaleString()} akt.
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {u.historicalPoints.toLocaleString()} hist.
                              </div>
                              {(u.teamPoints ?? 0) > 0 && (
                                <div className="text-[10px] font-semibold text-emerald-700">
                                  Ekipi: +{(u.teamPoints ?? 0).toLocaleString()}
                                </div>
                              )}
                            </td>
                            <td className="px-3 py-2.5 font-mono font-semibold text-amber-800">
                              {fmtCoin(u.balances.copper)}
                            </td>
                            <td className="px-3 py-2.5 font-mono font-semibold text-slate-700">
                              {fmtCoin(u.balances.silver)}
                            </td>
                            <td className="px-3 py-2.5 font-mono font-semibold text-yellow-700">
                              {fmtCoin(u.balances.gold)}
                            </td>
                            <td className="px-3 py-2.5 font-mono font-semibold text-[#005073]">
                              {fmtCoin(u.balances.platinum)}
                            </td>
                            <td className="px-3 py-2.5 font-bold text-emerald-800 tabular-nums">
                              {fmtUsd(u.portfolioUsd)}
                              {u.debtUsd > 0 && (
                                <div className="text-[10px] text-red-600">
                                  Borxh: {fmtUsd(u.debtUsd)}
                                </div>
                              )}
                            </td>
                            <td className="px-3 py-2.5 text-right whitespace-nowrap space-x-1.5">
                              <button
                                onClick={() => {
                                  setAdjustTarget(u);
                                  setAdjustCoin('COPPER');
                                  setAdjustMode('ADD');
                                }}
                                className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 font-bold text-slate-700"
                              >
                                ± Rregullo
                              </button>
                              <button
                                onClick={() => openUserHistory(u)}
                                className="px-2.5 py-1 rounded-lg bg-[#005073] hover:bg-[#003E59] text-white font-bold"
                              >
                                Historiku
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* TAB 4: GLOBAL TRANSACTIONS */}
              {tab === 'transactions' && (
                <div className="rounded-xl border border-slate-200 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-2.5 font-bold">Studenti</th>
                        <th className="px-4 py-2.5 font-bold">Lloji</th>
                        <th className="px-4 py-2.5 font-bold">Lëvizja</th>
                        <th className="px-4 py-2.5 font-bold">Shënimi</th>
                        <th className="px-4 py-2.5 font-bold">Data</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {transactions.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                            Nuk ka transaksione ende.
                          </td>
                        </tr>
                      ) : (
                        transactions.map((tx) => (
                          <tr key={tx.id}>
                            <td className="px-4 py-2.5 font-bold text-[#0B253A]">
                              {tx.account?.displayName || tx.userId}
                              {tx.account?.username && (
                                <span className="ml-1 font-mono font-normal text-slate-500">
                                  (@{tx.account.username})
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-2.5 font-semibold">{txTypeLabelSafe(tx.type)}</td>
                            <td className="px-4 py-2.5 font-mono">
                              {tx.fromCoin && tx.fromAmount > 0 && (
                                <span className="text-slate-600">
                                  {fmtCoin(tx.fromAmount)} {tx.fromCoin} →{' '}
                                </span>
                              )}
                              {tx.toCoin && tx.toAmount > 0 && (
                                <span className="font-bold text-emerald-700">
                                  +{fmtCoin(tx.toAmount)} {tx.toCoin}
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-2.5 text-slate-600">{tx.note || '—'}</td>
                            <td className="px-4 py-2.5 text-slate-500">
                              {fmtDateTime(tx.createdAt)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Adjust User Coins Overlay Dialog */}
      {adjustTarget && (
        <div className="fixed inset-0 z-[60] bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <form
            onSubmit={handleAdjustSubmit}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-xl p-5 sm:p-6 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h4 className="text-sm sm:text-base font-extrabold text-[#0B253A]">
                  Rregullo Monedhat: {adjustTarget.displayName}
                </h4>
                <p className="text-[11px] font-mono text-slate-500">@{adjustTarget.username}</p>
              </div>
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 font-bold"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Monedha</label>
                <select
                  value={adjustCoin}
                  onChange={(e) => setAdjustCoin(e.target.value as BankCoinType)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                >
                  {COINS.map((c) => (
                    <option key={c} value={c}>
                      {COIN_LABELS_SQ[c]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Veprimi</label>
                <select
                  value={adjustMode}
                  onChange={(e) =>
                    setAdjustMode(e.target.value as 'ADD' | 'DEDUCT' | 'SET')
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                >
                  <option value="ADD">Shto (+)</option>
                  <option value="DEDUCT">Zbrit (-)</option>
                  <option value="SET">Vendos (=)</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Sasia *</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  required
                  value={adjustAmount}
                  onChange={(e) => setAdjustAmount(e.target.value)}
                  placeholder="p.sh. 100"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Arsyeja</label>
                <input
                  type="text"
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  placeholder="Shkruani arsyen..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50"
              >
                Anulo
              </button>
              <button
                type="submit"
                disabled={busyAction === `adjust-${adjustTarget.userId}`}
                className="px-4 py-2 rounded-xl bg-[#007B3D] hover:bg-[#006632] text-white font-bold disabled:opacity-50"
              >
                {busyAction === `adjust-${adjustTarget.userId}` ? 'Duke ruajtur...' : 'Ruaj Rregullimin'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* User History Overlay Dialog */}
      {historyTarget && (
        <div className="fixed inset-0 z-[60] bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-2 sm:p-3">
          <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200 shadow-2xl w-full max-w-none h-[calc(100vh-1rem)] sm:h-[calc(100vh-1.5rem)] flex flex-col overflow-hidden">
            <div className="px-5 py-4 bg-[#0B253A] text-white flex items-center justify-between gap-3">
              <div>
                <h4 className="text-sm sm:text-base font-extrabold">
                  Historiku i Plotë — {historyTarget.displayName} (@{historyTarget.username})
                </h4>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  Pasuria: {fmtUsd(historyTarget.portfolioUsd)} · Pikët Historike:{' '}
                  {historyTarget.historicalPoints.toLocaleString()} · Pikët Aktive:{' '}
                  {historyTarget.activePoints.toLocaleString()} · Konvertuar:{' '}
                  {historyTarget.convertedPoints.toLocaleString()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryTarget(null)}
                className="px-3 py-1.5 rounded-lg border border-white/20 hover:bg-white/10 text-xs font-bold"
              >
                ✕ Mbylle
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1">
              {historyLoading ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  Duke ngarkuar historikun...
                </div>
              ) : historyData ? (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs h-full">
                  <div className="rounded-xl border border-slate-200 p-3.5 space-y-2 overflow-y-auto">
                    <div className="font-extrabold text-[#0B253A]">
                      Konvertimet 24:00 &amp; Sfidat e Zgjidhura
                    </div>
                    {historyData.conversions.length === 0 &&
                      historyData.submissions.length === 0 &&
                      (historyData.teamAwards?.length ?? 0) === 0 &&
                      historyData.adjustments.length === 0 && (
                        <div className="text-slate-500 py-3">Nuk ka regjistrime pikësh.</div>
                      )}
                    {historyData.conversions.map((c) => (
                      <div
                        key={c.id}
                        className="flex justify-between py-1.5 border-b border-slate-100"
                      >
                        <span>
                          [24:00 {c.settlementDate}] {c.pointsConverted} pikë
                        </span>
                        <span className="font-bold text-amber-800">
                          +{fmtCoin(c.copperAwarded)} Cu
                        </span>
                      </div>
                    ))}
                    {historyData.submissions.map((s) => (
                      <div
                        key={s.id}
                        className="flex justify-between py-1.5 border-b border-slate-100"
                      >
                        <span>
                          {s.challengeName} ({fmtDateTime(s.solvedAt)})
                        </span>
                        <span className="font-bold text-[#007B3D]">+{s.points} pts</span>
                      </div>
                    ))}
                    {(historyData.teamAwards || []).map((ta) => (
                      <div
                        key={ta.id}
                        className="flex justify-between py-1.5 border-b border-slate-100"
                      >
                        <span>
                          Ekipi ({TEAM_META[ta.team]?.shortLabel || ta.team}): {ta.projectTitle} (
                          {fmtDateTime(ta.createdAt)})
                        </span>
                        <span className="font-bold text-indigo-700">+{ta.points} pts</span>
                      </div>
                    ))}
                    {historyData.adjustments.map((a) => (
                      <div
                        key={a.id}
                        className="flex justify-between py-1.5 border-b border-slate-100"
                      >
                        <span>Rregullim: {a.reason}</span>
                        <span className="font-bold">
                          {a.deltaPoints >= 0 ? `+${a.deltaPoints}` : a.deltaPoints} pts
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="rounded-xl border border-slate-200 p-3.5 space-y-2 overflow-y-auto">
                    <div className="font-extrabold text-[#0B253A]">
                      Transaksionet &amp; Kreditë në Bankë
                    </div>
                    {historyData.transactions.length === 0 ? (
                      <div className="text-slate-500 py-3">Asnjë transaksion.</div>
                    ) : (
                      historyData.transactions.map((tx) => (
                        <div
                          key={tx.id}
                          className="py-1.5 border-b border-slate-100 flex justify-between gap-2"
                        >
                          <span>
                            <span className="font-semibold">{tx.type}</span> ·{' '}
                            {tx.note || fmtDateTime(tx.createdAt)}
                          </span>
                          <span className="font-mono font-bold shrink-0">
                            {tx.toCoin ? `+${fmtCoin(tx.toAmount)} ${tx.toCoin}` : ''}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function txTypeLabelSafe(type: BankTransactionItem['type']): string {
  switch (type) {
    case 'DAILY_POINTS_CONVERSION':
      return 'Konvertim 24:00';
    case 'COIN_EXCHANGE':
      return 'Këmbim';
    case 'CREDIT_DISBURSED':
      return 'Kredi e Disbursuar';
    case 'CREDIT_REPAYMENT':
      return 'Shlyerje Kredie';
    case 'ADMIN_ADJUSTMENT':
      return 'Rregullim Admin';
    default:
      return type;
  }
}
