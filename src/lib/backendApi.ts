import axios from 'axios';
import type {
  User,
  Challenge,
  Instance,
  AdminOverview,
  ScoreboardEntry,
  AdminUser,
  AdminChallenge,
  ChallengeBackupSnapshot,
  ChallengeRestoreMode,
  ChallengeRestoreResponse,
  UserInstanceHistoryResponse,
  AdminInstanceHistoryResponse,
  UserRole,
  ProxmoxNode,
  PlacementRecommendation,
  VerificationResultResponse,
  VerificationRequestItem,
  VerificationRequestSummary,
  SubmissionItem,
  PointAdjustmentItem,
  ChallengeBlockItem,
  TeamType,
  TeamStandingsItem,
  TeamChallengeProjectItem,
  UserTeamStateResponse,
  AdminTeamsOverviewResponse,
  MaintenanceStatus,
  AdminTestersResponse,
  NotificationItem,
  NotificationSeverity,
  NotificationTargetType,
  BugReportItem,
  ReportCategory,
  ReportStatus,
  AdminBugReportsResponse,
  PlatformBackupSnapshotInfo,
  PlatformRestoreResult,
} from '@/types';
import { enforceSameOriginOverHttps, resolveApiBaseUrl } from './apiBaseUrl';

export const backendApi = axios.create({
  baseURL: resolveApiBaseUrl(process.env.NEXT_PUBLIC_BACKEND_URL),
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 20000,
});

// Attach JWT from localStorage and prevent Mixed Content over HTTPS
backendApi.interceptors.request.use(
  (config) => {
    enforceSameOriginOverHttps(config);
    if (typeof window !== 'undefined') {
      const token = localStorage.getItem('ctf_token');
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }
    return config;
  },
  (error) => Promise.reject(error)
);

backendApi.interceptors.response.use(
  (response) => response,
  (error) => {
    if (
      typeof window !== 'undefined' &&
      axios.isAxiosError(error) &&
      error.response?.status === 503 &&
      (error.response.data as any)?.code === 'MAINTENANCE_MODE'
    ) {
      const payload = error.response.data as {
        maintenanceEnabled?: boolean;
        maintenanceMessage?: string;
      };
      window.dispatchEvent(
        new CustomEvent('ctf:maintenance', {
          detail: {
            maintenanceEnabled: true,
            maintenanceMessage: payload.maintenanceMessage ?? null,
          },
        })
      );
    }
    return Promise.reject(error);
  }
);

// Sync user profile to backend after login
export async function syncUser(user: User): Promise<User> {
  const response = await backendApi.post<any>('/api/users/me/sync', user);
  return response.data?.user ?? response.data;
}

export async function logoutSession(): Promise<void> {
  await backendApi.post('/api/users/me/logout');
}

export async function getMe(): Promise<User> {
  const response = await backendApi.get<any>('/api/users/me');
  return response.data?.user ?? response.data;
}

export async function getMySubmissions(): Promise<{
  totalPoints: number;
  submissionPoints: number;
  adjustmentPoints: number;
  solvedCount: number;
  submissions: SubmissionItem[];
  requests: VerificationRequestItem[];
  adjustments: PointAdjustmentItem[];
}> {
  try {
    const response = await backendApi.get<any>('/api/users/me/submissions');
    return {
      totalPoints: response.data?.totalPoints ?? 0,
      submissionPoints: response.data?.submissionPoints ?? response.data?.totalPoints ?? 0,
      adjustmentPoints: response.data?.adjustmentPoints ?? 0,
      solvedCount: response.data?.solvedCount ?? 0,
      submissions: Array.isArray(response.data?.submissions) ? response.data.submissions : [],
      requests: Array.isArray(response.data?.requests) ? response.data.requests : [],
      adjustments: Array.isArray(response.data?.adjustments) ? response.data.adjustments : [],
    };
  } catch {
    return {
      totalPoints: 0,
      submissionPoints: 0,
      adjustmentPoints: 0,
      solvedCount: 0,
      submissions: [],
      requests: [],
      adjustments: [],
    };
  }
}

