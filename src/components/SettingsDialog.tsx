import { RotateCcw } from 'lucide-react';
import { useEffect, useId, useState, type FormEvent } from 'react';
import { getCloudPhotoStats } from '../db/firestoreDb';
import type { AppSettings } from '../types/inventory';
import { ModalDialog } from './ModalDialog';

interface SettingsDialogProps {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  onSaveSettings: (updatedBy: string) => Promise<void>;
  onResetSeed: () => Promise<void>;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function SettingsDialog({
  open,
  onClose,
  settings,
  onSaveSettings,
  onResetSeed,
}: SettingsDialogProps) {
  const nameId = useId();
  const [updatedBy, setUpdatedBy] = useState(settings.updatedBy);
  const [photoStats, setPhotoStats] = useState<{ count: number; totalBytes: number }>({
    count: 0,
    totalBytes: 0,
  });
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    if (!open) return;
    setUpdatedBy(settings.updatedBy);
    setConfirmReset(false);
    getCloudPhotoStats().then(setPhotoStats).catch(() => {});
  }, [open, settings.updatedBy]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await onSaveSettings(updatedBy);
    onClose();
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Settings & Offline Storage"
      subtitle="Lightweight local preferences stored on this device."
      size="sm"
    >
      <div className="space-y-5">
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label htmlFor={nameId} className="block text-sm font-medium text-slate-700">
              Your Name (Optional "Updated by" tag)
            </label>
            <input
              id={nameId}
              name="updatedBy"
              type="text"
              autoComplete="name"
              value={updatedBy}
              onChange={(e) => setUpdatedBy(e.target.value)}
              placeholder="e.g. Jayson"
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-slate-900 focus:border-sky-600 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="min-h-11 w-full rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Save Name
          </button>
        </form>

        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm">
          <div className="font-semibold text-slate-800">Cloud Synced Photos (Firestore)</div>
          <p className="mt-1 text-slate-600">
            {photoStats.count} stored photo{photoStats.count === 1 ? '' : 's'} ·{' '}
            <span className="font-mono font-medium">{formatBytes(photoStats.totalBytes)}</span>
          </p>
        </div>

        <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4">
          <div className="text-sm font-semibold text-rose-900">Reset to Initial 27 Seed Items</div>
          <p className="mt-1 text-xs text-rose-700">
            Clears all current drawers, items, and saved photos on this device and reloads OF3-L1A, OF3-L1B, and OF3-L1C.
          </p>
          {confirmReset ? (
            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  await onResetSeed();
                  onClose();
                }}
                className="min-h-11 rounded-xl bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-700"
              >
                Yes, Reset Everything
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="mt-3 inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-rose-300 bg-white px-3.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>Reset to Seed Data</span>
            </button>
          )}
        </div>
      </div>
    </ModalDialog>
  );
}
