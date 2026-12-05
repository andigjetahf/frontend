export type UserRole = 'ADMIN' | 'USER';
export type AuthStatus =
  | 'SUCCESS'
  | 'MUST_CHANGE_PASSWORD'
  | 'INVALID_CREDENTIALS'
  | 'ACCOUNT_LOCKED'
  | 'ACCOUNT_EXPIRED'
  | 'UNAUTHORIZED_GROUP'
  | 'SERVICE_ERROR';
export type InstanceStatus =
  | 'PROVISIONING'
  | 'RUNNING'
  | 'STOPPING'
  | 'STOPPED'
  | 'EXPIRED'
  | 'FAILED';

export interface User {
  id: string;
  username: string;
  email: string;
  displayName: string;
  role: UserRole;
  level?: string;
  preferredNode?: string;
  assignedNode?: string | null;
  totalPoints?: number;
  submissionPoints?: number;
  adjustmentPoints?: number;
  solvedCount?: number;
  rank?: number | null;
  totalRanked?: number;
  pendingReviewCount?: number;
}

export interface AdminUser {
  id: string;
  username: string;
  email: string;
  displayName: string;
  role: UserRole;
  level?: string;
  preferredNode?: string;
  assignedNode?: string | null;
  createdAt: string;
  updatedAt: string;
  instancesCount?: number;
  solvedCount?: number;
  submissionPoints?: number;
  adjustmentPoints?: number;
  totalPoints?: number;
}

export interface JwtPayload {
  id: string;
  username: string;
  email: string;
  displayName: string;
  role: UserRole;
  ldapDn: string;
  iss: string;
  exp: number;
  iat: number;
}

export type ChallengeRuntime = 'PROXMOX_CT' | 'PROXMOX_VM' | 'DOCKER';
export type ConnectionType = 'HTTP' | 'SSH' | 'TCP';
export type VerificationType = 'FLAG' | 'AUTO_CHECK' | 'MANUAL';
export type AutoCheckType = 'HTTP_API' | 'WEBHOOK' | 'EXEC_COMMAND';
export type ReviewStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface AutoCheckConfig {
  path?: string;
  method?: 'GET' | 'POST';
  expectedStatus?: number;
  jsonPath?: string;
  expectedValue?: string;
  bodyContains?: string;
  juiceShopMode?: boolean;
  juiceShopMinSolved?: number;
  juiceShopChallengeKey?: string;
  command?: string;
  expectedOutput?: string;
}

export interface VerificationRequestSummary {
  id: string;
  status: ReviewStatus;
  submissionUrl?: string | null;
  notes: string;
  reviewerNotes?: string | null;
  reviewedAt?: string | null;
  createdAt: string;
}

export interface GameTheoryScoreBreakdown {
  model: 'GAME_THEORY_DYNAMIC';
  originalBasePoints?: number;
  adminPenaltyPoints?: number;
  basePoints: number;
  minPoints: number;
  attemptsCount: number;
  extraAttempts: number;
  extensionsCount: number;
  extraMinutes: number;
  priorSolversCount: number;
  isFirstSolver: boolean;
  competitionFactor: number;
  attemptFactor: number;
  timeFactor: number;
  combinedMultiplier: number;
  awardedPoints: number;
  summary: string;
}

export interface PointAdjustmentItem {
  id: string;
  userId: string;
  deltaPoints: number;
  reason: string;
  createdById?: string | null;
  createdAt: string;
  user?: {
    id: string;
    username: string;
    displayName: string;
    email?: string;
  };
}

export interface VerificationRequestItem extends VerificationRequestSummary {
  userId: string;
  challengeId: string;
  instanceId?: string | null;
  reviewedById?: string | null;
  updatedAt: string;
  suggestedGameTheoryPoints?: number;
  scoreBreakdown?: GameTheoryScoreBreakdown | null;
  user?: {
    id: string;
    username: string;
    displayName: string;
    email?: string;
    level?: string;
  };
  challenge?: {
    id: string;
    slug: string;
    name: string;
    category: string;
    difficulty: string;
    points: number;
    verificationType: VerificationType;
  };
}

