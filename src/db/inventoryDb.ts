import { createSeedRecords, SEED_ITEM_IMAGE_MAP, SEED_PHOTOS_VERSION } from '../data/seedData';
import type {
  AppSettings,
  BackupPhotoPayload,
  Drawer,
  FullBackupPayload,
  InventoryItem,
  PhotoRecord,
} from '../types/inventory';
import {
  blobToDataUrl,
  compressImageFile,
  dataUrlToBlob,
  type CompressedImageResult,
} from '../utils/imageCompression';

const DB_NAME = 'drawervault-inventory-db';
const DB_VERSION = 1;

const STORE_DRAWERS = 'drawers';
const STORE_ITEMS = 'items';
const STORE_PHOTOS = 'photos';
const STORE_SETTINGS = 'settings';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_DRAWERS)) {
        db.createObjectStore(STORE_DRAWERS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_ITEMS)) {
        const itemsStore = db.createObjectStore(STORE_ITEMS, { keyPath: 'id' });
        itemsStore.createIndex('by_drawerId', 'drawerId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_PHOTOS)) {
        db.createObjectStore(STORE_PHOTOS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
        db.createObjectStore(STORE_SETTINGS, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error('Failed to open IndexedDB.'));
    };
  });

  return dbPromise;
}

function reqToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed.'));
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed.'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted.'));
  });
}

async function fetchAndCompressSeedImage(url: string): Promise<CompressedImageResult | null> {
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const rawBlob = await response.blob();
    const filename = url.split('/').pop() || 'seed-item.jpeg';
    try {
      const file = new File([rawBlob], filename, { type: rawBlob.type || 'image/jpeg' });
      return await compressImageFile(file, 1200, 0.82);
    } catch {
      return {
        blob: rawBlob,
        mimeType: rawBlob.type || 'image/jpeg',
        width: 0,
        height: 0,
      };
    }
  } catch {
    return null;
  }
}

async function hydrateSeedPhotosIfNeeded(
  items: InventoryItem[],
  settings: AppSettings,
): Promise<{ items: InventoryItem[]; settings: AppSettings }> {
  if ((settings.seedPhotosVersion ?? 0) >= SEED_PHOTOS_VERSION) {
    return { items, settings };
  }

  const targets = items.filter(
    (item) => Boolean(SEED_ITEM_IMAGE_MAP[item.id]) && item.photoIds.length === 0,
  );

  const uniqueUrls = [...new Set(targets.map((item) => SEED_ITEM_IMAGE_MAP[item.id]))];
  const encodedByUrl = new Map<string, CompressedImageResult | null>();

  // Fetch & compress unique images in parallel batches of 4
  const batchSize = 4;
  for (let i = 0; i < uniqueUrls.length; i += batchSize) {
    const slice = uniqueUrls.slice(i, i + batchSize);
    const results = await Promise.all(slice.map((url) => fetchAndCompressSeedImage(url)));
    slice.forEach((url, idx) => {
      encodedByUrl.set(url, results[idx]);
    });
  }

  const now = new Date().toISOString();
  const photosToStore: PhotoRecord[] = [];
  const updatedItemsMap = new Map<string, InventoryItem>();
  let allSucceeded = true;

  for (const item of targets) {
    const url = SEED_ITEM_IMAGE_MAP[item.id];
    const encoded = encodedByUrl.get(url);
    if (!encoded) {
      allSucceeded = false;
      continue;
    }

    const photoId = `seed-photo-${item.id}`;
    photosToStore.push({
      id: photoId,
      blob: encoded.blob,
      mimeType: encoded.mimeType,
      width: encoded.width,
      height: encoded.height,
      createdAt: now,
    });

    updatedItemsMap.set(item.id, {
      ...item,
      photoIds: [photoId],
    });
  }

  const nextSettings: AppSettings = allSucceeded
    ? { ...settings, seedPhotosVersion: SEED_PHOTOS_VERSION }
    : settings;

  if (photosToStore.length > 0 || allSucceeded) {
    const db = await openDb();
    const tx = db.transaction([STORE_PHOTOS, STORE_ITEMS, STORE_SETTINGS], 'readwrite');
    const photoStore = tx.objectStore(STORE_PHOTOS);
    const itemStore = tx.objectStore(STORE_ITEMS);
    const settingsStore = tx.objectStore(STORE_SETTINGS);

    for (const photo of photosToStore) {
      photoStore.put(photo);
    }
    for (const item of updatedItemsMap.values()) {
      itemStore.put(item);
    }
    settingsStore.put(nextSettings);
    await txDone(tx);
  }

  const nextItems = items.map((item) => updatedItemsMap.get(item.id) ?? item);
  return { items: nextItems, settings: nextSettings };
}

