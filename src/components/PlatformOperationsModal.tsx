'use client';

import React, { useCallback, useEffect, useState } from 'react';
import type {
  AdminChallenge,
  AdminTestersResponse,
  BugReportItem,
  MaintenanceStatus,
  NotificationItem,
  NotificationSeverity,
  NotificationTargetType,
  PlatformBackupSnapshotInfo,
  PlatformRestoreResult,
  ReportStatus,
} from '@/types';
import {
  createAdminNotification,
  deleteAdminNotification,
  deleteAdminReport,
  downloadPlatformBackup,
  downloadPlatformBackupSnapshotFile,
  getAdminChallenges,
  getAdminMaintenance,
  getAdminNotifications,
  getAdminReports,
  getAdminTesters,
  getPlatformBackupSnapshots,
  impersonateTesterUser,
  openReportPdf,
  restorePlatformTotal,
  updateAdminMaintenance,
  updateAdminNotification,
  updateAdminReport,
} from '@/lib/backendApi';
import { DIFFICULTY_LEVELS } from '@/lib/difficulty';
import { formatDateTimeShort } from '@/lib/formatHistory';
import { TEAM_META, TEAM_ORDER, formatFileSize } from '@/lib/teamMeta';
import {
  NOTIFICATION_SEVERITY_META,
  REPORT_CATEGORY_META,
  REPORT_STATUS_META,
  formatNotificationTargetLabel,
} from '@/lib/platformMeta';
import { useAuth } from '@/context/AuthContext';
import clsx from 'clsx';

export type PlatformOpsTab = 'NOTIFICATIONS' | 'REPORTS' | 'MAINTENANCE' | 'BACKUP';

interface PlatformOperationsModalProps {
  isOpen: boolean;
  initialTab?: PlatformOpsTab;
  onClose: () => void;
  onDataChanged?: () => void;
}

const DEFAULT_MAINTENANCE_MSG =
  'Platforma është në Përditësim / Mirëmbajtje teknike. Vetëm Administratori dhe grupi CTFTester mund të hyjnë derisa rregullimet të përfundojnë.';

