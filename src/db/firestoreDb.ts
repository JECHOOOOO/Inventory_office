import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  setDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { createSeedRecords, SEED_ITEM_IMAGE_MAP, SEED_PHOTOS_VERSION } from '../data/seedData';
import { firestoreDb } from '../firebase/config';
import type {
  AppSettings,
  BackupPhotoPayload,
  BugReport,
  Drawer,
  FullBackupPayload,
  InventoryItem,
} from '../types/inventory';
import { blobToDataUrl, compressImageFile } from '../utils/imageCompression';

export interface CloudPhotoDoc {
  id: string;
  dataUrl: string;
  mimeType: string;
  width: number;
  height: number;
  createdAt: string;
}

const COL_DRAWERS = 'drawers';
const COL_ITEMS = 'items';
const COL_PHOTOS = 'photos';
const COL_META = 'meta';
const COL_BUG_REPORTS = 'bugReports';
const META_DOC_ID = 'inventory';

const SETTINGS_STORAGE_KEY = 'drawervault-local-settings-v1';
const MAX_FIRESTORE_DATA_URL_LEN = 800_000;

export function loadLocalSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppSettings>;
      return {
        id: 'singleton',
        updatedBy: typeof parsed.updatedBy === 'string' ? parsed.updatedBy : '',
        seeded: true,
        seedPhotosVersion: SEED_PHOTOS_VERSION,
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return {
    id: 'singleton',
    updatedBy: '',
    seeded: true,
    seedPhotosVersion: SEED_PHOTOS_VERSION,
  };
}

export function saveLocalSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage write errors
  }
}

function cleanDrawerForFirestore(drawer: Drawer): Record<string, unknown> {
  const docData: Record<string, unknown> = {
    id: drawer.id,
    code: drawer.code,
    area: drawer.area,
    level: drawer.level,
    notes: drawer.notes,
    createdAt: drawer.createdAt,
    updatedAt: drawer.updatedAt,
  };
  if (drawer.coverPhotoId) {
    docData.coverPhotoId = drawer.coverPhotoId;
  }
  return docData;
}