export interface SubmissionItem {
  id: string;
  userId: string;
  challengeId: string;
  instanceId?: string | null;
  flag: string;
  verificationMethod: string;
  points: number;
  scoreBreakdown?: GameTheoryScoreBreakdown | Record<string, any> | null;
  notes?: string | null;
  reviewedById?: string | null;
  solvedAt: string;
  user?: {
    id: string;
    username: string;
    displayName: string;
    email?: string;
  };
  challenge?: {
    id: string;
    slug: string;
    name: string;
    category: string;
    difficulty: string;
    points: number;
  };
}

export interface ChallengeLink {
  label: string;
  url: string;
}

export interface Challenge {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: string;
  difficulty: string;
  points: number;
  isEnabled?: boolean;
  runtimeType?: ChallengeRuntime;
  proxmoxNode?: string;
  templateNode?: string | null;
  templateId?: number;
  cpuCores?: number;
  ramMB?: number;
  diskGB?: number;
  storagePool?: string;
  connectionType?: ConnectionType;
  dockerImage: string;
  internalPort: number;
  links?: ChallengeLink[];
  verificationType?: VerificationType;
  dynamicFlag?: boolean;
  autoCheckType?: AutoCheckType;
  manualInstructions?: string | null;
  isSolved?: boolean;
  isBlocked?: boolean;
  accessStatus?: 'NORMAL' | 'BLOCKED';
  penaltyPoints?: number;
  effectiveBasePoints?: number;
  blockReason?: string | null;
  blockedAt?: string | null;
  isSealed?: boolean;
  solvedAt?: string | null;
  earnedPoints?: number | null;
  scoreBreakdown?: GameTheoryScoreBreakdown | Record<string, any> | null;
  verificationMethod?: string | null;
  reviewRequest?: VerificationRequestSummary | null;
}

export interface AdminChallenge extends Challenge {
  flag?: string | null;
  flagCaseSensitive?: boolean;
  autoCheckConfig?: AutoCheckConfig;
  createdAt?: string;
  instancesCount?: number;
  solvedCount?: number;
}

export type ChallengeRestoreMode = 'upsert' | 'skip_existing' | 'replace_all';

export interface ChallengeBackupSnapshot {
  filename: string;
  sizeBytes: number;
  createdAt: string;
  challengeCount: number;
}

export interface ChallengeRestorePreviewItem {
  slug: string;
  name: string;
  runtimeType: string;
  proxmoxNode: string;
  difficulty: string;
  points: number;
  isEnabled: boolean;
  linksCount?: number;
  verificationType?: string;
  action: 'CREATE' | 'UPDATE' | 'SKIP';
}

export interface ChallengeRestoreResponse {
  success?: boolean;
  dryRun?: boolean;
  mode: ChallengeRestoreMode;
  totalRows: number;
  createdCount: number;
  updatedCount: number;
  skippedCount: number;
  deletedCount: number;
  safetyBackupFile?: string | null;
  preview?: ChallengeRestorePreviewItem[];
}

export interface Instance {
  id: string;
  userId: string;
  challengeId: string;
  vmid?: number | null;
  lastVmid?: number | null;
  proxmoxNode?: string | null;
  ipAddress?: string | null;
  connectionUrl?: string | null;
  internalPort?: number | null;
  remoteNodeIp?: string | null;
  containerId?: string;
  containerName: string;
  subdomain: string;
  hostUrl: string;
  status: InstanceStatus;
  attemptNumber?: number;
  extensionsCount?: number;
  maxExtensions?: number;
  extensionMinutes?: number;
  ttlMinutes?: number;
  stopReason?: string | null;
  hasDynamicFlag?: boolean;
  dynamicFlag?: string | null;
  verifyToken?: string | null;
  isSolved?: boolean;
  isBlocked?: boolean;
  accessStatus?: 'NORMAL' | 'BLOCKED';
  penaltyPoints?: number;
  effectiveBasePoints?: number;
  blockReason?: string | null;
  blockedAt?: string | null;
  isSealed?: boolean;
  solvedAt?: string | null;
  earnedPoints?: number | null;
  scoreBreakdown?: GameTheoryScoreBreakdown | Record<string, any> | null;
  verificationMethod?: string | null;
  reviewRequest?: VerificationRequestSummary | null;
  createdAt: string;
  startedAt?: string | null;
  expiresAt: string;
  stoppedAt?: string | null;
  serverNow?: string | null;
  stats?: {
    cpuPercent: number;
    memoryMB: number;
    memoryLimitMB: number;
  } | null;
  challenge?: Challenge;
  user?: {
    id: string;
    username: string;
    displayName: string;
    email?: string;
    level?: string;
  };
}

