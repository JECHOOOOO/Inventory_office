import { ArrowLeft, RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { Drawer, InventoryItem } from '../types/inventory';
import { PhotoThumbnail } from './PhotoThumbnail';
import { StatusBadge } from './StatusBadge';

interface ArchivedViewProps {
  items: InventoryItem[];
  drawers: Drawer[];
  onBack: () => void;
  onRestore: (itemId: string) => Promise<void>;
  onDeletePermanent: (itemId: string) => Promise<void>;
}

export function ArchivedView({
  items,
  drawers,
  onBack,
  onRestore,
  onDeletePermanent,
}: ArchivedViewProps) {
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const drawerMap = new Map(drawers.map((d) => [d.id, d]));

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back</span>
          </button>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Archived Items ({items.length})</h2>
            <p className="text-xs text-slate-500">
              Items removed from drawers can be restored anytime or deleted permanently.
            </p>
          </div>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-sm font-medium text-slate-700">No archived items yet.</p>
          <p className="mt-1 text-xs text-slate-500">
            Items marked with <span className="font-mono font-bold">-</span> or archived from a drawer will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const drawer = drawerMap.get(item.drawerId);
            return (
              <article
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <PhotoThumbnail
                    photoId={item.photoIds[0]}
                    alt={item.name}
                    size="sm"
                    emptyLabel="No photo"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge status={item.status} size="xs" />
                      {drawer && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-600">
                          {drawer.code}
                        </span>
                      )}
                      <span className="text-xs font-semibold text-slate-700">
                        {item.quantity} {item.unit}
                      </span>
                    </div>
                    <h3 className="mt-1 truncate text-sm font-semibold text-slate-900">{item.name}</h3>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onRestore(item.id)}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Restore</span>
                  </button>

                  {confirmId === item.id ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          await onDeletePermanent(item.id);
                          setConfirmId(null);
                        }}
                        className="min-h-11 rounded-xl bg-rose-600 px-3 text-xs font-semibold text-white hover:bg-rose-700"
                      >
                        Confirm Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmId(null)}
                        className="min-h-11 rounded-xl border border-slate-300 bg-white px-2.5 text-xs text-slate-600"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmId(item.id)}
                      aria-label={`Permanently delete ${item.name}`}
                      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
