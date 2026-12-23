export type UserRole = 'ADMIN' | 'USER';
export type TeamType = 'RED' | 'PURPLE' | 'BLUE';
export type TeamVerdictStatus = 'PENDING' | 'WON' | 'LOST';
export type AuthStatus =
  | 'SUCCESS'
  | 'MUST_CHANGE_PASSWORD'
  | 'INVALID_CREDENTIALS'
  | 'ACCOUNT_LOCKED'
  | 'ACCOUNT_EXPIRED'
  | 'UNAUTHORIZED_GROUP'
  | 'MAINTENANCE_MODE'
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
  team?: TeamType | null;
  isTester?: boolean;
  impersonatedBy?: {
    id: string;
    username: string;
    displayName: string;
  } | null;
  preferredNode?: string;
  assignedNode?: string | null;
  totalPoints?: number;
  historicalPoints?: number;
  convertedPoints?: number;
  submissionPoints?: number;
  teamPoints?: number;
  adjustmentPoints?: number;
  solvedCount?: number;
  teamWinsCount?: number;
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
  team?: TeamType | null;
  isTester?: boolean;
  preferredNode?: string;
  assignedNode?: string | null;
  createdAt: string;
  updatedAt: string;
  instancesCount?: number;
  solvedCount?: number;
  teamWinsCount?: number;
  submissionPoints?: number;
  teamPoints?: number;
  adjustmentPoints?: number;
  historicalPoints?: number;
  convertedPoints?: number;
  totalPoints?: number;
}

