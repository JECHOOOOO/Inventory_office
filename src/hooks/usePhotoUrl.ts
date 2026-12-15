import { useEffect, useState } from 'react';
import { getPhoto } from '../db/inventoryDb';

const urlCache = new Map<string, string>();
const inFlight = new Map<string, Promise<string | null>>();

export function invalidatePhotoUrl(photoId: string): void {
  const existing = urlCache.get(photoId);
  if (existing) {
    URL.revokeObjectURL(existing);
    urlCache.delete(photoId);
  }
}

export function clearPhotoUrlCache(): void {
  for (const url of urlCache.values()) {
    URL.revokeObjectURL(url);
  }
  urlCache.clear();
  inFlight.clear();
}

async function resolvePhotoUrl(photoId: string): Promise<string | null> {
  const cached = urlCache.get(photoId);
  if (cached) return cached;

  const pending = inFlight.get(photoId);
  if (pending) return pending;

  const promise = getPhoto(photoId)
    .then((record) => {
      if (!record?.blob) return null;
      const objectUrl = URL.createObjectURL(record.blob);
      urlCache.set(photoId, objectUrl);
      return objectUrl;
    })
    .finally(() => {
      inFlight.delete(photoId);
    });

  inFlight.set(photoId, promise);
  return promise;
}

export function usePhotoUrl(photoId?: string): string | null {
  const [url, setUrl] = useState<string | null>(() => (photoId ? (urlCache.get(photoId) ?? null) : null));

  useEffect(() => {
    if (!photoId) {
      setUrl(null);
      return;
    }

    const cached = urlCache.get(photoId);
    if (cached) {
      setUrl(cached);
      return;
    }

    let cancelled = false;
    resolvePhotoUrl(photoId).then((resolved) => {
      if (!cancelled) {
        setUrl(resolved);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [photoId]);

  return url;
}
