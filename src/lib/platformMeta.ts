import type {
  NotificationItem,
  NotificationSeverity,
  ReportCategory,
  ReportStatus,
} from '@/types';
import { TEAM_META } from './teamMeta';

export const NOTIFICATION_SEVERITY_META: Record<
  NotificationSeverity,
  { label: string; badge: string; border: string; bg: string }
> = {
  INFO: {
    label: 'Informacion',
    badge: 'bg-sky-100 text-[#005073] border-sky-200',
    border: 'border-sky-200',
    bg: 'bg-sky-50/70',
  },
  SUCCESS: {
    label: 'Sukses / Mirë',
    badge: 'bg-emerald-100 text-[#007B3D] border-emerald-200',
    border: 'border-emerald-200',
    bg: 'bg-emerald-50/70',
  },
  WARNING: {
    label: 'Paralajmërim',
    badge: 'bg-amber-100 text-amber-800 border-amber-200',
    border: 'border-amber-200',
    bg: 'bg-amber-50/70',
  },
  URGENT: {
    label: 'Urgjent',
    badge: 'bg-rose-100 text-rose-800 border-rose-200',
    border: 'border-rose-200',
    bg: 'bg-rose-50/70',
  },
};

export const REPORT_CATEGORY_META: Record<
  ReportCategory,
  { label: string; badge: string }
> = {
  BUG: {
    label: '🐞 Bug Teknik',
    badge: 'bg-sky-100 text-[#005073] border-sky-200',
  },
  VIOLATION: {
    label: '⚠ Shkelje Rregulloreje',
    badge: 'bg-rose-100 text-rose-800 border-rose-200',
  },
};

export const REPORT_STATUS_META: Record<
  ReportStatus,
  { label: string; badge: string }
> = {
  OPEN: {
    label: 'E Re / Hapur',
    badge: 'bg-amber-100 text-amber-800 border-amber-200',
  },
  REVIEWING: {
    label: 'Në Shqyrtim',
    badge: 'bg-sky-100 text-[#005073] border-sky-200',
  },
  RESOLVED: {
    label: 'E Zgjidhur',
    badge: 'bg-emerald-100 text-[#007B3D] border-emerald-200',
  },
  DISMISSED: {
    label: 'E Mbyllur',
    badge: 'bg-slate-100 text-slate-600 border-slate-200',
  },
};

export function formatNotificationTargetLabel(n: Pick<
  NotificationItem,
  'targetType' | 'targetLevel' | 'targetTeam' | 'targetChallenge'
>): string {
  switch (n.targetType) {
    case 'ALL':
      return 'Për të Gjithë';
    case 'LEVEL':
      return `Niveli: ${n.targetLevel || '—'}`;
    case 'TEAM':
      return n.targetTeam ? TEAM_META[n.targetTeam]?.label || n.targetTeam : 'Ekip';
    case 'CHALLENGE':
      return `Sfida: ${n.targetChallenge?.name || 'E Lidhur'}`;
    default:
      return n.targetType;
  }
}
