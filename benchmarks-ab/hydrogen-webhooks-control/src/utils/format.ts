export function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-US').format(value);
}

export function formatRelativeTime(iso: string): string {
  const date = new Date(iso);
  const diffMs = Date.now() - date.getTime();
  if (Number.isNaN(diffMs)) return iso;
  const diffSec = Math.max(0, Math.floor(diffMs / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

export function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-US', {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export function maskSecret(secret: string): string {
  if (secret.length <= 14) return '••••••••••••';
  return `${secret.slice(0, 11)}••••••••••••${secret.slice(-4)}`;
}

export function generateDemoSecret(): string {
  const hex = Array.from({ length: 24 }, () =>
    Math.floor(Math.random() * 16).toString(16)
  ).join('');
  return `demo_sig_${hex}`;
}

export function generateDemoApiKey(prefix = 'demo_key_live'): {
  prefix: string;
  maskedValue: string;
  rawValue: string;
} {
  const hex = Array.from({ length: 20 }, () =>
    Math.floor(Math.random() * 16).toString(16)
  ).join('');
  const rawValue = `${prefix}_${hex}`;
  return {
    prefix,
    maskedValue: `${prefix}_••••••••••••${hex.slice(-4)}`,
    rawValue,
  };
}
