import { apiClient } from './client';

// Daily-report incentives (LeadsNDeals; only Justin and Akash). Claude scores each working day 0–10.

/** Who can open the Incentives page: Justin Johny (owner, approves) and Akash K S */
export const INCENTIVE_VIEWER_IDS = ['3ac9ffa3-3f41-414c-aa4a-f7d9d1903157', '4020c5c7-0252-4d1d-92d0-92de7085404a'];

export interface DayScore { score: number; missed: boolean; output: number; effort: number; clarity: number; minutes: number; reports: number; reason: string; scoredAt: string }
export interface IncentiveRow {
  userId: string;
  name: string;
  workingDays: number;
  scoredDays: number;
  missedDays: number;
  pendingDays: number;
  average: number | null;
  suggested: number;
  decision: { amount: number; note: string; status: 'approved' | 'paid'; approvedAt: string; paidAt: string | null } | null;
  days: { day: string; score: DayScore | null }[];
}
export interface IncentiveMonth { month: string; startDay: string; rows: IncentiveRow[] }

export const incentivesApi = {
  month: async (month: string) => {
    const r = (await apiClient.get<{ data: IncentiveMonth; canApprove: boolean }>('/incentives', { params: { month } })).data;
    return { ...r.data, canApprove: r.canApprove };
  },
  rescore: async (userId: string, day: string) => (await apiClient.post('/incentives/rescore', { userId, day })).data,
  approve: async (userId: string, month: string, amount: number, note: string) => (await apiClient.post('/incentives/approve', { userId, month, amount, note })).data,
  markPaid: async (userId: string, month: string) => (await apiClient.post('/incentives/paid', { userId, month })).data,
  reopen: async (userId: string, month: string) => (await apiClient.post('/incentives/reopen', { userId, month })).data,
};
