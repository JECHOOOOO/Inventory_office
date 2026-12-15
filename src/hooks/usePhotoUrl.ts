import { useEffect, useState } from 'react';
import { getCloudPhoto } from '../db/firestoreDb';

const urlCache = new Map<string, string>();
const inFlight = new Map<string, Promise<string | null>>();

export function primePhotoUrlCache(photoId: string, dataUrl: string): void {
  urlCache.set(photoId, dataUrl);
}

export function invalidatePhotoUrl(photoId: string): void {
  urlCache.delete(photoId);
}

export function clearPhotoUrlCache(): void {
  urlCache.clear();
  inFlight.clear();
}

async function resolvePhotoUrl(photoId: string): Promise<string | null> {
  const cached = urlCache.get(photoId);
  if (cached) return cached;

  const pending = inFlight.get(photoId);
  if (pending) return pending;

  const promise = getCloudPhoto(photoId)
    .then((record) => {
      if (!record?.dataUrl) return null;
      urlCache.set(photoId, record.dataUrl);
      return record.dataUrl;
    })
    .catch(() => null)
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
