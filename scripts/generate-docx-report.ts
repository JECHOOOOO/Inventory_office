import fs from 'node:fs/promises';
import path from 'node:path';
import { Packer } from 'docx';
import sharp from 'sharp';
import type { Drawer, InventoryItem, ItemStatus } from '../src/types/inventory';
import {
  buildInventoryDocxDocument,
  type NormalizedDocxPhoto,
} from '../src/utils/docxReportBuilder';

const PROJECT_ID = 'inventoryoffice-dfacc';
const FIRESTORE_BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents`;
const WORKSPACE_ROOT = path.resolve(process.cwd());
const PUBLIC_DIR = path.join(WORKSPACE_ROOT, 'public');
const OUTPUT_PATH = path.join(WORKSPACE_ROOT, 'Office_Inventory_Update_Report.docx');

interface FirestoreValue {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  arrayValue?: { values?: FirestoreValue[] };
}

interface FirestoreDoc {
  name: string;
  fields?: Record<string, FirestoreValue>;
}

function getStr(fields: Record<string, FirestoreValue> | undefined, key: string): string {
  return fields?.[key]?.stringValue ?? '';
}

function getNum(fields: Record<string, FirestoreValue> | undefined, key: string): number {
  const f = fields?.[key];
  if (!f) return 0;
  if (typeof f.doubleValue === 'number') return f.doubleValue;
  if (typeof f.integerValue === 'string') return Number(f.integerValue);
  return 0;
}

function getBool(fields: Record<string, FirestoreValue> | undefined, key: string): boolean {
  return Boolean(fields?.[key]?.booleanValue);
}

function getStrArray(fields: Record<string, FirestoreValue> | undefined, key: string): string[] {
  const vals = fields?.[key]?.arrayValue?.values ?? [];
  return vals.map((v) => v.stringValue ?? '').filter(Boolean);
}

async function fetchAllCollection(col: string): Promise<FirestoreDoc[]> {
  const docs: FirestoreDoc[] = [];
  let pageToken = '';

  while (true) {
    const url = new URL(`${FIRESTORE_BASE}/${col}`);
    url.searchParams.set('pageSize', '300');
    if (pageToken) url.searchParams.set('pageToken', pageToken);

    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Firestore GET ${col} failed: ${res.status} ${res.statusText}`);
    }
    const json = (await res.json()) as { documents?: FirestoreDoc[]; nextPageToken?: string };
    if (json.documents) {
      docs.push(...json.documents);
    }
    if (!json.nextPageToken) break;
    pageToken = json.nextPageToken;
  }

  return docs;
}

async function fetchPhotoDataUrl(photoId: string): Promise<string | null> {
  const url = `${FIRESTORE_BASE}/photos/${encodeURIComponent(photoId)}`;
  const res = await fetch(url);
  if (!res.ok) return null;
  const doc = (await res.json()) as FirestoreDoc;
  return getStr(doc.fields, 'dataUrl') || null;
}

async function decodeAndNormalizePhoto(dataUrl: string): Promise<NormalizedDocxPhoto | null> {
  let rawBuffer: Buffer;

  if (dataUrl.startsWith('/item-images/')) {
    const rel = dataUrl.replace(/^\/+/, '');
    const filePath = path.join(PUBLIC_DIR, rel);
    rawBuffer = await fs.readFile(filePath);
  } else if (dataUrl.startsWith('data:')) {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return null;
    const base64 = dataUrl.slice(commaIdx + 1);
    rawBuffer = Buffer.from(base64, 'base64');
  } else if (dataUrl.startsWith('http://') || dataUrl.startsWith('https://')) {
    const res = await fetch(dataUrl);
    if (!res.ok) return null;
    rawBuffer = Buffer.from(await res.arrayBuffer());
  } else {
    return null;
  }

  const { data, info } = await sharp(rawBuffer)
    .rotate()
    .resize(720, 720, { fit: 'inside', withoutEnlargement: true })
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: 85, mozjpeg: true })
    .toBuffer({ resolveWithObject: true });

  return {
    bytes: new Uint8Array(data),
    width: info.width,
    height: info.height,
  };
}

