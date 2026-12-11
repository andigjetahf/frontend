'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  AdminTeamsOverviewResponse,
  TeamChallengeProjectItem,
  TeamMemberItem,
  TeamType,
  TeamVerdictStatus,
} from '@/types';
import {
  assignUserToTeam,
  createChallengeFromTeamProject,
  deleteTeamProject,
  getAdminTeamsOverview,
  linkChallengeToTeamProject,
  openTeamProjectPdf,
  removeMemberFromTeam,
  sealTeamProjectVerdict,
} from '@/lib/backendApi';
import { DIFFICULTY_LEVELS } from '@/lib/difficulty';
import { formatDateTimeShort } from '@/lib/formatHistory';
import { TEAM_META, TEAM_ORDER, formatFileSize, getTeamVerdictBadge } from '@/lib/teamMeta';
import TeamStandingsPanel from './TeamStandingsPanel';
import clsx from 'clsx';

interface TeamManagementModalProps {
  isOpen: boolean;
  initialTab?: 'MEMBERS' | 'PROJECTS';
  onClose: () => void;
  onDataChanged?: () => void;
}

export default function TeamManagementModal({
  isOpen,
  initialTab = 'MEMBERS',
  onClose,
  onDataChanged,
}: TeamManagementModalProps) {
  const [activeTab, setActiveTab] = useState<'MEMBERS' | 'PROJECTS'>(initialTab);
  const [overview, setOverview] = useState<AdminTeamsOverviewResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Members tab filters & quick add selection per team
  const [memberSearch, setMemberSearch] = useState('');
  const [selectedAddUser, setSelectedAddUser] = useState<Record<TeamType, string>>({
    RED: '',
    PURPLE: '',
    BLUE: '',
  });

  // Projects tab filters
  const [projectTeamFilter, setProjectTeamFilter] = useState<'ALL' | TeamType>('ALL');
  const [projectStatusFilter, setProjectStatusFilter] = useState<'ALL' | TeamVerdictStatus>('ALL');

  // Create Challenge from PDF dialog
  const [createChTarget, setCreateChTarget] = useState<TeamChallengeProjectItem | null>(null);
  const [chName, setChName] = useState('');
  const [chDescription, setChDescription] = useState('');
  const [chCategory, setChCategory] = useState('Team Project');
  const [chDifficulty, setChDifficulty] = useState('Medium');
  const [chPoints, setChPoints] = useState(600);
  const [chScopeToTeam, setChScopeToTeam] = useState(true);
  const [chVerifType, setChVerifType] = useState<'MANUAL' | 'FLAG'>('MANUAL');
  const [chFlag, setChFlag] = useState('');

  // Verdict sealing dialog
  const [verdictTarget, setVerdictTarget] = useState<TeamChallengeProjectItem | null>(null);
  const [verdictChoice, setVerdictChoice] = useState<'WON' | 'LOST'>('WON');
  const [verdictTotalPoints, setVerdictTotalPoints] = useState(600);
  const [verdictCustomPerMember, setVerdictCustomPerMember] = useState<string>('');
  const [verdictAdminNotes, setVerdictAdminNotes] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getAdminTeamsOverview();
      setOverview(data);
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi ngarkimi i grupeve dhe projekteve.');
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

  const allUsersList = useMemo(() => {
    if (!overview) return [] as TeamMemberItem[];
    return [
      ...overview.teams.RED,
      ...overview.teams.PURPLE,
      ...overview.teams.BLUE,
      ...overview.teams.UNASSIGNED,
    ];
  }, [overview]);

  const filteredProjects = useMemo(() => {
    const list = overview?.projects ?? [];
    return list.filter((p) => {
      const okTeam = projectTeamFilter === 'ALL' || p.team === projectTeamFilter;
      const okStatus = projectStatusFilter === 'ALL' || p.status === projectStatusFilter;
      return okTeam && okStatus;
    });
  }, [overview?.projects, projectTeamFilter, projectStatusFilter]);

  const filteredUnassigned = useMemo(() => {
    const list = overview?.teams.UNASSIGNED ?? [];
    const q = memberSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (u) =>
        u.displayName.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q)
    );
  }, [overview?.teams.UNASSIGNED, memberSearch]);

  if (!isOpen) return null;

  const handleAssignTeam = async (userId: string, team: TeamType | null) => {
    setBusyKey(`assign-${userId}`);
    setError(null);
    try {
      const res = await assignUserToTeam(userId, team);
      setNotice(res.message);
      await loadData();
      onDataChanged?.();
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi ndryshimi i grupit.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleRemoveFromTeam = async (team: TeamType, userId: string) => {
    setBusyKey(`remove-${userId}`);
    setError(null);
    try {
      const res = await removeMemberFromTeam(team, userId);
      setNotice(res.message);
      await loadData();
      onDataChanged?.();
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi heqja e përdoruesit nga grupi.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleQuickAddSelected = async (team: TeamType) => {
    const userId = selectedAddUser[team];
    if (!userId) return;
    await handleAssignTeam(userId, team);
    setSelectedAddUser((prev) => ({ ...prev, [team]: '' }));
  };

  const handleOpenPdf = async (project: TeamChallengeProjectItem, download = false) => {
    setBusyKey(`pdf-${project.id}`);
    setError(null);
    try {
      await openTeamProjectPdf(project.id, project.pdfFileName, download);
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi hapja e skedarit PDF.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleLinkChallenge = async (projectId: string, challengeId: string) => {
    setBusyKey(`link-${projectId}`);
    setError(null);
    try {
      const res = await linkChallengeToTeamProject(projectId, challengeId || null);
      setNotice(res.message);
      await loadData();
      onDataChanged?.();
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi lidhja e sfidës.');
    } finally {
      setBusyKey(null);
    }
  };

  const openCreateChallengeModal = (project: TeamChallengeProjectItem) => {
    setCreateChTarget(project);
    setChName(project.title);
    setChDescription(
      project.description || `Projekt-sfidë e krijuar nga ${TEAM_META[project.team].label}.`
    );
    setChCategory('Team Project');
    setChDifficulty('Medium');
    setChPoints(600);
    setChScopeToTeam(true);
    setChVerifType('MANUAL');
    setChFlag('');
  };

  const handleCreateChallengeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createChTarget) return;
    setBusyKey(`create-ch-${createChTarget.id}`);
    setError(null);
    try {
      const res = await createChallengeFromTeamProject(createChTarget.id, {
        name: chName.trim(),
        description: chDescription.trim(),
        category: chCategory.trim() || 'Team Project',
        difficulty: chDifficulty,
        points: chPoints,
        isEnabled: true,
        scopeToTeam: chScopeToTeam,
        verificationType: chVerifType,
        flag: chVerifType === 'FLAG' ? chFlag.trim() : undefined,
      });
      setNotice(res.message);
      setCreateChTarget(null);
      await loadData();
      onDataChanged?.();
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi krijimi i sfidës nga PDF.');
    } finally {
      setBusyKey(null);
    }
  };

  const openVerdictModal = (project: TeamChallengeProjectItem) => {
    setVerdictTarget(project);
    setVerdictChoice(project.status === 'LOST' ? 'LOST' : 'WON');
    const defaultTotal = project.challenge?.points ?? (project.totalPointsAwarded || 600);
    setVerdictTotalPoints(defaultTotal);
    setVerdictCustomPerMember('');
    setVerdictAdminNotes(project.adminNotes || '');
  };

  const handleVerdictSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verdictTarget) return;
    setBusyKey(`verdict-${verdictTarget.id}`);
    setError(null);
    try {
      const customPerMemberNum =
        verdictCustomPerMember.trim() !== '' ? Number(verdictCustomPerMember) : undefined;
      const res = await sealTeamProjectVerdict(verdictTarget.id, {
        verdict: verdictChoice,
        totalPoints: verdictChoice === 'WON' ? verdictTotalPoints : 0,
        pointsPerMember: verdictChoice === 'WON' ? customPerMemberNum : 0,
        adminNotes: verdictAdminNotes.trim() || undefined,
      });
      setNotice(res.message);
      setVerdictTarget(null);
      await loadData();
      onDataChanged?.();
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi vulosja e rezultatit.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteProject = async (project: TeamChallengeProjectItem) => {
    setBusyKey(`del-${project.id}`);
    setError(null);
    try {
      const res = await deleteTeamProject(project.id);
      setNotice(res.message);
      await loadData();
      onDataChanged?.();
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi fshirja e projektit.');
    } finally {
      setBusyKey(null);
    }
  };

  const verdictTeamMembers = verdictTarget ? overview?.teams[verdictTarget.team] ?? [] : [];
  const computedAutoPerMember =
    verdictTeamMembers.length > 0 ? Math.floor(Math.max(0, verdictTotalPoints) / verdictTeamMembers.length) : 0;
  const effectivePerMember =
    verdictCustomPerMember.trim() !== '' && !isNaN(Number(verdictCustomPerMember))
      ? Math.max(0, Math.floor(Number(verdictCustomPerMember)))
      : computedAutoPerMember;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-3">
      <div className="bg-white border border-slate-200 rounded-xl sm:rounded-2xl shadow-2xl w-full max-w-none h-[calc(100vh-1rem)] sm:h-[calc(100vh-1.5rem)] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 bg-[#0B253A] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-gradient-to-r from-rose-600 via-purple-600 to-sky-600 text-white uppercase tracking-wider">
              Red · Purple · Blue
            </span>
            <div>
              <h2 className="text-base sm:text-lg font-bold">
                Menaxhimi i Ekipeve, Projekteve PDF &amp; Vulosja e Sfidave
              </h2>
              <p className="text-xs text-slate-300">
                Ndaj përdoruesit në Red / Purple / Blue Team, shiko PDF-të e ngarkuara, krijo sfida dhe vulos fitoren/humbjen
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-semibold text-slate-300 hover:text-white px-3 py-1.5 rounded-lg border border-white/20 hover:bg-white/10 transition-colors"
          >
            ✕ Mbyll
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-5 sm:px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('MEMBERS')}
              className={clsx(
                'text-xs font-bold px-3.5 py-2 rounded-xl border transition-colors',
                activeTab === 'MEMBERS'
                  ? 'bg-[#0B253A] text-white border-[#0B253A]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
              )}
            >
              🛡 Ndarja e Përdoruesve në Grupe ({allUsersList.length - (overview?.counts.unassigned ?? 0)}/{allUsersList.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('PROJECTS')}
              className={clsx(
                'text-xs font-bold px-3.5 py-2 rounded-xl border transition-colors inline-flex items-center gap-2',
                activeTab === 'PROJECTS'
                  ? 'bg-[#005073] text-white border-[#005073]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
              )}
            >
              <span>📄 Projektet PDF &amp; Vulosja</span>
              {(overview?.counts.pendingProjects ?? 0) > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-800 border border-amber-300">
                  {overview?.counts.pendingProjects} në pritje
                </span>
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="text-xs font-semibold text-slate-600 hover:text-[#005073] bg-white px-3 py-2 rounded-xl border border-slate-200"
          >
            {loading ? 'Duke rifreskuar...' : '↻ Rifresko'}
          </button>
        </div>

        {notice && (
          <div className="mx-5 sm:mx-6 mt-4 p-3 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs flex items-center justify-between">
            <span>✓ {notice}</span>
            <button type="button" onClick={() => setNotice(null)} className="font-bold">
              ✕
            </button>
          </div>
        )}
        {error && (
          <div className="mx-5 sm:mx-6 mt-4 p-3 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-xs flex items-center justify-between">
            <span>⚠ {error}</span>
            <button type="button" onClick={() => setError(null)} className="font-bold">
              ✕
            </button>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {loading && !overview ? (
            <div className="py-16 text-center text-sm text-slate-500">
              Duke ngarkuar ekipet dhe projektet...
            </div>
          ) : overview ? (
            <>
              {activeTab === 'MEMBERS' && (
                <div className="space-y-5">
                  <TeamStandingsPanel standings={overview.standings} />

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <input
                      type="text"
                      value={memberSearch}
                      onChange={(e) => setMemberSearch(e.target.value)}
                      placeholder="Kërko përdorues sipas emrit, username ose email..."
                      className="w-full sm:w-96 bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs text-slate-800 focus:border-[#007B3D]"
                    />
                    <span className="text-xs text-slate-500">
                      Pa grup: <strong className="text-slate-800">{overview.counts.unassigned}</strong> · Red:{' '}
                      <strong className="text-rose-700">{overview.counts.red}</strong> · Purple:{' '}
                      <strong className="text-purple-700">{overview.counts.purple}</strong> · Blue:{' '}
                      <strong className="text-[#005073]">{overview.counts.blue}</strong>
                    </span>
                  </div>

                  {/* 3 Team Columns */}
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                    {TEAM_ORDER.map((teamKey) => {
                      const meta = TEAM_META[teamKey];
                      const q = memberSearch.trim().toLowerCase();
                      const members = overview.teams[teamKey].filter(
                        (u) =>
                          !q ||
                          u.displayName.toLowerCase().includes(q) ||
                          u.username.toLowerCase().includes(q) ||
                          u.email.toLowerCase().includes(q)
                      );
                      const candidates = allUsersList.filter((u) => u.team !== teamKey);

                      return (
                        <div
                          key={teamKey}
                          className={clsx(
                            'bg-white border rounded-2xl overflow-hidden shadow-academy-sm flex flex-col',
                            meta.cardBorder
                          )}
                        >
                          <div className={clsx('px-4 py-3 flex items-center justify-between', meta.headerBg)}>
                            <div className="flex items-center gap-2">
                              <span className="font-extrabold text-sm">{meta.label}</span>
                              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white/20">
                                {overview.teams[teamKey].length} anëtarë
                              </span>
                            </div>
                          </div>

                          {/* Quick Add User */}
                          <div className={clsx('p-3 border-b border-slate-200 flex items-center gap-2', meta.softBg)}>
                            <select
                              value={selectedAddUser[teamKey]}
                              onChange={(e) =>
                                setSelectedAddUser((prev) => ({ ...prev, [teamKey]: e.target.value }))
                              }
                              className="flex-1 bg-white border border-slate-300 rounded-xl px-2.5 py-1.5 text-xs text-slate-800"
                            >
                              <option value="">+ Zgjidh përdorues për ta shtuar...</option>
                              {candidates.map((u) => (
                                <option key={u.id} value={u.id}>
                                  {u.displayName} (@{u.username})
                                  {u.team ? ` — tani: ${TEAM_META[u.team].shortLabel}` : ' — pa grup'}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={!selectedAddUser[teamKey] || Boolean(busyKey)}
                              onClick={() => void handleQuickAddSelected(teamKey)}
                              className="px-3 py-1.5 rounded-xl bg-[#0B253A] hover:bg-[#133856] text-white text-xs font-bold disabled:opacity-40 shrink-0"
                            >
                              + Shto
                            </button>
                          </div>

                          {/* Members List */}
                          <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto flex-1">
                            {members.length === 0 ? (
                              <div className="p-6 text-center text-xs text-slate-400">
                                Nuk ka përdorues në {meta.label}.
                              </div>
                            ) : (
                              members.map((m) => (
                                <div
                                  key={m.id}
                                  className="px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-slate-50 text-xs"
                                >
                                  <div className="min-w-0">
                                    <div className="font-bold text-slate-900 truncate">
                                      {m.displayName}
                                      {m.role === 'ADMIN' && (
                                        <span className="ml-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-50 text-[#005073] border border-sky-200">
                                          ADMIN
                                        </span>
                                      )}
                                    </div>
                                    <div className="font-mono text-[11px] text-slate-500 truncate">
                                      @{m.username} · {m.totalPoints ?? 0} pts ({m.teamPoints ?? 0} ekip)
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    disabled={busyKey === `remove-${m.id}`}
                                    onClick={() => void handleRemoveFromTeam(teamKey, m.id)}
                                    className="px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white text-[11px] font-bold transition-colors shrink-0 disabled:opacity-50"
                                  >
                                    Hiq
                                  </button>
                                </div>
                              ))
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Unassigned Users */}
                  <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-academy-sm">
                    <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                        Përdoruesit pa Grup ({filteredUnassigned.length})
                      </h3>
                      <span className="text-[11px] text-slate-500">
                        Kliko direkt grupin për ta caktuar përdoruesin
                      </span>
                    </div>
                    {filteredUnassigned.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">
                        Të gjithë përdoruesit e filtruar janë të ndarë në grupe.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                        {filteredUnassigned.map((u) => (
                          <div
                            key={u.id}
                            className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 hover:bg-slate-50 text-xs"
                          >
                            <div>
                              <span className="font-bold text-slate-900">{u.displayName}</span>
                              <span className="ml-2 font-mono text-slate-500">@{u.username}</span>
                              <span className="ml-2 text-slate-400">({u.email})</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              {TEAM_ORDER.map((t) => (
                                <button
                                  key={t}
                                  type="button"
                                  disabled={busyKey === `assign-${u.id}`}
                                  onClick={() => void handleAssignTeam(u.id, t)}
                                  className={clsx(
                                    'px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors',
                                    TEAM_META[t].badge,
                                    'hover:opacity-80 disabled:opacity-50'
                                  )}
                                >
                                  + {TEAM_META[t].shortLabel}
                                </button>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {activeTab === 'PROJECTS' && (
                <div className="space-y-4">
                  {/* Filters */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(['ALL', ...TEAM_ORDER] as const).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setProjectTeamFilter(t)}
                          className={clsx(
                            'text-xs font-bold px-3 py-1.5 rounded-lg border transition-colors',
                            projectTeamFilter === t
                              ? 'bg-[#0B253A] text-white border-[#0B253A]'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                          )}
                        >
                          {t === 'ALL' ? 'Të Gjitha Ekipet' : TEAM_META[t].label}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { key: 'ALL', label: `Të Gjitha (${overview.projects.length})` },
                          { key: 'PENDING', label: `Në Pritje (${overview.counts.pendingProjects})` },
                          { key: 'WON', label: `Fitore (${overview.counts.wonProjects})` },
                          { key: 'LOST', label: `Humbje (${overview.counts.lostProjects})` },
                        ] as const
                      ).map((st) => (
                        <button
                          key={st.key}
                          type="button"
                          onClick={() => setProjectStatusFilter(st.key)}
                          className={clsx(
                            'text-xs font-semibold px-3 py-1.5 rounded-lg border transition-colors',
                            projectStatusFilter === st.key
                              ? 'bg-[#005073] text-white border-[#005073]'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                          )}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Projects Table */}
                  <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-academy-sm">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left">
                        <thead className="bg-slate-50 border-b border-slate-200">
                          <tr>
                            {[
                              'Grupi',
                              'Projekt-Sfida & PDF',
                              'Ngarkuar nga',
                              'Sfida e Lidhur / Krijimi',
                              'Vendimi & Pikët',
                              'Veprime',
                            ].map((h) => (
                              <th
                                key={h}
                                className="text-[11px] font-bold text-slate-500 uppercase tracking-wider px-4 py-3"
                              >
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs">
                          {filteredProjects.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="text-center text-slate-500 py-12 text-sm">
                                Nuk ka projekt-sfida PDF të ngarkuara me këtë filtër.
                              </td>
                            </tr>
                          ) : (
                            filteredProjects.map((proj) => {
                              const tMeta = TEAM_META[proj.team];
                              const vBadge = getTeamVerdictBadge(proj.status);
                              return (
                                <tr key={proj.id} className="hover:bg-slate-50 transition-colors align-top">
                                  <td className="px-4 py-3 whitespace-nowrap">
                                    <span
                                      className={clsx(
                                        'inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full border',
                                        tMeta.badge
                                      )}
                                    >
                                      <span className={clsx('w-1.5 h-1.5 rounded-full', tMeta.dot)} />
                                      {tMeta.label}
                                    </span>
                                  </td>
                                  <td className="px-4 py-3 max-w-md">
                                    <div className="font-bold text-slate-900">{proj.title}</div>
                                    {proj.description && (
                                      <p className="text-[11px] text-slate-600 mt-0.5 whitespace-pre-wrap">
                                        {proj.description}
                                      </p>
                                    )}
                                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                      <button
                                        type="button"
                                        disabled={busyKey === `pdf-${proj.id}`}
                                        onClick={() => void handleOpenPdf(proj, false)}
                                        className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-lg border border-sky-200 bg-sky-50 text-[#005073] hover:bg-[#005073] hover:text-white transition-colors"
                                      >
                                        <span>📄 Shiko PDF</span>
                                        <span className="font-normal opacity-80">
                                          ({formatFileSize(proj.pdfSizeBytes)})
                                        </span>
                                      </button>
                                      <button
                                        type="button"
                                        disabled={busyKey === `pdf-${proj.id}`}
                                        onClick={() => void handleOpenPdf(proj, true)}
                                        className="text-[11px] font-semibold px-2 py-1 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                                        title="Shkarko PDF"
                                      >
                                        ⬇
                                      </button>
                                    </div>
                                  </td>
                                  <td className="px-4 py-3 whitespace-nowrap">
                                    <div className="font-semibold text-slate-800">
                                      {proj.uploadedBy?.displayName || proj.uploadedBy?.username || '—'}
                                    </div>
                                    <div className="font-mono text-[11px] text-slate-500">
                                      @{proj.uploadedBy?.username}
                                    </div>
                                    <div className="text-[10px] text-slate-400 mt-0.5">
                                      {formatDateTimeShort(proj.createdAt)}
                                    </div>
                                  </td>
                                  <td className="px-4 py-3 space-y-2 min-w-[230px]">
                                    <select
                                      value={proj.challengeId || ''}
                                      disabled={busyKey === `link-${proj.id}`}
                                      onChange={(e) => void handleLinkChallenge(proj.id, e.target.value)}
                                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-[11px] text-slate-800"
                                    >
                                      <option value="">— Pa sfidë të lidhur —</option>
                                      {overview.challenges.map((ch) => (
                                        <option key={ch.id} value={ch.id}>
                                          {ch.name} ({ch.points} pts{ch.targetTeam ? ` · ${ch.targetTeam}` : ''})
                                        </option>
                                      ))}
                                    </select>
                                    <button
                                      type="button"
                                      onClick={() => openCreateChallengeModal(proj)}
                                      className="text-[11px] font-bold text-[#007B3D] bg-emerald-50 hover:bg-[#007B3D] hover:text-white border border-emerald-200 px-2.5 py-1 rounded-lg transition-colors w-full"
                                    >
                                      + Krijo Sfidë në Platformë nga ky PDF
                                    </button>
                                  </td>
                                  <td className="px-4 py-3">
                                    <span
                                      className={clsx(
                                        'inline-block text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full border whitespace-nowrap',
                                        vBadge.cls
                                      )}
                                    >
                                      {vBadge.label}
                                    </span>
                                    {proj.status === 'WON' && (
                                      <div className="mt-1 text-[11px] text-[#007B3D] font-bold">
                                        +{proj.pointsPerMember} pikë / anëtar
                                        <span className="block text-[10px] font-normal text-slate-500">
                                          Total: {proj.totalPointsAwarded} pts ({proj.memberCountAtVerdict} anëtarë)
                                        </span>
                                      </div>
                                    )}
                                    {proj.adminNotes && (
                                      <p className="text-[10px] text-slate-500 mt-1 max-w-xs">
                                        {proj.adminNotes}
                                      </p>
                                    )}
                                  </td>
                                  <td className="px-4 py-3 whitespace-nowrap">
                                    <div className="flex flex-col gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => openVerdictModal(proj)}
                                        className="px-3 py-1.5 rounded-lg bg-[#0B253A] hover:bg-[#133856] text-white text-[11px] font-bold transition-colors"
                                      >
                                        ⚖ Vulos (Fituar / Humbur)
                                      </button>
                                      <button
                                        type="button"
                                        disabled={busyKey === `del-${proj.id}`}
                                        onClick={() => void handleDeleteProject(proj)}
                                        className="px-3 py-1 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white text-[11px] font-semibold transition-colors disabled:opacity-50"
                                      >
                                        Fshij
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </>
          ) : null}
        </div>
      </div>

      {/* Create Challenge from Team PDF Dialog */}
      {createChTarget && (
        <div className="fixed inset-0 z-[70] bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <form
            onSubmit={handleCreateChallengeSubmit}
            className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full p-5 sm:p-6 shadow-2xl space-y-4 text-xs max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  + Krijo Sfidë në Platformë nga PDF ({TEAM_META[createChTarget.team].label})
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Sfida krijohet në platformë dhe lidhet automatikisht me projektin &quot;{createChTarget.title}&quot;.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateChTarget(null)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 text-slate-500 hover:text-slate-900"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Emri i Sfidës *</label>
                <input
                  type="text"
                  required
                  value={chName}
                  onChange={(e) => setChName(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Kategoria</label>
                <input
                  type="text"
                  value={chCategory}
                  onChange={(e) => setChCategory(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Përshkrimi *</label>
              <textarea
                rows={3}
                required
                value={chDescription}
                onChange={(e) => setChDescription(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Vështirësia</label>
                <select
                  value={chDifficulty}
                  onChange={(e) => setChDifficulty(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2"
                >
                  {DIFFICULTY_LEVELS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Pikët Totale *</label>
                <input
                  type="number"
                  min={0}
                  max={50000}
                  required
                  value={chPoints}
                  onChange={(e) => setChPoints(parseInt(e.target.value, 10) || 0)}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 font-bold text-[#007B3D]"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Verifikimi</label>
                <select
                  value={chVerifType}
                  onChange={(e) => setChVerifType(e.target.value as 'MANUAL' | 'FLAG')}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2"
                >
                  <option value="MANUAL">Vlerësim Manual (Admin)</option>
                  <option value="FLAG">Flag CTF</option>
                </select>
              </div>
            </div>

            {chVerifType === 'FLAG' && (
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Flag-u i Saktë *</label>
                <input
                  type="text"
                  required
                  placeholder="CTF{...}"
                  value={chFlag}
                  onChange={(e) => setChFlag(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 font-mono"
                />
              </div>
            )}

            <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={chScopeToTeam}
                onChange={(e) => setChScopeToTeam(e.target.checked)}
                className="rounded border-slate-300 text-[#007B3D]"
              />
              <span>
                Kufizo sfidën vetëm për {TEAM_META[createChTarget.team].label} (nëse hiqet, shfaqet për të gjithë)
              </span>
            </label>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setCreateChTarget(null)}
                className="px-4 py-2 border border-slate-300 rounded-xl text-slate-700 font-semibold hover:bg-slate-50"
              >
                Anulo
              </button>
              <button
                type="submit"
                disabled={busyKey === `create-ch-${createChTarget.id}`}
                className="px-5 py-2 bg-[#007B3D] hover:bg-[#006632] text-white font-bold rounded-xl disabled:opacity-50"
              >
                {busyKey === `create-ch-${createChTarget.id}` ? 'Duke krijuar...' : 'Krijo & Lidh Sfidën'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Seal Verdict (WON / LOST) Dialog */}
      {verdictTarget && (
        <div className="fixed inset-0 z-[70] bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <form
            onSubmit={handleVerdictSubmit}
            className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-5 sm:p-6 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  ⚖ Vulos Rezultatin — {TEAM_META[verdictTarget.team].label}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Projekt-sfida: <strong>{verdictTarget.title}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVerdictTarget(null)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 text-slate-500 hover:text-slate-900"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setVerdictChoice('WON')}
                className={clsx(
                  'py-2.5 px-3 rounded-xl border font-bold text-xs transition-colors',
                  verdictChoice === 'WON'
                    ? 'bg-[#007B3D] text-white border-[#007B3D] shadow-sm'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-emerald-50'
                )}
              >
                ✓ E FITUAR (Ndaj Pikët)
              </button>
              <button
                type="button"
                onClick={() => setVerdictChoice('LOST')}
                className={clsx(
                  'py-2.5 px-3 rounded-xl border font-bold text-xs transition-colors',
                  verdictChoice === 'LOST'
                    ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-rose-50'
                )}
              >
                ✕ E HUMBUR (0 Pikë)
              </button>
            </div>

            {verdictChoice === 'WON' ? (
              <div className="space-y-3 bg-emerald-50/70 border border-emerald-200 rounded-xl p-3.5">
                <div className="text-emerald-950">
                  <strong>Anëtarët aktualë në {TEAM_META[verdictTarget.team].label}:</strong>{' '}
                  {verdictTeamMembers.length === 0 ? (
                    <span className="text-rose-700 font-bold">0 anëtarë (shtoni anëtarë fillimisht!)</span>
                  ) : (
                    <span>
                      {verdictTeamMembers.length} (
                      {verdictTeamMembers.map((m) => m.displayName).join(', ')})
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Pikët Totale të Sfidës *
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100000}
                      required
                      value={verdictTotalPoints}
                      onChange={(e) => setVerdictTotalPoints(parseInt(e.target.value, 10) || 0)}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 font-bold text-[#007B3D]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Pikë secilit (opsionale override)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100000}
                      placeholder={`Auto: ${computedAutoPerMember}`}
                      value={verdictCustomPerMember}
                      onChange={(e) => setVerdictCustomPerMember(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 font-bold text-[#005073]"
                    />
                  </div>
                </div>

                {verdictTeamMembers.length > 0 && (
                  <div className="bg-white border border-emerald-200 rounded-lg px-3 py-2 text-[11px] font-bold text-[#007B3D]">
                    Ndarja: +{effectivePerMember} pikë për secilin anëtar (Totali i shpërndarë:{' '}
                    {effectivePerMember * verdictTeamMembers.length} pikë)
                  </div>
                )}
              </div>
            ) : (
              <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 text-rose-900">
                Sfida do të vuloset si <strong>E HUMBUR</strong> dhe grupi merr <strong>0 pikë</strong>{' '}
                (pa penalizim).
              </div>
            )}

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Shënim i Administratorit (opsionale)
              </label>
              <textarea
                rows={2}
                placeholder="Shënim ose koment për grupin..."
                value={verdictAdminNotes}
                onChange={(e) => setVerdictAdminNotes(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setVerdictTarget(null)}
                className="px-4 py-2 border border-slate-300 rounded-xl text-slate-700 font-semibold hover:bg-slate-50"
              >
                Anulo
              </button>
              <button
                type="submit"
                disabled={
                  busyKey === `verdict-${verdictTarget.id}` ||
                  (verdictChoice === 'WON' && verdictTeamMembers.length === 0)
                }
                className={clsx(
                  'px-5 py-2 rounded-xl text-white font-bold disabled:opacity-50',
                  verdictChoice === 'WON'
                    ? 'bg-[#007B3D] hover:bg-[#006632]'
                    : 'bg-rose-600 hover:bg-rose-700'
                )}
              >
                {busyKey === `verdict-${verdictTarget.id}`
                  ? 'Duke vulosur...'
                  : verdictChoice === 'WON'
                  ? `✓ Vulos: E FITUAR (+${effectivePerMember} pts/anëtar)`
                  : '✕ Vulos: E HUMBUR (0 pts)'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
