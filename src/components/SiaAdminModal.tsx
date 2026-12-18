'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import type {
  SiaAdminConfigResponse,
  SiaAdminStatsResponse,
  SiaBehaviorPreset,
  SiaKnowledgeItem,
  SiaMessageItem,
} from '@/types';
import {
  createAdminSiaKnowledge,
  deleteAdminSiaKnowledge,
  getAdminSiaConfig,
  getAdminSiaStats,
  getSiaConversationMessages,
  importAdminSiaKnowledgeFile,
  listAdminSiaKnowledge,
  runAdminSiaSandboxChat,
  seedAdminDefaultSiaKnowledge,
  SIA_CATEGORY_LABELS,
  testAdminSiaCloudflare,
  updateAdminSiaConfig,
  updateAdminSiaKnowledge,
} from '@/lib/siaApi';
import { readFileAsBase64 } from '@/lib/teamMeta';
import { formatDateTimeShort } from '@/lib/formatHistory';
import clsx from 'clsx';

type AdminSiaTab = 'ROLE' | 'KNOWLEDGE' | 'SANDBOX' | 'STATS';

interface SiaAdminModalProps {
  isOpen: boolean;
  initialTab?: AdminSiaTab;
  initialChallengeSlug?: string | null;
  onClose: () => void;
  onDataChanged?: () => void;
}

