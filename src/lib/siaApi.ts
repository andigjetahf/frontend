import axios from 'axios';
import type {
  SiaAdminConfigResponse,
  SiaAdminStatsResponse,
  SiaConfigItem,
  SiaConversationSummary,
  SiaKnowledgeItem,
  SiaMessageItem,
  SiaStatusResponse,
} from '@/types';
import { enforceSameOriginOverHttps, resolveApiBaseUrl } from './apiBaseUrl';

export const siaApi = axios.create({
  baseURL: resolveApiBaseUrl(process.env.NEXT_PUBLIC_BACKEND_URL),
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 45000,
});

siaApi.interceptors.request.use(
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

export const SIA_CATEGORY_LABELS: Record<string, string> = {
  GENERAL: 'Të Përgjithshme',
  RULES: 'Rregullorja',
  CONCEPTS: 'Koncepte & Mësime',
  CHALLENGE_GUIDE: 'Udhëzues Sfidash',
  PLATFORM: 'Përdorimi i Platformës',
};

export async function getMySiaStatus(): Promise<SiaStatusResponse> {
  const res = await siaApi.get<SiaStatusResponse>('/api/sia/status');
  return res.data;
}

export async function getMySiaConversations(): Promise<SiaConversationSummary[]> {
  const res = await siaApi.get<SiaConversationSummary[]>('/api/sia/conversations');
  return Array.isArray(res.data) ? res.data : [];
}

export async function getSiaConversationMessages(id: string): Promise<{
  conversation: {
    id: string;
    title: string;
    challengeSlug?: string | null;
    challengeName?: string | null;
    createdAt: string;
    updatedAt: string;
  };
  messages: SiaMessageItem[];
}> {
  const res = await siaApi.get(`/api/sia/conversations/${encodeURIComponent(id)}/messages`);
  return res.data;
}

export async function deleteMySiaConversation(id: string): Promise<void> {
  await siaApi.delete(`/api/sia/conversations/${encodeURIComponent(id)}`);
}

export async function sendSiaChatMessage(payload: {
  message: string;
  conversationId?: string | null;
  challengeSlug?: string | null;
}): Promise<{
  conversationId: string;
  userMessage: SiaMessageItem;
  assistantMessage: SiaMessageItem;
  usedToday: number;
  dailyLimit: number;
  remainingToday: number;
  knowledgeTitles: string[];
}> {
  const res = await siaApi.post('/api/sia/chat', payload);
  return res.data;
}

// ============================================================================
// Admin APIs
// ============================================================================

export async function getAdminSiaConfig(): Promise<SiaAdminConfigResponse> {
  const res = await siaApi.get<SiaAdminConfigResponse>('/api/sia/admin/config');
  return res.data;
}

export async function updateAdminSiaConfig(
  payload: Partial<{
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
  }>
): Promise<{
  success: boolean;
  message: string;
  config: SiaConfigItem;
  modelWasNormalized?: boolean;
}> {
  const res = await siaApi.put('/api/sia/admin/config', payload);
  return res.data;
}

export async function testAdminSiaCloudflare(model?: string): Promise<{
  connected: boolean;
  configured: boolean;
  model: string;
  latencyMs: number;
  message: string;
  sampleReply?: string;
}> {
  const res = await siaApi.post('/api/sia/admin/test-connection', { model });
  return res.data;
}

export interface SiaSandboxOverrides {
  botName?: string;
  roleTitle?: string;
  behaviorPrompt?: string;
  rulesPrompt?: string;
  cloudflareModel?: string;
  temperature?: number;
  maxTokens?: number;
  includePlatformContext?: boolean;
}

export async function runAdminSiaSandboxChat(payload: {
  message: string;
  challengeSlug?: string | null;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  overrides?: SiaSandboxOverrides;
}): Promise<{
  reply: string;
  modelUsed: string;
  appliedParams?: {
    model: string;
    temperature: number;
    maxTokens: number;
  };
  usedKnowledge: Array<{ id: string; title: string; category: string; challengeSlug?: string | null }>;
  contextSummary: string;
}> {
  const res = await siaApi.post('/api/sia/admin/test-chat', payload);
  return res.data;
}

export async function listAdminSiaKnowledge(): Promise<SiaKnowledgeItem[]> {
  const res = await siaApi.get<SiaKnowledgeItem[]>('/api/sia/admin/knowledge');
  return Array.isArray(res.data) ? res.data : [];
}

export async function createAdminSiaKnowledge(payload: {
  title: string;
  category: string;
  challengeSlug?: string | null;
  priority?: number;
  isEnabled?: boolean;
  content: string;
}): Promise<{ success: boolean; message: string; item: SiaKnowledgeItem }> {
  const res = await siaApi.post('/api/sia/admin/knowledge', payload);
  return res.data;
}

export async function importAdminSiaKnowledgeFile(payload: {
  title?: string;
  category: string;
  challengeSlug?: string | null;
  priority?: number;
  fileName: string;
  fileBase64: string;
}): Promise<{ success: boolean; message: string; item: SiaKnowledgeItem }> {
  const res = await siaApi.post('/api/sia/admin/knowledge/import-file', payload, {
    timeout: 60000,
  });
  return res.data;
}

export async function updateAdminSiaKnowledge(
  id: string,
  payload: Partial<{
    title: string;
    category: string;
    challengeSlug: string | null;
    priority: number;
    isEnabled: boolean;
    content: string;
  }>
): Promise<{ success: boolean; message: string; item: SiaKnowledgeItem }> {
  const res = await siaApi.put(`/api/sia/admin/knowledge/${encodeURIComponent(id)}`, payload);
  return res.data;
}

export async function deleteAdminSiaKnowledge(id: string): Promise<void> {
  await siaApi.delete(`/api/sia/admin/knowledge/${encodeURIComponent(id)}`);
}

export async function seedAdminDefaultSiaKnowledge(): Promise<{
  success: boolean;
  addedCount: number;
  skippedCount: number;
  addedTitles: string[];
  message: string;
}> {
  const res = await siaApi.post('/api/sia/admin/knowledge/seed-defaults');
  return res.data;
}

export async function getAdminSiaStats(): Promise<SiaAdminStatsResponse> {
  const res = await siaApi.get<SiaAdminStatsResponse>('/api/sia/admin/stats');
  return res.data;
}
