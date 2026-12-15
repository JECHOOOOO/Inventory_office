import { useEffect, useId, useState, type FormEvent } from 'react';
import type { Drawer, InventoryItem } from '../types/inventory';
import { ModalDialog } from './ModalDialog';

interface MoveItemDialogProps {
  open: boolean;
  onClose: () => void;
  item: InventoryItem | null;
  drawers: Drawer[];
  onMove: (itemId: string, destinationDrawerId: string) => Promise<void>;
}

export function MoveItemDialog({ open, onClose, item, drawers, onMove }: MoveItemDialogProps) {
  const selectId = useId();
  const [destinationId, setDestinationId] = useState('');
  const [saving, setSaving] = useState(false);

  const otherDrawers = drawers.filter((d) => d.id !== item?.drawerId);

  useEffect(() => {
    if (!open || !item) return;
    setDestinationId(otherDrawers[0]?.id ?? '');
  }, [open, item, drawers]);

  if (!item) return null;

  const currentDrawer = drawers.find((d) => d.id === item.drawerId);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!destinationId) return;
    setSaving(true);
    try {
      await onMove(item.id, destinationId);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Move Item to Drawer"
      subtitle={`Moving "${item.name}" from ${currentDrawer?.code ?? 'current drawer'}`}
      size="sm"
    >
      {otherDrawers.length === 0 ? (
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Create another drawer first before moving this item.
          </p>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 rounded-xl bg-slate-900 px-4 text-sm font-medium text-white"
            >
              Close
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor={selectId} className="block text-sm font-medium text-slate-700">
              Destination Drawer
            </label>
            <select
              id={selectId}
              name="destinationDrawerId"
              value={destinationId}
              onChange={(e) => setDestinationId(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-slate-900 focus:border-sky-600 focus:outline-none"
            >
              {otherDrawers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code} {d.area ? `(${d.area}${d.level ? ` · ${d.level}` : ''})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !destinationId}
              className="min-h-11 rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {saving ? 'Moving...' : 'Move Item'}
            </button>
          </div>
        </form>
      )}
    </ModalDialog>
  );
}
