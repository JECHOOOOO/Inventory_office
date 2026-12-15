import { Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { MAX_PHOTOS_PER_ITEM } from '../constants/legend';
import { usePhotoUrl } from '../hooks/usePhotoUrl';
import { CameraCaptureButtons } from './CameraCaptureButtons';
import { ModalDialog } from './ModalDialog';

interface PhotoLightboxDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  photoIds: string[];
  maxPhotos?: number;
  onAddPhoto: (file: File) => Promise<void>;
  onRemovePhoto: (photoId: string) => Promise<void>;
}

function ThumbButton({
  photoId,
  active,
  index,
  onSelect,
}: {
  photoId: string;
  active: boolean;
  index: number;
  onSelect: () => void;
}) {
  const url = usePhotoUrl(photoId);
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-label={`Show photo ${index + 1}`}
      aria-pressed={active}
      className={`h-16 w-16 overflow-hidden rounded-xl border-2 transition ${
        active ? 'border-sky-600 ring-2 ring-sky-200' : 'border-slate-200 opacity-75 hover:opacity-100'
      }`}
    >
      {url && <img src={url} alt="" className="h-full w-full object-cover" />}
    </button>
  );
}

export function PhotoLightboxDialog({
  open,
  onClose,
  title,
  photoIds,
  maxPhotos = MAX_PHOTOS_PER_ITEM,
  onAddPhoto,
  onRemovePhoto,
}: PhotoLightboxDialogProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);

  useEffect(() => {
    if (selectedIndex >= photoIds.length) {
      setSelectedIndex(Math.max(0, photoIds.length - 1));
    }
  }, [photoIds.length, selectedIndex]);

  const activePhotoId = photoIds[selectedIndex];
  const activeUrl = usePhotoUrl(activePhotoId);

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={title}
      subtitle={`${photoIds.length} of ${maxPhotos} photo${maxPhotos === 1 ? '' : 's'} saved offline`}
      size="lg"
    >
      <div className="space-y-4">
        {activeUrl ? (
          <div className="relative flex items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-950">
            <img
              src={activeUrl}
              alt={title}
              className="max-h-[56dvh] w-full object-contain"
            />
            <button
              type="button"
              onClick={() => activePhotoId && onRemovePhoto(activePhotoId)}
              aria-label="Delete current photo"
              className="absolute top-3 right-3 inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-slate-900/80 px-3 text-xs font-medium text-white backdrop-blur-xs hover:bg-rose-600"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>Delete</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-700">No photos yet for this item.</p>
            <p className="mt-1 text-xs text-slate-500">
              Tap Take Photo on your phone to open the rear camera directly, or pick from gallery.
            </p>
          </div>
        )}

        {photoIds.length > 1 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {photoIds.map((pid, idx) => (
              <ThumbButton
                key={pid}
                photoId={pid}
                index={idx}
                active={idx === selectedIndex}
                onSelect={() => setSelectedIndex(idx)}
              />
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3">
          {photoIds.length < maxPhotos ? (
            <CameraCaptureButtons
              onSelectFile={async (file) => {
                await onAddPhoto(file);
                setSelectedIndex(photoIds.length);
              }}
              cameraLabel={photoIds.length === 0 ? 'Take Photo' : 'Add Another Photo'}
              galleryLabel="Upload Gallery"
            />
          ) : (
            <span className="text-xs text-slate-500">
              Max {maxPhotos} photo{maxPhotos === 1 ? '' : 's'} reached. Delete one to replace.
            </span>
          )}

          <button
            type="button"
            onClick={onClose}
            className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Done
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
