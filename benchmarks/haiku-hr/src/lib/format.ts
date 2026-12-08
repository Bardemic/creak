const usd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});

const shortDate = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});

const longDate = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

/** Formats a number as US dollars without cents. */
export function formatCurrency(amount: number): string {
  return usd.format(amount);
}

/** Parses a `YYYY-MM-DD` string as a UTC date to avoid time zone drift. */
function parseIsoDate(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`);
}

/** Formats a `YYYY-MM-DD` string, such as `Dec 7, 2026`. */
export function formatDate(iso: string): string {
  return longDate.format(parseIsoDate(iso));
}

/** Formats an inclusive date range, such as `Dec 2 – Dec 11, 2026`. */
export function formatDateRange(start: string, end: string): string {
  const startLabel = shortDate.format(parseIsoDate(start));
  const endLabel = longDate.format(parseIsoDate(end));
  return `${startLabel} – ${endLabel}`;
}

/** Counts the calendar days in an inclusive date range. */
export function countDays(start: string, end: string): number {
  const diff = parseIsoDate(end).getTime() - parseIsoDate(start).getTime();
  return Math.round(diff / 86_400_000) + 1;
}

/** Returns true when `day` falls between `start` and `end`, inclusive. */
export function isWithin(day: string, start: string, end: string): boolean {
  return day >= start && day <= end;
}

/** Derives a stable avatar hue from a name. */
export function avatarHue(name: string): number {
  let hash = 0;
  for (const char of name) {
    hash = (hash * 31 + char.charCodeAt(0)) % 360;
  }
  return hash;
}

/** Returns the first letters of up to two name parts. */
export function initialsOf(name: string): string {
  return name
    .split(' ')
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}