export async function getUserScoreboard(): Promise<ScoreboardEntry[]> {
  try {
    const response = await backendApi.get<any>('/api/users/scoreboard');
    const rawList = Array.isArray(response.data) ? response.data : [];
    return rawList.map((entry: any, index: number) => ({
      rank: entry.rank ?? index + 1,
      userId: entry.userId ?? entry.user?.id ?? String(index),
      username: entry.username ?? entry.user?.username ?? 'anonymous',
      displayName: entry.displayName ?? entry.user?.displayName ?? entry.username ?? 'Anonymous',
      team: entry.team ?? null,
      totalPoints: entry.totalPoints ?? entry.points ?? 0,
      historicalPoints: entry.historicalPoints ?? entry.totalPoints ?? 0,
      activePoints: entry.activePoints ?? 0,
      convertedPoints: entry.convertedPoints ?? 0,
      submissionPoints: entry.submissionPoints ?? entry.totalPoints ?? 0,
      teamPoints: entry.teamPoints ?? 0,
      teamWinsCount: entry.teamWinsCount ?? 0,
      adjustmentPoints: entry.adjustmentPoints ?? 0,
      solvedCount: entry.solvedCount ?? entry.challengesSolved ?? 0,
      bank: entry.bank ?? null,
    }));
  } catch {
    return [];
  }
}

export async function submitChallengeFlag(
  challengeId: string,
  flag: string
): Promise<VerificationResultResponse> {
  const response = await backendApi.post<VerificationResultResponse>(
    `/api/challenges/${encodeURIComponent(challengeId)}/submit-flag`,
    { flag }
  );
  return response.data;
}

export async function checkChallengeAuto(
  challengeId: string
): Promise<VerificationResultResponse> {
  const response = await backendApi.post<VerificationResultResponse>(
    `/api/challenges/${encodeURIComponent(challengeId)}/check`,
    {},
    { timeout: 30000 }
  );
  return response.data;
}

export async function submitChallengeManualReview(
  challengeId: string,
  payload: { submissionUrl?: string; notes: string }
): Promise<{ ok: boolean; message: string; request?: VerificationRequestSummary }> {
  const response = await backendApi.post<any>(
    `/api/challenges/${encodeURIComponent(challengeId)}/manual-review`,
    payload
  );
  return response.data;
}

export async function getChallenges(): Promise<Challenge[]> {
  const response = await backendApi.get<any>('/api/challenges');
  if (Array.isArray(response.data)) return response.data;
  if (Array.isArray(response.data?.challenges)) return response.data.challenges;
  return [];
}

export async function getPlacementRecommendation(): Promise<PlacementRecommendation | null> {
  try {
    const response = await backendApi.get<PlacementRecommendation>('/api/instances/placement');
    return response.data;
  } catch {
    return null;
  }
}

export async function getMyInstanceStatus(): Promise<{
  instance: Instance | null;
  lastError: string | null;
}> {
  try {
    const response = await backendApi.get<any>('/api/instances/me');
    if (!response.data) return { instance: null, lastError: null };
    const data = response.data;
    if (data.instance) {
      return {
        instance: {
          ...data.instance,
          stats: data.stats ?? null,
          serverNow: data.instance.serverNow ?? data.serverNow ?? null,
        },
        lastError: null,
      };
    }
    return {
      instance: null,
      lastError: data.lastError ?? null,
    };
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 404) {
      return { instance: null, lastError: null };
    }
    throw error;
  }
}

export async function getMyInstance(): Promise<Instance | null> {
  const res = await getMyInstanceStatus();
  return res.instance;
}

export async function startInstance(challengeId: string): Promise<Instance> {
  // Proxmox cloning + start + DHCP IP discovery + readiness can take 15-60s+
  const response = await backendApi.post<any>(
    '/api/instances/start',
    { challengeId },
    { timeout: 120000 }
  );
  const inst = response.data?.instance ?? response.data;
  if (inst && !inst.serverNow && response.data?.serverNow) {
    inst.serverNow = response.data.serverNow;
  }
  return inst;
}

export async function stopInstance(): Promise<void> {
  await backendApi.post('/api/instances/stop', {}, { timeout: 60000 });
}

export async function extendInstance(): Promise<Instance> {
  const response = await backendApi.post<any>('/api/instances/extend');
  const inst = response.data?.instance ?? response.data;
  if (inst && !inst.serverNow && response.data?.serverNow) {
    inst.serverNow = response.data.serverNow;
  }
  return inst;
}