export async function loadInitialState(): Promise<{
  drawers: Drawer[];
  items: InventoryItem[];
  settings: AppSettings;
}> {
  const db = await openDb();
  const tx = db.transaction([STORE_DRAWERS, STORE_ITEMS, STORE_SETTINGS], 'readonly');
  const [drawers, items, rawSettings] = await Promise.all([
    reqToPromise<Drawer[]>(tx.objectStore(STORE_DRAWERS).getAll()),
    reqToPromise<InventoryItem[]>(tx.objectStore(STORE_ITEMS).getAll()),
    reqToPromise<AppSettings | undefined>(tx.objectStore(STORE_SETTINGS).get('singleton')),
  ]);
  await txDone(tx);

  if (!rawSettings?.seeded && drawers.length === 0 && items.length === 0) {
    return resetToSeed();
  }

  const baseSettings: AppSettings = rawSettings ?? {
    id: 'singleton',
    updatedBy: '',
    seeded: true,
    seedPhotosVersion: 0,
  };

  const hydrated = await hydrateSeedPhotosIfNeeded(items, baseSettings);

  return {
    drawers: drawers.sort((a, b) => a.code.localeCompare(b.code)),
    items: hydrated.items,
    settings: hydrated.settings,
  };
}

export async function resetToSeed(): Promise<{
  drawers: Drawer[];
  items: InventoryItem[];
  settings: AppSettings;
}> {
  const db = await openDb();
  const { drawers, items } = createSeedRecords();

  const existingSettingsTx = db.transaction(STORE_SETTINGS, 'readonly');
  const existingSettings = await reqToPromise<AppSettings | undefined>(
    existingSettingsTx.objectStore(STORE_SETTINGS).get('singleton'),
  );
  await txDone(existingSettingsTx);

  const settings: AppSettings = {
    id: 'singleton',
    updatedBy: existingSettings?.updatedBy ?? '',
    seeded: true,
    seedPhotosVersion: 0,
  };

  const tx = db.transaction([STORE_DRAWERS, STORE_ITEMS, STORE_PHOTOS, STORE_SETTINGS], 'readwrite');
  const drawerStore = tx.objectStore(STORE_DRAWERS);
  const itemStore = tx.objectStore(STORE_ITEMS);
  const photoStore = tx.objectStore(STORE_PHOTOS);
  const settingsStore = tx.objectStore(STORE_SETTINGS);

  drawerStore.clear();
  itemStore.clear();
  photoStore.clear();

  for (const drawer of drawers) {
    drawerStore.put(drawer);
  }
  for (const item of items) {
    itemStore.put(item);
  }
  settingsStore.put(settings);

  await txDone(tx);

  const hydrated = await hydrateSeedPhotosIfNeeded(items, settings);
  return { drawers, items: hydrated.items, settings: hydrated.settings };
}

export async function putDrawer(drawer: Drawer): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_DRAWERS, 'readwrite');
  tx.objectStore(STORE_DRAWERS).put(drawer);
  await txDone(tx);
}

export async function deleteDrawerRecord(drawerId: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_DRAWERS, 'readwrite');
  tx.objectStore(STORE_DRAWERS).delete(drawerId);
  await txDone(tx);
}

export async function putItem(item: InventoryItem): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_ITEMS, 'readwrite');
  tx.objectStore(STORE_ITEMS).put(item);
  await txDone(tx);
}

export async function putItemsBulk(drawers: Drawer[], items: InventoryItem[]): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([STORE_DRAWERS, STORE_ITEMS], 'readwrite');
  const drawerStore = tx.objectStore(STORE_DRAWERS);
  const itemStore = tx.objectStore(STORE_ITEMS);
  for (const drawer of drawers) {
    drawerStore.put(drawer);
  }
  for (const item of items) {
    itemStore.put(item);
  }
  await txDone(tx);
}

export async function deleteItemRecord(itemId: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_ITEMS, 'readwrite');
  tx.objectStore(STORE_ITEMS).delete(itemId);
  await txDone(tx);
}

export async function putPhoto(photo: PhotoRecord): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_PHOTOS, 'readwrite');
  tx.objectStore(STORE_PHOTOS).put(photo);
  await txDone(tx);
}