export interface InstanceHistoryItem {
  id: string;
  userId?: string;
  user?: {
    id: string;
    username: string;
    displayName: string;
    email?: string;
    level?: string;
  };
  challengeId: string;
  challenge?: Partial<Challenge>;
  attemptNumber: number;
  vmid?: number | null;
  proxmoxNode?: string | null;
  ipAddress?: string | null;
  status: InstanceStatus;
  stopReason?: string | null;
  extensionsCount: number;
  maxExtensions: number;
  createdAt: string;
  startedAt?: string | null;
  expiresAt: string;
  stoppedAt?: string | null;
  durationSeconds?: number | null;
}

export interface UserInstanceHistoryResponse {
  totalAttempts: number;
  attemptsByChallenge: Record<string, number>;
  history: InstanceHistoryItem[];
  serverNow: string;
}

export interface AdminInstanceHistoryResponse {
  totalAttempts: number;
  activeCount: number;
  stoppedCount: number;
  expiredCount: number;
  failedCount: number;
  history: InstanceHistoryItem[];
  serverNow: string;
}

export interface AdminOverview {
  totalUsers: number;
  activeInstances: number;
  challengesCount: number;
  recentSubmissions: number;
  pendingReviews?: number;
  totalAttemptsCount?: number;
  blockedChallengesCount?: number;
  topLeaderScore?: number;
  topLeaderName?: string | null;
}

export interface ChallengeBlockItem {
  id: string;
  userId: string;
  challengeId: string;
  status: 'NORMAL' | 'BLOCKED';
  penaltyPoints: number;
  effectiveBasePoints: number;
  reason?: string | null;
  blockedAt?: string | null;
  unblockedAt?: string | null;
  unblockedById?: string | null;
  createdAt: string;
  updatedAt: string;
  user?: {
    id: string;
    username: string;
    displayName: string;
    email?: string;
    level?: string;
  };
  challenge?: {
    id: string;
    slug: string;
    name: string;
    category: string;
    difficulty: string;
    points: number;
  };
}

export interface VerificationResultResponse {
  ok: boolean;
  solved: boolean;
  blocked?: boolean;
  alreadySolved?: boolean;
  pointsEarned?: number;
  scoreBreakdown?: GameTheoryScoreBreakdown | null;
  message: string;
  details?: string;
  submission?: SubmissionItem;
}

export interface ScoreboardEntry {
  rank: number;
  userId: string;
  username: string;
  displayName: string;
  totalPoints: number;
  submissionPoints?: number;
  adjustmentPoints?: number;
  solvedCount: number;
}

export interface AuthResponse {
  status: AuthStatus;
  message: string;
  token?: string;
  user?: User;
  mustChangePasswordToken?: string;
}

export interface ProxmoxNode {
  id: string;
  name: string;
  status?: 'online' | 'offline';
  cpuPercent?: number;
  maxCpu?: number;
  ramUsedMB?: number;
  ramTotalMB?: number;
  freeRamMB?: number;
  diskUsedGB?: number;
  diskTotalGB?: number;
  freeDiskGB?: number;
  activeLabs?: number;
  activeGuests?: number;
  preAssignedUsers?: number;
  healthScore?: number;
  isRecommended?: boolean;
  reason?: string;
  telemetryLive?: boolean;
  telemetryError?: string | null;
}

export interface PlacementRecommendation {
  recommendedNode: string;
  preferredNode: string;
  source: string;
  reason: string;
  nodes: {
    node: string;
    status: string;
    eligible: boolean;
    score: number;
    cpuPercent: number;
    ramUsedMB: number;
    ramTotalMB: number;
    freeRamMB: number;
    diskUsedGB: number;
    diskTotalGB: number;
    freeDiskGB: number;
    activeCtfInstances: number;
    reason: string;
  }[];
}