export async function getMyInstanceHistory(): Promise<UserInstanceHistoryResponse> {
  try {
    const response = await backendApi.get<UserInstanceHistoryResponse>('/api/instances/history');
    return response.data;
  } catch {
    return {
      totalAttempts: 0,
      attemptsByChallenge: {},
      history: [],
      serverNow: new Date().toISOString(),
    };
  }
}

export async function getAdminOverview(): Promise<AdminOverview> {
  const response = await backendApi.get<any>('/api/admin/overview');
  const data = response.data?.overview ?? response.data ?? {};
  return {
    totalUsers: data.totalUsers ?? 0,
    activeInstances: data.activeInstances ?? 0,
    challengesCount: data.challengesCount ?? 0,
    recentSubmissions: Array.isArray(data.recentSubmissions)
      ? data.recentSubmissions.length
      : Number(data.recentSubmissions ?? 0),
    pendingReviews: Number(data.pendingReviews ?? 0),
    totalAttemptsCount: Number(data.totalAttemptsCount ?? 0),
    blockedChallengesCount: Number(data.blockedChallengesCount ?? 0),
    topLeaderScore: Number(data.topLeaderScore ?? 0),
    topLeaderName: data.topLeaderName ?? null,
    redMembersCount: Number(data.redMembersCount ?? 0),
    purpleMembersCount: Number(data.purpleMembersCount ?? 0),
    blueMembersCount: Number(data.blueMembersCount ?? 0),
    pendingTeamProjectsCount: Number(data.pendingTeamProjectsCount ?? 0),
    teamWinsCount: Number(data.teamWinsCount ?? 0),
    testersCount: Number(data.testersCount ?? 0),
    openBugReportsCount: Number(data.openBugReportsCount ?? 0),
    activeNotificationsCount: Number(data.activeNotificationsCount ?? 0),
    maintenanceEnabled: Boolean(data.maintenanceEnabled),
  };
}

export async function getAllInstances(): Promise<Instance[]> {
  const response = await backendApi.get<any>('/api/admin/instances');
  if (Array.isArray(response.data)) return response.data;
  if (Array.isArray(response.data?.instances)) return response.data.instances;
  return [];
}

export async function getAdminInstanceHistory(): Promise<AdminInstanceHistoryResponse> {
  try {
    const response = await backendApi.get<AdminInstanceHistoryResponse>('/api/admin/instances/history');
    return response.data;
  } catch {
    return {
      totalAttempts: 0,
      activeCount: 0,
      stoppedCount: 0,
      expiredCount: 0,
      failedCount: 0,
      history: [],
      serverNow: new Date().toISOString(),
    };
  }
}

export async function killInstance(id: string, purge = false): Promise<void> {
  await backendApi.delete(`/api/admin/instances/${id}${purge ? '?purge=true' : ''}`, {
    timeout: 60000,
  });
}

export async function getScoreboard(): Promise<ScoreboardEntry[]> {
  const response = await backendApi.get<any>('/api/admin/scoreboard');
  const rawList = Array.isArray(response.data)
    ? response.data
    : Array.isArray(response.data?.scoreboard)
    ? response.data.scoreboard
    : [];
  return rawList.map((entry: any, index: number) => ({
    rank: entry.rank ?? index + 1,
    userId: entry.userId ?? entry.user?.id ?? String(index),
    username: entry.username ?? entry.user?.username ?? 'anonymous',
    displayName: entry.displayName ?? entry.user?.displayName ?? entry.username ?? 'Anonymous',
    team: entry.team ?? null,
    totalPoints: entry.totalPoints ?? entry.points ?? 0,
    historicalPoints: entry.historicalPoints ?? entry.totalPoints ?? 0,
    activePoints: entry.activePoints ?? 0,
    convertedPoints: entry.convertedPoints ?? 0,
    submissionPoints: entry.submissionPoints ?? entry.totalPoints ?? 0,
    teamPoints: entry.teamPoints ?? 0,
    teamWinsCount: entry.teamWinsCount ?? 0,
    adjustmentPoints: entry.adjustmentPoints ?? 0,
    solvedCount: entry.solvedCount ?? entry.challengesSolved ?? 0,
    bank: entry.bank ?? null,
  }));
}

