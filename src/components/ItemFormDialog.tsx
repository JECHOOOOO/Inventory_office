import { Trash2 } from 'lucide-react';
import { useEffect, useId, useState, type FormEvent } from 'react';
import { COMMON_UNITS, MAX_PHOTOS_PER_ITEM, STATUS_META, STATUS_ORDER } from '../constants/legend';
import { usePhotoUrl } from '../hooks/usePhotoUrl';
import type { Drawer, InventoryItem, ItemStatus } from '../types/inventory';
import { CameraCaptureButtons } from './CameraCaptureButtons';
import { ModalDialog } from './ModalDialog';

interface ItemFormDialogProps {
  open: boolean;
  onClose: () => void;
  drawers: Drawer[];
  defaultDrawerId?: string;
  editingItem?: InventoryItem | null;
  onSaveNew: (input: {
    drawerId: string;
    name: string;
    quantity: number;
    unit: string;
    status: ItemStatus;
    notes: string;
    photoFiles: File[];
  }) => Promise<void>;
  onSaveEdit: (
    itemId: string,
    updates: {
      drawerId: string;
      name: string;
      quantity: number;
      unit: string;
      status: ItemStatus;
      notes: string;
    },
  ) => Promise<void>;
  onAddPhotoToExisting: (itemId: string, file: File) => Promise<void>;
  onRemovePhotoFromExisting: (itemId: string, photoId: string) => Promise<void>;
}

