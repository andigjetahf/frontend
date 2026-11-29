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
  preferredNode?: string;
  assignedNode?: string | null;
}

export interface AdminUser {
  id: string;
  username: string;
  email: string;
  displayName: string;
  role: UserRole;
  preferredNode?: string;
  assignedNode?: string | null;
  createdAt: string;
  updatedAt: string;
  instancesCount?: number;
  solvedCount?: number;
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

export interface Challenge {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: string;
  difficulty: string;
  points: number;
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
}

export interface AdminChallenge extends Challenge {
  createdAt?: string;
  instancesCount?: number;
  solvedCount?: number;
}

export interface Instance {
  id: string;
  userId: string;
  challengeId: string;
  vmid?: number | null;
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
  createdAt: string;
  expiresAt: string;
  stoppedAt?: string;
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
  };
}

export interface AdminOverview {
  totalUsers: number;
  activeInstances: number;
  challengesCount: number;
  recentSubmissions: number;
}

export interface ScoreboardEntry {
  rank: number;
  userId: string;
  username: string;
  displayName: string;
  totalPoints: number;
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