export default function SiaAdminModal({
  isOpen,
  initialTab = 'ROLE',
  initialChallengeSlug = null,
  onClose,
  onDataChanged,
}: SiaAdminModalProps) {
  const [tab, setTab] = useState<AdminSiaTab>(initialTab);
  const [loading, setLoading] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Role & Behavior state
  const [configMeta, setConfigMeta] = useState<SiaAdminConfigResponse | null>(null);
  const [botName, setBotName] = useState('Sia AI');
  const [isEnabled, setIsEnabled] = useState(true);
  const [roleTitle, setRoleTitle] = useState('');
  const [behaviorPrompt, setBehaviorPrompt] = useState('');
  const [rulesPrompt, setRulesPrompt] = useState('');
  const [cloudflareModel, setCloudflareModel] = useState('@cf/meta/llama-3.1-8b-instruct-fast');
  const [temperature, setTemperature] = useState(0.35);
  const [maxTokens, setMaxTokens] = useState(700);
  const [maxTokensInput, setMaxTokensInput] = useState('700');
  const [dailyLimitPerUser, setDailyLimitPerUser] = useState(10);
  const [dailyLimitInput, setDailyLimitInput] = useState('10');
  const [includePlatformContext, setIncludePlatformContext] = useState(true);
  const [showAdvancedAi, setShowAdvancedAi] = useState(false);
  const [cfTestResult, setCfTestResult] = useState<{
    connected: boolean;
    message: string;
    sampleReply?: string;
  } | null>(null);

  // Knowledge Base state
  const [knowledge, setKnowledge] = useState<SiaKnowledgeItem[]>([]);
  const [kbSearch, setKbSearch] = useState('');
  const [editingKbId, setEditingKbId] = useState<string | null>(null);
  const [kbTitle, setKbTitle] = useState('');
  const [kbCategory, setKbCategory] = useState('GENERAL');
  const [kbChallengeSlug, setKbChallengeSlug] = useState('');
  const [kbPriority, setKbPriority] = useState(2);
  const [kbContent, setKbContent] = useState('');
  const [kbUploadFile, setKbUploadFile] = useState<File | null>(null);
  const kbFileInputRef = useRef<HTMLInputElement | null>(null);

  // Sandbox Test state
  const [sandboxHistory, setSandboxHistory] = useState<
    Array<{
      role: 'user' | 'assistant';
      content: string;
      meta?: string;
    }>
  >([]);
  const [sandboxInput, setSandboxInput] = useState('');
  const [sandboxSlug, setSandboxSlug] = useState('');

  // Stats & Conversations state
  const [stats, setStats] = useState<SiaAdminStatsResponse | null>(null);
  const [inspectConv, setInspectConv] = useState<{
    title: string;
    messages: SiaMessageItem[];
  } | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cfgRes, kbList, statsRes] = await Promise.all([
        getAdminSiaConfig(),
        listAdminSiaKnowledge(),
        getAdminSiaStats(),
      ]);
      setConfigMeta(cfgRes);
      setBotName(cfgRes.config.botName);
      setIsEnabled(cfgRes.config.isEnabled);
      setRoleTitle(cfgRes.config.roleTitle);
      setBehaviorPrompt(cfgRes.config.behaviorPrompt);
      setRulesPrompt(cfgRes.config.rulesPrompt);
      setCloudflareModel(cfgRes.config.cloudflareModel);
      setTemperature(cfgRes.config.temperature);
      setMaxTokens(cfgRes.config.maxTokens);
      setMaxTokensInput(String(cfgRes.config.maxTokens));
      setDailyLimitPerUser(cfgRes.config.dailyLimitPerUser);
      setDailyLimitInput(String(cfgRes.config.dailyLimitPerUser));
      setIncludePlatformContext(cfgRes.config.includePlatformContext);
      setKnowledge(kbList);
      setStats(statsRes);
    } catch (err: any) {
      setConfigMeta(null);
      const status = err?.response?.status;
      const backendErr = err?.response?.data?.error;
      if (backendErr) {
        setError(backendErr);
      } else if (status >= 500) {
        setError(
          `Nuk u lidh dot me shërbimin Sia AI (HTTP ${status}). Kontrollo nëse shërbimi i Sia-s po punon dhe është konfiguruar.`
        );
      } else {
        setError('Nuk u ngarkua paneli i Sia AI.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
      if (initialChallengeSlug) {
        setEditingKbId(null);
        setKbChallengeSlug(initialChallengeSlug);
        setKbCategory('CHALLENGE_GUIDE');
      } else {
        setEditingKbId(null);
        setKbChallengeSlug('');
        setKbCategory('GENERAL');
      }
      setNotice(null);
      setError(null);
      setCfTestResult(null);
      void loadAll();
    }
  }, [isOpen, initialTab, initialChallengeSlug, loadAll]);

  if (!isOpen) return null;

  const parseBoundedInt = (raw: string, fallback: number, min: number, max: number) => {
    const parsed = parseInt(raw.trim(), 10);
    if (Number.isNaN(parsed)) return fallback;
    return Math.min(max, Math.max(min, parsed));
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyKey('save-config');
    setError(null);
    setNotice(null);
    const nextMaxTokens = parseBoundedInt(maxTokensInput, maxTokens, 128, 2048);
    const nextDailyLimit = parseBoundedInt(dailyLimitInput, dailyLimitPerUser, 1, 500);
    try {
      const res = await updateAdminSiaConfig({
        botName,
        isEnabled,
        roleTitle,
        behaviorPrompt,
        rulesPrompt,
        cloudflareModel: cloudflareModel.trim(),
        temperature,
        maxTokens: nextMaxTokens,
        dailyLimitPerUser: nextDailyLimit,
        includePlatformContext,
      });
      setBotName(res.config.botName);
      setIsEnabled(res.config.isEnabled);
      setRoleTitle(res.config.roleTitle);
      setBehaviorPrompt(res.config.behaviorPrompt);
      setRulesPrompt(res.config.rulesPrompt);
      setCloudflareModel(res.config.cloudflareModel);
      setTemperature(res.config.temperature);
      setMaxTokens(res.config.maxTokens);
      setMaxTokensInput(String(res.config.maxTokens));
      setDailyLimitPerUser(res.config.dailyLimitPerUser);
      setDailyLimitInput(String(res.config.dailyLimitPerUser));
      setIncludePlatformContext(res.config.includePlatformContext);
      setNotice(
        res.modelWasNormalized
          ? `${res.message} (Profili i vjetër u përshtat automatikisht me një profil aktiv: ${res.config.cloudflareModel})`
          : res.message
      );
      await loadAll();
      onDataChanged?.();
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi ruajtja e konfigurimit.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleTestCloudflare = async () => {
    setBusyKey('test-cf');
    if (configMeta) {
      setError(null);
    }
    setCfTestResult(null);
    try {
      const res = await testAdminSiaCloudflare(cloudflareModel.trim());
      setCfTestResult({
        connected: res.connected,
        message: res.message,
        sampleReply: res.sampleReply,
      });
    } catch (err: any) {
      const data = err?.response?.data;
      const status = err?.response?.status;
      const jsonMsg =
        typeof data === 'object' && data !== null ? data.message || data.error : null;
      setCfTestResult({
        connected: false,
        message:
          jsonMsg ||
          (status >= 500
            ? `Shërbimi Sia AI nuk po përgjigjet (HTTP ${status}). Kontrollo nëse shërbimi është aktiv.`
            : 'Testi i lidhjes dështoi.'),
      });
    } finally {
      setBusyKey(null);
    }
  };

  const applyBehaviorPreset = (preset: SiaBehaviorPreset) => {
    setRoleTitle(preset.roleTitle);
    setBehaviorPrompt(preset.behaviorPrompt);
    setRulesPrompt(preset.rulesPrompt);
    setTemperature(preset.temperature);
    setError(null);
    setNotice(`Shablloni "${preset.label}" u aplikua. Kliko "💾 Ruaj Rolin & Sjelljen" për ta aktivizuar.`);
  };

  const handleSeedDefaultKnowledge = async () => {
    setBusyKey('seed-kb-defaults');
    setError(null);
    setNotice(null);
    try {
      const res = await seedAdminDefaultSiaKnowledge();
      setNotice(res.message);
      await loadAll();
      onDataChanged?.();
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi ngarkimi i njohurive bazë.');
    } finally {
      setBusyKey(null);
    }
  };

  const resetKbForm = () => {
    setEditingKbId(null);
    setKbTitle('');
    setKbCategory('GENERAL');
    setKbChallengeSlug('');
    setKbPriority(2);
    setKbContent('');
    setKbUploadFile(null);
    if (kbFileInputRef.current) kbFileInputRef.current.value = '';
  };

  const handleSaveKnowledgeText = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyKey('save-kb');
    setError(null);
    setNotice(null);
    try {
      if (editingKbId) {
        const res = await updateAdminSiaKnowledge(editingKbId, {
          title: kbTitle,
          category: kbCategory,
          challengeSlug: kbChallengeSlug || null,
          priority: kbPriority,
          content: kbContent,
        });
        setNotice(res.message);
      } else {
        const res = await createAdminSiaKnowledge({
          title: kbTitle,
          category: kbCategory,
          challengeSlug: kbChallengeSlug || null,
          priority: kbPriority,
          content: kbContent,
        });
        setNotice(res.message);
      }
      resetKbForm();
      await loadAll();
      onDataChanged?.();
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi ruajtja e njohurisë.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleImportKnowledgeFile = async () => {
    if (!kbUploadFile) return;
    setBusyKey('import-kb-file');
    setError(null);
    setNotice(null);
    try {
      const fileBase64 = await readFileAsBase64(kbUploadFile);
      const res = await importAdminSiaKnowledgeFile({
        title: kbTitle.trim() || undefined,
        category: kbCategory,
        challengeSlug: kbChallengeSlug || null,
        priority: kbPriority,
        fileName: kbUploadFile.name,
        fileBase64,
      });
      setNotice(res.message);
      resetKbForm();
      await loadAll();
      onDataChanged?.();
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi importimi i skedarit.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleKnowledgeEnabled = async (item: SiaKnowledgeItem) => {
    setBusyKey(`kb-toggle-${item.id}`);
    setError(null);
    try {
      await updateAdminSiaKnowledge(item.id, { isEnabled: !item.isEnabled });
      await loadAll();
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi ndryshimi i statusit.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteKnowledge = async (item: SiaKnowledgeItem) => {
    if (!window.confirm(`Të fshihet njohuria "${item.title}"?`)) return;
    setBusyKey(`kb-del-${item.id}`);
    setError(null);
    try {
      await deleteAdminSiaKnowledge(item.id);
      if (editingKbId === item.id) resetKbForm();
      setNotice(`Njohuria "${item.title}" u fshi.`);
      await loadAll();
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi fshirja.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSandboxSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const msg = sandboxInput.trim();
    if (!msg) return;
    setBusyKey('sandbox-send');
    setError(null);
    setSandboxInput('');
    const historyToSend = sandboxHistory.map((h) => ({
      role: h.role,
      content: h.content,
    }));
    setSandboxHistory((prev) => [...prev, { role: 'user', content: msg }]);

    const nextMaxTokens = parseBoundedInt(maxTokensInput, maxTokens, 128, 2048);

    try {
      const res = await runAdminSiaSandboxChat({
        message: msg,
        challengeSlug: sandboxSlug || null,
        history: historyToSend,
        overrides: {
          botName,
          roleTitle,
          behaviorPrompt,
          rulesPrompt,
          cloudflareModel: cloudflareModel.trim(),
          temperature,
          maxTokens: nextMaxTokens,
          includePlatformContext,
        },
      });
      const usedTitles =
        res.usedKnowledge.length > 0
          ? `Njohuritë: ${res.usedKnowledge.map((k) => k.title).join(', ')}`
          : 'Pa artikull njohurish specifik';
      const paramsSummary = res.appliedParams
        ? `Modeli: ${res.appliedParams.model} · Saktësia: ${res.appliedParams.temperature.toFixed(2)} · Max Tokens: ${res.appliedParams.maxTokens}`
        : `Modeli: ${res.modelUsed}`;
      setSandboxHistory((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: res.reply,
          meta: `${paramsSummary} · ${res.contextSummary} · ${usedTitles}`,
        },
      ]);
    } catch (err: any) {
      const data = err?.response?.data;
      const status = err?.response?.status;
      const jsonErr =
        typeof data === 'object' && data !== null ? data.error || data.details : null;
      setError(
        jsonErr ||
          (status >= 500
            ? `Gabim komunikimi me Sia AI (HTTP ${status}).`
            : 'Dështoi testimi në Sandbox.')
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleInspectConversation = async (id: string) => {
    setBusyKey(`inspect-${id}`);
    try {
      const detail = await getSiaConversationMessages(id);
      setInspectConv({
        title: detail.conversation.title,
        messages: detail.messages,
      });
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi leximi i bisedës.');
    } finally {
      setBusyKey(null);
    }
  };

  const filteredKnowledge = knowledge.filter((k) => {
    const q = kbSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      k.title.toLowerCase().includes(q) ||
      k.content.toLowerCase().includes(q) ||
      (k.challengeSlug || '').toLowerCase().includes(q)
    );
  });

  const inputCls =
    'w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#007B3D]/40';

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-3">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-6xl h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-[#0B253A] text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#049FD9] text-white uppercase tracking-wider">
              Sia AI
            </span>
            <div>
              <h2 className="text-base sm:text-lg font-bold">Menaxhimi i Sia AI</h2>
              <p className="text-xs text-slate-300">
                Përcakto rolin, sjelljen, udhëzuesit e platformës/sfidave dhe kufirin ditor të bisedave.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold"
          >
            ✕ Mbyll
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-3 bg-slate-50 border-b border-slate-200 flex flex-wrap gap-2 shrink-0">
          {(
            [
              { key: 'ROLE', label: '🎭 Roli & Sjellja' },
              { key: 'KNOWLEDGE', label: `📚 Njohuritë (${knowledge.length})` },
              { key: 'SANDBOX', label: '💬 Testo Sia' },
              { key: 'STATS', label: `📊 Statistika (${stats?.messagesToday ?? 0} sot)` },
            ] as const
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={clsx(
                'px-4 py-2 text-xs font-bold rounded-t-xl border border-b-0 transition-colors',
                tab === t.key
                  ? 'bg-white text-[#0B253A] border-slate-200'
                  : 'bg-transparent text-slate-500 border-transparent hover:text-slate-800'
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 bg-[#F4F7FA] space-y-4">
          {error && (
            <div className="border border-rose-200 bg-rose-50 rounded-xl px-4 py-2.5 text-xs text-rose-800">
              ⚠ {error}
            </div>
          )}
          {notice && (
            <div className="border border-emerald-200 bg-emerald-50 rounded-xl px-4 py-2.5 text-xs text-emerald-900">
              ✓ {notice}
            </div>
          )}

          {loading ? (
            <div className="py-12 text-center text-xs text-slate-500">Po ngarkohet...</div>
          ) : (
            <>
              {/* TAB 1: ROLE & BEHAVIOR */}
              {tab === 'ROLE' && (
                <form onSubmit={(e) => void handleSaveConfig(e)} className="space-y-4">
                  {/* AI Engine Status Card */}
                  <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-academy-sm">
                    <div className="space-y-0.5 text-xs">
                      <div className="font-bold text-slate-900 flex items-center gap-2">
                        <span>Gjendja e Motorit AI</span>
                        <span
                          className={clsx(
                            'px-2 py-0.5 rounded-full text-[10px] font-bold border',
                            !configMeta
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : configMeta.cloudflareConfigured
                              ? 'bg-emerald-50 text-[#007B3D] border-emerald-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          )}
                        >
                          {!configMeta
                            ? '✕ Shërbimi Sia Offline'
                            : configMeta.cloudflareConfigured
                            ? '✓ Lidhja AI Aktive'
                            : '⏳ Mungon konfigurimi i motorit AI në server'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Verifikon nëse motori i Sia AI po përgjigjet me cilësimet aktuale. Shtyp &ldquo;Testo Lidhjen&rdquo; për ta provuar.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {!configMeta && (
                        <button
                          type="button"
                          onClick={() => void loadAll()}
                          className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition-colors"
                        >
                          ↻ Rifresko
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyKey === 'test-cf'}
                        onClick={() => void handleTestCloudflare()}
                        className="px-4 py-2 rounded-xl bg-[#005073] hover:bg-[#049FD9] text-white text-xs font-bold transition-colors disabled:opacity-50"
                      >
                        {busyKey === 'test-cf' ? 'Duke testuar...' : '⚡ Testo Lidhjen'}
                      </button>
                    </div>
                  </div>

                  {cfTestResult && (
                    <div
                      className={clsx(
                        'rounded-xl border px-4 py-3 text-xs space-y-1',
                        cfTestResult.connected
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : 'bg-rose-50 border-rose-200 text-rose-800'
                      )}
                    >
                      <div className="font-bold">{cfTestResult.message}</div>
                      {cfTestResult.sampleReply && (
                        <div className="text-slate-700">
                          Përgjigjja test: <em>&ldquo;{cfTestResult.sampleReply}&rdquo;</em>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Quick Behavior Presets for non-AI admins */}
                  {configMeta?.behaviorPresets && configMeta.behaviorPresets.length > 0 && (
                    <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5 shadow-academy-sm text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                            ✨ Zgjedhje e Shpejtë e Sjelljes (Shabllone të Gatshme)
                          </h3>
                          <p className="text-[11px] text-slate-500">
                            Kliko një stil për të mbushur automatikisht Rolin dhe Sjelljen e Sia-s pa shkruar kode teknike.
                          </p>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                        {configMeta.behaviorPresets.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => applyBehaviorPreset(preset)}
                            className={clsx(
                              'text-left rounded-xl border p-3 transition-all hover:border-[#007B3D] hover:bg-emerald-50/40',
                              roleTitle === preset.roleTitle &&
                                behaviorPrompt.trim() === preset.behaviorPrompt.trim()
                                ? 'border-[#007B3D] bg-emerald-50/60'
                                : 'border-slate-200 bg-slate-50/60'
                            )}
                          >
                            <div className="font-bold text-slate-900">{preset.label}</div>
                            <p className="text-[11px] text-slate-600 mt-1 leading-snug">
                              {preset.description}
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Main simple Role, Identity & Limits */}
                  <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-academy-sm text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                        Identiteti, Roli &amp; Kufiri Ditor
                      </h3>
                      <button
                        type="button"
                        onClick={() => setShowAdvancedAi((prev) => !prev)}
                        className="text-[11px] font-bold px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 transition-colors"
                      >
                        {showAdvancedAi
                          ? '▲ Fshih Cilësimet e Avancuara AI'
                          : '⚙ Cilësime të Avancuara AI (Opsionale)'}
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Emri i Asistentes</label>
                        <input
                          type="text"
                          value={botName}
                          onChange={(e) => setBotName(e.target.value)}
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Titulli i Rolit (çfarë është Sia)
                        </label>
                        <input
                          type="text"
                          value={roleTitle}
                          onChange={(e) => setRoleTitle(e.target.value)}
                          placeholder="p.sh. Asistente Edukative e Sigurisë Kibernetike"
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Mesazhe max / student në ditë
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={500}
                          value={dailyLimitInput}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDailyLimitInput(val);
                            const n = parseInt(val, 10);
                            if (!Number.isNaN(n)) {
                              setDailyLimitPerUser(Math.min(500, Math.max(1, n)));
                            }
                          }}
                          onBlur={() => {
                            const n = parseBoundedInt(dailyLimitInput, dailyLimitPerUser, 1, 500);
                            setDailyLimitPerUser(n);
                            setDailyLimitInput(String(n));
                          }}
                          className={inputCls}
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-6 pt-1">
                      <label className="flex items-center gap-2 font-semibold text-slate-700">
                        <input
                          type="checkbox"
                          checked={isEnabled}
                          onChange={(e) => setIsEnabled(e.target.checked)}
                        />
                        <span>Sia AI është Aktive për Studentët</span>
                      </label>
                      <label className="flex items-center gap-2 font-semibold text-slate-700">
                        <input
                          type="checkbox"
                          checked={includePlatformContext}
                          onChange={(e) => setIncludePlatformContext(e.target.checked)}
                        />
                        <span>Sia sheh sfidën aktive të studentit (kurrë flag-e ose detaje serveri)</span>
                      </label>
                    </div>

                    {configMeta?.config && (
                      <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                        <div>
                          <span className="font-bold text-slate-800">Cilësimet e ruajtura në DB: </span>
                          <span>
                            {configMeta.recommendedModels.find((m) => m.id === configMeta.config.cloudflareModel)
                              ?.label || configMeta.config.cloudflareModel}
                          </span>
                          {' · '}
                          <span>Saktësia: {configMeta.config.temperature.toFixed(2)}</span>
                          {' · '}
                          <span>Max Tokens: {configMeta.config.maxTokens}</span>
                          {' · '}
                          <span>Limiti: {configMeta.config.dailyLimitPerUser}/ditë</span>
                        </div>
                        <span className="text-[10px] font-semibold text-[#005073]">
                          Përditësuar: {formatDateTimeShort(configMeta.config.updatedAt)}
                        </span>
                      </div>
                    )}

                    {showAdvancedAi && (
                      <div className="mt-3 pt-3 border-t border-slate-200 bg-slate-50/70 rounded-xl p-3.5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-[11px] font-bold text-[#005073]">
                            Parametra të Motorit AI (klikoni &ldquo;Ruaj Cilësimet&rdquo; më poshtë që të ruhen pas refresh)
                          </div>
                        </div>
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Profili / Modeli AI
                            </label>
                            <select
                              value={
                                configMeta?.recommendedModels.some((m) => m.id === cloudflareModel)
                                  ? cloudflareModel
                                  : '__CUSTOM__'
                              }
                              onChange={(e) => {
                                if (e.target.value !== '__CUSTOM__') {
                                  setCloudflareModel(e.target.value);
                                }
                              }}
                              className={inputCls}
                            >
                              {configMeta?.recommendedModels.map((m) => (
                                <option key={m.id} value={m.id}>
                                  {m.label}
                                </option>
                              ))}
                              <option value="__CUSTOM__">Model tjetër (shkruaje më poshtë)</option>
                            </select>
                            <input
                              type="text"
                              value={cloudflareModel}
                              onChange={(e) => setCloudflareModel(e.target.value)}
                              className={clsx(inputCls, 'mt-2 font-mono')}
                              placeholder="@cf/meta/llama-3.1-8b-instruct-fast"
                            />
                          </div>

                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className="block font-semibold text-slate-700 mb-1">
                                Saktësia / Kreativiteti ({temperature.toFixed(2)})
                              </label>
                              <input
                                type="range"
                                min={0}
                                max={1}
                                step={0.05}
                                value={temperature}
                                onChange={(e) => setTemperature(parseFloat(e.target.value))}
                                className="w-full"
                              />
                              <span className="text-[10px] text-slate-500 block">
                                0.2–0.4 = më e saktë (e rekomanduar) · 0.7+ = më kreative
                              </span>
                            </div>
                            <div>
                              <label className="block font-semibold text-slate-700 mb-1">
                                Gjatësia max (Tokens)
                              </label>
                              <input
                                type="number"
                                min={128}
                                max={2048}
                                value={maxTokensInput}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setMaxTokensInput(val);
                                  const n = parseInt(val, 10);
                                  if (!Number.isNaN(n)) {
                                    setMaxTokens(Math.min(2048, Math.max(128, n)));
                                  }
                                }}
                                onBlur={() => {
                                  const n = parseBoundedInt(maxTokensInput, maxTokens, 128, 2048);
                                  setMaxTokens(n);
                                  setMaxTokensInput(String(n));
                                }}
                                className={inputCls}
                              />
                              <span className="text-[10px] text-slate-500 block mt-0.5">
                                128–2048 tokens (700 ≈ 500 fjalë)
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200">
                          <button
                            type="button"
                            disabled={busyKey === 'test-cf'}
                            onClick={() => void handleTestCloudflare()}
                            className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold transition-colors disabled:opacity-50"
                          >
                            {busyKey === 'test-cf' ? 'Duke testuar...' : '⚡ Testo këtë Model'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setTab('SANDBOX')}
                            className="px-3.5 py-2 rounded-xl border border-[#005073] bg-sky-50 hover:bg-sky-100 text-[#005073] text-xs font-bold transition-colors"
                          >
                            💬 Provo te Testo Sia
                          </button>
                          <button
                            type="submit"
                            disabled={busyKey === 'save-config'}
                            className="px-4 py-2 rounded-xl bg-[#007B3D] hover:bg-[#006632] text-white text-xs font-bold transition-colors disabled:opacity-50"
                          >
                            {busyKey === 'save-config' ? 'Duke ruajtur...' : '💾 Ruaj Cilësimet'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Prompts */}
                  <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-academy-sm text-xs">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="font-bold text-slate-800">
                          Sjellja &amp; Personaliteti (System Prompt)
                        </label>
                        {configMeta?.defaults.behaviorPrompt && (
                          <button
                            type="button"
                            onClick={() => setBehaviorPrompt(configMeta.defaults.behaviorPrompt)}
                            className="text-[11px] font-semibold text-[#005073] hover:underline"
                          >
                            Rivendos default
                          </button>
                        )}
                      </div>
                      <textarea
                        rows={3}
                        value={behaviorPrompt}
                        onChange={(e) => setBehaviorPrompt(e.target.value)}
                        className={inputCls}
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="font-bold text-slate-800">
                          Rregullat Ndaluese &amp; Kufijtë Edukativë
                        </label>
                        {configMeta?.defaults.rulesPrompt && (
                          <button
                            type="button"
                            onClick={() => setRulesPrompt(configMeta.defaults.rulesPrompt)}
                            className="text-[11px] font-semibold text-[#005073] hover:underline"
                          >
                            Rivendos default
                          </button>
                        )}
                      </div>
                      <textarea
                        rows={4}
                        value={rulesPrompt}
                        onChange={(e) => setRulesPrompt(e.target.value)}
                        className={inputCls}
                      />
                    </div>

                    <div className="flex justify-end pt-1">
                      <button
                        type="submit"
                        disabled={busyKey === 'save-config'}
                        className="px-5 py-2.5 rounded-xl bg-[#007B3D] hover:bg-[#006632] text-white text-xs font-bold transition-colors disabled:opacity-50"
                      >
                        {busyKey === 'save-config' ? 'Duke ruajtur...' : '💾 Ruaj Rolin & Sjelljen'}
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {/* TAB 2: KNOWLEDGE BASE */}
              {tab === 'KNOWLEDGE' && (
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
                  {/* Add / Edit Knowledge Form */}
                  <div className="xl:col-span-5 bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-academy-sm text-xs">
                    <div className="flex items-center justify-between">
                      <h3 className="font-bold text-slate-900 text-sm">
                        {editingKbId ? '✎ Ndrysho Njohurinë' : '+ Shto Njohuri të Re'}
                      </h3>
                      {editingKbId && (
                        <button
                          type="button"
                          onClick={resetKbForm}
                          className="text-[11px] text-slate-500 hover:text-slate-900 font-semibold"
                        >
                          Anulo editimin
                        </button>
                      )}
                    </div>

                    <form onSubmit={(e) => void handleSaveKnowledgeText(e)} className="space-y-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Titulli *</label>
                        <input
                          type="text"
                          required
                          value={kbTitle}
                          onChange={(e) => setKbTitle(e.target.value)}
                          placeholder="p.sh. Rregullat e SQL Injection / Udhëzues Lab 1"
                          className={inputCls}
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">Kategoria</label>
                          <select
                            value={kbCategory}
                            onChange={(e) => setKbCategory(e.target.value)}
                            className={inputCls}
                          >
                            {Object.entries(SIA_CATEGORY_LABELS).map(([k, lbl]) => (
                              <option key={k} value={k}>
                                {lbl}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">Prioriteti</label>
                          <select
                            value={kbPriority}
                            onChange={(e) => setKbPriority(parseInt(e.target.value, 10) || 1)}
                            className={inputCls}
                          >
                            <option value={1}>1 · Normal</option>
                            <option value={2}>2 · I Lartë</option>
                            <option value={3}>3 · Kritik (Prioritet maksimal)</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Lidhje me Sfidë specifike (opsionale, shmang mbivendosjen)
                        </label>
                        <select
                          value={kbChallengeSlug}
                          onChange={(e) => setKbChallengeSlug(e.target.value)}
                          className={inputCls}
                        >
                          <option value="">E Përgjithshme (për çdo pyetje)</option>
                          {configMeta?.availableChallenges.map((c) => (
                            <option key={c.slug} value={c.slug}>
                              {c.name} [{c.slug}]
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Përmbajtja (Tekst ose shënime) *
                        </label>
                        <textarea
                          rows={6}
                          required={!kbUploadFile}
                          value={kbContent}
                          onChange={(e) => setKbContent(e.target.value)}
                          placeholder="Shkruaj njohuritë, shpjegimet, ose udhëzimet që Sia duhet t'i dijë..."
                          className={inputCls}
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={busyKey === 'save-kb' || !kbTitle.trim() || !kbContent.trim()}
                        className="w-full py-2.5 rounded-xl bg-[#007B3D] hover:bg-[#006632] text-white font-bold transition-colors disabled:opacity-50"
                      >
                        {busyKey === 'save-kb'
                          ? 'Duke ruajtur...'
                          : editingKbId
                          ? '✓ Përditëso Njohurinë'
                          : '+ Ruaj Njohurinë'}
                      </button>
                    </form>

                    {!editingKbId && (
                      <div className="pt-3 border-t border-slate-200 space-y-2">
                        <div className="font-bold text-slate-700">
                          Ose ngarko dokument (.pdf, .txt, .md, .csv, .json)
                        </div>
                        <input
                          ref={kbFileInputRef}
                          type="file"
                          accept=".pdf,.txt,.md,.csv,.json"
                          onChange={(e) => setKbUploadFile(e.target.files?.[0] || null)}
                          className="w-full text-[11px] text-slate-700 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:font-bold file:bg-sky-50 file:text-[#005073]"
                        />
                        <button
                          type="button"
                          disabled={!kbUploadFile || busyKey === 'import-kb-file'}
                          onClick={() => void handleImportKnowledgeFile()}
                          className="w-full py-2 rounded-xl bg-[#005073] hover:bg-[#049FD9] text-white font-bold transition-colors disabled:opacity-50"
                        >
                          {busyKey === 'import-kb-file'
                            ? 'Duke nxjerrë tekstin...'
                            : '📎 Importo Skedarin te Njohuritë'}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Knowledge List */}
                  <div className="xl:col-span-7 bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-academy-sm text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-bold text-slate-900 text-sm">
                        Baza e Njohurive ({filteredKnowledge.length})
                      </h3>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={busyKey === 'seed-kb-defaults'}
                          onClick={() => void handleSeedDefaultKnowledge()}
                          className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-[#007B3D] border border-emerald-200 text-[11px] font-bold transition-colors disabled:opacity-50"
                        >
                          {busyKey === 'seed-kb-defaults'
                            ? 'Duke shtuar...'
                            : '✨ Ngarko Njohuritë Bazë të Platformës'}
                        </button>
                        <input
                          type="text"
                          value={kbSearch}
                          onChange={(e) => setKbSearch(e.target.value)}
                          placeholder="Kërko njohuri..."
                          className="w-44 bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 text-xs"
                        />
                      </div>
                    </div>

                    {filteredKnowledge.length === 0 ? (
                      <div className="py-10 text-center text-slate-400">
                        Nuk ka ende njohuri të regjistruara.
                      </div>
                    ) : (
                      <div className="space-y-2.5 max-h-[58vh] overflow-y-auto pr-1">
                        {filteredKnowledge.map((item) => (
                          <div
                            key={item.id}
                            className={clsx(
                              'border rounded-xl p-3 space-y-1.5 transition-colors',
                              item.isEnabled
                                ? 'bg-white border-slate-200'
                                : 'bg-slate-50 border-slate-200 opacity-65'
                            )}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="font-bold text-slate-900 truncate">{item.title}</div>
                                <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[10px]">
                                  <span className="px-2 py-0.5 rounded-full bg-sky-50 text-[#005073] border border-sky-200 font-semibold">
                                    {SIA_CATEGORY_LABELS[item.category] || item.category}
                                  </span>
                                  {item.challengeSlug && (
                                    <span className="px-2 py-0.5 rounded-full bg-purple-50 text-purple-800 border border-purple-200 font-mono">
                                      Sfida: {item.challengeSlug}
                                    </span>
                                  )}
                                  {item.sourceFileName && (
                                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                                      📎 {item.sourceFileName}
                                    </span>
                                  )}
                                  <span className="text-slate-400">
                                    Prioritet: {item.priority} · {item.content.length.toLocaleString()} karaktere
                                  </span>
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={busyKey === `kb-toggle-${item.id}`}
                                  onClick={() => void handleToggleKnowledgeEnabled(item)}
                                  className={clsx(
                                    'px-2.5 py-1 rounded-lg text-[10px] font-bold border',
                                    item.isEnabled
                                      ? 'bg-emerald-50 text-[#007B3D] border-emerald-200'
                                      : 'bg-slate-100 text-slate-500 border-slate-200'
                                  )}
                                >
                                  {item.isEnabled ? 'Aktive' : 'Joaktive'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingKbId(item.id);
                                    setKbTitle(item.title);
                                    setKbCategory(item.category);
                                    setKbChallengeSlug(item.challengeSlug || '');
                                    setKbPriority(item.priority);
                                    setKbContent(item.content);
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold"
                                >
                                  Edito
                                </button>
                                <button
                                  type="button"
                                  disabled={busyKey === `kb-del-${item.id}`}
                                  onClick={() => void handleDeleteKnowledge(item)}
                                  className="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-600 hover:text-white text-rose-700 text-[10px] font-bold"
                                >
                                  ✕
                                </button>
                              </div>
                            </div>
                            <p className="text-[11px] text-slate-600 line-clamp-3 whitespace-pre-wrap">
                              {item.content}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: SANDBOX TEST */}
              {tab === 'SANDBOX' && (
                <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col h-[66vh] shadow-academy-sm">
                  <div className="p-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-700">Simulo Sfidën:</span>
                      <select
                        value={sandboxSlug}
                        onChange={(e) => setSandboxSlug(e.target.value)}
                        className="bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-xs"
                      >
                        <option value="">Pyetje e Përgjithshme</option>
                        {configMeta?.availableChallenges.map((c) => (
                          <option key={c.slug} value={c.slug}>
                            {c.name} [{c.slug}]
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSandboxHistory([])}
                      className="text-xs font-semibold text-slate-500 hover:text-slate-800 px-2.5 py-1 rounded-lg border border-slate-200 bg-white"
                    >
                      Pastro Testin
                    </button>
                  </div>

                  <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F4F7FA]">
                    {sandboxHistory.length === 0 ? (
                      <div className="text-center text-xs text-slate-500 py-10">
                        Shkruani një pyetje testuese si student për të parë se si përgjigjet Sia me rolin dhe njohuritë e ruajtura (pa harxhuar kuotë studenti).
                      </div>
                    ) : (
                      sandboxHistory.map((m, idx) => (
                        <div
                          key={idx}
                          className={clsx(
                            'max-w-[85%] rounded-2xl px-4 py-2.5 text-xs whitespace-pre-wrap',
                            m.role === 'user'
                              ? 'ml-auto bg-[#007B3D] text-white'
                              : 'mr-auto bg-white border border-slate-200 text-slate-800'
                          )}
                        >
                          <div>{m.content}</div>
                          {m.meta && (
                            <div className="mt-1.5 pt-1 border-t border-slate-100 text-[10px] text-[#005073] font-medium">
                              {m.meta}
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>

                  <form
                    onSubmit={(e) => void handleSandboxSend(e)}
                    className="p-3 border-t border-slate-200 bg-white flex gap-2"
                  >
                    <input
                      type="text"
                      value={sandboxInput}
                      onChange={(e) => setSandboxInput(e.target.value)}
                      placeholder="Testo një pyetje (p.sh. 'Jam fillestar, si ta nis sfidën e parë në CyberRange?')..."
                      className={inputCls}
                    />
                    <button
                      type="submit"
                      disabled={busyKey === 'sandbox-send' || !sandboxInput.trim()}
                      className="px-4 py-2 rounded-xl bg-[#007B3D] hover:bg-[#006632] text-white text-xs font-bold disabled:opacity-50 shrink-0"
                    >
                      {busyKey === 'sandbox-send' ? 'Duke testuar...' : 'Testo →'}
                    </button>
                  </form>
                </div>
              )}

              {/* TAB 4: STATS & LOGS */}
              {tab === 'STATS' && stats && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="bg-white border border-slate-200 rounded-2xl p-4">
                      <span className="text-[11px] font-semibold text-slate-500 uppercase">
                        Mesazhe Sot ({stats.dateStr})
                      </span>
                      <p className="text-2xl font-extrabold text-[#007B3D] mt-1">
                        {stats.messagesToday}
                      </p>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-2xl p-4">
                      <span className="text-[11px] font-semibold text-slate-500 uppercase">
                        Studentë Aktivë Sot
                      </span>
                      <p className="text-2xl font-extrabold text-[#005073] mt-1">
                        {stats.activeUsersToday}
                      </p>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-2xl p-4">
                      <span className="text-[11px] font-semibold text-slate-500 uppercase">
                        Biseda Gjithsej
                      </span>
                      <p className="text-2xl font-extrabold text-slate-900 mt-1">
                        {stats.totalConversations}
                      </p>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-2xl p-4">
                      <span className="text-[11px] font-semibold text-slate-500 uppercase">
                        Njohuri Aktive
                      </span>
                      <p className="text-2xl font-extrabold text-amber-600 mt-1">
                        {stats.activeKnowledge}/{stats.totalKnowledge}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                    <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-4 shadow-academy-sm">
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 mb-3">
                        Bisedat e Fundit të Studentëve
                      </h3>
                      <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto text-xs">
                        {stats.recentConversations.length === 0 ? (
                          <p className="text-slate-400 py-6 text-center">Nuk ka biseda ende.</p>
                        ) : (
                          stats.recentConversations.map((c) => (
                            <div
                              key={c.id}
                              onClick={() => void handleInspectConversation(c.id)}
                              className="py-2.5 px-2 hover:bg-slate-50 cursor-pointer flex items-start justify-between gap-2 rounded-lg"
                            >
                              <div className="min-w-0">
                                <div className="font-bold text-slate-800 truncate">{c.title}</div>
                                <div className="text-[11px] text-slate-500">
                                  {c.displayName} (@{c.username}) · {c.messagesCount} mesazhe
                                  {c.challengeName ? ` · ${c.challengeName}` : ''}
                                </div>
                              </div>
                              <span className="text-[10px] text-slate-400 shrink-0">
                                {formatDateTimeShort(c.updatedAt)}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-4 shadow-academy-sm flex flex-col">
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 mb-3">
                        Përmbajtja e Bisedës
                      </h3>
                      {!inspectConv ? (
                        <div className="py-12 text-center text-xs text-slate-400">
                          Kliko njërën nga bisedat majtas për ta lexuar.
                        </div>
                      ) : (
                        <div className="space-y-2 max-h-96 overflow-y-auto text-xs pr-1">
                          <div className="font-bold text-[#0B253A] pb-1 border-b border-slate-100">
                            {inspectConv.title}
                          </div>
                          {inspectConv.messages.map((m) => (
                            <div
                              key={m.id}
                              className={clsx(
                                'p-2.5 rounded-xl whitespace-pre-wrap',
                                m.role === 'USER'
                                  ? 'bg-emerald-50 border border-emerald-200 text-slate-800'
                                  : 'bg-slate-50 border border-slate-200 text-slate-700'
                              )}
                            >
                              <strong className="block text-[10px] uppercase text-slate-500 mb-0.5">
                                {m.role === 'USER' ? 'Studenti' : 'Sia AI'} ·{' '}
                                {formatDateTimeShort(m.createdAt)}
                              </strong>
                              {m.content}
                            </div>
                          ))}
                        </div>
                      )}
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