export async function getPhoto(photoId: string): Promise<PhotoRecord | undefined> {
  const db = await openDb();
  const tx = db.transaction(STORE_PHOTOS, 'readonly');
  const record = await reqToPromise<PhotoRecord | undefined>(tx.objectStore(STORE_PHOTOS).get(photoId));
  await txDone(tx);
  return record;
}

export async function deletePhoto(photoId: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_PHOTOS, 'readwrite');
  tx.objectStore(STORE_PHOTOS).delete(photoId);
  await txDone(tx);
}

export async function deletePhotos(photoIds: string[]): Promise<void> {
  if (photoIds.length === 0) return;
  const db = await openDb();
  const tx = db.transaction(STORE_PHOTOS, 'readwrite');
  const store = tx.objectStore(STORE_PHOTOS);
  for (const id of photoIds) {
    store.delete(id);
  }
  await txDone(tx);
}

export async function getPhotoStats(): Promise<{ count: number; totalBytes: number }> {
  const db = await openDb();
  const tx = db.transaction(STORE_PHOTOS, 'readonly');
  const photos = await reqToPromise<PhotoRecord[]>(tx.objectStore(STORE_PHOTOS).getAll());
  await txDone(tx);
  const totalBytes = photos.reduce((sum, p) => sum + (p.blob?.size ?? 0), 0);
  return { count: photos.length, totalBytes };
}

export async function putSettings(settings: AppSettings): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_SETTINGS, 'readwrite');
  tx.objectStore(STORE_SETTINGS).put(settings);
  await txDone(tx);
}

export async function exportFullBackupJson(): Promise<FullBackupPayload> {
  const db = await openDb();
  const tx = db.transaction([STORE_DRAWERS, STORE_ITEMS, STORE_PHOTOS, STORE_SETTINGS], 'readonly');
  const [drawers, items, photos, rawSettings] = await Promise.all([
    reqToPromise<Drawer[]>(tx.objectStore(STORE_DRAWERS).getAll()),
    reqToPromise<InventoryItem[]>(tx.objectStore(STORE_ITEMS).getAll()),
    reqToPromise<PhotoRecord[]>(tx.objectStore(STORE_PHOTOS).getAll()),
    reqToPromise<AppSettings | undefined>(tx.objectStore(STORE_SETTINGS).get('singleton')),
  ]);
  await txDone(tx);

  const encodedPhotos: BackupPhotoPayload[] = await Promise.all(
    photos.map(async (photo) => ({
      id: photo.id,
      dataUrl: await blobToDataUrl(photo.blob),
      mimeType: photo.mimeType,
      width: photo.width,
      height: photo.height,
      createdAt: photo.createdAt,
    })),
  );

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    settings: rawSettings ?? { id: 'singleton', updatedBy: '', seeded: true },
    drawers,
    items,
    photos: encodedPhotos,
  };
}

export async function importFullBackupJson(
  payload: FullBackupPayload,
  mode: 'replace' | 'merge',
): Promise<{ drawers: Drawer[]; items: InventoryItem[]; settings: AppSettings }> {
  if (!payload || payload.version !== 1 || !Array.isArray(payload.drawers) || !Array.isArray(payload.items)) {
    throw new Error('Invalid backup file format.');
  }

  const decodedPhotos: PhotoRecord[] = await Promise.all(
    (payload.photos ?? []).map(async (photo) => ({
      id: photo.id,
      blob: await dataUrlToBlob(photo.dataUrl),
      mimeType: photo.mimeType || 'image/jpeg',
      width: photo.width || 0,
      height: photo.height || 0,
      createdAt: photo.createdAt || new Date().toISOString(),
    })),
  );

  const db = await openDb();
  const tx = db.transaction([STORE_DRAWERS, STORE_ITEMS, STORE_PHOTOS, STORE_SETTINGS], 'readwrite');
  const drawerStore = tx.objectStore(STORE_DRAWERS);
  const itemStore = tx.objectStore(STORE_ITEMS);
  const photoStore = tx.objectStore(STORE_PHOTOS);
  const settingsStore = tx.objectStore(STORE_SETTINGS);

  if (mode === 'replace') {
    drawerStore.clear();
    itemStore.clear();
    photoStore.clear();
  }

  for (const drawer of payload.drawers) {
    drawerStore.put(drawer);
  }
  for (const item of payload.items) {
    itemStore.put(item);
  }
  for (const photo of decodedPhotos) {
    photoStore.put(photo);
  }
  if (payload.settings) {
    settingsStore.put({ ...payload.settings, id: 'singleton', seeded: true });
  }

  await txDone(tx);
  return loadInitialState();
}
