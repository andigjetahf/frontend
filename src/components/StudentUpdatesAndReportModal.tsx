'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import type {
  BugReportItem,
  Challenge,
  NotificationItem,
  ReportCategory,
} from '@/types';
import {
  createBugReport,
  getMyNotifications,
  getMyReports,
  markAllNotificationsRead,
  markNotificationRead,
  openReportPdf,
} from '@/lib/backendApi';
import { formatDateTimeShort } from '@/lib/formatHistory';
import { formatFileSize, readFileAsBase64 } from '@/lib/teamMeta';
import {
  NOTIFICATION_SEVERITY_META,
  REPORT_CATEGORY_META,
  REPORT_STATUS_META,
  formatNotificationTargetLabel,
} from '@/lib/platformMeta';
import clsx from 'clsx';

interface StudentUpdatesAndReportModalProps {
  isOpen: boolean;
  initialTab?: 'NOTIFICATIONS' | 'REPORT';
  challenges: Challenge[];
  onClose: () => void;
  onDataChanged?: () => void;
}

export default function StudentUpdatesAndReportModal({
  isOpen,
  initialTab = 'NOTIFICATIONS',
  challenges,
  onClose,
  onDataChanged,
}: StudentUpdatesAndReportModalProps) {
  const [activeTab, setActiveTab] = useState<'NOTIFICATIONS' | 'REPORT'>(initialTab);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [reports, setReports] = useState<BugReportItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Report form
  const [category, setCategory] = useState<ReportCategory>('BUG');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [challengeId, setChallengeId] = useState('');
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [openingPdfId, setOpeningPdfId] = useState<string | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [notifRes, repList] = await Promise.all([
        getMyNotifications(),
        getMyReports(),
      ]);
      setNotifications(notifRes.notifications);
      setUnreadCount(notifRes.unreadCount);
      setReports(repList);
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi ngarkimi i njoftimeve dhe raportimeve.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setNotice(null);
      setError(null);
      void loadData();
    }
  }, [isOpen, initialTab, loadData]);

  if (!isOpen) return null;

  const handleMarkRead = async (id: string) => {
    try {
      await markNotificationRead(id);
      await loadData();
      onDataChanged?.();
    } catch {
      // non-fatal
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await markAllNotificationsRead();
      await loadData();
      onDataChanged?.();
    } catch {
      // non-fatal
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (pdfFile) {
      const isPdfName = pdfFile.name.toLowerCase().endsWith('.pdf');
      if (pdfFile.type && pdfFile.type !== 'application/pdf' && !isPdfName) {
        setError('Lejohen vetëm skedarë PDF (.pdf) si argument/provë.');
        return;
      }
      if (pdfFile.size > 10 * 1024 * 1024) {
        setError('Skedari PDF tejkalon kufirin maksimal prej 10 MB.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const fileBase64 = pdfFile ? await readFileAsBase64(pdfFile) : undefined;
      const res = await createBugReport({
        category,
        title: title.trim(),
        description: description.trim(),
        challengeId: challengeId || null,
        pageContext: typeof window !== 'undefined' ? window.location.pathname : null,
        ...(pdfFile && fileBase64 ? { fileName: pdfFile.name, fileBase64 } : {}),
      });
      setNotice(res.message);
      setTitle('');
      setDescription('');
      setChallengeId('');
      setPdfFile(null);
      if (pdfInputRef.current) pdfInputRef.current.value = '';
      await loadData();
      onDataChanged?.();
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi dërgimi i raportimit.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenPdf = async (reportId: string, fileName: string, download = false) => {
    setOpeningPdfId(reportId);
    setError(null);
    try {
      await openReportPdf(reportId, fileName, download);
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi hapja e dokumentit PDF.');
    } finally {
      setOpeningPdfId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-3">
      <div className="bg-white border border-slate-200 rounded-xl sm:rounded-2xl shadow-2xl w-full max-w-none h-[calc(100vh-1rem)] sm:h-[calc(100vh-1.5rem)] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-[#0B253A] text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div>
            <h2 className="text-base sm:text-lg font-bold">
              📢 Njoftime &amp; 🚨 Raporto Shkelje / Bug te Admini
            </h2>
            <p className="text-xs text-slate-300">
              Lexoni njoftimet e drejtuara për ju ose njoftoni direkt administratorin për bug ose shkelje të rregullores.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-semibold text-slate-200 hover:text-white px-3 py-1.5 rounded-lg border border-white/20 hover:bg-white/10"
          >
            ✕ Mbyll
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('NOTIFICATIONS')}
              className={clsx(
                'inline-flex items-center gap-2 text-xs font-bold px-3.5 py-2 rounded-xl transition-colors',
                activeTab === 'NOTIFICATIONS'
                  ? 'bg-[#0B253A] text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
              )}
            >
              <span>📢 Njoftimet e Mia</span>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[10px] bg-amber-400 text-slate-950 font-extrabold">
                  {unreadCount} të reja
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('REPORT')}
              className={clsx(
                'inline-flex items-center gap-2 text-xs font-bold px-3.5 py-2 rounded-xl transition-colors',
                activeTab === 'REPORT'
                  ? 'bg-[#0B253A] text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
              )}
            >
              <span>🚨 Raporto Shkelje / Bug</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] bg-slate-100 text-slate-700 font-mono">
                {reports.length}
              </span>
            </button>
          </div>

          {activeTab === 'NOTIFICATIONS' && unreadCount > 0 && (
            <button
              type="button"
              onClick={() => void handleMarkAllRead()}
              className="text-xs font-bold px-3 py-1.5 rounded-xl bg-sky-50 border border-sky-200 text-[#005073] hover:bg-[#005073] hover:text-white transition-colors"
            >
              ✓ Shëno të Gjitha të Lexuara
            </button>
          )}
        </div>

        {notice && (
          <div className="mx-5 mt-3 p-3 border border-emerald-200 bg-emerald-50 rounded-xl text-emerald-800 text-xs flex justify-between">
            <span>✓ {notice}</span>
            <button type="button" onClick={() => setNotice(null)} className="font-bold">
              ✕
            </button>
          </div>
        )}
        {error && (
          <div className="mx-5 mt-3 p-3 border border-rose-200 bg-rose-50 rounded-xl text-rose-800 text-xs flex justify-between">
            <span>⚠ {error}</span>
            <button type="button" onClick={() => setError(null)} className="font-bold">
              ✕
            </button>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-5">
          {loading && notifications.length === 0 && reports.length === 0 ? (
            <div className="py-16 text-center text-xs text-slate-500">Duke ngarkuar...</div>
          ) : activeTab === 'NOTIFICATIONS' ? (
            notifications.length === 0 ? (
              <div className="border border-dashed border-slate-300 rounded-2xl p-10 text-center text-xs text-slate-500">
                Nuk keni asnjë njoftim aktiv për momentin.
              </div>
            ) : (
              <div className="space-y-3">
                {notifications.map((n) => {
                  const sev = NOTIFICATION_SEVERITY_META[n.severity];
                  return (
                    <div
                      key={n.id}
                      className={clsx(
                        'rounded-2xl border p-4 text-xs space-y-2 transition-colors',
                        n.isRead ? 'bg-white border-slate-200' : `${sev.bg} ${sev.border}`
                      )}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-slate-900">{n.title}</span>
                          <span
                            className={clsx(
                              'text-[10px] font-bold px-2 py-0.5 rounded-full border',
                              sev.badge
                            )}
                          >
                            {sev.label}
                          </span>
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white text-slate-700 border border-slate-200">
                            {formatNotificationTargetLabel(n)}
                          </span>
                          {!n.isRead && (
                            <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-[#007B3D] text-white">
                              E Re
                            </span>
                          )}
                        </div>
                        {!n.isRead && (
                          <button
                            type="button"
                            onClick={() => void handleMarkRead(n.id)}
                            className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 font-semibold text-slate-700"
                          >
                            ✓ Shëno të Lexuar
                          </button>
                        )}
                      </div>
                      <p className="text-slate-700 whitespace-pre-wrap leading-relaxed">
                        {n.message}
                      </p>
                      <div className="text-[11px] text-slate-500 flex flex-wrap gap-3">
                        <span>Nga: {n.createdByName}</span>
                        <span>Më: {formatDateTimeShort(n.createdAt)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
              <form
                onSubmit={handleSubmitReport}
                className="xl:col-span-5 bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-3.5 text-xs"
              >
                <h3 className="text-sm font-bold text-slate-900">
                  Dërgo Raportim Direkt te Administratori
                </h3>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Kategoria e Raportimit *
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ReportCategory)}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 font-semibold"
                  >
                    <option value="BUG">🐞 Bug / Problem Teknik në Platformë</option>
                    <option value="VIOLATION">⚠ Shkelje e Rregullores</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Titulli *</label>
                  <input
                    type="text"
                    required
                    maxLength={200}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Përmbledhje e shkurtër..."
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Sfida e Lidhur (Opsionale)
                  </label>
                  <select
                    value={challengeId}
                    onChange={(e) => setChallengeId(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2"
                  >
                    <option value="">— Pa sfidë specifike —</option>
                    {challenges.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Përshkrimi Detal *
                  </label>
                  <textarea
                    rows={4}
                    required
                    maxLength={4000}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Shpjegoni çfarë ndodhi, hapat për ta riprodhuar ose detajet e shkeljes..."
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Ngarko Argument / Prova (PDF · opsionale, maks. 10 MB)
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={pdfInputRef}
                      type="file"
                      accept=".pdf,application/pdf"
                      onChange={(e) => setPdfFile(e.target.files?.[0] || null)}
                      className="flex-1 text-xs text-slate-700 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-sky-50 file:text-[#005073] hover:file:bg-sky-100"
                    />
                    {pdfFile && (
                      <button
                        type="button"
                        onClick={() => {
                          setPdfFile(null);
                          if (pdfInputRef.current) pdfInputRef.current.value = '';
                        }}
                        className="text-[11px] font-bold px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                      >
                        ✕ Hiq
                      </button>
                    )}
                  </div>
                  {pdfFile && (
                    <p className="text-[11px] text-slate-500 mt-1">
                      📄 Zgjedhur: <strong>{pdfFile.name}</strong> ({formatFileSize(pdfFile.size)})
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full bg-rose-600 hover:bg-rose-700 text-white font-bold py-2.5 px-4 rounded-xl transition-colors disabled:opacity-50"
                >
                  {submitting ? 'Duke dërguar...' : '🚨 Dërgo Raportimin te Admini'}
                </button>
              </form>

              <div className="xl:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-academy-sm">
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200">
                  <h3 className="text-sm font-bold text-slate-900">
                    Raportimet e Mia ({reports.length})
                  </h3>
                </div>

                {reports.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    Nuk keni dërguar asnjë raportim ende.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {reports.map((r) => {
                      const catMeta = REPORT_CATEGORY_META[r.category];
                      const stMeta = REPORT_STATUS_META[r.status];
                      return (
                        <div key={r.id} className="p-4 text-xs space-y-2">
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
                            {r.challenge && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                                {r.challenge.name}
                              </span>
                            )}
                          </div>
                          <p className="text-slate-600 whitespace-pre-wrap">{r.description}</p>
                          {r.pdfFileName && (
                            <div className="flex flex-wrap items-center gap-2 pt-0.5">
                              <span className="text-[11px] text-slate-500">
                                📎 <strong>{r.pdfFileName}</strong> ({formatFileSize(r.pdfSizeBytes)})
                              </span>
                              <button
                                type="button"
                                disabled={openingPdfId === r.id}
                                onClick={() => void handleOpenPdf(r.id, r.pdfFileName!, false)}
                                className="px-2.5 py-1 rounded-lg border border-sky-200 bg-sky-50 text-[#005073] hover:bg-[#005073] hover:text-white font-bold transition-colors disabled:opacity-50"
                              >
                                {openingPdfId === r.id ? 'Po hapet...' : '👁 Shiko PDF'}
                              </button>
                              <button
                                type="button"
                                disabled={openingPdfId === r.id}
                                onClick={() => void handleOpenPdf(r.id, r.pdfFileName!, true)}
                                className="px-2 py-1 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 font-semibold transition-colors disabled:opacity-50"
                              >
                                ⬇
                              </button>
                            </div>
                          )}
                          <div className="text-[11px] text-slate-400">
                            Dërguar më: {formatDateTimeShort(r.createdAt)}
                          </div>
                          {r.adminReply && (
                            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-emerald-900">
                              <strong>Përgjigjja e Administratorit:</strong> {r.adminReply}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
