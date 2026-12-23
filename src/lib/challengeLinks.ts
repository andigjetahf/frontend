import type { ChallengeLink } from '@/types';

/**
 * Validates that a URL is strictly http:// or https:// using the standard URL parser.
 */
export function safeHttpUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Filters a challenge's links array to valid http(s) links safe to render in the UI.
 */
export function getSafeChallengeLinks(links?: ChallengeLink[] | null): ChallengeLink[] {
  if (!Array.isArray(links)) return [];
  const valid: ChallengeLink[] = [];
  for (const item of links) {
    if (!item || typeof item !== 'object') continue;
    const safeUrl = safeHttpUrl(item.url);
    if (!safeUrl) continue;
    const label = typeof item.label === 'string' ? item.label.trim() : '';
    valid.push({
      label: label || safeUrl,
      url: safeUrl,
    });
  }
  return valid;
}

/**
 * Validates and normalizes link rows entered in the admin challenge form before submitting.
 */
export function validateChallengeLinksForForm(links: ChallengeLink[]): {
  links: ChallengeLink[];
  error?: string;
} {
  const cleaned: ChallengeLink[] = [];

  for (let i = 0; i < links.length; i++) {
    const label = (links[i]?.label || '').trim();
    const url = (links[i]?.url || '').trim();

    if (!label && !url) continue;

    if (!url) {
      return {
        links: [],
        error: `Link-u #${i + 1} ("${label}") duhet të ketë një adresë URL (http:// ose https://).`,
      };
    }

    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      return {
        links: [],
        error: `URL e pavlefshme te link-u #${i + 1} ("${url}"). Përdor formatin https://...`,
      };
    }

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return {
        links: [],
        error: `Protokolli i link-ut #${i + 1} duhet të jetë http:// ose https://.`,
      };
    }

    cleaned.push({
      label: label || parsed.hostname || 'Link',
      url: parsed.toString(),
    });
  }

  return { links: cleaned };
}
