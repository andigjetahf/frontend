import axios from 'axios';
import type {
  BankAdminOverviewResponse,
  BankAdminUserHistoryResponse,
  BankAdminUserRow,
  BankCoinType,
  BankCreditRequestItem,
  BankRatesInfo,
  BankTransactionItem,
  BankUserStateResponse,
} from '@/types';
import { enforceSameOriginOverHttps, resolveApiBaseUrl } from './apiBaseUrl';

export const bankApi = axios.create({
  baseURL: resolveApiBaseUrl(process.env.NEXT_PUBLIC_BACKEND_URL),
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 20000,
});

bankApi.interceptors.request.use(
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

export const COIN_LABELS_SQ: Record<BankCoinType, string> = {
  COPPER: 'Bakër',
  SILVER: 'Argjend',
  GOLD: 'Ar',
  PLATINUM: 'Platin',
};

export async function getMyBankState(): Promise<BankUserStateResponse> {
  const res = await bankApi.get<BankUserStateResponse>('/api/bank/me');
  return res.data;
}

export async function getBankRates(): Promise<BankRatesInfo> {
  const res = await bankApi.get<BankRatesInfo>('/api/bank/rates');
  return res.data;
}

export async function convertBankCoins(payload: {
  fromCoin: BankCoinType;
  toCoin: BankCoinType;
  amount: number;
}): Promise<{ success: boolean; message: string }> {
  const res = await bankApi.post<any>('/api/bank/convert', payload);
  return res.data;
}

export async function requestBankCredit(payload: {
  coin: BankCoinType;
  amount: number;
  reason: string;
}): Promise<{ success: boolean; message: string; request: BankCreditRequestItem }> {
  const res = await bankApi.post<any>('/api/bank/credits', payload);
  return res.data;
}

export async function respondToBankCreditOffer(
  id: string,
  payload: {
    decision: 'INTEREST' | 'ACTIVITY' | 'DECLINE';
    responseNote?: string;
  }
): Promise<{ success: boolean; message: string; request: BankCreditRequestItem }> {
  const res = await bankApi.post<any>(
    `/api/bank/credits/${encodeURIComponent(id)}/respond`,
    payload
  );
  return res.data;
}

export async function acceptBankCreditCondition(
  id: string,
  responseNote?: string
): Promise<{ success: boolean; message: string; request: BankCreditRequestItem }> {
  const res = await bankApi.post<any>(
    `/api/bank/credits/${encodeURIComponent(id)}/accept-condition`,
    { responseNote }
  );
  return res.data;
}

export async function submitBankCreditProof(
  id: string,
  proofText: string
): Promise<{ success: boolean; message: string; request: BankCreditRequestItem }> {
  const res = await bankApi.post<any>(
    `/api/bank/credits/${encodeURIComponent(id)}/submit-proof`,
    { proofText }
  );
  return res.data;
}

export async function repayBankCredit(
  id: string,
  amount?: number
): Promise<{ success: boolean; message: string; request: BankCreditRequestItem }> {
  const res = await bankApi.post<any>(`/api/bank/credits/${encodeURIComponent(id)}/repay`, {
    amount,
  });
  return res.data;
}

export async function getAdminBankOverview(): Promise<BankAdminOverviewResponse> {
  const res = await bankApi.get<BankAdminOverviewResponse>('/api/bank/admin/overview');
  return res.data;
}

export async function getAdminBankUsers(): Promise<BankAdminUserRow[]> {
  const res = await bankApi.get<BankAdminUserRow[]>('/api/bank/admin/users');
  return Array.isArray(res.data) ? res.data : [];
}

export async function getAdminBankUserHistory(
  userId: string
): Promise<BankAdminUserHistoryResponse> {
  const res = await bankApi.get<BankAdminUserHistoryResponse>(
    `/api/bank/admin/users/${encodeURIComponent(userId)}/history`
  );
  return res.data;
}

export async function adjustAdminUserCoin(
  userId: string,
  payload: {
    coin: BankCoinType;
    mode: 'ADD' | 'DEDUCT' | 'SET';
    amount: number;
    reason?: string;
    username?: string;
    displayName?: string;
  }
): Promise<{ success: boolean; message: string }> {
  const res = await bankApi.post<any>(
    `/api/bank/admin/users/${encodeURIComponent(userId)}/adjust`,
    payload
  );
  return res.data;
}

export async function getAdminCreditRequests(
  status = 'ALL'
): Promise<BankCreditRequestItem[]> {
  const res = await bankApi.get<BankCreditRequestItem[]>(
    `/api/bank/admin/credits?status=${encodeURIComponent(status)}`
  );
  return Array.isArray(res.data) ? res.data : [];
}

export async function approveAdminCreditRequest(
  id: string,
  adminNote?: string
): Promise<{ success: boolean; message: string }> {
  const res = await bankApi.post<any>(
    `/api/bank/admin/credits/${encodeURIComponent(id)}/approve`,
    { adminNote }
  );
  return res.data;
}

export async function rejectAdminCreditRequest(
  id: string,
  adminNote?: string
): Promise<{ success: boolean; message: string }> {
  const res = await bankApi.post<any>(
    `/api/bank/admin/credits/${encodeURIComponent(id)}/reject`,
    { adminNote }
  );
  return res.data;
}

export async function setAdminCreditCondition(
  id: string,
  payload: {
    offerInterestEnabled?: boolean;
    interestRatePercent?: number;
    autoDisburseDelayMinutes?: number;
    autoDisburseAt?: string;
    repaymentDueDate?: string;
    offerActivityEnabled?: boolean;
    conditionText?: string;
    conditionDueDate?: string;
    conditionChallengeSlug?: string;
    adminNote?: string;
  }
): Promise<{ success: boolean; message: string }> {
  const res = await bankApi.post<any>(
    `/api/bank/admin/credits/${encodeURIComponent(id)}/condition`,
    payload
  );
  return res.data;
}

export async function decideAdminCreditDisbursement(
  id: string,
  payload: {
    action: 'DISBURSE_NOW' | 'SCHEDULE_AUTO' | 'AWAIT_PROOF';
    autoDisburseDelayMinutes?: number;
    autoDisburseAt?: string;
    adminNote?: string;
  }
): Promise<{ success: boolean; message: string; request?: BankCreditRequestItem }> {
  const res = await bankApi.post<any>(
    `/api/bank/admin/credits/${encodeURIComponent(id)}/decide-disbursement`,
    payload
  );
  return res.data;
}

export async function getAdminBankTransactions(): Promise<BankTransactionItem[]> {
  const res = await bankApi.get<BankTransactionItem[]>('/api/bank/admin/transactions');
  return Array.isArray(res.data) ? res.data : [];
}

export async function refreshBankMarketRates(): Promise<{ success: boolean; message: string }> {
  const res = await bankApi.post<any>(
    '/api/bank/admin/rates/refresh',
    {},
    { timeout: 45000 }
  );
  return res.data;
}

export async function runBankDailySettlementNow(): Promise<{ success: boolean; message: string }> {
  const res = await bankApi.post<any>('/api/bank/admin/settle', {}, { timeout: 45000 });
  return res.data;
}
