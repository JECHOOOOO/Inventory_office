import {
  Archive,
  ArrowRightLeft,
  Camera,
  Loader2,
  Minus,
  Pencil,
  Plus,
} from 'lucide-react';
import { useId, useState, type ChangeEvent } from 'react';
import { MAX_PHOTOS_PER_ITEM, STATUS_META } from '../constants/legend';
import type { InventoryItem, ItemStatus } from '../types/inventory';
import { PhotoThumbnail } from './PhotoThumbnail';
import { StatusBadge } from './StatusBadge';
import { StatusPicker } from './StatusPicker';

interface ItemCardProps {
  item: InventoryItem;
  drawerCode?: string;
  onAdjustQty: (itemId: string, delta: number) => void;
  onChangeStatus: (itemId: string, status: ItemStatus) => void;
  onQuickCameraPhoto: (itemId: string, file: File) => Promise<void>;
  onOpenPhotos: (item: InventoryItem) => void;
  onEdit: (item: InventoryItem) => void;
  onMove: (item: InventoryItem) => void;
  onArchive: (item: InventoryItem) => void;
  onOpenDrawer?: (drawerId: string) => void;
}

function formatShortDate(iso: string): string {
  try {
    const date = new Date(iso);
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(date);
  } catch {
    return '';
  }
}

export function ItemCard({
  item,
  drawerCode,
  onAdjustQty,
  onChangeStatus,
  onQuickCameraPhoto,
  onOpenPhotos,
  onEdit,
  onMove,
  onArchive,
  onOpenDrawer,
}: ItemCardProps) {
  const quickCameraId = useId();
  const [capturing, setCapturing] = useState(false);

  const isUnassign = item.status === '-';
  const canAddMorePhotos = item.photoIds.length < MAX_PHOTOS_PER_ITEM;

  const handleCameraInput = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setCapturing(true);
    try {
      await onQuickCameraPhoto(item.id, file);
    } finally {
      setCapturing(false);
    }
  };

  return (
    <article
      className={`rounded-2xl border p-3.5 shadow-2xs transition ${
        isUnassign
          ? 'border-rose-200 bg-rose-50/40'
          : 'border-slate-200 bg-white hover:border-slate-300'
      }`}
    >
      <div className="flex items-start gap-3">
        <PhotoThumbnail
          photoId={item.photoIds[0]}
          alt={item.name}
          photoCount={item.photoIds.length}
          maxPhotos={MAX_PHOTOS_PER_ITEM}
          onClick={() => onOpenPhotos(item)}
          emptyLabel={`Add or view photos for ${item.name}`}
        />

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusBadge status={item.status} size="xs" />
            {drawerCode && (
              <button
                type="button"
                onClick={() => onOpenDrawer?.(item.drawerId)}
                className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700 transition hover:bg-slate-200"
              >
                {drawerCode}
              </button>
            )}
            {item.photoIds.length === 0 && (
              <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">
                No photo
              </span>
            )}
          </div>

          <h3
            className={`mt-1.5 text-base font-semibold leading-snug break-words ${
              isUnassign ? 'text-rose-900 line-through decoration-rose-400' : 'text-slate-900'
            }`}
          >
            {item.name}
          </h3>

          {item.notes && (
            <p className="mt-1 line-clamp-2 text-xs text-slate-600">{item.notes}</p>
          )}

          <p className="mt-1 text-[11px] text-slate-400">
            {STATUS_META[item.status].label} · {item.updatedBy || 'Local'} · {formatShortDate(item.updatedAt)}
          </p>
        </div>
      </div>

      {/* Controls row: quantity stepper + 1-tap camera + status switcher + actions */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
        {/* Quantity Stepper */}
        <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5">
          <button
            type="button"
            aria-label={`Decrease quantity for ${item.name}`}
            disabled={item.quantity <= 0}
            onClick={() => onAdjustQty(item.id, -1)}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-slate-700 transition hover:bg-white hover:shadow-2xs disabled:opacity-40"
          >
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onEdit(item)}
            title="Edit item details"
            className="min-h-11 px-2.5 text-center text-sm font-bold text-slate-900 tabular-nums hover:text-sky-700"
          >
            {item.quantity}{' '}
            <span className="font-medium text-slate-500">{item.unit}</span>
          </button>
          <button
            type="button"
            aria-label={`Increase quantity for ${item.name}`}
            onClick={() => onAdjustQty(item.id, 1)}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-slate-700 transition hover:bg-white hover:shadow-2xs"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Manual 1-tap status switcher */}
        <StatusPicker
          value={item.status}
          onChange={(next) => onChangeStatus(item.id, next)}
          compact
        />

        {/* Quick Action Buttons */}
        <div className="flex items-center gap-1.5">
          {canAddMorePhotos ? (
            <>
              <input
                id={quickCameraId}
                type="file"
                accept="image/*"
                capture="environment"
                disabled={capturing}
                onChange={handleCameraInput}
                className="visually-hidden"
              />
              <label
                htmlFor={quickCameraId}
                title="Take photo with camera"
                aria-label={`Take photo for ${item.name}`}
                className={`inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 text-xs font-medium text-white transition hover:bg-slate-800 ${
                  capturing ? 'pointer-events-none opacity-60' : ''
                }`}
              >
                {capturing ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Camera className="h-4 w-4" aria-hidden="true" />
                )}
                <span className="hidden sm:inline">Photo</span>
              </label>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onOpenPhotos(item)}
              title="Manage photos (3/3)"
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Camera className="h-4 w-4" aria-hidden="true" />
              <span>3/3</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onEdit(item)}
            aria-label={`Edit ${item.name}`}
            title="Edit item"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onMove(item)}
            aria-label={`Move ${item.name} to another drawer`}
            title="Move to another drawer"
            className={`inline-flex min-h-11 items-center justify-center gap-1 rounded-xl border px-2.5 text-xs font-medium transition ${
              isUnassign
                ? 'border-sky-300 bg-sky-50 text-sky-800 hover:bg-sky-100'
                : 'min-w-11 border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <ArrowRightLeft className="h-4 w-4" aria-hidden="true" />
            {isUnassign && <span>Move</span>}
          </button>

          <button
            type="button"
            onClick={() => onArchive(item)}
            aria-label={`Archive ${item.name}`}
            title="Archive / Remove from drawer"
            className={`inline-flex min-h-11 items-center justify-center gap-1 rounded-xl border px-2.5 text-xs font-medium transition ${
              isUnassign
                ? 'border-rose-300 bg-rose-600 text-white hover:bg-rose-700'
                : 'min-w-11 border-slate-200 bg-white text-slate-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700'
            }`}
          >
            <Archive className="h-4 w-4" aria-hidden="true" />
            {isUnassign && <span>Archive</span>}
          </button>
        </div>
      </div>
    </article>
  );
}
