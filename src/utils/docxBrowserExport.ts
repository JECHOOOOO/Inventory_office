import { Packer } from 'docx';
import { getCloudPhoto } from '../db/firestoreDb';
import type { Drawer, InventoryItem } from '../types/inventory';
import {
  buildInventoryDocxDocument,
  type DocxReportOptions,
  type NormalizedDocxPhoto,
} from './docxReportBuilder';

async function convertUrlToJpegBytes(
  url: string,
  maxDimension = 720,
  quality = 0.85,
): Promise<NormalizedDocxPhoto | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const naturalW = img.naturalWidth || img.width || 400;
        const naturalH = img.naturalHeight || img.height || 400;
        const scale = Math.min(1, maxDimension / Math.max(naturalW, naturalH));
        const width = Math.max(1, Math.round(naturalW * scale));
        const height = Math.max(1, Math.round(naturalH * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        canvas.toBlob(
          async (blob) => {
            if (!blob) {
              resolve(null);
              return;
            }
            const buffer = await blob.arrayBuffer();
            resolve({
              bytes: new Uint8Array(buffer),
              width,
              height,
            });
          },
          'image/jpeg',
          quality,
        );
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export async function generateInventoryDocxBlob(
  drawers: Drawer[],
  items: InventoryItem[],
  options: DocxReportOptions,
  onProgress?: (loaded: number, total: number) => void,
): Promise<Blob> {
  const drawerIds = new Set(drawers.map((d) => d.id));
  const activeItems = items.filter((i) => !i.archived && drawerIds.has(i.drawerId));

  const photoIdsSet = new Set<string>();
  for (const item of activeItems) {
    const ids = options.includeAllPhotos ? item.photoIds : item.photoIds.slice(0, 1);
    for (const pid of ids) {
      photoIdsSet.add(pid);
    }
  }

  const uniquePhotoIds = [...photoIdsSet];
  const photoMap = new Map<string, NormalizedDocxPhoto>();
  const total = uniquePhotoIds.length;
  let loaded = 0;

  onProgress?.(0, total);

  const batchSize = 6;
  for (let i = 0; i < uniquePhotoIds.length; i += batchSize) {
    const slice = uniquePhotoIds.slice(i, i + batchSize);
    await Promise.all(
      slice.map(async (pid) => {
        try {
          const doc = await getCloudPhoto(pid);
          if (doc?.dataUrl) {
            const converted = await convertUrlToJpegBytes(doc.dataUrl);
            if (converted) {
              photoMap.set(pid, converted);
            }
          }
        } catch {
          // Skip unreadable photo
        } finally {
          loaded += 1;
          onProgress?.(loaded, total);
        }
      }),
    );
  }

  const document = buildInventoryDocxDocument(drawers, activeItems, photoMap, options);
  return Packer.toBlob(document);
}
