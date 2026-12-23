export function formatDateTimeShort(dateStr?: string | null): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '—';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const seconds = String(d.getSeconds()).padStart(2, '0');
  return `${day}/${month} ${hours}:${minutes}:${seconds}`;
}

export function formatTimeOnly(dateStr?: string | null): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '—';
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const seconds = String(d.getSeconds()).padStart(2, '0');
  return `${hours}:${minutes}:${seconds}`;
}

export function formatDurationSeconds(seconds?: number | null): string {
  if (seconds === null || seconds === undefined || seconds < 0) return '—';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}h ${String(mins).padStart(2, '0')}m`;
  }
  if (mins > 0) {
    return `${mins}m ${String(secs).padStart(2, '0')}s`;
  }
  return `${secs}s`;
}

export function formatStopReason(reason?: string | null, status?: string): string {
  if (!reason) {
    if (status === 'RUNNING') return 'Aktive';
    if (status === 'PROVISIONING') return 'Duke u nisur';
    if (status === 'EXPIRED') return 'Skadoi (TTL)';
    if (status === 'FAILED') return 'Dështoi';
    if (status === 'STOPPED') return 'Ndaluar';
    return '—';
  }
  const map: Record<string, string> = {
    USER_STOPPED: 'Ndaluar nga Përdoruesi',
    USER_CANCELLED: 'Anuluar nga Përdoruesi',
    ADMIN_STOPPED: 'Ndaluar nga Admini',
    CHALLENGE_COMPLETED: 'Sfida u Përfundua (E Zgjidhur)',
    SUBMITTED_FOR_REVIEW: 'Dorëzuar për Vlerësim',
    ANTICHEAT_BLOCKED: 'Bllokuar nga Anti-Cheat',
    TTL_EXPIRED: 'Skadoi Koha (TTL)',
    PROVISION_TIMEOUT: 'Timeout gjatë Klonimit',
    PROVISION_FAILED: 'Dështoi Krijimi',
    CLEANUP_FAILED: 'Gabim në Pastrim',
  };
  return map[reason] || reason;
}

export function formatVerificationMethod(method?: string | null): string {
  if (!method) return '—';
  const map: Record<string, string> = {
    FLAG: 'Flag CTF',
    DYNAMIC_FLAG: 'Flag Dinamik',
    AUTO_HTTP: 'Auto Kontroll (HTTP)',
    AUTO_WEBHOOK: 'Webhook Automatik',
    AUTO_EXEC: 'Auto Kontroll (Exec)',
    MANUAL_APPROVED: 'Vlerësim Manual (Aprovuar)',
    ADMIN_AWARDED: 'Vlerësim Manual (Admin)',
  };
  return map[method] || method;
}

export function formatVerificationTypeLabel(
  verificationType?: string | null,
  autoCheckType?: string | null,
  dynamicFlag?: boolean
): string {
  if (verificationType === 'AUTO_CHECK') {
    if (autoCheckType === 'WEBHOOK') return 'Auto Webhook';
    if (autoCheckType === 'EXEC_COMMAND') return 'Auto Komandë';
    return 'Kontroll Automatik';
  }
  if (verificationType === 'MANUAL') return 'Vlerësim Manual';
  return dynamicFlag ? 'Flag Dinamik' : 'Flag CTF';
}