function cleanItemForFirestore(item: InventoryItem): Record<string, unknown> {
  const docData: Record<string, unknown> = {
    id: item.id,
    drawerId: item.drawerId,
    name: item.name,
    quantity: item.quantity,
    unit: item.unit,
    status: item.status,
    notes: item.notes,
    photoIds: item.photoIds.slice(0, 3),
    archived: Boolean(item.archived),
    updatedBy: item.updatedBy,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
  if (item.archivedAt) {
    docData.archivedAt = item.archivedAt;
  }
  return docData;
}

export async function compressImageToCloudPhoto(
  id: string,
  file: File,
): Promise<CloudPhotoDoc> {
  let compressed = await compressImageFile(file, 960, 0.78);
  let dataUrl = await blobToDataUrl(compressed.blob);

  if (dataUrl.length > MAX_FIRESTORE_DATA_URL_LEN) {
    compressed = await compressImageFile(file, 680, 0.65);
    dataUrl = await blobToDataUrl(compressed.blob);
  }

  if (dataUrl.length > 930_000) {
    compressed = await compressImageFile(file, 480, 0.55);
    dataUrl = await blobToDataUrl(compressed.blob);
  }

  return {
    id,
    dataUrl,
    mimeType: compressed.mimeType,
    width: compressed.width,
    height: compressed.height,
    createdAt: new Date().toISOString(),
  };
}

export async function ensureFirestoreSeeded(): Promise<void> {
  const metaRef = doc(firestoreDb, COL_META, META_DOC_ID);
  const metaSnap = await getDoc(metaRef);
  if (metaSnap.exists() && metaSnap.data()?.seeded === true) {
    return;
  }

  // Double-check if drawers already exist before seeding
  const existingDrawers = await getDocs(collection(firestoreDb, COL_DRAWERS));
  if (!existingDrawers.empty) {
    await setDoc(metaRef, {
      seeded: true,
      seedVersion: SEED_PHOTOS_VERSION,
      updatedAt: new Date().toISOString(),
    });
    return;
  }

  await seedFirestoreRecords();
}

async function seedFirestoreRecords(): Promise<void> {
  const now = new Date().toISOString();
  const { drawers, items } = createSeedRecords();
  const batch = writeBatch(firestoreDb);

  for (const drawer of drawers) {
    batch.set(doc(firestoreDb, COL_DRAWERS, drawer.id), cleanDrawerForFirestore(drawer));
  }

  for (const item of items) {
    const imagePath = SEED_ITEM_IMAGE_MAP[item.id];
    let photoIds: string[] = [];
    if (imagePath) {
      const photoId = `seed-photo-${item.id}`;
      photoIds = [photoId];
      const photoDoc: CloudPhotoDoc = {
        id: photoId,
        dataUrl: imagePath,
        mimeType: 'image/jpeg',
        width: 0,
        height: 0,
        createdAt: now,
      };
      batch.set(doc(firestoreDb, COL_PHOTOS, photoId), photoDoc);
    }

    batch.set(
      doc(firestoreDb, COL_ITEMS, item.id),
      cleanItemForFirestore({ ...item, photoIds }),
    );
  }

  batch.set(doc(firestoreDb, COL_META, META_DOC_ID), {
    seeded: true,
    seedVersion: SEED_PHOTOS_VERSION,
    updatedAt: now,
  });

  await batch.commit();
}

export function subscribeDrawers(
  onData: (drawers: Drawer[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  return onSnapshot(
    collection(firestoreDb, COL_DRAWERS),
    (snapshot) => {
      const drawers = snapshot.docs
        .map((d) => d.data() as Drawer)
        .sort((a, b) => a.code.localeCompare(b.code));
      onData(drawers);
    },
    (err) => onError(err),
  );
}

export function subscribeItems(
  onData: (items: InventoryItem[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  return onSnapshot(
    collection(firestoreDb, COL_ITEMS),
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => d.data() as InventoryItem)
        .sort((a, b) => a.id.localeCompare(b.id));
      onData(items);
    },
    (err) => onError(err),
  );
}

export async function putCloudDrawer(drawer: Drawer): Promise<void> {
  await setDoc(doc(firestoreDb, COL_DRAWERS, drawer.id), cleanDrawerForFirestore(drawer));
}

export async function deleteCloudDrawer(drawerId: string): Promise<void> {
  await deleteDoc(doc(firestoreDb, COL_DRAWERS, drawerId));
}

export async function putCloudItem(item: InventoryItem): Promise<void> {
  await setDoc(doc(firestoreDb, COL_ITEMS, item.id), cleanItemForFirestore(item));
}

export async function deleteCloudItem(itemId: string): Promise<void> {
  await deleteDoc(doc(firestoreDb, COL_ITEMS, itemId));
}

export async function putCloudPhoto(photo: CloudPhotoDoc): Promise<void> {
  await setDoc(doc(firestoreDb, COL_PHOTOS, photo.id), photo);
}

export async function getCloudPhoto(photoId: string): Promise<CloudPhotoDoc | null> {
  const snap = await getDoc(doc(firestoreDb, COL_PHOTOS, photoId));
  return snap.exists() ? (snap.data() as CloudPhotoDoc) : null;
}

export async function deleteCloudPhoto(photoId: string): Promise<void> {
  await deleteDoc(doc(firestoreDb, COL_PHOTOS, photoId));
}

export async function deleteCloudPhotos(photoIds: string[]): Promise<void> {
  if (photoIds.length === 0) return;
  const batch = writeBatch(firestoreDb);
  for (const id of photoIds) {
    batch.delete(doc(firestoreDb, COL_PHOTOS, id));
  }
  await batch.commit();
}

export async function putCloudBulk(drawers: Drawer[], items: InventoryItem[]): Promise<void> {
  const chunkSize = 400;
  const ops: Array<() => void> = [];
  let batch = writeBatch(firestoreDb);
  let count = 0;

  const commitBatch = async () => {
    if (count > 0) {
      await batch.commit();
      batch = writeBatch(firestoreDb);
      count = 0;
    }
  };

  for (const drawer of drawers) {
    batch.set(doc(firestoreDb, COL_DRAWERS, drawer.id), cleanDrawerForFirestore(drawer));
    count += 1;
    if (count >= chunkSize) await commitBatch();
  }

  for (const item of items) {
    batch.set(doc(firestoreDb, COL_ITEMS, item.id), cleanItemForFirestore(item));
    count += 1;
    if (count >= chunkSize) await commitBatch();
  }

  void ops;
  await commitBatch();
}

export async function getCloudPhotoStats(): Promise<{ count: number; totalBytes: number }> {
  const snap = await getDocs(collection(firestoreDb, COL_PHOTOS));
  let totalBytes = 0;
  for (const d of snap.docs) {
    const data = d.data() as CloudPhotoDoc;
    totalBytes += data.dataUrl ? data.dataUrl.length : 0;
  }
  return { count: snap.size, totalBytes };
}

async function clearCollectionDocs(colName: string): Promise<void> {
  const snap = await getDocs(collection(firestoreDb, colName));
  if (snap.empty) return;
  let batch = writeBatch(firestoreDb);
  let count = 0;
  for (const d of snap.docs) {
    batch.delete(d.ref);
    count += 1;
    if (count >= 400) {
      await batch.commit();
      batch = writeBatch(firestoreDb);
      count = 0;
    }
  }
  if (count > 0) {
    await batch.commit();
  }
}

export async function resetFirestoreToSeed(): Promise<void> {
  await Promise.all([
    clearCollectionDocs(COL_DRAWERS),
    clearCollectionDocs(COL_ITEMS),
    clearCollectionDocs(COL_PHOTOS),
  ]);
  await seedFirestoreRecords();
}

export async function exportFirestoreBackupJson(): Promise<FullBackupPayload> {
  const [drawersSnap, itemsSnap, photosSnap] = await Promise.all([
    getDocs(collection(firestoreDb, COL_DRAWERS)),
    getDocs(collection(firestoreDb, COL_ITEMS)),
    getDocs(collection(firestoreDb, COL_PHOTOS)),
  ]);

  const drawers = drawersSnap.docs.map((d) => d.data() as Drawer);
  const items = itemsSnap.docs.map((d) => d.data() as InventoryItem);
  const photos: BackupPhotoPayload[] = photosSnap.docs.map((d) => {
    const p = d.data() as CloudPhotoDoc;
    return {
      id: p.id,
      dataUrl: p.dataUrl,
      mimeType: p.mimeType,
      width: p.width,
      height: p.height,
      createdAt: p.createdAt,
    };
  });

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    settings: loadLocalSettings(),
    drawers,
    items,
    photos,
  };
}

export async function importFirestoreBackupJson(
  payload: FullBackupPayload,
  mode: 'replace' | 'merge',
): Promise<void> {
  if (!payload || payload.version !== 1 || !Array.isArray(payload.drawers) || !Array.isArray(payload.items)) {
    throw new Error('Invalid backup file format.');
  }

  if (mode === 'replace') {
    await Promise.all([
      clearCollectionDocs(COL_DRAWERS),
      clearCollectionDocs(COL_ITEMS),
      clearCollectionDocs(COL_PHOTOS),
    ]);
  }

  let batch = writeBatch(firestoreDb);
  let count = 0;
  const flush = async () => {
    if (count > 0) {
      await batch.commit();
      batch = writeBatch(firestoreDb);
      count = 0;
    }
  };

  for (const drawer of payload.drawers) {
    batch.set(doc(firestoreDb, COL_DRAWERS, drawer.id), cleanDrawerForFirestore(drawer));
    count += 1;
    if (count >= 300) await flush();
  }

  for (const item of payload.items) {
    batch.set(doc(firestoreDb, COL_ITEMS, item.id), cleanItemForFirestore(item));
    count += 1;
    if (count >= 300) await flush();
  }

  for (const photo of payload.photos ?? []) {
    const photoDoc: CloudPhotoDoc = {
      id: photo.id,
      dataUrl: photo.dataUrl,
      mimeType: photo.mimeType || 'image/jpeg',
      width: photo.width || 0,
      height: photo.height || 0,
      createdAt: photo.createdAt || new Date().toISOString(),
    };
    batch.set(doc(firestoreDb, COL_PHOTOS, photo.id), photoDoc);
    count += 1;
    if (count >= 100) await flush();
  }

  batch.set(doc(firestoreDb, COL_META, META_DOC_ID), {
    seeded: true,
    seedVersion: SEED_PHOTOS_VERSION,
    updatedAt: new Date().toISOString(),
  });
  count += 1;
  await flush();
}

function cleanBugReportForFirestore(report: BugReport): Record<string, unknown> {
  const docData: Record<string, unknown> = {
    id: report.id,
    screen: report.screen,
    whatWentWrong: report.whatWentWrong,
    whatShouldHappen: report.whatShouldHappen,
    whatDidYouTap: report.whatDidYouTap,
    frequency: report.frequency,
    screenshotIds: report.screenshotIds.slice(0, 4),
    attachments: report.attachments.slice(0, 3),
    status: report.status,
    reportedBy: report.reportedBy,
    deviceInfo: report.deviceInfo,
    createdAt: report.createdAt,
    updatedAt: report.updatedAt,
  };
  if (report.jerichoNote) {
    docData.jerichoNote = report.jerichoNote;
  }
  return docData;
}

export function subscribeBugReports(
  onData: (reports: BugReport[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  return onSnapshot(
    collection(firestoreDb, COL_BUG_REPORTS),
    (snapshot) => {
      const reports = snapshot.docs
        .map((d) => d.data() as BugReport)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(reports);
    },
    (err) => onError(err),
  );
}

export async function putCloudBugReport(report: BugReport): Promise<void> {
  await setDoc(doc(firestoreDb, COL_BUG_REPORTS, report.id), cleanBugReportForFirestore(report));
}

export async function deleteCloudBugReport(reportId: string): Promise<void> {
  await deleteDoc(doc(firestoreDb, COL_BUG_REPORTS, reportId));
}
