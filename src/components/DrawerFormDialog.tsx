import { Trash2 } from 'lucide-react';
import { useEffect, useId, useState, type FormEvent } from 'react';
import { usePhotoUrl } from '../hooks/usePhotoUrl';
import type { Drawer } from '../types/inventory';
import { parseDrawerCode } from '../utils/drawerCode';
import { CameraCaptureButtons } from './CameraCaptureButtons';
import { ModalDialog } from './ModalDialog';

interface DrawerFormDialogProps {
  open: boolean;
  onClose: () => void;
  editingDrawer?: Drawer | null;
  itemCount?: number;
  onCreate: (input: {
    code: string;
    area: string;
    level: string;
    notes: string;
    coverFile: File | null;
  }) => Promise<void>;
  onUpdate: (
    drawerId: string,
    updates: { code: string; area: string; level: string; notes: string },
  ) => Promise<void>;
  onSetCoverPhoto: (drawerId: string, file: File | null) => Promise<void>;
  onDelete?: (drawerId: string) => Promise<void>;
}

export function DrawerFormDialog({
  open,
  onClose,
  editingDrawer,
  itemCount = 0,
  onCreate,
  onUpdate,
  onSetCoverPhoto,
  onDelete,
}: DrawerFormDialogProps) {
  const formId = useId();
  const [code, setCode] = useState('');
  const [area, setArea] = useState('');
  const [level, setLevel] = useState('');
  const [notes, setNotes] = useState('');
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [areaTouched, setAreaTouched] = useState(false);
  const [levelTouched, setLevelTouched] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const existingCoverUrl = usePhotoUrl(editingDrawer?.coverPhotoId);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setConfirmDelete(false);
    if (editingDrawer) {
      setCode(editingDrawer.code);
      setArea(editingDrawer.area);
      setLevel(editingDrawer.level);
      setNotes(editingDrawer.notes);
      setAreaTouched(true);
      setLevelTouched(true);
      setCoverFile(null);
      setCoverPreview(null);
    } else {
      setCode('');
      setArea('');
      setLevel('');
      setNotes('');
      setAreaTouched(false);
      setLevelTouched(false);
      setCoverFile(null);
      setCoverPreview(null);
    }
  }, [open, editingDrawer]);

  useEffect(() => {
    return () => {
      if (coverPreview) URL.revokeObjectURL(coverPreview);
    };
  }, [coverPreview]);

  const handleCodeChange = (nextCode: string) => {
    setCode(nextCode);
    const parsed = parseDrawerCode(nextCode);
    if (!areaTouched) setArea(parsed.area);
    if (!levelTouched) setLevel(parsed.level);
  };

  const handleSelectCover = async (file: File) => {
    if (editingDrawer) {
      await onSetCoverPhoto(editingDrawer.id, file);
    } else {
      if (coverPreview) URL.revokeObjectURL(coverPreview);
      setCoverFile(file);
      setCoverPreview(URL.createObjectURL(file));
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!code.trim()) {
      setError('Drawer code is required (e.g. OF3-L1D).');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      if (editingDrawer) {
        await onUpdate(editingDrawer.id, { code, area, level, notes });
      } else {
        await onCreate({ code, area, level, notes, coverFile });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save drawer.');
    } finally {
      setSaving(false);
    }
  };

  const displayCoverUrl = editingDrawer ? existingCoverUrl : coverPreview;

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={editingDrawer ? `Edit Drawer ${editingDrawer.code}` : 'Add New Drawer'}
      subtitle="Flexible drawer code with optional Area and Level grouping."
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800">
            {error}
          </div>
        )}

        <div>
          <label htmlFor={`${formId}-code`} className="block text-sm font-medium text-slate-700">
            Drawer Code <span className="text-rose-600" aria-hidden="true">*</span>
          </label>
          <input
            id={`${formId}-code`}
            name="code"
            type="text"
            required
            autoFocus
            autoCorrect="off"
            autoCapitalize="characters"
            spellCheck={false}
            value={code}
            onChange={(e) => handleCodeChange(e.target.value)}
            placeholder="e.g. OF3-L1D or WH1-R2A"
            className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-slate-900 uppercase focus:border-sky-600 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor={`${formId}-area`} className="block text-sm font-medium text-slate-700">
              Area / Office
            </label>
            <input
              id={`${formId}-area`}
              name="area"
              type="text"
              autoCorrect="off"
              spellCheck={false}
              value={area}
              onChange={(e) => {
                setAreaTouched(true);
                setArea(e.target.value);
              }}
              placeholder="e.g. OF3"
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-slate-900 uppercase focus:border-sky-600 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor={`${formId}-level`} className="block text-sm font-medium text-slate-700">
              Level / Rack
            </label>
            <input
              id={`${formId}-level`}
              name="level"
              type="text"
              autoCorrect="off"
              spellCheck={false}
              value={level}
              onChange={(e) => {
                setLevelTouched(true);
                setLevel(e.target.value);
              }}
              placeholder="e.g. L1"
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-slate-900 uppercase focus:border-sky-600 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor={`${formId}-notes`} className="block text-sm font-medium text-slate-700">
            Drawer Notes
          </label>
          <textarea
            id={`${formId}-notes`}
            name="notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional description (e.g. Ribbons & switches drawer)"
            className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-slate-900 focus:border-sky-600 focus:outline-none"
          />
        </div>

        <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
          <span className="block text-sm font-medium text-slate-700">Drawer Overview Photo (Optional)</span>
          {displayCoverUrl && (
            <div className="relative overflow-hidden rounded-xl border border-slate-200">
              <img src={displayCoverUrl} alt="Drawer cover" className="h-36 w-full object-cover" />
              <button
                type="button"
                onClick={() => {
                  if (editingDrawer) {
                    onSetCoverPhoto(editingDrawer.id, null);
                  } else {
                    if (coverPreview) URL.revokeObjectURL(coverPreview);
                    setCoverFile(null);
                    setCoverPreview(null);
                  }
                }}
                aria-label="Remove drawer cover photo"
                className="absolute top-2 right-2 inline-flex min-h-9 items-center gap-1 rounded-lg bg-slate-900/80 px-2.5 text-xs font-medium text-white hover:bg-rose-600"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Remove</span>
              </button>
            </div>
          )}
          <CameraCaptureButtons
            onSelectFile={handleSelectCover}
            cameraLabel={displayCoverUrl ? 'Retake Cover' : 'Take Cover Photo'}
            galleryLabel="Gallery"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4">
          {editingDrawer && onDelete ? (
            confirmDelete ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await onDelete(editingDrawer.id);
                    onClose();
                  }}
                  className="min-h-11 rounded-xl bg-rose-600 px-3.5 text-xs font-semibold text-white hover:bg-rose-700"
                >
                  Confirm Delete ({itemCount} items)
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="min-h-11 rounded-xl border border-slate-300 px-3 text-xs font-medium text-slate-600"
                >
                  Keep
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-rose-600 hover:bg-rose-50"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>Delete Drawer</span>
              </button>
            )
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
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
              {saving ? 'Saving...' : editingDrawer ? 'Save Drawer' : 'Create Drawer'}
            </button>
          </div>
        </div>
      </form>
    </ModalDialog>
  );
}