async function main() {
  console.log('Fetching live drawers and items from Firestore...');
  const [drawerDocs, itemDocs] = await Promise.all([
    fetchAllCollection('drawers'),
    fetchAllCollection('items'),
  ]);

  const drawers: Drawer[] = drawerDocs.map((d) => ({
    id: getStr(d.fields, 'id') || d.name.split('/').pop()!,
    code: getStr(d.fields, 'code'),
    area: getStr(d.fields, 'area'),
    level: getStr(d.fields, 'level'),
    notes: getStr(d.fields, 'notes'),
    coverPhotoId: getStr(d.fields, 'coverPhotoId') || undefined,
    createdAt: getStr(d.fields, 'createdAt'),
    updatedAt: getStr(d.fields, 'updatedAt'),
  }));

  const items: InventoryItem[] = itemDocs.map((d) => ({
    id: getStr(d.fields, 'id') || d.name.split('/').pop()!,
    drawerId: getStr(d.fields, 'drawerId'),
    name: getStr(d.fields, 'name'),
    quantity: getNum(d.fields, 'quantity'),
    unit: getStr(d.fields, 'unit') || 'pcs',
    status: (getStr(d.fields, 'status') || '=') as ItemStatus,
    notes: getStr(d.fields, 'notes'),
    photoIds: getStrArray(d.fields, 'photoIds'),
    archived: getBool(d.fields, 'archived'),
    archivedAt: getStr(d.fields, 'archivedAt') || undefined,
    updatedBy: getStr(d.fields, 'updatedBy'),
    createdAt: getStr(d.fields, 'createdAt'),
    updatedAt: getStr(d.fields, 'updatedAt'),
  }));

  const activeItems = items.filter((i) => !i.archived);
  const primaryPhotoIds = [...new Set(activeItems.map((i) => i.photoIds[0]).filter(Boolean))];

  console.log(
    `Loaded ${drawers.length} drawers, ${activeItems.length} active items, ${primaryPhotoIds.length} primary photos.`,
  );

  const photoMap = new Map<string, NormalizedDocxPhoto>();
  const normalizedByDataUrl = new Map<string, NormalizedDocxPhoto>();

  const batchSize = 10;
  let fetched = 0;
  for (let i = 0; i < primaryPhotoIds.length; i += batchSize) {
    const slice = primaryPhotoIds.slice(i, i + batchSize);
    await Promise.all(
      slice.map(async (pid) => {
        const dataUrl = await fetchPhotoDataUrl(pid);
        if (!dataUrl) return;

        let normalized = normalizedByDataUrl.get(dataUrl);
        if (!normalized) {
          const decoded = await decodeAndNormalizePhoto(dataUrl);
          if (decoded) {
            normalizedByDataUrl.set(dataUrl, decoded);
            normalized = decoded;
          }
        }
        if (normalized) {
          photoMap.set(pid, normalized);
        }
      }),
    );
    fetched += slice.length;
    console.log(`Processed photos: ${fetched}/${primaryPhotoIds.length}`);
  }

  console.log(`Embedded ${photoMap.size}/${primaryPhotoIds.length} normalized JPEG photos.`);

  const doc = buildInventoryDocxDocument(drawers, activeItems, photoMap, {
    preparedBy: 'Jericho',
    includeAllPhotos: false,
  });

  const buffer = await Packer.toBuffer(doc);
  await fs.writeFile(OUTPUT_PATH, buffer);
  console.log(`Saved report: ${OUTPUT_PATH} (${(buffer.length / (1024 * 1024)).toFixed(2)} MB)`);
}

main().catch((err) => {
  console.error('Report generation failed:', err);
  process.exit(1);
});