export async function getAdminUsers(): Promise<AdminUser[]> {
  const response = await backendApi.get<any>('/api/admin/users');
  if (Array.isArray(response.data)) return response.data;
  if (Array.isArray(response.data?.users)) return response.data.users;
  return [];
}

export async function updateAdminUser(
  id: string,
  data: {
    username?: string;
    email?: string;
    displayName?: string;
    role?: UserRole;
    level?: string;
    team?: TeamType | null;
    preferredNode?: string;
  }
): Promise<AdminUser> {
  const response = await backendApi.put<any>(`/api/admin/users/${id}`, data);
  return response.data?.user ?? response.data;
}

export async function rebalanceAdminUsers(): Promise<{ updatedCount: number }> {
  const response = await backendApi.post<any>('/api/admin/users/rebalance');
  return { updatedCount: response.data?.updatedCount ?? 0 };
}

export async function deleteAdminUser(id: string): Promise<void> {
  await backendApi.delete(`/api/admin/users/${id}`, { timeout: 60000 });
}

export async function getAdminChallenges(): Promise<AdminChallenge[]> {
  const response = await backendApi.get<any>('/api/admin/challenges');
  if (Array.isArray(response.data)) return response.data;
  if (Array.isArray(response.data?.challenges)) return response.data.challenges;
  return [];
}

export async function createAdminChallenge(data: Partial<AdminChallenge>): Promise<AdminChallenge> {
  const response = await backendApi.post<any>('/api/admin/challenges', data);
  return response.data?.challenge ?? response.data;
}

export async function updateAdminChallenge(
  id: string,
  data: Partial<AdminChallenge>
): Promise<AdminChallenge> {
  const response = await backendApi.put<any>(`/api/admin/challenges/${id}`, data);
  return response.data?.challenge ?? response.data;
}

export async function deleteAdminChallenge(id: string): Promise<void> {
  await backendApi.delete(`/api/admin/challenges/${id}`, { timeout: 60000 });
}

export async function downloadChallengesBackupCsv(snapshotFilename?: string): Promise<string> {
  const endpoint = snapshotFilename
    ? `/api/admin/challenges/backups/${encodeURIComponent(snapshotFilename)}`
    : '/api/admin/challenges/backup';

  const response = await backendApi.get(endpoint, {
    responseType: 'blob',
    timeout: 30000,
  });

  const disposition = String(response.headers?.['content-disposition'] || '');
  const nameMatch = disposition.match(/filename="?([^";]+)"?/i);
  const fallbackName = `cyberrange-challenges-backup-${new Date().toISOString().slice(0, 10)}.csv`;
  const filename = nameMatch?.[1] || snapshotFilename || fallbackName;

  const blob = new Blob([response.data], { type: 'text/csv;charset=utf-8;' });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);

  return filename;
}

export async function getChallengeBackupSnapshots(): Promise<ChallengeBackupSnapshot[]> {
  try {
    const response = await backendApi.get<ChallengeBackupSnapshot[]>('/api/admin/challenges/backups');
    return Array.isArray(response.data) ? response.data : [];
  } catch {
    return [];
  }
}

export async function restoreChallengesFromCsv(payload: {
  csv?: string;
  backupFilename?: string;
  mode: ChallengeRestoreMode;
  dryRun?: boolean;
}): Promise<ChallengeRestoreResponse> {
  const response = await backendApi.post<ChallengeRestoreResponse>(
    '/api/admin/challenges/restore',
    payload,
    { timeout: 120000 }
  );
  return response.data;
}

export async function getProxmoxNodes(): Promise<ProxmoxNode[]> {
  try {
    const response = await backendApi.get<any>('/api/admin/proxmox/nodes');
    if (Array.isArray(response.data)) return response.data;
    return [];
  } catch {
    return [
      { id: 'pms1', name: 'pms1 (online)', status: 'online' },
      { id: 'pms2', name: 'pms2 (online)', status: 'online' },
      { id: 'pms3', name: 'pms3 (online)', status: 'online' },
    ];
  }
}