export interface JwtPayload {
  id: string;
  username: string;
  email: string;
  displayName: string;
  role: UserRole;
  isTester?: boolean;
  impersonatedBy?: {
    id: string;
    username: string;
    displayName: string;
  };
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
  wrongFlagAttempts?: number;
  guessFactor?: number;
  activeLabSeconds?: number;
  integrityFactor?: number;
  cheatRisk?: {
    score: number;
    level: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
    signals: string[];
  } | null;
  adminOverridePoints?: number | null;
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
  targetTeam?: TeamType | null;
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
  isLockedByLesson?: boolean;
  requiredLessonId?: string | null;
  requiredLessonTitle?: string | null;
  lessonProgressPercent?: number | null;
  lessonRewardAwarded?: boolean;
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
  redMembersCount?: number;
  purpleMembersCount?: number;
  blueMembersCount?: number;
  pendingTeamProjectsCount?: number;
  teamWinsCount?: number;
  testersCount?: number;
  openBugReportsCount?: number;
  activeNotificationsCount?: number;
  maintenanceEnabled?: boolean;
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

export interface ScoreboardBankSummary {
  copper: number;
  silver: number;
  gold: number;
  platinum: number;
  portfolioUsd: number;
}

export interface ScoreboardEntry {
  rank: number;
  userId: string;
  username: string;
  displayName: string;
  team?: TeamType | null;
  totalPoints: number;
  historicalPoints?: number;
  activePoints?: number;
  convertedPoints?: number;
  submissionPoints?: number;
  teamPoints?: number;
  teamWinsCount?: number;
  adjustmentPoints?: number;
  solvedCount: number;
  bank?: ScoreboardBankSummary | null;
}

export interface TeamStandingsItem {
  team: TeamType;
  label: string;
  memberCount: number;
  winsCount: number;
  lossesCount: number;
  pendingCount: number;
  totalPointsAwarded: number;
}

export interface TeamMemberItem {
  id: string;
  username: string;
  displayName: string;
  email: string;
  role: UserRole;
  level: string;
  team: TeamType | null;
  totalPoints?: number;
  activePoints?: number;
  teamPoints?: number;
  teamWinsCount?: number;
  solvedCount?: number;
}

export interface TeamProjectAwardDetail {
  id: string;
  userId: string;
  points: number;
  createdAt: string;
  user?: {
    id: string;
    username: string;
    displayName: string;
  };
}

export interface TeamChallengeProjectItem {
  id: string;
  team: TeamType;
  title: string;
  description?: string | null;
  challengeId?: string | null;
  uploadedById: string;
  pdfFileName: string;
  pdfMimeType: string;
  pdfSizeBytes: number;
  status: TeamVerdictStatus;
  totalPointsAwarded: number;
  pointsPerMember: number;
  memberCountAtVerdict: number;
  adminNotes?: string | null;
  reviewedById?: string | null;
  reviewedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  uploadedBy?: {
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
    targetTeam?: TeamType | null;
    isEnabled?: boolean;
  } | null;
  awards?: TeamProjectAwardDetail[];
}

export interface UserTeamStateResponse {
  team: TeamType | null;
  teamLabel: string | null;
  members: TeamMemberItem[];
  projects: TeamChallengeProjectItem[];
  standings: TeamStandingsItem[];
  availableChallenges: Array<{
    id: string;
    slug: string;
    name: string;
    category: string;
    difficulty: string;
    points: number;
    targetTeam?: TeamType | null;
  }>;
  stats: {
    memberCount: number;
    winsCount: number;
    lossesCount: number;
    pendingCount: number;
    totalPointsAwarded: number;
  };
}

export interface AdminTeamsOverviewResponse {
  teams: {
    RED: TeamMemberItem[];
    PURPLE: TeamMemberItem[];
    BLUE: TeamMemberItem[];
    UNASSIGNED: TeamMemberItem[];
  };
  standings: TeamStandingsItem[];
  projects: TeamChallengeProjectItem[];
  challenges: Array<{
    id: string;
    slug: string;
    name: string;
    category: string;
    difficulty: string;
    points: number;
    targetTeam?: TeamType | null;
    isEnabled: boolean;
  }>;
  counts: {
    red: number;
    purple: number;
    blue: number;
    unassigned: number;
    pendingProjects: number;
    wonProjects: number;
    lostProjects: number;
  };
}

export type BankCoinType = 'COPPER' | 'SILVER' | 'GOLD' | 'PLATINUM';

export type BankCreditStatus =
  | 'PENDING'
  | 'CONDITION_SET'
  | 'CONDITION_ACCEPTED'
  | 'AWAITING_PROOF'
  | 'DISBURSEMENT_SCHEDULED'
  | 'APPROVED'
  | 'REJECTED'
  | 'REPAID';

export type BankCreditApprovalMode = 'UNCONDITIONAL' | 'CONDITIONAL';
export type BankCreditChoice = 'INTEREST' | 'ACTIVITY' | 'DECLINED';

export interface BankAccountInfo {
  userId: string;
  username: string;
  displayName: string;
  copper: number;
  silver: number;
  gold: number;
  platinum: number;
  debtCopper: number;
  debtSilver: number;
  debtGold: number;
  debtPlatinum: number;
  totalConvertedPoints: number;
  lastConvertedAt?: string | null;
  portfolioUsd: number;
  debtUsd: number;
}

export interface BankMetalRateDetail {
  code: BankCoinType;
  nameSq: string;
  symbol: string;
  usdPerGram: number;
}

export interface BankRatesInfo {
  rateDate: string;
  copperPerPoint: number;
  source: string;
  fetchedAt: string;
  lockedUntil: string;
  metals: BankMetalRateDetail[];
  ratesUsdPerGram: Record<BankCoinType, number>;
}

export interface BankTransactionItem {
  id: string;
  userId: string;
  type:
    | 'DAILY_POINTS_CONVERSION'
    | 'COIN_EXCHANGE'
    | 'CREDIT_DISBURSED'
    | 'CREDIT_REPAYMENT'
    | 'ADMIN_ADJUSTMENT';
  fromCoin?: string | null;
  toCoin?: string | null;
  fromAmount: number;
  toAmount: number;
  pointsConverted: number;
  note?: string | null;
  createdById?: string | null;
  createdAt: string;
  account?: {
    username: string;
    displayName: string;
  };
}

export interface BankCreditRequestItem {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  coin: BankCoinType;
  amount: number;
  reason: string;
  status: BankCreditStatus;
  approvalMode?: BankCreditApprovalMode | null;
  offerInterestEnabled?: boolean;
  interestRatePercent?: number | null;
  autoDisburseDelayMinutes?: number | null;
  autoDisburseAt?: string | null;
  repaymentDueDate?: string | null;
  offerActivityEnabled?: boolean;
  conditionText?: string | null;
  conditionDueDate?: string | null;
  conditionChallengeSlug?: string | null;
  userChoice?: BankCreditChoice | null;
  userResponseNote?: string | null;
  conditionAcceptedAt?: string | null;
  proofText?: string | null;
  proofSubmittedAt?: string | null;
  totalDueAmount?: number;
  disbursedAt?: string | null;
  adminNote?: string | null;
  reviewedById?: string | null;
  reviewedAt?: string | null;
  repaidAmount: number;
  repaidAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PointConversionHistoryItem {
  id: string;
  settlementDate: string;
  pointsConverted: number;
  copperAwarded: number;
  createdAt: string;
}

export interface BankUserStateResponse {
  account: BankAccountInfo;
  rates: BankRatesInfo;
  transactions: BankTransactionItem[];
  creditRequests: BankCreditRequestItem[];
  pointsSummary: {
    activePoints: number;
    historicalPoints: number;
    convertedPoints: number;
    submissionPoints: number;
    teamPoints?: number;
    adjustmentPoints: number;
    solvedCount: number;
    teamWinsCount?: number;
  } | null;
  pointHistory: {
    submissions: Array<{
      id: string;
      challengeId: string;
      challengeName: string;
      challengeSlug: string;
      verificationMethod: string;
      points: number;
      notes: string | null;
      solvedAt: string;
    }>;
    teamAwards?: Array<{
      id: string;
      projectId: string;
      projectTitle: string;
      team: TeamType;
      points: number;
      note: string | null;
      createdAt: string;
    }>;
    adjustments: Array<{
      id: string;
      deltaPoints: number;
      reason: string;
      createdAt: string;
    }>;
    conversions: PointConversionHistoryItem[];
  } | null;
}

export interface BankAdminOverviewResponse {
  totalAccounts: number;
  pendingCreditsCount: number;
  conditionSetCount: number;
  conditionAcceptedCount: number;
  awaitingProofCount?: number;
  scheduledDisbursementCount?: number;
  actionableCreditsCount: number;
  approvedCreditsCount: number;
  transactionsCount: number;
  totals: {
    copper: number;
    silver: number;
    gold: number;
    platinum: number;
    wealthUsd: number;
  };
  todayRate: {
    rateDate: string;
    copperUsdPerGram: number;
    silverUsdPerGram: number;
    goldUsdPerGram: number;
    platinumUsdPerGram: number;
    copperPerPoint: number;
    source: string;
    fetchedAt: string;
    lockedUntil: string;
  };
  settlementLogs: Array<{
    id: string;
    settlementDate: string;
    usersProcessed: number;
    totalPointsConverted: number;
    totalCopperIssued: number;
    status: string;
    executedAt: string;
  }>;
}

export interface BankAdminUserRow {
  userId: string;
  username: string;
  displayName: string;
  email: string;
  role: UserRole;
  level: string;
  team?: TeamType | null;
  activePoints: number;
  historicalPoints: number;
  convertedPoints: number;
  teamPoints?: number;
  solvedCount: number;
  teamWinsCount?: number;
  balances: {
    copper: number;
    silver: number;
    gold: number;
    platinum: number;
  };
  debt: {
    copper: number;
    silver: number;
    gold: number;
    platinum: number;
  };
  portfolioUsd: number;
  debtUsd: number;
  lastConvertedAt?: string | null;
  pendingCredits: number;
  activeDebtCredits: number;
}

export interface BankAdminUserHistoryResponse {
  account: BankAccountInfo | null;
  transactions: BankTransactionItem[];
  creditRequests: BankCreditRequestItem[];
  pointsSummary: {
    activePoints: number;
    historicalPoints: number;
    convertedPoints: number;
    submissionPoints: number;
    teamPoints?: number;
    adjustmentPoints: number;
    solvedCount: number;
    teamWinsCount?: number;
  } | null;
  submissions: Array<{
    id: string;
    challengeId: string;
    challengeName: string;
    verificationMethod: string;
    points: number;
    notes: string | null;
    solvedAt: string;
  }>;
  teamAwards?: Array<{
    id: string;
    projectId: string;
    projectTitle: string;
    team: TeamType;
    points: number;
    note: string | null;
    createdAt: string;
  }>;
  adjustments: Array<{
    id: string;
    deltaPoints: number;
    reason: string;
    createdAt: string;
  }>;
  conversions: PointConversionHistoryItem[];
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

export type NotificationTargetType = 'ALL' | 'LEVEL' | 'CHALLENGE' | 'TEAM';
export type NotificationSeverity = 'INFO' | 'SUCCESS' | 'WARNING' | 'URGENT';
export type ReportCategory = 'VIOLATION' | 'BUG';
export type ReportStatus = 'OPEN' | 'REVIEWING' | 'RESOLVED' | 'DISMISSED';

export interface MaintenanceStatus {
  maintenanceEnabled: boolean;
  maintenanceMessage: string | null;
  maintenanceUpdatedBy?: string | null;
  maintenanceUpdatedAt?: string | null;
  updatedAt?: string | null;
  serviceUnavailable?: boolean;
}

export interface TesterUserItem {
  id: string;
  username: string;
  email: string;
  displayName: string;
  role: UserRole;
  isTester: boolean;
  inActiveDirectoryNow: boolean | null;
  level: string;
  team: TeamType | null;
  assignedNode: string | null;
  instancesCount: number;
  solvedCount: number;
  totalPoints: number;
  createdAt: string;
}

export interface AdminTestersResponse {
  adReachable: boolean;
  adError: string | null;
  testerGroupDn: string;
  testers: TesterUserItem[];
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  severity: NotificationSeverity;
  targetType: NotificationTargetType;
  targetLevel?: string | null;
  targetChallengeId?: string | null;
  targetChallenge?: {
    id: string;
    name: string;
    slug: string;
    difficulty: string;
    targetTeam?: TeamType | null;
  } | null;
  targetTeam?: TeamType | null;
  isActive?: boolean;
  expiresAt?: string | null;
  createdById?: string;
  createdByName: string;
  createdAt: string;
  readsCount?: number;
  isRead?: boolean;
  readAt?: string | null;
}

export interface BugReportItem {
  id: string;
  userId: string;
  category: ReportCategory;
  title: string;
  description: string;
  challengeId?: string | null;
  challenge?: {
    id: string;
    name: string;
    slug: string;
  } | null;
  pageContext?: string | null;
  pdfFileName?: string | null;
  pdfSizeBytes?: number | null;
  hasPdf?: boolean;
  status: ReportStatus;
  adminReply?: string | null;
  reviewedById?: string | null;
  reviewedByName?: string | null;
  reviewedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  user?: {
    id: string;
    username: string;
    displayName: string;
    email?: string;
    level?: string;
    team?: TeamType | null;
  };
}

export interface AdminBugReportsResponse {
  reports: BugReportItem[];
  counts: {
    open: number;
    reviewing: number;
    resolved: number;
    dismissed: number;
    total: number;
  };
}

export interface PlatformBackupSnapshotInfo {
  filename: string;
  sizeBytes: number;
  createdAt: string;
  exportedAt: string | null;
  exportedBy: string | null;
  bankIncluded: boolean;
  siaIncluded?: boolean;
  lessonsIncluded?: boolean;
  counts: Record<string, number>;
}

export interface PlatformRestoreResult {
  success?: boolean;
  dryRun?: boolean;
  mode: 'merge' | 'replace_all';
  exportedAt?: string;
  exportedBy?: string;
  bankIncludedInBackup?: boolean;
  willRestoreBank?: boolean;
  bankRequested?: boolean;
  bankRestored?: boolean;
  bankError?: string | null;
  siaIncludedInBackup?: boolean;
  willRestoreSia?: boolean;
  siaRequested?: boolean;
  siaRestored?: boolean;
  siaError?: string | null;
  lessonsIncludedInBackup?: boolean;
  willRestoreLessons?: boolean;
  lessonsRequested?: boolean;
  lessonsRestored?: boolean;
  lessonsError?: string | null;
  safetyBackupFile?: string | null;
  incomingCounts: Record<string, number>;
  currentCounts?: Record<string, number>;
}

// ============================================================================
// Sia AI Assistant Types (CT 126)
// ============================================================================

export interface SiaStatusResponse {
  botName: string;
  roleTitle: string;
  isEnabled: boolean;
  cloudflareConfigured: boolean;
  model: string;
  dailyLimit: number;
  usedToday: number;
  remainingToday: number;
  isUnlimitedRole: boolean;
  dateStr: string;
  activeKnowledgeCount: number;
  includePlatformContext: boolean;
  activeChallenge: {
    slug: string;
    name: string;
    category: string;
    difficulty: string;
  } | null;
  accessibleChallenges: Array<{
    slug: string;
    name: string;
    category: string;
    difficulty: string;
    isSolved: boolean;
  }>;
}

export interface SiaConversationSummary {
  id: string;
  title: string;
  challengeSlug?: string | null;
  challengeName?: string | null;
  messagesCount: number;
  lastMessagePreview: string;
  createdAt: string;
  updatedAt: string;
}

export interface SiaMessageItem {
  id: string;
  conversationId: string;
  userId: string;
  role: 'USER' | 'ASSISTANT';
  content: string;
  modelUsed?: string | null;
  knowledgeUsed?: Array<{
    id: string;
    title: string;
    category: string;
    challengeSlug?: string | null;
  }> | null;
  isAdminTest?: boolean;
  createdAt: string;
}

export interface SiaConfigItem {
  id: string;
  botName: string;
  isEnabled: boolean;
  roleTitle: string;
  behaviorPrompt: string;
  rulesPrompt: string;
  cloudflareModel: string;
  temperature: number;
  maxTokens: number;
  dailyLimitPerUser: number;
  includePlatformContext: boolean;
  updatedBy?: string | null;
  updatedAt: string;
}

export interface SiaKnowledgeItem {
  id: string;
  title: string;
  category: string;
  challengeSlug?: string | null;
  sourceType: 'TEXT' | 'FILE';
  sourceFileName?: string | null;
  content: string;
  isEnabled: boolean;
  priority: number;
  createdBy?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SiaBehaviorPreset {
  id: string;
  label: string;
  description: string;
  roleTitle: string;
  temperature: number;
  behaviorPrompt: string;
  rulesPrompt: string;
}

export interface SiaAdminConfigResponse {
  config: SiaConfigItem;
  cloudflareConfigured: boolean;
  recommendedModels: Array<{ id: string; label: string; recommended: boolean }>;
  behaviorPresets?: SiaBehaviorPreset[];
  knowledgeCategories: string[];
  availableChallenges: Array<{
    slug: string;
    name: string;
    category: string;
    difficulty: string;
  }>;
  defaults: {
    behaviorPrompt: string;
    rulesPrompt: string;
  };
}

export interface SiaAdminStatsResponse {
  dateStr: string;
  cloudflareConfigured: boolean;
  isEnabled: boolean;
  dailyLimitPerUser: number;
  totalKnowledge: number;
  activeKnowledge: number;
  totalConversations: number;
  messagesToday: number;
  activeUsersToday: number;
  recentConversations: Array<{
    id: string;
    userId: string;
    username: string;
    displayName: string;
    title: string;
    challengeSlug?: string | null;
    challengeName?: string | null;
    messagesCount: number;
    lastMessage: string;
    updatedAt: string;
  }>;
}