export default function PlatformOperationsModal({
  isOpen,
  initialTab = 'NOTIFICATIONS',
  onClose,
  onDataChanged,
}: PlatformOperationsModalProps) {
  const { startImpersonation } = useAuth();
  const [activeTab, setActiveTab] = useState<PlatformOpsTab>(initialTab);
  const [loading, setLoading] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Notifications state
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [challenges, setChallenges] = useState<AdminChallenge[]>([]);
  const [notifTitle, setNotifTitle] = useState('');
  const [notifMessage, setNotifMessage] = useState('');
  const [notifSeverity, setNotifSeverity] = useState<NotificationSeverity>('INFO');
  const [notifTargetType, setNotifTargetType] = useState<NotificationTargetType>('ALL');
  const [notifTargetLevel, setNotifTargetLevel] = useState<string>('Easy');
  const [notifTargetTeam, setNotifTargetTeam] = useState<'RED' | 'PURPLE' | 'BLUE'>('RED');
  const [notifTargetChallengeId, setNotifTargetChallengeId] = useState('');
  const [notifExpiresAt, setNotifExpiresAt] = useState('');

  // Bug/Violation reports state
  const [reports, setReports] = useState<BugReportItem[]>([]);
  const [reportCounts, setReportCounts] = useState({
    open: 0,
    reviewing: 0,
    resolved: 0,
    dismissed: 0,
    total: 0,
  });
  const [reportStatusFilter, setReportStatusFilter] = useState<'ALL' | ReportStatus>('ALL');
  const [reportCategoryFilter, setReportCategoryFilter] = useState<'ALL' | 'BUG' | 'VIOLATION'>('ALL');
  const [editingReport, setEditingReport] = useState<BugReportItem | null>(null);
  const [replyStatus, setReplyStatus] = useState<ReportStatus>('REVIEWING');
  const [replyText, setReplyText] = useState('');

  // Maintenance & CTFTester state
  const [maintenance, setMaintenance] = useState<MaintenanceStatus | null>(null);
  const [maintMsgInput, setMaintMsgInput] = useState(DEFAULT_MAINTENANCE_MSG);
  const [testersData, setTestersData] = useState<AdminTestersResponse | null>(null);

  // Total Platform Backup / Restore state
  const [snapshots, setSnapshots] = useState<PlatformBackupSnapshotInfo[]>([]);
  const [restoreSource, setRestoreSource] = useState<'file' | 'snapshot'>('file');
  const [restoreJsonText, setRestoreJsonText] = useState('');
  const [restoreFileName, setRestoreFileName] = useState('');
  const [selectedSnapshot, setSelectedSnapshot] = useState('');
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace_all'>('merge');
  const [restoreBank, setRestoreBank] = useState(true);
  const [restoreSia, setRestoreSia] = useState(true);
  const [restoreLessons, setRestoreLessons] = useState(true);
  const [restorePreview, setRestorePreview] = useState<PlatformRestoreResult | null>(null);

  const loadAllData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [notifList, chList, repRes, maintRes, testerRes, snapList] = await Promise.all([
        getAdminNotifications(),
        getAdminChallenges(),
        getAdminReports(),
        getAdminMaintenance(),
        getAdminTesters().catch(() => null),
        getPlatformBackupSnapshots(),
      ]);
      setNotifications(notifList);
      setChallenges(chList);
      if (chList.length > 0) {
        setNotifTargetChallengeId((prev) => prev || chList[0].id);
      }
      setReports(repRes.reports);
      setReportCounts(repRes.counts);
      setMaintenance(maintRes);
      setMaintMsgInput(maintRes.maintenanceMessage || DEFAULT_MAINTENANCE_MSG);
      setTestersData(testerRes);
      setSnapshots(snapList);
      if (snapList.length > 0) {
        setSelectedSnapshot((prev) => prev || snapList[0].filename);
      }
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi ngarkimi i Qendrës së Operacioneve.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setNotice(null);
      setError(null);
      void loadAllData();
    }
  }, [isOpen, initialTab, loadAllData]);

  if (!isOpen) return null;

  const filteredReports = reports.filter((r) => {
    const okStatus = reportStatusFilter === 'ALL' || r.status === reportStatusFilter;
    const okCat = reportCategoryFilter === 'ALL' || r.category === reportCategoryFilter;
    return okStatus && okCat;
  });

  const handleCreateNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyKey('create-notif');
    setError(null);
    setNotice(null);
    try {
      await createAdminNotification({
        title: notifTitle.trim(),
        message: notifMessage.trim(),
        severity: notifSeverity,
        targetType: notifTargetType,
        targetLevel: notifTargetType === 'LEVEL' ? notifTargetLevel : null,
        targetTeam: notifTargetType === 'TEAM' ? notifTargetTeam : null,
        targetChallengeId: notifTargetType === 'CHALLENGE' ? notifTargetChallengeId : null,
        expiresAt: notifExpiresAt ? new Date(notifExpiresAt).toISOString() : null,
      });
      setNotifTitle('');
      setNotifMessage('');
      setNotifExpiresAt('');
      setNotice('Njoftimi u publikua me sukses.');
      await loadAllData();
      onDataChanged?.();
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi dërgimi i njoftimit.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleNotification = async (n: NotificationItem) => {
    setBusyKey(`notif-toggle-${n.id}`);
    setError(null);
    try {
      await updateAdminNotification(n.id, { isActive: !n.isActive });
      await loadAllData();
      onDataChanged?.();
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi ndryshimi i statusit të njoftimit.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteNotification = async (id: string) => {
    setBusyKey(`notif-del-${id}`);
    setError(null);
    try {
      await deleteAdminNotification(id);
      setNotice('Njoftimi u fshi.');
      await loadAllData();
      onDataChanged?.();
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi fshirja e njoftimit.');
    } finally {
      setBusyKey(null);
    }
  };

  const openReportEditor = (r: BugReportItem) => {
    setEditingReport(r);
    setReplyStatus(r.status === 'OPEN' ? 'REVIEWING' : r.status);
    setReplyText(r.adminReply || '');
  };

  const handleSaveReportDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingReport) return;
    setBusyKey(`report-save-${editingReport.id}`);
    setError(null);
    try {
      await updateAdminReport(editingReport.id, {
        status: replyStatus,
        adminReply: replyText.trim() || null,
      });
      setEditingReport(null);
      setNotice('Raportimi u përditësua.');
      await loadAllData();
      onDataChanged?.();
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi përditësimi i raportimit.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteReport = async (id: string) => {
    setBusyKey(`report-del-${id}`);
    setError(null);
    try {
      await deleteAdminReport(id);
      setNotice('Raportimi u fshi.');
      await loadAllData();
      onDataChanged?.();
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi fshirja e raportimit.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleMaintenance = async (nextEnabled: boolean) => {
    setBusyKey('toggle-maint');
    setError(null);
    setNotice(null);
    try {
      const res = await updateAdminMaintenance(nextEnabled, maintMsgInput.trim());
      setMaintenance(res);
      setNotice(
        res.maintenanceEnabled
          ? 'Përditësim / Mirëmbajtje u AKTIVIZUA. Tani mund të hyjnë vetëm Admin dhe grupi CTFTester.'
          : 'Përditësim / Mirëmbajtje u ÇAKTIVIZUA. Platforma është hapur për të gjithë studentët.'
      );
      onDataChanged?.();
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi ndryshimi i modalitetit të mirëmbajtjes.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleEnterAsTester = async (username: string) => {
    setBusyKey(`imp-${username}`);
    setError(null);
    try {
      const res = await impersonateTesterUser(username);
      startImpersonation(res.token);
      onClose();
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi hyrja si TesterUser.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDownloadBackupTotal = async () => {
    setBusyKey('backup-export');
    setError(null);
    setNotice(null);
    try {
      const filename = await downloadPlatformBackup();
      setNotice(`BackUp Total u gjenerua dhe u shkarkua: ${filename}`);
      await loadAllData();
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi gjenerimi i BackUp-it Total.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSelectBackupFile = async (file: File | null) => {
    if (!file) return;
    setRestoreFileName(file.name);
    setRestorePreview(null);
    setError(null);
    try {
      const text = await file.text();
      setRestoreJsonText(text);
    } catch {
      setError('Dështoi leximi i skedarit JSON.');
    }
  };

  const handleRunRestore = async (dryRun: boolean) => {
    setBusyKey(dryRun ? 'restore-preview' : 'restore-apply');
    setError(null);
    setNotice(null);
    try {
      const res = await restorePlatformTotal({
        ...(restoreSource === 'file'
          ? { backupJson: restoreJsonText }
          : { backupFilename: selectedSnapshot }),
        mode: restoreMode,
        dryRun,
        restoreBank,
        restoreSia,
        restoreLessons,
      });

      if (dryRun) {
        setRestorePreview(res);
      } else {
        setRestorePreview(null);
        setNotice(
          `Restore Total u krye me sukses (${res.mode}). Safety backup: ${
            res.safetyBackupFile || '—'
          }${res.bankError ? ` (Vërejtje Banka: ${res.bankError})` : ''}${
            res.siaError ? ` (Vërejtje Sia: ${res.siaError})` : ''
          }`
        );
        await loadAllData();
        onDataChanged?.();
      }
    } catch (err: any) {
      setError(
        err?.response?.data?.details ||
          err?.response?.data?.error ||
          'Dështoi procesi i Restore Total.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const tabItems: Array<{ key: PlatformOpsTab; label: string; count?: number }> = [
    { key: 'NOTIFICATIONS', label: '📢 Njoftime', count: notifications.filter((n) => n.isActive).length },
    { key: 'REPORTS', label: '🚨 Raportime (Shkelje / Bug)', count: reportCounts.open + reportCounts.reviewing },
    {
      key: 'MAINTENANCE',
      label: maintenance?.maintenanceEnabled
        ? '🛠 Mirëmbajtje: AKTIVE · CTFTester'
        : '🛠 Mirëmbajtje & CTFTester',
    },
    { key: 'BACKUP', label: '💾 BackUp / Restore Total', count: snapshots.length },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-3">
      <div className="bg-white border border-slate-200 rounded-xl sm:rounded-2xl shadow-2xl w-full max-w-none h-[calc(100vh-1rem)] sm:h-[calc(100vh-1.5rem)] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-[#0B253A] text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#049FD9] text-white uppercase tracking-wider">
              Operations Center
            </span>
            <div>
              <h2 className="text-base sm:text-lg font-bold">
                Njoftime, Raportime, Mirëmbajtje (CTFTester) &amp; BackUp Total
              </h2>
              <p className="text-xs text-slate-300">
                Menaxhim i centralizuar i njoftimeve, raportimeve të studentëve, testimit para publikimit dhe kopjeve rezervë të plotë.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadAllData()}
              className="text-xs font-semibold text-slate-200 hover:text-white px-3 py-1.5 rounded-lg border border-white/20 hover:bg-white/10 transition-colors"
            >
              ↻ Rifresko
            </button>
            <button
              type="button"
              onClick={onClose}
              className="text-xs font-semibold text-slate-200 hover:text-white px-3 py-1.5 rounded-lg border border-white/20 hover:bg-white/10 transition-colors"
            >
              ✕ Mbyll
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-2 shrink-0">
          {tabItems.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={clsx(
                  'inline-flex items-center gap-2 text-xs font-bold px-3.5 py-2 rounded-xl transition-colors',
                  isActive
                    ? 'bg-[#0B253A] text-white shadow-sm'
                    : tab.key === 'MAINTENANCE' && maintenance?.maintenanceEnabled
                    ? 'bg-amber-100 text-amber-900 border border-amber-300'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                )}
              >
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span
                    className={clsx(
                      'text-[10px] font-mono px-2 py-0.5 rounded-full',
                      isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                    )}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Notices / Errors */}
        {notice && (
          <div className="mx-5 mt-3 p-3 border border-emerald-200 bg-emerald-50 rounded-xl text-emerald-800 text-xs flex items-center justify-between gap-2 shrink-0">
            <span>✓ {notice}</span>
            <button type="button" onClick={() => setNotice(null)} className="font-bold">
              ✕
            </button>
          </div>
        )}
        {error && (
          <div className="mx-5 mt-3 p-3 border border-rose-200 bg-rose-50 rounded-xl text-rose-800 text-xs flex items-center justify-between gap-2 shrink-0">
            <span>⚠ {error}</span>
            <button type="button" onClick={() => setError(null)} className="font-bold">
              ✕
            </button>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {loading && notifications.length === 0 && !maintenance ? (
            <div className="flex items-center justify-center py-20 text-xs text-slate-500 gap-3">
              <span className="w-6 h-6 border-2 border-[#005073] border-t-transparent rounded-full animate-spin" />
              <span>Duke ngarkuar të dhënat...</span>
            </div>
          ) : (
            <>
              {/* TAB 1: NOTIFICATIONS */}
              {activeTab === 'NOTIFICATIONS' && (
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                  <form
                    onSubmit={handleCreateNotification}
                    className="xl:col-span-4 bg-slate-50 border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3 text-xs"
                  >
                    <h3 className="text-sm font-bold text-slate-900">+ Krijo Njoftim të Ri</h3>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Titulli *</label>
                      <input
                        type="text"
                        required
                        maxLength={200}
                        value={notifTitle}
                        onChange={(e) => setNotifTitle(e.target.value)}
                        placeholder="p.sh. Sfidë e Re / Orari i Testit"
                        className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Mesazhi *</label>
                      <textarea
                        rows={3}
                        required
                        maxLength={4000}
                        value={notifMessage}
                        onChange={(e) => setNotifMessage(e.target.value)}
                        placeholder="Shkruani njoftimin e plotë..."
                        className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Lloji</label>
                        <select
                          value={notifSeverity}
                          onChange={(e) => setNotifSeverity(e.target.value as NotificationSeverity)}
                          className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2"
                        >
                          <option value="INFO">Informacion</option>
                          <option value="SUCCESS">Sukses / Pozitiv</option>
                          <option value="WARNING">Paralajmërim</option>
                          <option value="URGENT">Urgjent</option>
                        </select>
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Audienca *</label>
                        <select
                          value={notifTargetType}
                          onChange={(e) =>
                            setNotifTargetType(e.target.value as NotificationTargetType)
                          }
                          className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2"
                        >
                          <option value="ALL">Të Gjithë Përdoruesit</option>
                          <option value="LEVEL">Sipas Nivelit</option>
                          <option value="CHALLENGE">Sipas Sfidës</option>
                          <option value="TEAM">Sipas Grupit (Team)</option>
                        </select>
                      </div>
                    </div>

                    {notifTargetType === 'LEVEL' && (
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Niveli i Përdoruesit *
                        </label>
                        <select
                          value={notifTargetLevel}
                          onChange={(e) => setNotifTargetLevel(e.target.value)}
                          className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2"
                        >
                          {DIFFICULTY_LEVELS.map((lvl) => (
                            <option key={lvl} value={lvl}>
                              {lvl}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {notifTargetType === 'TEAM' && (
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Grupi / Ekipi *
                        </label>
                        <select
                          value={notifTargetTeam}
                          onChange={(e) =>
                            setNotifTargetTeam(e.target.value as 'RED' | 'PURPLE' | 'BLUE')
                          }
                          className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2"
                        >
                          {TEAM_ORDER.map((t) => (
                            <option key={t} value={t}>
                              {TEAM_META[t].label}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {notifTargetType === 'CHALLENGE' && (
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Sfida e Synuar *
                        </label>
                        <select
                          value={notifTargetChallengeId}
                          onChange={(e) => setNotifTargetChallengeId(e.target.value)}
                          className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2"
                        >
                          {challenges.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} ({c.difficulty})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Skadon më (Opsionale)
                      </label>
                      <input
                        type="datetime-local"
                        value={notifExpiresAt}
                        onChange={(e) => setNotifExpiresAt(e.target.value)}
                        className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={busyKey === 'create-notif'}
                      className="w-full bg-[#007B3D] hover:bg-[#006632] text-white font-bold py-2.5 px-4 rounded-xl transition-colors disabled:opacity-50"
                    >
                      {busyKey === 'create-notif' ? 'Duke dërguar...' : '📢 Publiko Njoftimin'}
                    </button>
                  </form>

                  <div className="xl:col-span-8 bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-academy-sm">
                    <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-900">
                        Njoftimet e Publikuara ({notifications.length})
                      </h3>
                    </div>

                    {notifications.length === 0 ? (
                      <div className="p-8 text-center text-xs text-slate-500">
                        Nuk ka asnjë njoftim të krijuar ende.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {notifications.map((n) => {
                          const sev = NOTIFICATION_SEVERITY_META[n.severity];
                          return (
                            <div key={n.id} className="p-4 text-xs space-y-2">
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="space-y-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-sm font-bold text-slate-900">
                                      {n.title}
                                    </span>
                                    <span
                                      className={clsx(
                                        'text-[10px] font-bold px-2 py-0.5 rounded-full border',
                                        sev.badge
                                      )}
                                    >
                                      {sev.label}
                                    </span>
                                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                                      {formatNotificationTargetLabel(n)}
                                    </span>
                                    {!n.isActive && (
                                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-200 text-slate-600">
                                        Joaktiv
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-slate-600 whitespace-pre-wrap">{n.message}</p>
                                  <div className="text-[11px] text-slate-400 flex flex-wrap gap-3">
                                    <span>Krijuar: {formatDateTimeShort(n.createdAt)}</span>
                                    <span>Lexuar nga {n.readsCount ?? 0} përdorues</span>
                                    {n.expiresAt && (
                                      <span>Skadon: {formatDateTimeShort(n.expiresAt)}</span>
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    disabled={busyKey === `notif-toggle-${n.id}`}
                                    onClick={() => void handleToggleNotification(n)}
                                    className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 font-semibold text-slate-700"
                                  >
                                    {n.isActive ? 'Çaktivizo' : 'Aktivizo'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busyKey === `notif-del-${n.id}`}
                                    onClick={() => void handleDeleteNotification(n.id)}
                                    className="px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white font-semibold"
                                  >
                                    Fshij
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: BUG / VIOLATION REPORTS */}
              {activeTab === 'REPORTS' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <select
                        value={reportStatusFilter}
                        onChange={(e) => setReportStatusFilter(e.target.value as any)}
                        className="bg-white border border-slate-300 rounded-xl px-3 py-1.5 font-semibold"
                      >
                        <option value="ALL">Statusi: Të Gjitha ({reportCounts.total})</option>
                        <option value="OPEN">E Re ({reportCounts.open})</option>
                        <option value="REVIEWING">Në Shqyrtim ({reportCounts.reviewing})</option>
                        <option value="RESOLVED">E Zgjidhur ({reportCounts.resolved})</option>
                        <option value="DISMISSED">E Mbyllur ({reportCounts.dismissed})</option>
                      </select>
                      <select
                        value={reportCategoryFilter}
                        onChange={(e) => setReportCategoryFilter(e.target.value as any)}
                        className="bg-white border border-slate-300 rounded-xl px-3 py-1.5 font-semibold"
                      >
                        <option value="ALL">Lloji: Të Gjitha</option>
                        <option value="BUG">Bug Teknik</option>
                        <option value="VIOLATION">Shkelje Rregulloreje</option>
                      </select>
                    </div>
                  </div>

                  {filteredReports.length === 0 ? (
                    <div className="border border-dashed border-slate-300 rounded-2xl p-10 text-center text-xs text-slate-500">
                      Nuk ka raportime për këtë filtër.
                    </div>
                  ) : (
                    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-100">
                      {filteredReports.map((r) => {
                        const catMeta = REPORT_CATEGORY_META[r.category];
                        const stMeta = REPORT_STATUS_META[r.status];
                        return (
                          <div key={r.id} className="p-4 text-xs space-y-2">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-sm font-bold text-slate-900">{r.title}</span>
                                  <span
                                    className={clsx(
                                      'text-[10px] font-bold px-2 py-0.5 rounded-full border',
                                      catMeta.badge
                                    )}
                                  >
                                    {catMeta.label}
                                  </span>
                                  <span
                                    className={clsx(
                                      'text-[10px] font-bold px-2 py-0.5 rounded-full border',
                                      stMeta.badge
                                    )}
                                  >
                                    {stMeta.label}
                                  </span>
                                  {/* System anti-cheat violation alerts are stored with an ANTICHEAT: pageContext tag */}
                                  {r.pageContext?.startsWith('ANTICHEAT:') && (
                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-300">
                                      🤖 Anti-Cheat Automatik
                                    </span>
                                  )}
                                  {r.challenge && (
                                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                                      Sfida: {r.challenge.name}
                                    </span>
                                  )}
                                </div>
                                <p className="text-slate-700 whitespace-pre-wrap">{r.description}</p>
                                <div className="text-[11px] text-slate-500 flex flex-wrap gap-3">
                                  <span>
                                    Dërguar nga:{' '}
                                    <strong>{r.user?.displayName || r.user?.username}</strong> (@
                                    {r.user?.username})
                                  </span>
                                  <span>Më: {formatDateTimeShort(r.createdAt)}</span>
                                  {r.pdfFileName && (
                                    <span className="text-[#005073] font-semibold">
                                      📎 {r.pdfFileName} ({formatFileSize(r.pdfSizeBytes)})
                                    </span>
                                  )}
                                </div>
                                {r.adminReply && (
                                  <div className="mt-1.5 rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-emerald-900">
                                    <strong>Përgjigjja e Adminit:</strong> {r.adminReply}
                                  </div>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                {r.pdfFileName && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={busyKey === `report-pdf-${r.id}`}
                                      onClick={() => {
                                        setBusyKey(`report-pdf-${r.id}`);
                                        void openReportPdf(r.id, r.pdfFileName!, false)
                                          .catch((err: any) =>
                                            setError(err?.response?.data?.error || 'Dështoi hapja e PDF.')
                                          )
                                          .finally(() => setBusyKey(null));
                                      }}
                                      className="px-2.5 py-1.5 rounded-lg border border-sky-200 bg-sky-50 text-[#005073] hover:bg-[#005073] hover:text-white font-bold transition-colors disabled:opacity-50"
                                    >
                                      {busyKey === `report-pdf-${r.id}` ? '...' : '👁 Argumenti PDF'}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busyKey === `report-pdf-${r.id}`}
                                      onClick={() => {
                                        setBusyKey(`report-pdf-${r.id}`);
                                        void openReportPdf(r.id, r.pdfFileName!, true)
                                          .catch((err: any) =>
                                            setError(err?.response?.data?.error || 'Dështoi shkarkimi i PDF.')
                                          )
                                          .finally(() => setBusyKey(null));
                                      }}
                                      className="px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 font-semibold transition-colors disabled:opacity-50"
                                    >
                                      ⬇
                                    </button>
                                  </>
                                )}
                                <button
                                  type="button"
                                  onClick={() => openReportEditor(r)}
                                  className="px-3 py-1.5 rounded-lg bg-[#005073] hover:bg-[#003E59] text-white font-bold"
                                >
                                  Përditëso / Përgjigju
                                </button>
                                <button
                                  type="button"
                                  disabled={busyKey === `report-del-${r.id}`}
                                  onClick={() => void handleDeleteReport(r.id)}
                                  className="px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white font-semibold"
                                >
                                  Fshij
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: MAINTENANCE MODE & CTFTESTER */}
              {activeTab === 'MAINTENANCE' && (
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                  <div className="xl:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-4 text-xs shadow-academy-sm">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-extrabold text-slate-900">
                          Modaliteti Përditësim / Mirëmbajtje
                        </h3>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Kur aktivizohet, vetëm Administratori dhe anëtarët e grupit AD{' '}
                          <span className="font-mono font-semibold">CTFTester</span> mund të hyjnë.
                        </p>
                      </div>
                      <span
                        className={clsx(
                          'text-[11px] font-bold px-3 py-1 rounded-full border shrink-0',
                          maintenance?.maintenanceEnabled
                            ? 'bg-amber-100 text-amber-900 border-amber-300'
                            : 'bg-emerald-100 text-[#007B3D] border-emerald-200'
                        )}
                      >
                        {maintenance?.maintenanceEnabled ? '🛠 AKTIVE' : '● ONLINE'}
                      </span>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Mesazhi që shohin studentët gjatë mirëmbajtjes
                      </label>
                      <textarea
                        rows={3}
                        value={maintMsgInput}
                        onChange={(e) => setMaintMsgInput(e.target.value)}
                        className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs"
                      />
                    </div>

                    {maintenance?.maintenanceUpdatedAt && (
                      <p className="text-[11px] text-slate-500">
                        Ndryshuar së fundmi: {formatDateTimeShort(maintenance.maintenanceUpdatedAt)}{' '}
                        nga {maintenance.maintenanceUpdatedBy || 'Admin'}
                      </p>
                    )}

                    <div className="flex flex-wrap gap-2">
                      {maintenance?.maintenanceEnabled ? (
                        <button
                          type="button"
                          disabled={busyKey === 'toggle-maint'}
                          onClick={() => void handleToggleMaintenance(false)}
                          className="flex-1 bg-[#007B3D] hover:bg-[#006632] text-white font-bold py-2.5 px-4 rounded-xl transition-colors disabled:opacity-50"
                        >
                          {busyKey === 'toggle-maint'
                            ? 'Duke ruajtur...'
                            : '✓ Çaktivizo Mirëmbajtjen & Hap Platformën'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busyKey === 'toggle-maint'}
                          onClick={() => void handleToggleMaintenance(true)}
                          className="flex-1 bg-amber-600 hover:bg-amber-700 text-white font-bold py-2.5 px-4 rounded-xl transition-colors disabled:opacity-50"
                        >
                          {busyKey === 'toggle-maint'
                            ? 'Duke aktivizuar...'
                            : '🛠 Aktivizo Përditësim / Mirëmbajtje'}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="xl:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-academy-sm">
                    <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">
                          Grupi CTFTester — Hyr si Përdorues për Testim Real
                        </h3>
                        <p className="text-[11px] text-slate-500 font-mono">
                          CN=CTFTester,OU=Cyber,OU=Klube,OU=Viti,DC=harryfultz,DC=local
                        </p>
                      </div>
                      <span
                        className={clsx(
                          'text-[10px] font-bold px-2.5 py-1 rounded-full border',
                          testersData?.adReachable
                            ? 'bg-emerald-50 text-[#007B3D] border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        )}
                      >
                        {testersData?.adReachable
                          ? 'AD e Lidhur (Live)'
                          : 'Cache DB (AD offline)'}
                      </span>
                    </div>

                    {!testersData || testersData.testers.length === 0 ? (
                      <div className="p-8 text-center text-xs text-slate-500 space-y-1">
                        <p className="font-semibold text-slate-700">
                          Nuk u gjet asnjë përdorues në grupin CTFTester ende.
                        </p>
                        <p>
                          Shtoni një ose më shumë përdorues (jo-Admin) në Active Directory te grupi{' '}
                          <span className="font-mono">CTFTester</span> dhe klikoni Rifresko.
                        </p>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                            <tr>
                              <th className="px-4 py-2.5 font-bold">Përdoruesi</th>
                              <th className="px-4 py-2.5 font-bold">Roli / Niveli</th>
                              <th className="px-4 py-2.5 font-bold">Ekipi</th>
                              <th className="px-4 py-2.5 font-bold">Pikë</th>
                              <th className="px-4 py-2.5 font-bold text-right">Veprim</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {testersData.testers.map((t) => (
                              <tr key={t.id} className="hover:bg-slate-50">
                                <td className="px-4 py-3">
                                  <div className="font-bold text-slate-900">{t.displayName}</div>
                                  <div className="font-mono text-[11px] text-slate-500">
                                    @{t.username}
                                  </div>
                                </td>
                                <td className="px-4 py-3">
                                  <span className="font-semibold text-slate-700">
                                    {t.role} · {t.level}
                                  </span>
                                </td>
                                <td className="px-4 py-3">
                                  {t.team && TEAM_META[t.team] ? (
                                    <span
                                      className={clsx(
                                        'text-[10px] font-bold px-2 py-0.5 rounded-full border',
                                        TEAM_META[t.team].badge
                                      )}
                                    >
                                      {TEAM_META[t.team].shortLabel}
                                    </span>
                                  ) : (
                                    <span className="text-slate-400">Pa ekip</span>
                                  )}
                                </td>
                                <td className="px-4 py-3 font-bold text-[#007B3D]">
                                  {t.totalPoints} pts
                                </td>
                                <td className="px-4 py-3 text-right">
                                  {t.role === 'ADMIN' ? (
                                    <span className="text-[11px] text-slate-400">Admin</span>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={busyKey === `imp-${t.username}`}
                                      onClick={() => void handleEnterAsTester(t.username)}
                                      className="px-3 py-1.5 rounded-lg bg-purple-700 hover:bg-purple-800 text-white font-bold transition-colors disabled:opacity-50"
                                    >
                                      {busyKey === `imp-${t.username}`
                                        ? 'Po hyhet...'
                                        : '👁 Hyr si TesterUser'}
                                    </button>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 4: TOTAL PLATFORM BACKUP & RESTORE */}
              {activeTab === 'BACKUP' && (
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                  <div className="xl:col-span-5 space-y-4">
                    <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-3 text-xs">
                      <h3 className="text-sm font-bold text-slate-900">
                        1. Gjenero BackUp Total (Core + Banka)
                      </h3>
                      <p className="text-slate-600 leading-relaxed">
                        Krijon një snapshot të plotë në server dhe e shkarkon si skedar{' '}
                        <span className="font-mono font-semibold">.json</span>: Përdoruesit,
                        Sfidat, Ekipet &amp; PDF-të, Pikët, Njoftimet, Raportimet, dhe gjithë
                        databaza e Bankës.
                      </p>
                      <button
                        type="button"
                        disabled={busyKey === 'backup-export'}
                        onClick={() => void handleDownloadBackupTotal()}
                        className="w-full bg-[#007B3D] hover:bg-[#006632] text-white font-bold py-2.5 px-4 rounded-xl transition-colors disabled:opacity-50"
                      >
                        {busyKey === 'backup-export'
                          ? 'Duke gjeneruar BackUp...'
                          : '⬇ Shkarko BackUp Total Tani'}
                      </button>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-academy-sm">
                      <div className="px-4 py-3 bg-slate-50 border-b border-slate-200">
                        <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                          Snapshot-et e Ruajtura në Server ({snapshots.length})
                        </h3>
                      </div>
                      {snapshots.length === 0 ? (
                        <div className="p-5 text-xs text-slate-500">
                          Nuk ka ende snapshot-e totale të ruajtura në server.
                        </div>
                      ) : (
                        <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto text-xs">
                          {snapshots.map((s) => (
                            <div
                              key={s.filename}
                              className="p-3.5 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="font-mono font-bold text-slate-800 truncate">
                                  {s.filename}
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  {formatDateTimeShort(s.createdAt)} · {formatFileSize(s.sizeBytes)}{' '}
                                  · {s.counts.users ?? 0} përd. · {s.counts.challenges ?? 0} sfida
                                  {s.bankIncluded ? ' · +Banka' : ''}
                                  {s.siaIncluded ? ' · +Sia' : ''}
                                  {s.lessonsIncluded ? ' · +Mësime' : ''}
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => void downloadPlatformBackupSnapshotFile(s.filename)}
                                  className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 font-semibold"
                                >
                                  ⬇
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRestoreSource('snapshot');
                                    setSelectedSnapshot(s.filename);
                                    setRestorePreview(null);
                                  }}
                                  className="px-2.5 py-1 rounded-lg border border-sky-200 bg-sky-50 text-[#005073] hover:bg-[#005073] hover:text-white font-semibold"
                                >
                                  Zgjidh
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="xl:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 space-y-4 text-xs shadow-academy-sm">
                    <h3 className="text-sm font-bold text-slate-900">
                      2. Restore Total i Platformës
                    </h3>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setRestoreSource('file');
                          setRestorePreview(null);
                        }}
                        className={clsx(
                          'px-3.5 py-2 rounded-xl font-bold border',
                          restoreSource === 'file'
                            ? 'bg-[#0B253A] text-white border-[#0B253A]'
                            : 'bg-white text-slate-700 border-slate-200'
                        )}
                      >
                        Ngarko Skedar .json
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRestoreSource('snapshot');
                          setRestorePreview(null);
                        }}
                        className={clsx(
                          'px-3.5 py-2 rounded-xl font-bold border',
                          restoreSource === 'snapshot'
                            ? 'bg-[#0B253A] text-white border-[#0B253A]'
                            : 'bg-white text-slate-700 border-slate-200'
                        )}
                      >
                        Përdor Snapshot nga Serveri
                      </button>
                    </div>

                    {restoreSource === 'file' ? (
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Zgjidhni skedarin BackUp (.json)
                        </label>
                        <input
                          type="file"
                          accept=".json,application/json"
                          onChange={(e) => void handleSelectBackupFile(e.target.files?.[0] || null)}
                          className="w-full text-xs text-slate-700 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:font-bold file:bg-sky-50 file:text-[#005073]"
                        />
                        {restoreFileName && (
                          <p className="text-[11px] text-slate-500 mt-1">
                            Zgjedhur: <strong>{restoreFileName}</strong>
                          </p>
                        )}
                      </div>
                    ) : (
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Snapshot në server
                        </label>
                        <select
                          value={selectedSnapshot}
                          onChange={(e) => {
                            setSelectedSnapshot(e.target.value);
                            setRestorePreview(null);
                          }}
                          className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2"
                        >
                          {snapshots.map((s) => (
                            <option key={s.filename} value={s.filename}>
                              {s.filename} ({formatDateTimeShort(s.createdAt)})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Mënyra e Restore
                        </label>
                        <select
                          value={restoreMode}
                          onChange={(e) =>
                            setRestoreMode(e.target.value as 'merge' | 'replace_all')
                          }
                          className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2"
                        >
                          <option value="merge">Bashko / Përditëso (Merge / Upsert)</option>
                          <option value="replace_all">
                            Zëvendëso të Gjithën (Replace All — fshin gjendjen aktuale)
                          </option>
                        </select>
                      </div>

                      <div className="flex flex-col gap-2 pt-3 font-semibold text-slate-700">
                        <label className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={restoreBank}
                            onChange={(e) => setRestoreBank(e.target.checked)}
                          />
                          <span>Rikthe edhe databazën e Bankës</span>
                        </label>
                        <label className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={restoreSia}
                            onChange={(e) => setRestoreSia(e.target.checked)}
                          />
                          <span>Rikthe edhe databazën e Sia AI</span>
                        </label>
                        <label className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={restoreLessons}
                            onChange={(e) => setRestoreLessons(e.target.checked)}
                          />
                          <span>Rikthe edhe databazën e Mësimeve (CT 106)</span>
                        </label>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={
                          busyKey !== null ||
                          (restoreSource === 'file' ? !restoreJsonText : !selectedSnapshot)
                        }
                        onClick={() => void handleRunRestore(true)}
                        className="px-4 py-2 rounded-xl border border-[#005073] text-[#005073] hover:bg-[#005073] hover:text-white font-bold transition-colors disabled:opacity-50"
                      >
                        {busyKey === 'restore-preview'
                          ? 'Duke analizuar...'
                          : '🔍 Parapamje (Dry Run)'}
                      </button>
                      <button
                        type="button"
                        disabled={
                          busyKey !== null ||
                          (restoreSource === 'file' ? !restoreJsonText : !selectedSnapshot)
                        }
                        onClick={() => {
                          if (
                            restoreMode === 'replace_all' &&
                            !window.confirm(
                              'Jeni i sigurt për REPLACE ALL? Gjendja aktuale do të zëvendësohet plotësisht (do të ruhet një safety backup automatik më parë).'
                            )
                          ) {
                            return;
                          }
                          void handleRunRestore(false);
                        }}
                        className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold transition-colors disabled:opacity-50"
                      >
                        {busyKey === 'restore-apply'
                          ? 'Duke ekzekutuar...'
                          : '♻ Ekzekuto Restore Total'}
                      </button>
                    </div>

                    {restorePreview && (
                      <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-4 space-y-2">
                        <div className="font-bold text-[#005073]">
                          Parapamja e BackUp-it ({restorePreview.exportedAt || '—'})
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                          {Object.entries(restorePreview.incomingCounts).map(([k, v]) => (
                            <div
                              key={k}
                              className="bg-white border border-sky-200 rounded-lg px-2.5 py-1.5 flex justify-between"
                            >
                              <span className="text-slate-600">{k}</span>
                              <strong className="text-slate-900">{v}</strong>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Report Triage Modal */}
      {editingReport && (
        <div className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveReportDecision}
            className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-5 shadow-2xl space-y-4 text-xs"
          >
            <h3 className="text-base font-bold text-slate-900">
              Përditëso Raportimin — {editingReport.title}
            </h3>
            {editingReport.pdfFileName && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2">
                <span className="text-slate-700 truncate">
                  📎 <strong>{editingReport.pdfFileName}</strong> (
                  {formatFileSize(editingReport.pdfSizeBytes)})
                </span>
                <button
                  type="button"
                  onClick={() =>
                    void openReportPdf(editingReport.id, editingReport.pdfFileName!, false).catch(
                      () => null
                    )
                  }
                  className="px-2.5 py-1 rounded-lg bg-[#005073] text-white font-bold shrink-0"
                >
                  👁 Shiko PDF
                </button>
              </div>
            )}
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Statusi</label>
              <select
                value={replyStatus}
                onChange={(e) => setReplyStatus(e.target.value as ReportStatus)}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2"
              >
                <option value="OPEN">E Re / Hapur</option>
                <option value="REVIEWING">Në Shqyrtim</option>
                <option value="RESOLVED">E Zgjidhur</option>
                <option value="DISMISSED">E Mbyllur</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Përgjigjja / Shënimi i Administratorit
              </label>
              <textarea
                rows={4}
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Shkruani përgjigjen që do të shohë studenti..."
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setEditingReport(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-semibold"
              >
                Anulo
              </button>
              <button
                type="submit"
                disabled={busyKey === `report-save-${editingReport.id}`}
                className="px-4 py-2 rounded-xl bg-[#007B3D] hover:bg-[#006632] text-white font-bold disabled:opacity-50"
              >
                {busyKey === `report-save-${editingReport.id}` ? 'Duke ruajtur...' : 'Ruaj'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
