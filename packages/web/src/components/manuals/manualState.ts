import { useCallback, useState } from 'react';

// ── Per-manual answers that outlive a step (soil test → compost calculator) ──
//
// Widgets unmount when the player changes step, so answers live here: in
// memory for the session, and in localStorage when it is available (private
// mode / blocked storage → memory only).

const memory = new Map<string, unknown>();
const storageKey = (slug: string, key: string) => `manuals.state.${slug}.${key}`;

export function readManualState<T>(slug: string, key: string): T | undefined {
  const k = storageKey(slug, key);
  if (memory.has(k)) return memory.get(k) as T;
  try {
    const raw = localStorage.getItem(k);
    if (raw != null) {
      const v = JSON.parse(raw) as T;
      memory.set(k, v);
      return v;
    }
  } catch {
    // no storage / bad JSON
  }
  return undefined;
}

export function writeManualState<T>(slug: string, key: string, value: T): void {
  const k = storageKey(slug, key);
  memory.set(k, value);
  try { localStorage.setItem(k, JSON.stringify(value)); } catch { /* private mode */ }
}

export function useManualState<T>(slug: string, key: string, initial: T): [T, (v: T) => void] {
  const [value, setValue] = useState<T>(() => readManualState<T>(slug, key) ?? initial);
  const set = useCallback((v: T) => { writeManualState(slug, key, v); setValue(v); }, [slug, key]);
  return [value, set];
}

/** The ferment's one booked check (FermentCheckBooking). */
export const FERMENT_CHECK_KEY = 'ferment.check';

/** What the soil test leaves for the compost calculator. */
export interface SoilTestState {
  answers: Record<string, string>;
  /** Recommended compost layer (cm), or null. */
  compostCm: number | null;
}
export const SOIL_TEST_KEY = 'soilTest';