function ExistingPhotoTile({
  photoId,
  onRemove,
}: {
  photoId: string;
  onRemove: () => void;
}) {
  const url = usePhotoUrl(photoId);
  return (
    <div className="relative h-20 w-20 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
      {url && <img src={url} alt="Item photo" className="h-full w-full object-cover" />}
      <button
        type="button"
        onClick={onRemove}
        aria-label="Remove photo"
        className="absolute top-1 right-1 inline-flex h-7 w-7 items-center justify-center rounded-lg bg-slate-900/75 text-white hover:bg-rose-600"
      >
        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}

export function ItemFormDialog({
  open,
  onClose,
  drawers,
  defaultDrawerId,
  editingItem,
  onSaveNew,
  onSaveEdit,
  onAddPhotoToExisting,
  onRemovePhotoFromExisting,
}: ItemFormDialogProps) {
  const formId = useId();
  const [name, setName] = useState('');
  const [drawerId, setDrawerId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('pcs');
  const [status, setStatus] = useState<ItemStatus>('*');
  const [notes, setNotes] = useState('');
  const [pendingFiles, setPendingFiles] = useState<Array<{ file: File; previewUrl: string }>>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingItem) {
      setName(editingItem.name);
      setDrawerId(editingItem.drawerId);
      setQuantity(String(editingItem.quantity));
      setUnit(editingItem.unit);
      setStatus(editingItem.status);
      setNotes(editingItem.notes);
      setPendingFiles([]);
    } else {
      setName('');
      setDrawerId(defaultDrawerId || drawers[0]?.id || '');
      setQuantity('1');
      setUnit('pcs');
      setStatus('*');
      setNotes('');
      setPendingFiles([]);
    }
  }, [open, editingItem, defaultDrawerId, drawers]);

  useEffect(() => {
    return () => {
      for (const item of pendingFiles) {
        URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, [pendingFiles]);

  const currentPhotoCount = editingItem
    ? editingItem.photoIds.length
    : pendingFiles.length;

  const handleSelectPhoto = async (file: File) => {
    if (currentPhotoCount >= MAX_PHOTOS_PER_ITEM) return;
    if (editingItem) {
      await onAddPhotoToExisting(editingItem.id, file);
    } else {
      const previewUrl = URL.createObjectURL(file);
      setPendingFiles((prev) => [...prev.slice(0, MAX_PHOTOS_PER_ITEM - 1), { file, previewUrl }]);
    }
  };

  const handleRemovePending = (index: number) => {
    setPendingFiles((prev) => {
      const removed = prev[index];
      if (removed) URL.revokeObjectURL(removed.previewUrl);
      return prev.filter((_, i) => i !== index);
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Item name is required.');
      return;
    }
    if (!drawerId) {
      setError('Please select a drawer.');
      return;
    }

    const parsedQty = Number(quantity);
    if (Number.isNaN(parsedQty) || parsedQty < 0) {
      setError('Quantity must be 0 or greater.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      if (editingItem) {
        await onSaveEdit(editingItem.id, {
          drawerId,
          name: trimmedName,
          quantity: parsedQty,
          unit: unit.trim() || 'pcs',
          status,
          notes,
        });
      } else {
        await onSaveNew({
          drawerId,
          name: trimmedName,
          quantity: parsedQty,
          unit: unit.trim() || 'pcs',
          status,
          notes,
          photoFiles: pendingFiles.map((p) => p.file),
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save item.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={editingItem ? 'Edit Item' : 'Add New Item'}
      subtitle={editingItem ? 'Update item details, status, or photos.' : 'Add an item to a drawer with optional camera photos.'}
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800">
            {error}
          </div>
        )}

        <div>
          <label htmlFor={`${formId}-name`} className="block text-sm font-medium text-slate-700">
            Item Name <span className="text-rose-600" aria-hidden="true">*</span>
          </label>
          <input
            id={`${formId}-name`}
            name="name"
            type="text"
            required
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Supreme C/E Ribbon - size# 9 (36mm)"
            className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-slate-900 focus:border-sky-600 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor={`${formId}-drawer`} className="block text-sm font-medium text-slate-700">
              Drawer <span className="text-rose-600" aria-hidden="true">*</span>
            </label>
            <select
              id={`${formId}-drawer`}
              name="drawerId"
              required
              value={drawerId}
              onChange={(e) => setDrawerId(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-slate-900 focus:border-sky-600 focus:outline-none"
            >
              {drawers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor={`${formId}-qty`} className="block text-sm font-medium text-slate-700">
              Quantity
            </label>
            <input
              id={`${formId}-qty`}
              name="quantity"
              type="text"
              inputMode="decimal"
              required
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor={`${formId}-unit`} className="block text-sm font-medium text-slate-700">
              Unit
            </label>
            <input
              id={`${formId}-unit`}
              name="unit"
              type="text"
              list={`${formId}-units`}
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              placeholder="pcs"
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-slate-900 focus:border-sky-600 focus:outline-none"
            />
            <datalist id={`${formId}-units`}>
              {COMMON_UNITS.map((u) => (
                <option key={u} value={u} />
              ))}
            </datalist>
          </div>
        </div>

        {/* Quick unit chips */}
        <div className="flex flex-wrap gap-1.5">
          {COMMON_UNITS.map((u) => (
            <button
              key={u}
              type="button"
              onClick={() => setUnit(u)}
              className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                unit.toLowerCase() === u
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              {u}
            </button>
          ))}
        </div>

        {/* Audit Status Radio Group */}
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-slate-700">Status (Legend)</legend>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {STATUS_ORDER.map((sym) => {
              const meta = STATUS_META[sym];
              const radioId = `${formId}-status-${sym}`;
              const checked = status === sym;
              return (
                <label
                  key={sym}
                  htmlFor={radioId}
                  className={`flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-sm transition ${
                    checked
                      ? 'border-slate-900 bg-slate-900/5 font-semibold text-slate-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <input
                    id={radioId}
                    type="radio"
                    name="status"
                    value={sym}
                    checked={checked}
                    onChange={() => setStatus(sym)}
                    className="h-4 w-4 accent-slate-900"
                  />
                  <span className={`inline-flex h-6 w-6 items-center justify-center rounded-md border font-mono text-xs font-bold ${meta.badgeClass}`}>
                    {meta.symbol}
                  </span>
                  <span className="text-xs leading-tight">{meta.label}</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <div>
          <label htmlFor={`${formId}-notes`} className="block text-sm font-medium text-slate-700">
            Notes / Remarks
          </label>
          <textarea
            id={`${formId}-notes`}
            name="notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional size details, condition, or Ashai remarks..."
            className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-slate-900 focus:border-sky-600 focus:outline-none"
          />
        </div>

        {/* Photos section */}
        <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-700">
              Photos ({currentPhotoCount}/{MAX_PHOTOS_PER_ITEM})
            </span>
            <span className="text-xs text-slate-500">Auto-compressed for offline storage</span>
          </div>

          {(editingItem ? editingItem.photoIds.length > 0 : pendingFiles.length > 0) && (
            <div className="flex flex-wrap gap-2">
              {editingItem
                ? editingItem.photoIds.map((pid) => (
                    <ExistingPhotoTile
                      key={pid}
                      photoId={pid}
                      onRemove={() => onRemovePhotoFromExisting(editingItem.id, pid)}
                    />
                  ))
                : pendingFiles.map((entry, idx) => (
                    <div
                      key={entry.previewUrl}
                      className="relative h-20 w-20 overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
                    >
                      <img src={entry.previewUrl} alt="Preview" className="h-full w-full object-cover" />
                      <button
                        type="button"
                        onClick={() => handleRemovePending(idx)}
                        aria-label="Remove photo"
                        className="absolute top-1 right-1 inline-flex h-7 w-7 items-center justify-center rounded-lg bg-slate-900/75 text-white hover:bg-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
            </div>
          )}

          {currentPhotoCount < MAX_PHOTOS_PER_ITEM ? (
            <CameraCaptureButtons onSelectFile={handleSelectPhoto} />
          ) : (
            <p className="text-xs text-slate-500">
              Maximum of {MAX_PHOTOS_PER_ITEM} photos reached. Remove one to add another.
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="min-h-11 rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {saving ? 'Saving...' : editingItem ? 'Save Changes' : 'Add Item'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
