import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MAX_PHOTOS_PER_ITEM } from '../constants/legend';
import {
  compressImageToCloudPhoto,
  deleteCloudBugReport,
  deleteCloudDrawer,
  deleteCloudItem,
  deleteCloudPhoto,
  deleteCloudPhotos,
  ensureFirestoreSeeded,
  exportFirestoreBackupJson,
  importFirestoreBackupJson,
  loadLocalSettings,
  putCloudBugReport,
  putCloudBulk,
  putCloudDrawer,
  putCloudItem,
  putCloudPhoto,
  resetFirestoreToSeed,
  saveLocalSettings,
  subscribeBugReports,
  subscribeDrawers,
  subscribeItems,
} from '../db/firestoreDb';
import type {
  AppSettings,
  BugAttachment,
  BugFrequency,
  BugReport,
  BugReportStatus,
  Drawer,
  FullBackupPayload,
  InventoryItem,
  ItemStatus,
  ParsedDrawerBlock,
} from '../types/inventory';
import { normalizeDrawerCode, parseDrawerCode } from '../utils/drawerCode';
import { clearPhotoUrlCache, invalidatePhotoUrl, primePhotoUrlCache } from './usePhotoUrl';

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function useInventoryStore() {
  const [drawers, setDrawers] = useState<Drawer[]>([]);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [bugReports, setBugReports] = useState<BugReport[]>([]);
  const [settings, setSettings] = useState<AppSettings>(() => loadLocalSettings());
  const [loading, setLoading] = useState(true);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3200);
  }, []);

  useEffect(() => {
    let active = true;
    let drawersReady = false;
    let itemsReady = false;

    const markReady = () => {
      if (active && drawersReady && itemsReady) {
        setLoading(false);
      }
    };

    ensureFirestoreSeeded().catch((error) => {
      console.error('Firestore seed check failed:', error);
      if (active) {
        setSyncError('Could not connect to Cloud Firestore. Working with local cache.');
      }
    });

    const unsubDrawers = subscribeDrawers(
      (nextDrawers) => {
        if (!active) return;
        setDrawers(nextDrawers);
        setSyncError(null);
        drawersReady = true;
        markReady();
      },
      (err) => {
        console.error('Drawer subscription error:', err);
        if (active) {
          setSyncError(err.message);
          setLoading(false);
        }
      },
    );

    const unsubItems = subscribeItems(
      (nextItems) => {
        if (!active) return;
        setItems(nextItems);
        setSyncError(null);
        itemsReady = true;
        markReady();
      },
      (err) => {
        console.error('Item subscription error:', err);
        if (active) {
          setSyncError(err.message);
          setLoading(false);
        }
      },
    );

    const unsubBugs = subscribeBugReports(
      (nextReports) => {
        if (!active) return;
        setBugReports(nextReports);
      },
      (err) => {
        console.error('Bug reports subscription error:', err);
      },
    );

    return () => {
      active = false;
      unsubDrawers();
      unsubItems();
      unsubBugs();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const activeItems = useMemo(() => items.filter((i) => !i.archived), [items]);
  const archivedItems = useMemo(
    () =>
      items
        .filter((i) => i.archived)
        .sort((a, b) => (b.archivedAt ?? b.updatedAt).localeCompare(a.archivedAt ?? a.updatedAt)),
    [items],
  );

  const actorName = settings.updatedBy.trim() || 'Team Member';

  const createDrawer = useCallback(
    async (input: { code: string; area?: string; level?: string; notes?: string; coverFile?: File | null }) => {
      const parsed = parseDrawerCode(input.code);
      if (!parsed.code) throw new Error('Drawer code is required.');

      const existing = drawers.find((d) => d.code.toUpperCase() === parsed.code);
      if (existing) {
        throw new Error(`Drawer "${parsed.code}" already exists.`);
      }

      const now = new Date().toISOString();
      let coverPhotoId: string | undefined;

      if (input.coverFile) {
        const photoId = createId('photo');
        const photoDoc = await compressImageToCloudPhoto(photoId, input.coverFile);
        await putCloudPhoto(photoDoc);
        primePhotoUrlCache(photoId, photoDoc.dataUrl);
        coverPhotoId = photoId;
      }

      const drawer: Drawer = {
        id: createId('drawer'),
        code: parsed.code,
        area: (input.area?.trim() || parsed.area).toUpperCase(),
        level: (input.level?.trim() || parsed.level).toUpperCase(),
        notes: input.notes?.trim() ?? '',
        coverPhotoId,
        createdAt: now,
        updatedAt: now,
      };

      await putCloudDrawer(drawer);
      showToast(`Added drawer ${drawer.code} (synced online)`);
      return drawer;
    },
    [drawers, showToast],
  );

  const updateDrawer = useCallback(
    async (
      drawerId: string,
      updates: { code: string; area: string; level: string; notes: string },
    ) => {
      const target = drawers.find((d) => d.id === drawerId);
      if (!target) return;

      const normalizedCode = normalizeDrawerCode(updates.code);
      if (!normalizedCode) throw new Error('Drawer code is required.');

      const conflict = drawers.find(
        (d) => d.id !== drawerId && d.code.toUpperCase() === normalizedCode,
      );
      if (conflict) {
        throw new Error(`Drawer "${normalizedCode}" already exists.`);
      }

      const updated: Drawer = {
        ...target,
        code: normalizedCode,
        area: updates.area.trim().toUpperCase(),
        level: updates.level.trim().toUpperCase(),
        notes: updates.notes.trim(),
        updatedAt: new Date().toISOString(),
      };

      await putCloudDrawer(updated);
      showToast(`Updated drawer ${updated.code}`);
    },
    [drawers, showToast],
  );

  const setDrawerCoverPhoto = useCallback(
    async (drawerId: string, file: File | null) => {
      const target = drawers.find((d) => d.id === drawerId);
      if (!target) return;

      const oldPhotoId = target.coverPhotoId;
      let nextCoverPhotoId: string | undefined;

      if (file) {
        const photoId = createId('photo');
        const photoDoc = await compressImageToCloudPhoto(photoId, file);
        await putCloudPhoto(photoDoc);
        primePhotoUrlCache(photoId, photoDoc.dataUrl);
        nextCoverPhotoId = photoId;
      }

      const updated: Drawer = {
        ...target,
        coverPhotoId: nextCoverPhotoId,
        updatedAt: new Date().toISOString(),
      };
      await putCloudDrawer(updated);

      if (oldPhotoId) {
        await deleteCloudPhoto(oldPhotoId);
        invalidatePhotoUrl(oldPhotoId);
      }

      showToast(file ? `Saved cover photo for ${target.code}` : `Removed cover photo for ${target.code}`);
    },
    [drawers, showToast],
  );

  const deleteDrawer = useCallback(
    async (drawerId: string) => {
      const target = drawers.find((d) => d.id === drawerId);
      if (!target) return;

      const drawerItems = items.filter((i) => i.drawerId === drawerId);
      const photoIdsToDelete: string[] = [];
      if (target.coverPhotoId) photoIdsToDelete.push(target.coverPhotoId);
      for (const item of drawerItems) {
        photoIdsToDelete.push(...item.photoIds);
        await deleteCloudItem(item.id);
      }

      await deleteCloudDrawer(drawerId);
      await deleteCloudPhotos(photoIdsToDelete);
      for (const id of photoIdsToDelete) {
        invalidatePhotoUrl(id);
      }

      showToast(`Deleted drawer ${target.code}`);
    },
    [drawers, items, showToast],
  );

  const createItem = useCallback(
    async (input: {
      drawerId: string;
      name: string;
      quantity: number;
      unit: string;
      status: ItemStatus;
      notes: string;
      photoFiles?: File[];
    }) => {
      const now = new Date().toISOString();
      const photoIds: string[] = [];

      if (input.photoFiles && input.photoFiles.length > 0) {
        for (const file of input.photoFiles.slice(0, MAX_PHOTOS_PER_ITEM)) {
          const photoId = createId('photo');
          const photoDoc = await compressImageToCloudPhoto(photoId, file);
          await putCloudPhoto(photoDoc);
          primePhotoUrlCache(photoId, photoDoc.dataUrl);
          photoIds.push(photoId);
        }
      }

      const item: InventoryItem = {
        id: createId('item'),
        drawerId: input.drawerId,
        name: input.name.trim(),
        quantity: Math.max(0, input.quantity),
        unit: input.unit.trim() || 'pcs',
        status: input.status,
        notes: input.notes.trim(),
        photoIds,
        archived: false,
        updatedBy: actorName,
        createdAt: now,
        updatedAt: now,
      };

      await putCloudItem(item);
      showToast(`Added "${item.name}" (synced online)`);
      return item;
    },
    [actorName, showToast],
  );

  const updateItem = useCallback(
    async (
      itemId: string,
      updates: {
        drawerId: string;
        name: string;
        quantity: number;
        unit: string;
        status: ItemStatus;
        notes: string;
      },
    ) => {
      const target = items.find((i) => i.id === itemId);
      if (!target) return;

      const updated: InventoryItem = {
        ...target,
        drawerId: updates.drawerId,
        name: updates.name.trim(),
        quantity: Math.max(0, updates.quantity),
        unit: updates.unit.trim() || 'pcs',
        status: updates.status,
        notes: updates.notes.trim(),
        updatedBy: actorName,
        updatedAt: new Date().toISOString(),
      };

      await putCloudItem(updated);
      showToast(`Saved "${updated.name}"`);
    },
    [items, actorName, showToast],
  );

  const adjustQuantity = useCallback(
    async (itemId: string, delta: number) => {
      const target = items.find((i) => i.id === itemId);
      if (!target) return;
      const nextQty = Math.max(0, target.quantity + delta);
      if (nextQty === target.quantity) return;

      const updated: InventoryItem = {
        ...target,
        quantity: nextQty,
        updatedBy: actorName,
        updatedAt: new Date().toISOString(),
      };

      await putCloudItem(updated);
    },
    [items, actorName],
  );

  const setItemStatus = useCallback(
    async (itemId: string, status: ItemStatus) => {
      const target = items.find((i) => i.id === itemId);
      if (!target || target.status === status) return;

      const updated: InventoryItem = {
        ...target,
        status,
        updatedBy: actorName,
        updatedAt: new Date().toISOString(),
      };

      await putCloudItem(updated);
    },
    [items, actorName],
  );

  const addItemPhoto = useCallback(
    async (itemId: string, file: File) => {
      const target = items.find((i) => i.id === itemId);
      if (!target) return;
      if (target.photoIds.length >= MAX_PHOTOS_PER_ITEM) {
        showToast(`Max ${MAX_PHOTOS_PER_ITEM} photos per item.`);
        return;
      }

      const now = new Date().toISOString();
      const photoId = createId('photo');
      const photoDoc = await compressImageToCloudPhoto(photoId, file);
      await putCloudPhoto(photoDoc);
      primePhotoUrlCache(photoId, photoDoc.dataUrl);

      const updated: InventoryItem = {
        ...target,
        photoIds: [...target.photoIds, photoId],
        updatedBy: actorName,
        updatedAt: now,
      };
      await putCloudItem(updated);
      showToast(`Photo uploaded & synced for "${target.name}"`);
    },
    [items, actorName, showToast],
  );

  const removeItemPhoto = useCallback(
    async (itemId: string, photoId: string) => {
      const target = items.find((i) => i.id === itemId);
      if (!target) return;

      const updated: InventoryItem = {
        ...target,
        photoIds: target.photoIds.filter((id) => id !== photoId),
        updatedBy: actorName,
        updatedAt: new Date().toISOString(),
      };

      await putCloudItem(updated);
      await deleteCloudPhoto(photoId);
      invalidatePhotoUrl(photoId);
      showToast('Photo removed');
    },
    [items, actorName, showToast],
  );

  const moveItem = useCallback(
    async (itemId: string, destinationDrawerId: string) => {
      const target = items.find((i) => i.id === itemId);
      const dest = drawers.find((d) => d.id === destinationDrawerId);
      if (!target || !dest || target.drawerId === destinationDrawerId) return;

      const updated: InventoryItem = {
        ...target,
        drawerId: destinationDrawerId,
        archived: false,
        archivedAt: undefined,
        updatedBy: actorName,
        updatedAt: new Date().toISOString(),
      };
      await putCloudItem(updated);
      showToast(`Moved "${target.name}" to ${dest.code}`);
    },
    [items, drawers, actorName, showToast],
  );

  const archiveItem = useCallback(
    async (itemId: string) => {
      const target = items.find((i) => i.id === itemId);
      if (!target) return;

      const now = new Date().toISOString();
      const updated: InventoryItem = {
        ...target,
        archived: true,
        archivedAt: now,
        updatedBy: actorName,
        updatedAt: now,
      };
      await putCloudItem(updated);
      showToast(`Archived "${target.name}"`);
    },
    [items, actorName, showToast],
  );

  const restoreItem = useCallback(
    async (itemId: string, fallbackDrawerId?: string) => {
      const target = items.find((i) => i.id === itemId);
      if (!target) return;

      const drawerExists = drawers.some((d) => d.id === target.drawerId);
      const nextDrawerId = drawerExists ? target.drawerId : (fallbackDrawerId ?? drawers[0]?.id);
      if (!nextDrawerId) {
        showToast('Create a drawer first before restoring.');
        return;
      }

      const updated: InventoryItem = {
        ...target,
        drawerId: nextDrawerId,
        archived: false,
        archivedAt: undefined,
        updatedBy: actorName,
        updatedAt: new Date().toISOString(),
      };
      await putCloudItem(updated);
      showToast(`Restored "${target.name}"`);
    },
    [items, drawers, actorName, showToast],
  );

  const permanentlyDeleteItem = useCallback(
    async (itemId: string) => {
      const target = items.find((i) => i.id === itemId);
      if (!target) return;

      await deleteCloudItem(itemId);
      await deleteCloudPhotos(target.photoIds);
      for (const id of target.photoIds) {
        invalidatePhotoUrl(id);
      }

      showToast(`Deleted "${target.name}" permanently`);
    },
    [items, showToast],
  );

  const bulkImportParsed = useCallback(
    async (blocks: ParsedDrawerBlock[], options: { skipDuplicates: boolean }) => {
      const now = new Date().toISOString();
      const drawerByCode = new Map(drawers.map((d) => [d.code.toUpperCase(), d]));
      const newDrawers: Drawer[] = [];
      const newItems: InventoryItem[] = [];
      let skippedCount = 0;

      for (const block of blocks) {
        const code = normalizeDrawerCode(block.code);
        if (!code) continue;

        let drawer = drawerByCode.get(code);
        if (!drawer) {
          drawer = {
            id: createId('drawer'),
            code,
            area: block.area.toUpperCase(),
            level: block.level.toUpperCase(),
            notes: '',
            createdAt: now,
            updatedAt: now,
          };
          drawerByCode.set(code, drawer);
          newDrawers.push(drawer);
        }

        for (const parsedItem of block.items) {
          if (options.skipDuplicates) {
            const duplicate = items.some(
              (existing) =>
                !existing.archived &&
                existing.drawerId === drawer!.id &&
                existing.name.trim().toLowerCase() === parsedItem.name.trim().toLowerCase(),
            );
            if (duplicate) {
              skippedCount += 1;
              continue;
            }
          }

          newItems.push({
            id: createId('item'),
            drawerId: drawer.id,
            name: parsedItem.name.trim(),
            quantity: Math.max(0, parsedItem.quantity),
            unit: parsedItem.unit.trim() || 'pcs',
            status: parsedItem.status,
            notes: '',
            photoIds: [],
            archived: false,
            updatedBy: actorName,
            createdAt: now,
            updatedAt: now,
          });
        }
      }

      await putCloudBulk(newDrawers, newItems);

      const parts = [`Imported ${newItems.length} item${newItems.length === 1 ? '' : 's'}`];
      if (newDrawers.length > 0) {
        parts.push(`${newDrawers.length} new drawer${newDrawers.length === 1 ? '' : 's'}`);
      }
      if (skippedCount > 0) {
        parts.push(`${skippedCount} skipped`);
      }
      showToast(parts.join(' · '));
      return { addedItems: newItems.length, addedDrawers: newDrawers.length, skippedCount };
    },
    [drawers, items, actorName, showToast],
  );

  const updateSettings = useCallback(
    async (updatedBy: string) => {
      const next: AppSettings = {
        ...settings,
        id: 'singleton',
        updatedBy: updatedBy.trim(),
        seeded: true,
      };
      saveLocalSettings(next);
      setSettings(next);
      showToast('Name saved');
    },
    [settings, showToast],
  );

  const exportBackup = useCallback(async () => {
    return exportFirestoreBackupJson();
  }, []);

  const importBackup = useCallback(
    async (payload: FullBackupPayload, mode: 'replace' | 'merge') => {
      clearPhotoUrlCache();
      await importFirestoreBackupJson(payload, mode);
      showToast(mode === 'replace' ? 'Backup restored to cloud (replaced all data)' : 'Backup merged to cloud');
    },
    [showToast],
  );

  const resetSeed = useCallback(async () => {
    clearPhotoUrlCache();
    await resetFirestoreToSeed();
    showToast('Reset cloud inventory to initial 3 drawers (27 items)');
  }, [showToast]);

  const createBugReport = useCallback(
    async (input: {
      screen: string;
      whatWentWrong: string;
      whatShouldHappen: string;
      whatDidYouTap: string;
      frequency: BugFrequency;
      screenshotFiles: File[];
      attachments: BugAttachment[];
      deviceInfo: string;
    }) => {
      const now = new Date().toISOString();
      const screenshotIds: string[] = [];

      for (const file of input.screenshotFiles.slice(0, 4)) {
        const photoId = createId('bug-photo');
        const photoDoc = await compressImageToCloudPhoto(photoId, file);
        await putCloudPhoto(photoDoc);
        primePhotoUrlCache(photoId, photoDoc.dataUrl);
        screenshotIds.push(photoId);
      }

      const report: BugReport = {
        id: createId('bug'),
        screen: input.screen.trim(),
        whatWentWrong: input.whatWentWrong.trim(),
        whatShouldHappen: input.whatShouldHappen.trim(),
        whatDidYouTap: input.whatDidYouTap.trim(),
        frequency: input.frequency,
        screenshotIds,
        attachments: input.attachments.slice(0, 3),
        status: 'open',
        reportedBy: actorName,
        deviceInfo: input.deviceInfo,
        createdAt: now,
        updatedAt: now,
      };

      await putCloudBugReport(report);
      showToast('Bug report sent to Jericho!');
      return report;
    },
    [actorName, showToast],
  );

  const updateBugReportStatus = useCallback(
    async (reportId: string, status: BugReportStatus, jerichoNote?: string) => {
      const target = bugReports.find((r) => r.id === reportId);
      if (!target) return;

      const updated: BugReport = {
        ...target,
        status,
        jerichoNote: jerichoNote !== undefined ? jerichoNote.trim() : target.jerichoNote,
        updatedAt: new Date().toISOString(),
      };
      await putCloudBugReport(updated);
      showToast(
        status === 'needs_check'
          ? 'Marked as fixed — waiting for confirmation'
          : status === 'confirmed'
            ? 'Confirmed fixed!'
            : 'Reopened bug report',
      );
    },
    [bugReports, showToast],
  );

  const deleteBugReport = useCallback(
    async (reportId: string) => {
      const target = bugReports.find((r) => r.id === reportId);
      if (!target) return;

      await deleteCloudBugReport(reportId);
      await deleteCloudPhotos(target.screenshotIds);
      for (const pid of target.screenshotIds) {
        invalidatePhotoUrl(pid);
      }
      showToast('Bug report deleted');
    },
    [bugReports, showToast],
  );

  return {
    drawers,
    items,
    activeItems,
    archivedItems,
    bugReports,
    settings,
    loading,
    syncError,
    toast,
    showToast,
    createDrawer,
    updateDrawer,
    setDrawerCoverPhoto,
    deleteDrawer,
    createItem,
    updateItem,
    adjustQuantity,
    setItemStatus,
    addItemPhoto,
    removeItemPhoto,
    moveItem,
    archiveItem,
    restoreItem,
    permanentlyDeleteItem,
    bulkImportParsed,
    updateSettings,
    exportBackup,
    importBackup,
    resetSeed,
    createBugReport,
    updateBugReportStatus,
    deleteBugReport,
  };
}
