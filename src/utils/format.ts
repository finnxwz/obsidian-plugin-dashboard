const intFormatter = new Intl.NumberFormat('de-DE', {
  maximumFractionDigits: 0,
});

const oneDecimalFormatter = new Intl.NumberFormat('de-DE', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const dateFullFormatter = new Intl.DateTimeFormat('de-DE', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

const dateShortFormatter = new Intl.DateTimeFormat('de-DE', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});

const dateNumericFormatter = new Intl.DateTimeFormat('de-DE', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'UTC',
});

const weekdayDateFormatter = new Intl.DateTimeFormat('de-DE', {
  weekday: 'short',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

const monthShortFormatter = new Intl.DateTimeFormat('de-DE', {
  month: 'short',
  timeZone: 'UTC',
});

const monthYearFormatter = new Intl.DateTimeFormat('de-DE', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

const localTimeFormatter = new Intl.DateTimeFormat('de-DE', {
  hour: '2-digit',
  minute: '2-digit',
});

const localShortDateFormatter = new Intl.DateTimeFormat('de-DE', {
  day: 'numeric',
  month: 'short',
});

export function parseUtcDate(dateStr: string): Date {
  return new Date(`${dateStr}T00:00:00Z`);
}

export function formatNumber(value: number): string {
  return intFormatter.format(Math.round(value));
}

export function formatDecimal(value: number): string {
  return oneDecimalFormatter.format(value);
}

export function formatSignedNumber(value: number): string {
  const rounded = Math.round(value);
  if (rounded > 0) return `+${intFormatter.format(rounded)}`;
  if (rounded < 0) return `−${intFormatter.format(Math.abs(rounded))}`;
  return '0';
}

export function formatSignedPercent(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return 'neu';
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  return `${sign}${oneDecimalFormatter.format(Math.abs(value))}\u00A0%`;
}

export function formatPercent(value: number): string {
  return `${oneDecimalFormatter.format(value)}\u00A0%`;
}

export function formatDateFull(dateStr: string): string {
  return dateFullFormatter.format(parseUtcDate(dateStr));
}

export function formatDateShort(dateStr: string): string {
  return dateShortFormatter.format(parseUtcDate(dateStr));
}

export function formatDateNumeric(dateStr: string): string {
  return dateNumericFormatter.format(parseUtcDate(dateStr));
}

export function formatWeekdayDate(dateStr: string): string {
  return weekdayDateFormatter.format(parseUtcDate(dateStr));
}

export function formatMonthShort(dateStr: string): string {
  return monthShortFormatter.format(parseUtcDate(dateStr));
}

export function formatMonthYear(dateStr: string): string {
  return monthYearFormatter.format(parseUtcDate(dateStr));
}

export function formatTempo(minutesPerDownload: number | null): string {
  if (minutesPerDownload === null || !Number.isFinite(minutesPerDownload) || minutesPerDownload <= 0) {
    return 'noch kein Schnitt';
  }
  if (minutesPerDownload < 60) {
    const mins = Math.max(1, Math.round(minutesPerDownload));
    return `alle ${mins}\u00A0Min.`;
  }
  if (minutesPerDownload < 24 * 60) {
    const hours = Math.floor(minutesPerDownload / 60);
    const mins = Math.round(minutesPerDownload % 60);
    if (mins === 0) return `alle ${hours}\u00A0Std.`;
    return `alle ${hours}\u00A0Std. ${mins}\u00A0Min.`;
  }
  const days = minutesPerDownload / (24 * 60);
  return `alle ${oneDecimalFormatter.format(days)}\u00A0Tage`;
}

export function formatRelativeTime(isoString: string | null): string {
  if (!isoString) return '';
  const diffMs = Date.now() - new Date(isoString).getTime();
  if (!Number.isFinite(diffMs) || diffMs < 0) return 'gerade eben';
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'gerade eben';
  if (mins < 60) return `vor ${mins}\u00A0Min.`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `vor ${hours}\u00A0Std.`;
  const days = Math.floor(hours / 24);
  return `vor ${days}\u00A0Tagen`;
}

export function formatVisitTimestamp(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'letztem Besuch';
  const now = new Date();
  const isToday =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate();

  const time = localTimeFormatter.format(date);
  if (isToday) return `heute ${time} Uhr`;
  if (isYesterday) return `gestern ${time} Uhr`;
  return `${localShortDateFormatter.format(date)}, ${time} Uhr`;
}
