'use client';

import React, { useCallback, useEffect, useState } from 'react';
import clsx from 'clsx';
import {
  createLessonWiki,
  deleteMyLessonWikiDraft,
  getLessonWiki,
  proposeLessonWikiEdit,
  type LessonWikiEntry,
} from '@/lib/lessonsApi';
import { LessonMarkdownBody } from './LessonMarkdown';

interface LessonWikiPanelProps {
  lessonId: string;
  isAdmin: boolean;
}

// Shabllon Cornell (KISS — pa migrim DB) për shënimet e reja Wiki.
const CORNELL_TEMPLATE = `## Pyetje Kyçe (Cues)
- Çfarë koncepti kryesor po shpjegoj?
- Pse ka rëndësi për sigurinë web?

## Shënime (Notes)
- Shkruaj shpjegimet teknike koncize dhe shembuj të përgjithshëm (pa flag-e, URL të fshehta apo zgjidhje të gatshme!).

## Përmbledhje (Summary)
Përmblidh në 2–3 fjali lidhjen mes teorisë dhe praktikës së sigurt.`;

// Nxjerr 3 shtyllat Cornell (Cues / Notes / Summary) kur përmbajtja ndjek formatin e strukturuar.
function parseCornellSections(content: string): { cues: string; notes: string; summary: string } | null {
  const cuesMatch = content.match(/##\s*[^\n]*(?:cues|pyetje ky[cç]e)[^\n]*\n([\s\S]*?)(?=\n##\s|$)/i);
  const notesMatch = content.match(/##\s*[^\n]*(?:notes|sh[eë]nime)[^\n]*\n([\s\S]*?)(?=\n##\s|$)/i);
  const summaryMatch = content.match(/##\s*[^\n]*(?:summary|p[eë]rmbledhje)[^\n]*\n([\s\S]*?)(?=\n##\s|$)/i);
  if (!cuesMatch || !notesMatch || !summaryMatch) return null;
  return {
    cues: cuesMatch[1].trim(),
    notes: notesMatch[1].trim(),
    summary: summaryMatch[1].trim(),
  };
}

// Paneli Wiki bashkëpunues për një mësim (mbështet Metodën Cornell 2-shtyllëshe + Përmbledhje):
// - Publiku sheh vetëm artikujt e miratuar (`APPROVED`).
// - Studentët mund të shtojnë shënime të reja ose të propozojnë editime;
//   versioni i vjetër mbetet i dukshëm derisa Admini ta miratojë propozimin.
export default function LessonWikiPanel({ lessonId, isAdmin }: LessonWikiPanelProps) {
  const [entries, setEntries] = useState<LessonWikiEntry[]>([]);
  const [mySubmissions, setMySubmissions] = useState<LessonWikiEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingParent, setEditingParent] = useState<LessonWikiEntry | null>(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [saving, setSaving] = useState(false);

  const loadWiki = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getLessonWiki(lessonId);
      setEntries(Array.isArray(res.entries) ? res.entries : []);
      setMySubmissions(Array.isArray(res.mySubmissions) ? res.mySubmissions : []);
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Nuk u ngarkuan shënimet Wiki.');
    } finally {
      setLoading(false);
    }
  }, [lessonId]);

  useEffect(() => {
    setFormOpen(false);
    setEditingParent(null);
    setNotice(null);
    void loadWiki();
  }, [loadWiki]);

  const openNewForm = () => {
    setEditingParent(null);
    setTitle('');
    setContent(CORNELL_TEMPLATE);
    setFormOpen(true);
    setNotice(null);
    setError(null);
  };

  const openEditForm = (entry: LessonWikiEntry) => {
    setEditingParent(entry);
    setTitle(entry.title);
    setContent(entry.content);
    setFormOpen(true);
    setNotice(null);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = editingParent
        ? await proposeLessonWikiEdit(lessonId, editingParent.id, { title, content })
        : await createLessonWiki(lessonId, { title, content });
      setNotice(res.message);
      setFormOpen(false);
      setEditingParent(null);
      setTitle('');
      setContent('');
      await loadWiki();
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi dërgimi i shënimit Wiki.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteDraft = async (entryId: string) => {
    if (!window.confirm('Ta fshij këtë propozim Wiki?')) return;
    try {
      await deleteMyLessonWikiDraft(lessonId, entryId);
      await loadWiki();
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi fshirja e propozimit.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-academy-sm flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-[#0B253A]">📝 Wiki i Komunitetit</h2>
          <p className="text-xs text-slate-600 mt-0.5">
            {isAdmin
              ? 'Si Admin, publikimet dhe editimet tuaja miratohen automatikisht.'
              : 'Shto shënime ose propozo përmirësime. Versioni i vjetër mbetet publik derisa Admini ta miratojë editimin.'}
          </p>
        </div>
        <button
          type="button"
          onClick={openNewForm}
          className="text-xs font-bold px-4 py-2 rounded-xl bg-[#007B3D] hover:bg-emerald-700 text-white transition-colors"
        >
          + Shto Shënim Wiki
        </button>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold rounded-xl px-4 py-2.5">
          {error}
        </div>
      )}
      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold rounded-xl px-4 py-2.5">
          {notice}
        </div>
      )}

      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="bg-slate-50 border border-sky-200 rounded-2xl p-5 space-y-3 text-xs shadow-sm"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-[#0B253A]">
              {editingParent
                ? `Propozo editim për: "${editingParent.title}"`
                : 'Shënim i ri Wiki'}
            </h3>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="text-slate-500 hover:text-slate-800 font-bold"
            >
              Anulo
            </button>
          </div>
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Titulli i shënimit..."
            className="w-full border border-slate-300 rounded-xl px-3.5 py-2 bg-white text-sm font-semibold"
          />
          <textarea
            required
            rows={7}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Përdor formatin Cornell: ## Pyetje Kyçe (Cues), ## Shënime (Notes), ## Përmbledhje (Summary) — pa zgjidhje direkte!"
            className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 bg-white font-mono text-xs"
          />
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-900 font-semibold">
            🛡️ Rregulli Anti-Spoiler: Mos shkruaj flag-e, URL të fshehta apo zgjidhje të gatshme — jep vetëm koncepte dhe pyetje orientuese sipas Metodës Cornell.
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-700"
            >
              Anulo
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-[#0B253A] hover:bg-[#133856] text-white font-bold disabled:opacity-50"
            >
              {saving
                ? 'Duke dërguar...'
                : isAdmin
                ? 'Publiko tani'
                : 'Dërgo për miratim'}
            </button>
          </div>
        </form>
      )}

      {/* Propozimet e autorit aktual (PENDING / REJECTED) */}
      {mySubmissions.length > 0 && (
        <div className="space-y-2.5">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-700 px-1">
            Propozimet e mia ({mySubmissions.length})
          </div>
          {mySubmissions.map((sub) => (
            <div
              key={sub.id}
              className={clsx(
                'rounded-2xl border p-4 space-y-2 text-xs',
                sub.status === 'REJECTED'
                  ? 'bg-rose-50/70 border-rose-200'
                  : 'bg-amber-50/70 border-amber-200'
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={clsx(
                      'px-2 py-0.5 rounded-full text-[10px] font-bold uppercase',
                      sub.status === 'REJECTED'
                        ? 'bg-rose-200 text-rose-900'
                        : 'bg-amber-200 text-amber-900'
                    )}
                  >
                    {sub.status === 'REJECTED' ? 'Refuzuar' : 'Në pritje miratimi'}
                  </span>
                  {sub.parentEntryId && (
                    <span className="text-[10px] font-bold text-slate-600">
                      (Propozim editimi)
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void handleDeleteDraft(sub.id)}
                  className="text-rose-600 font-bold hover:underline"
                >
                  Fshi propozimin
                </button>
              </div>
              <div className="text-sm font-extrabold text-[#0B253A]">{sub.title}</div>
              <div className="bg-white/80 rounded-xl p-3 border border-slate-200/70">
                <LessonMarkdownBody content={sub.content} />
              </div>
              {sub.adminNote && (
                <div className="text-[11px] text-slate-700 bg-white/70 rounded-lg px-3 py-1.5 border border-slate-200">
                  <strong>Shënim i Adminit:</strong> {sub.adminNote}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Artikujt e miratuar publikisht */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-xs text-slate-500">
          Duke ngarkuar artikujt Wiki...
        </div>
      ) : entries.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center space-y-2">
          <div className="text-2xl">📝</div>
          <p className="text-sm font-bold text-slate-700">Ende nuk ka shënime Wiki të miratuara</p>
          <p className="text-xs text-slate-500">
            Bëhu i pari që shton një këshillë ose shembull për këtë mësim!
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {entries.map((entry) => (
            <div
              key={entry.id}
              className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-academy-sm space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-base font-extrabold text-[#0B253A]">{entry.title}</h3>
                  <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[10px]">
                      ✓ Miratuar
                    </span>
                    <span>nga <strong>{entry.authorDisplayName}</strong> (@{entry.authorUsername})</span>
                    {entry.editedByAdmin && (
                      <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 font-bold text-[10px]">
                        Edituar nga Admini
                      </span>
                    )}
                    {entry.rewardAwarded && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-300 font-bold text-[10px]">
                        🏆 +{entry.rewardPoints || 200} pikë
                      </span>
                    )}
                    {entry.reviewedBy && (
                      <span className="text-slate-400">· verifikuar nga {entry.reviewedBy}</span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => openEditForm(entry)}
                  className="text-xs font-bold px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  ✎ {isAdmin ? 'Edito' : 'Propozo Editim'}
                </button>
              </div>
              {(() => {
                const cornell = parseCornellSections(entry.content);
                if (!cornell) {
                  return <LessonMarkdownBody content={entry.content} />;
                }
                return (
                  <div className="space-y-3">
                    <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-sky-50 text-[#005073] border border-sky-200">
                      📐 Metoda Cornell
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                      <div className="md:col-span-4 rounded-xl bg-amber-50/60 border border-amber-200 p-3.5 space-y-1.5">
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-900">
                          Pyetje Kyçe (Cues)
                        </div>
                        <LessonMarkdownBody content={cornell.cues} />
                      </div>
                      <div className="md:col-span-8 rounded-xl bg-slate-50/70 border border-slate-200 p-3.5 space-y-1.5">
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#0B253A]">
                          Shënime (Notes)
                        </div>
                        <LessonMarkdownBody content={cornell.notes} />
                      </div>
                    </div>
                    <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3.5 space-y-1">
                      <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-900">
                        Përmbledhje (Summary)
                      </div>
                      <LessonMarkdownBody content={cornell.summary} />
                    </div>
                  </div>
                );
              })()}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