export async function getProxmoxTemplates(): Promise<any[]> {
  try {
    const response = await backendApi.get<any>('/api/admin/proxmox/templates');
    if (Array.isArray(response.data) && response.data.length > 0) return response.data;
    return [
      {
        vmid: 101,
        name: 'juice-shop-host-A',
        type: 'PROXMOX_CT',
        node: 'pms1',
        status: 'running',
        isTemplate: false,
        maxcpu: 1,
        maxmemMB: 1024,
        maxdiskGB: 8,
      },
    ];
  } catch {
    return [
      {
        vmid: 101,
        name: 'juice-shop-host-A',
        type: 'PROXMOX_CT',
        node: 'pms1',
        status: 'running',
        isTemplate: false,
        maxcpu: 1,
        maxmemMB: 1024,
        maxdiskGB: 8,
      },
    ];
  }
}

export async function getProxmoxStorages(): Promise<{ storage: string; type?: string; shared?: boolean }[]> {
  try {
    const response = await backendApi.get<any>('/api/admin/proxmox/storages');
    if (Array.isArray(response.data)) return response.data;
    return [];
  } catch {
    return [{ storage: 'TrueNas' }, { storage: 'local-lvm' }, { storage: 'local' }];
  }
}

export async function getAdminVerificationRequests(status = 'ALL'): Promise<{
  pendingCount: number;
  approvedCount: number;
  rejectedCount: number;
  requests: VerificationRequestItem[];
}> {
  try {
    const response = await backendApi.get<any>(
      `/api/admin/verification-requests?status=${encodeURIComponent(status)}`
    );
    return {
      pendingCount: Number(response.data?.pendingCount ?? 0),
      approvedCount: Number(response.data?.approvedCount ?? 0),
      rejectedCount: Number(response.data?.rejectedCount ?? 0),
      requests: Array.isArray(response.data?.requests) ? response.data.requests : [],
    };
  } catch {
    return { pendingCount: 0, approvedCount: 0, rejectedCount: 0, requests: [] };
  }
}

export async function approveVerificationRequest(
  id: string,
  payload: { points?: number; reviewerNotes?: string } = {}
): Promise<{ success: boolean; message: string; pointsEarned?: number }> {
  const response = await backendApi.post<any>(
    `/api/admin/verification-requests/${encodeURIComponent(id)}/approve`,
    payload
  );
  return response.data;
}

export async function rejectVerificationRequest(
  id: string,
  payload: { reviewerNotes?: string } = {}
): Promise<{ success: boolean; message: string }> {
  const response = await backendApi.post<any>(
    `/api/admin/verification-requests/${encodeURIComponent(id)}/reject`,
    payload
  );
  return response.data;
}

export async function getAdminSubmissions(): Promise<SubmissionItem[]> {
  try {
    const response = await backendApi.get<SubmissionItem[]>('/api/admin/submissions');
    return Array.isArray(response.data) ? response.data : [];
  } catch {
    return [];
  }
}

export async function awardAdminSubmission(payload: {
  userId: string;
  challengeId: string;
  points?: number;
  notes?: string;
}): Promise<{ success: boolean; message: string; pointsEarned?: number }> {
  const response = await backendApi.post<any>('/api/admin/submissions/award', payload);
  return response.data;
}

export async function deleteAdminSubmission(id: string): Promise<void> {
  await backendApi.delete(`/api/admin/submissions/${encodeURIComponent(id)}`);
}

export async function updateAdminSubmissionPoints(
  id: string,
  payload: { points: number; notes?: string }
): Promise<{ success: boolean; message: string; submission?: SubmissionItem }> {
  const response = await backendApi.patch<any>(
    `/api/admin/submissions/${encodeURIComponent(id)}/points`,
    payload
  );
  return response.data;
}

export async function getAdminPointAdjustments(userId?: string): Promise<PointAdjustmentItem[]> {
  try {
    const query = userId ? `?userId=${encodeURIComponent(userId)}` : '';
    const response = await backendApi.get<PointAdjustmentItem[]>(`/api/admin/point-adjustments${query}`);
    return Array.isArray(response.data) ? response.data : [];
  } catch {
    return [];
  }
}

export async function adjustUserTotalPoints(
  userId: string,
  payload: { mode: 'DEDUCT' | 'ADD' | 'SET_TOTAL'; points: number; reason?: string }
): Promise<{
  success: boolean;
  message: string;
  totals?: { submissionPoints: number; adjustmentPoints: number; totalPoints: number };
}> {
  const response = await backendApi.post<any>(
    `/api/admin/users/${encodeURIComponent(userId)}/adjust-points`,
    payload
  );
  return response.data;
}

