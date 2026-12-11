import type { TeamType, TeamVerdictStatus } from '@/types';

export const TEAM_ORDER: readonly TeamType[] = ['RED', 'PURPLE', 'BLUE'] as const;

export const TEAM_META: Record<
  TeamType,
  {
    label: string;
    shortLabel: string;
    dot: string;
    badge: string;
    headerBg: string;
    cardBorder: string;
    softBg: string;
    text: string;
    accentBar: string;
  }
> = {
  RED: {
    label: 'Red Team',
    shortLabel: 'Red',
    dot: 'bg-rose-600',
    badge: 'bg-rose-50 text-rose-700 border-rose-200',
    headerBg: 'bg-gradient-to-r from-rose-700 to-rose-600 text-white',
    cardBorder: 'border-rose-200',
    softBg: 'bg-rose-50/60',
    text: 'text-rose-700',
    accentBar: 'bg-rose-600',
  },
  PURPLE: {
    label: 'Purple Team',
    shortLabel: 'Purple',
    dot: 'bg-purple-600',
    badge: 'bg-purple-50 text-purple-700 border-purple-200',
    headerBg: 'bg-gradient-to-r from-purple-700 to-purple-600 text-white',
    cardBorder: 'border-purple-200',
    softBg: 'bg-purple-50/60',
    text: 'text-purple-700',
    accentBar: 'bg-purple-600',
  },
  BLUE: {
    label: 'Blue Team',
    shortLabel: 'Blue',
    dot: 'bg-sky-600',
    badge: 'bg-sky-50 text-sky-700 border-sky-200',
    headerBg: 'bg-gradient-to-r from-[#005073] to-[#049FD9] text-white',
    cardBorder: 'border-sky-200',
    softBg: 'bg-sky-50/60',
    text: 'text-[#005073]',
    accentBar: 'bg-[#049FD9]',
  },
};

export function getTeamVerdictBadge(status: TeamVerdictStatus): {
  label: string;
  cls: string;
} {
  switch (status) {
    case 'WON':
      return {
        label: '✓ E FITUAR',
        cls: 'bg-emerald-100 text-[#007B3D] border-emerald-300',
      };
    case 'LOST':
      return {
        label: '✕ E HUMBUR',
        cls: 'bg-rose-100 text-rose-800 border-rose-300',
      };
    default:
      return {
        label: '⏳ Në Pritje',
        cls: 'bg-amber-100 text-amber-800 border-amber-300',
      };
  }
}

export function formatFileSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Nuk u lexua dot skedari PDF.'));
      }
    };
    reader.onerror = () => reject(new Error('Gabim gjatë leximit të skedarit PDF.'));
    reader.readAsDataURL(file);
  });
}
