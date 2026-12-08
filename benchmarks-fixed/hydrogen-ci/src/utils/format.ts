export function formatDuration(seconds: number): string {
  if (seconds <= 0) return '—';
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return secs === 0 ? `${mins}m` : `${mins}m ${secs}s`;
}

export function maskSecretValue(value: string): string {
  const tail = value.length > 4 ? value.slice(-4) : '';
  return `••••••••••••${tail}`;
}