export async function deleteAdminPointAdjustment(id: string): Promise<void> {
  await backendApi.delete(`/api/admin/point-adjustments/${encodeURIComponent(id)}`);
}

export async function getAdminChallengeBlocks(status = 'ALL'): Promise<{
  blockedCount: number;
  unblockedPenaltyCount: number;
  items: ChallengeBlockItem[];
}> {
  try {
    const response = await backendApi.get<any>(
      `/api/admin/challenge-blocks?status=${encodeURIComponent(status)}`
    );
    return {
      blockedCount: Number(response.data?.blockedCount ?? 0),
      unblockedPenaltyCount: Number(response.data?.unblockedPenaltyCount ?? 0),
      items: Array.isArray(response.data?.items) ? response.data.items : [],
    };
  } catch {
    return { blockedCount: 0, unblockedPenaltyCount: 0, items: [] };
  }
}

export async function unblockChallengeForUser(
  id: string,
  payload: { penaltyPoints: number; reason?: string }
): Promise<{ success: boolean; message: string; item?: ChallengeBlockItem }> {
  const response = await backendApi.post<any>(
    `/api/admin/challenge-blocks/${encodeURIComponent(id)}/unblock`,
    payload
  );
  return response.data;
}

// =============================================================================
// Teams (Red / Purple / Blue), Team PDF Projects & Verdict Scoring
// =============================================================================

export async function getMyTeamState(): Promise<UserTeamStateResponse> {
  const response = await backendApi.get<UserTeamStateResponse>('/api/teams/me');
  return response.data;
}

export async function getTeamScoreboard(): Promise<TeamStandingsItem[]> {
  try {
    const response = await backendApi.get<TeamStandingsItem[]>('/api/teams/scoreboard');
    return Array.isArray(response.data) ? response.data : [];
  } catch {
    return [];
  }
}

export async function uploadTeamProjectPdf(payload: {
  title: string;
  description?: string;
  challengeId?: string | null;
  team?: TeamType;
  fileName: string;
  fileBase64: string;
}): Promise<{ success: boolean; message: string; project: TeamChallengeProjectItem }> {
  const response = await backendApi.post<any>('/api/teams/projects', payload, {
    timeout: 60000,
  });
  return response.data;
}

async function openAuthorizedPdfUrl(
  apiPath: string,
  fileName: string,
  download = false
): Promise<void> {
  const response = await backendApi.get(apiPath, {
    responseType: 'blob',
    timeout: 60000,
  });
  const blob = new Blob([response.data], { type: 'application/pdf' });
  const url = window.URL.createObjectURL(blob);
  if (download) {
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', fileName || 'dokument.pdf');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => window.URL.revokeObjectURL(url), 10000);
  } else {
    window.open(url, '_blank', 'noopener,noreferrer');
    setTimeout(() => window.URL.revokeObjectURL(url), 60000);
  }
}

export async function openTeamProjectPdf(
  projectId: string,
  fileName: string,
  download = false
): Promise<void> {
  return openAuthorizedPdfUrl(
    `/api/teams/projects/${encodeURIComponent(projectId)}/pdf${download ? '?download=true' : ''}`,
    fileName || 'projekt-sfida.pdf',
    download
  );
}

export async function deleteTeamProject(projectId: string): Promise<{ success: boolean; message: string }> {
  const response = await backendApi.delete<any>(
    `/api/teams/projects/${encodeURIComponent(projectId)}`
  );
  return response.data;
}

export async function getAdminTeamsOverview(): Promise<AdminTeamsOverviewResponse> {
  const response = await backendApi.get<AdminTeamsOverviewResponse>('/api/teams/admin/overview');
  return response.data;
}

export async function assignUserToTeam(
  userId: string,
  team: TeamType | null
): Promise<{ success: boolean; message: string }> {
  const response = await backendApi.put<any>(
    `/api/teams/admin/members/${encodeURIComponent(userId)}`,
    { team }
  );
  return response.data;
}

export async function addMembersToTeam(
  team: TeamType,
  userIds: string[]
): Promise<{ success: boolean; message: string }> {
  const response = await backendApi.post<any>(
    `/api/teams/admin/teams/${encodeURIComponent(team)}/members`,
    { userIds }
  );
  return response.data;
}

