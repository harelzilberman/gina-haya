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

/** An instant's date in the browser's timezone, "YYYY-MM-DD". */
export function localIsoOf(at: number | Date): string {
  const d = new Date(at);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Today in the browser's timezone, "YYYY-MM-DD". */
export function localTodayIso(): string {
  return localIsoOf(Date.now());
}
