type Lang = 'he' | 'en';

/** "YYYY-MM-DD" → "ו׳, 5 בדצמ׳" / "Fri, 5 Dec" (the date as written, no timezone shift). */
export function fmtDate(iso: string, lang: Lang, withWeekday = true): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString(lang === 'he' ? 'he-IL' : 'en-GB', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    ...(withWeekday ? { weekday: 'short' as const } : {}),
  });
}

/** Today in the browser's timezone, "YYYY-MM-DD". */
export function localTodayIso(): string {
  const now = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}