export async function removeMemberFromTeam(
  team: TeamType,
  userId: string
): Promise<{ success: boolean; message: string }> {
  const response = await backendApi.delete<any>(
    `/api/teams/admin/teams/${encodeURIComponent(team)}/members/${encodeURIComponent(userId)}`
  );
  return response.data;
}

export async function createChallengeFromTeamProject(
  projectId: string,
  payload: {
    name: string;
    description: string;
    category?: string;
    difficulty?: string;
    points?: number;
    isEnabled?: boolean;
    scopeToTeam?: boolean;
    verificationType?: string;
    flag?: string;
    manualInstructions?: string;
  }
): Promise<{
  success: boolean;
  message: string;
  challenge: AdminChallenge;
  project: TeamChallengeProjectItem;
}> {
  const response = await backendApi.post<any>(
    `/api/teams/admin/projects/${encodeURIComponent(projectId)}/create-challenge`,
    payload
  );
  return response.data;
}

export async function linkChallengeToTeamProject(
  projectId: string,
  challengeId: string | null
): Promise<{ success: boolean; message: string; project: TeamChallengeProjectItem }> {
  const response = await backendApi.patch<any>(
    `/api/teams/admin/projects/${encodeURIComponent(projectId)}/link-challenge`,
    { challengeId }
  );
  return response.data;
}

export async function sealTeamProjectVerdict(
  projectId: string,
  payload: {
    verdict: 'WON' | 'LOST';
    totalPoints?: number;
    pointsPerMember?: number;
    adminNotes?: string;
  }
): Promise<{ success: boolean; message: string; project: TeamChallengeProjectItem }> {
  const response = await backendApi.post<any>(
    `/api/teams/admin/projects/${encodeURIComponent(projectId)}/verdict`,
    payload
  );
  return response.data;
}

// ============================================================================
// Maintenance Mode & CTFTester Impersonation
// ============================================================================

export async function getPublicSystemStatus(): Promise<MaintenanceStatus> {
  const response = await backendApi.get<MaintenanceStatus>('/api/system/status');
  return response.data;
}

export async function getAdminMaintenance(): Promise<MaintenanceStatus> {
  const response = await backendApi.get<MaintenanceStatus>('/api/system/admin/maintenance');
  return response.data;
}

export async function updateAdminMaintenance(
  enabled: boolean,
  message?: string
): Promise<MaintenanceStatus> {
  const response = await backendApi.put<MaintenanceStatus>('/api/system/admin/maintenance', {
    enabled,
    message,
  });
  return response.data;
}

export async function getAdminTesters(): Promise<AdminTestersResponse> {
  const response = await backendApi.get<AdminTestersResponse>('/api/system/admin/testers');
  return response.data;
}

export async function impersonateTesterUser(userIdOrUsername: string): Promise<{
  token: string;
  user: User;
}> {
  const response = await backendApi.post<{ token: string; user: User }>(
    `/api/system/admin/testers/${encodeURIComponent(userIdOrUsername)}/impersonate`
  );
  return response.data;
}

// ============================================================================
// Notifications / Announcements
// ============================================================================

export async function getMyNotifications(): Promise<{
  notifications: NotificationItem[];
  unreadCount: number;
}> {
  const response = await backendApi.get<{
    notifications: NotificationItem[];
    unreadCount: number;
  }>('/api/notifications/me');
  return {
    notifications: Array.isArray(response.data?.notifications) ? response.data.notifications : [],
    unreadCount: Number(response.data?.unreadCount ?? 0),
  };
}

export async function markNotificationRead(id: string): Promise<void> {
  await backendApi.post(`/api/notifications/${encodeURIComponent(id)}/read`);
}

export async function markAllNotificationsRead(): Promise<void> {
  await backendApi.post('/api/notifications/read-all');
}

export async function getAdminNotifications(): Promise<NotificationItem[]> {
  const response = await backendApi.get<NotificationItem[]>('/api/notifications/admin');
  return Array.isArray(response.data) ? response.data : [];
}

