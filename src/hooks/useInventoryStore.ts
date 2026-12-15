import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MAX_PHOTOS_PER_ITEM } from '../constants/legend';
import {
  deleteDrawerRecord,
  deleteItemRecord,
  deletePhoto,
  deletePhotos,
  exportFullBackupJson,
  importFullBackupJson,
  loadInitialState,
  putDrawer,
  putItem,
  putItemsBulk,
  putPhoto,
  putSettings,
  resetToSeed,
} from '../db/inventoryDb';
import type {
  AppSettings,
  Drawer,
  FullBackupPayload,
  InventoryItem,
  ItemStatus,
  ParsedDrawerBlock,
  PhotoRecord,
} from '../types/inventory';
import { normalizeDrawerCode, parseDrawerCode } from '../utils/drawerCode';
import { compressImageFile } from '../utils/imageCompression';
import { clearPhotoUrlCache, invalidatePhotoUrl } from './usePhotoUrl';

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function useInventoryStore() {
  const [drawers, setDrawers] = useState<Drawer[]>([]);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [settings, setSettings] = useState<AppSettings>({
    id: 'singleton',
    updatedBy: '',
    seeded: false,
  });
  const [loading, setLoading] = useState(true);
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
    loadInitialState()
      .then((state) => {
        if (!active) return;
        setDrawers(state.drawers);
        setItems(state.items);
        setSettings(state.settings);
      })
      .catch((error) => {
        console.error('Failed to load inventory DB:', error);
        if (active) showToast('Failed to load local database.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, [showToast]);

  const activeItems = useMemo(() => items.filter((i) => !i.archived), [items]);
  const archivedItems = useMemo(
    () =>
      items
        .filter((i) => i.archived)
        .sort((a, b) => (b.archivedAt ?? b.updatedAt).localeCompare(a.archivedAt ?? a.updatedAt)),
    [items],
  );

  const actorName = settings.updatedBy.trim() || 'Local User';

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
        const compressed = await compressImageFile(input.coverFile);
        const photo: PhotoRecord = {
          id: createId('photo'),
          ...compressed,
          createdAt: now,
        };
        await putPhoto(photo);
        coverPhotoId = photo.id;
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

      await putDrawer(drawer);
      setDrawers((prev) => [...prev, drawer].sort((a, b) => a.code.localeCompare(b.code)));
      showToast(`Added drawer ${drawer.code}`);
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

      await putDrawer(updated);
      setDrawers((prev) =>
        prev.map((d) => (d.id === drawerId ? updated : d)).sort((a, b) => a.code.localeCompare(b.code)),
      );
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
        const compressed = await compressImageFile(file);
        const photo: PhotoRecord = {
          id: createId('photo'),
          ...compressed,
          createdAt: new Date().toISOString(),
        };
        await putPhoto(photo);
        nextCoverPhotoId = photo.id;
      }

      const updated: Drawer = {
        ...target,
        coverPhotoId: nextCoverPhotoId,
        updatedAt: new Date().toISOString(),
      };
      await putDrawer(updated);

      if (oldPhotoId) {
        await deletePhoto(oldPhotoId);
        invalidatePhotoUrl(oldPhotoId);
      }

      setDrawers((prev) => prev.map((d) => (d.id === drawerId ? updated : d)));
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
        await deleteItemRecord(item.id);
      }

      await deleteDrawerRecord(drawerId);
      await deletePhotos(photoIdsToDelete);
      for (const id of photoIdsToDelete) {
        invalidatePhotoUrl(id);
      }

      setDrawers((prev) => prev.filter((d) => d.id !== drawerId));
      setItems((prev) => prev.filter((i) => i.drawerId !== drawerId));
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
          const compressed = await compressImageFile(file);
          const photo: PhotoRecord = {
            id: createId('photo'),
            ...compressed,
            createdAt: now,
          };
          await putPhoto(photo);
          photoIds.push(photo.id);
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

      await putItem(item);
      setItems((prev) => [item, ...prev]);
      showToast(`Added "${item.name}"`);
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

      await putItem(updated);
      setItems((prev) => prev.map((i) => (i.id === itemId ? updated : i)));
      showToast(`Saved "${updated.name}"`);
    },
    [items, actorName, showToast],
  );

  // Manual status only: adjusting quantity NEVER auto-changes item.status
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

      await putItem(updated);
      setItems((prev) => prev.map((i) => (i.id === itemId ? updated : i)));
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

      await putItem(updated);
      setItems((prev) => prev.map((i) => (i.id === itemId ? updated : i)));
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
      const compressed = await compressImageFile(file);
      const photo: PhotoRecord = {
        id: createId('photo'),
        ...compressed,
        createdAt: now,
      };
      await putPhoto(photo);

      const updated: InventoryItem = {
        ...target,
        photoIds: [...target.photoIds, photo.id],
        updatedBy: actorName,
        updatedAt: now,
      };
      await putItem(updated);
      setItems((prev) => prev.map((i) => (i.id === itemId ? updated : i)));
      showToast(`Photo saved for "${target.name}"`);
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

      await putItem(updated);
      await deletePhoto(photoId);
      invalidatePhotoUrl(photoId);
      setItems((prev) => prev.map((i) => (i.id === itemId ? updated : i)));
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
      await putItem(updated);
      setItems((prev) => prev.map((i) => (i.id === itemId ? updated : i)));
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
      await putItem(updated);
      setItems((prev) => prev.map((i) => (i.id === itemId ? updated : i)));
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
      await putItem(updated);
      setItems((prev) => prev.map((i) => (i.id === itemId ? updated : i)));
      showToast(`Restored "${target.name}"`);
    },
    [items, drawers, actorName, showToast],
  );

  const permanentlyDeleteItem = useCallback(
    async (itemId: string) => {
      const target = items.find((i) => i.id === itemId);
      if (!target) return;

      await deleteItemRecord(itemId);
      await deletePhotos(target.photoIds);
      for (const id of target.photoIds) {
        invalidatePhotoUrl(id);
      }

      setItems((prev) => prev.filter((i) => i.id !== itemId));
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

      await putItemsBulk(newDrawers, newItems);

      if (newDrawers.length > 0) {
        setDrawers((prev) => [...prev, ...newDrawers].sort((a, b) => a.code.localeCompare(b.code)));
      }
      if (newItems.length > 0) {
        setItems((prev) => [...newItems, ...prev]);
      }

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
      await putSettings(next);
      setSettings(next);
      showToast('Settings saved');
    },
    [settings, showToast],
  );

  const exportBackup = useCallback(async () => {
    return exportFullBackupJson();
  }, []);

  const importBackup = useCallback(
    async (payload: FullBackupPayload, mode: 'replace' | 'merge') => {
      clearPhotoUrlCache();
      const state = await importFullBackupJson(payload, mode);
      setDrawers(state.drawers);
      setItems(state.items);
      setSettings(state.settings);
      showToast(mode === 'replace' ? 'Backup restored (replaced all data)' : 'Backup merged into inventory');
    },
    [showToast],
  );

  const resetSeed = useCallback(async () => {
    clearPhotoUrlCache();
    const state = await resetToSeed();
    setDrawers(state.drawers);
    setItems(state.items);
    setSettings(state.settings);
    showToast('Reset to initial 3 drawers (27 items)');
  }, [showToast]);

  return {
    drawers,
    items,
    activeItems,
    archivedItems,
    settings,
    loading,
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
  };
}
