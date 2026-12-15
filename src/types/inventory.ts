export type ItemStatus = '=' | '+' | '-' | '*';

export interface Drawer {
  id: string;
  code: string;
  area: string;
  level: string;
  notes: string;
  coverPhotoId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface InventoryItem {
  id: string;
  drawerId: string;
  name: string;
  quantity: number;
  unit: string;
  status: ItemStatus;
  notes: string;
  photoIds: string[];
  archived: boolean;
  archivedAt?: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface PhotoRecord {
  id: string;
  blob: Blob;
  mimeType: string;
  width: number;
  height: number;
  createdAt: string;
}

export interface AppSettings {
  id: 'singleton';
  updatedBy: string;
  seeded: boolean;
  seedPhotosVersion?: number;
}

export interface ParsedDrawerBlock {
  code: string;
  area: string;
  level: string;
  items: Array<{
    name: string;
    quantity: number;
    unit: string;
    status: ItemStatus;
  }>;
}

export interface BackupPhotoPayload {
  id: string;
  dataUrl: string;
  mimeType: string;
  width: number;
  height: number;
  createdAt: string;
}

export interface FullBackupPayload {
  version: 1;
  exportedAt: string;
  settings: AppSettings;
  drawers: Drawer[];
  items: InventoryItem[];
  photos: BackupPhotoPayload[];
}
