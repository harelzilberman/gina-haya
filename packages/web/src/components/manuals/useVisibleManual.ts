import { useEffect, useState } from 'react';
import type { ManualListItem } from '@gina-haya/shared';
import { manualsApi } from '../../api/manuals';
import { useAuthStore } from '../../stores/authStore';

// The manuals the viewer may see (drafts: admin only), fetched once per token.
const listCache = new Map<string, Promise<ManualListItem[]>>();

export function visibleManuals(token: string | undefined): Promise<ManualListItem[]> {
  const key = token ?? '';
  let p = listCache.get(key);
  if (!p) {
    p = manualsApi.list(token);
    listCache.set(key, p);
    p.catch(() => listCache.delete(key));
  }
  return p;
}

/** The manual's list entry if the viewer may open it; null while loading or when hidden. */
export function useVisibleManual(slug: string | null): ManualListItem | null {
  const token = useAuthStore(s => s.session?.access_token);
  const [entry, setEntry] = useState<ManualListItem | null>(null);
  useEffect(() => {
    if (!slug) { setEntry(null); return; }
    let alive = true;
    visibleManuals(token)
      .then(list => { if (alive) setEntry(list.find(m => m.slug === slug) ?? null); })
      .catch(() => { if (alive) setEntry(null); });
    return () => { alive = false; };
  }, [slug, token]);
  return entry;
}