export async function createAdminNotification(payload: {
  title: string;
  message: string;
  severity?: NotificationSeverity;
  targetType: NotificationTargetType;
  targetLevel?: string | null;
  targetChallengeId?: string | null;
  targetTeam?: TeamType | null;
  expiresAt?: string | null;
}): Promise<NotificationItem> {
  const response = await backendApi.post<NotificationItem>('/api/notifications/admin', payload);
  return response.data;
}

export async function updateAdminNotification(
  id: string,
  payload: { isActive?: boolean; title?: string; message?: string }
): Promise<NotificationItem> {
  const response = await backendApi.patch<NotificationItem>(
    `/api/notifications/admin/${encodeURIComponent(id)}`,
    payload
  );
  return response.data;
}

export async function deleteAdminNotification(id: string): Promise<void> {
  await backendApi.delete(`/api/notifications/admin/${encodeURIComponent(id)}`);
}

// ============================================================================
// Violation / Bug Reports
// ============================================================================

export async function getMyReports(): Promise<BugReportItem[]> {
  const response = await backendApi.get<BugReportItem[]>('/api/reports/me');
  return Array.isArray(response.data) ? response.data : [];
}

export async function createBugReport(payload: {
  category: ReportCategory;
  title: string;
  description: string;
  challengeId?: string | null;
  pageContext?: string | null;
  fileName?: string;
  fileBase64?: string;
}): Promise<{ success: boolean; message: string; report: BugReportItem }> {
  const response = await backendApi.post<any>('/api/reports', payload, {
    timeout: 60000,
  });
  return response.data;
}

export async function openReportPdf(
  reportId: string,
  fileName: string,
  download = false
): Promise<void> {
  return openAuthorizedPdfUrl(
    `/api/reports/${encodeURIComponent(reportId)}/pdf${download ? '?download=true' : ''}`,
    fileName || 'argument-prove.pdf',
    download
  );
}

export async function getAdminReports(filters?: {
  status?: string;
  category?: string;
}): Promise<AdminBugReportsResponse> {
  const response = await backendApi.get<AdminBugReportsResponse>('/api/reports/admin', {
    params: filters,
  });
  return response.data;
}

export async function updateAdminReport(
  id: string,
  payload: { status?: ReportStatus; adminReply?: string | null }
): Promise<{ success: boolean; report: BugReportItem }> {
  const response = await backendApi.patch<any>(
    `/api/reports/admin/${encodeURIComponent(id)}`,
    payload
  );
  return response.data;
}

export async function deleteAdminReport(id: string): Promise<void> {
  await backendApi.delete(`/api/reports/admin/${encodeURIComponent(id)}`);
}

// ============================================================================
// Total Platform Backup / Restore (Core-Backend + Bank)
// ============================================================================

function triggerBrowserJsonDownload(blobData: BlobPart, filename: string) {
  const blob = new Blob([blobData], { type: 'application/json;charset=utf-8' });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);
}

export async function downloadPlatformBackup(): Promise<string> {
  const response = await backendApi.get('/api/admin/backup', {
    responseType: 'blob',
    timeout: 60000,
  });
  const disposition = String(response.headers?.['content-disposition'] || '');
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const filename =
    match?.[1] || `platform-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.json`;
  triggerBrowserJsonDownload(response.data, filename);
  return filename;
}

export async function getPlatformBackupSnapshots(): Promise<PlatformBackupSnapshotInfo[]> {
  try {
    const response = await backendApi.get<PlatformBackupSnapshotInfo[]>('/api/admin/backups');
    return Array.isArray(response.data) ? response.data : [];
  } catch {
    return [];
  }
}

export async function downloadPlatformBackupSnapshotFile(filename: string): Promise<void> {
  const response = await backendApi.get(
    `/api/admin/backups/${encodeURIComponent(filename)}`,
    { responseType: 'blob', timeout: 60000 }
  );
  triggerBrowserJsonDownload(response.data, filename);
}

export async function restorePlatformTotal(payload: {
  backupJson?: string;
  backupData?: unknown;
  backupFilename?: string;
  mode: 'merge' | 'replace_all';
  dryRun?: boolean;
  restoreBank?: boolean;
  restoreSia?: boolean;
}): Promise<PlatformRestoreResult> {
  const response = await backendApi.post<PlatformRestoreResult>('/api/admin/restore', payload, {
    timeout: 120000,
  });
  return response.data;
}
