import { Camera, ImagePlus, Loader2 } from 'lucide-react';
import { useId, useState, type ChangeEvent } from 'react';

interface CameraCaptureButtonsProps {
  onSelectFile: (file: File) => Promise<void> | void;
  disabled?: boolean;
  compact?: boolean;
  cameraLabel?: string;
  galleryLabel?: string;
}

export function CameraCaptureButtons({
  onSelectFile,
  disabled = false,
  compact = false,
  cameraLabel = 'Take Photo',
  galleryLabel = 'Gallery',
}: CameraCaptureButtonsProps) {
  const cameraInputId = useId();
  const galleryInputId = useId();
  const [busy, setBusy] = useState(false);

  const handleChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setBusy(true);
    try {
      await onSelectFile(file);
    } finally {
      setBusy(false);
    }
  };

  const isDisabled = disabled || busy;
  const paddingClass = compact ? 'px-3 py-2 text-sm min-h-11' : 'px-4 py-2.5 text-sm min-h-11';

  return (
    <div className="relative flex flex-wrap items-center gap-2">
      <input
        id={cameraInputId}
        type="file"
        accept="image/*"
        capture="environment"
        disabled={isDisabled}
        onChange={handleChange}
        className="visually-hidden"
      />
      <label
        htmlFor={cameraInputId}
        aria-disabled={isDisabled}
        className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-slate-900 font-medium text-white transition hover:bg-slate-800 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-sky-600 ${paddingClass} ${
          isDisabled ? 'pointer-events-none opacity-50' : ''
        }`}
      >
        {busy ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        ) : (
          <Camera className="h-4 w-4" aria-hidden="true" />
        )}
        <span>{busy ? 'Saving...' : cameraLabel}</span>
      </label>

      <input
        id={galleryInputId}
        type="file"
        accept="image/*"
        disabled={isDisabled}
        onChange={handleChange}
        className="visually-hidden"
      />
      <label
        htmlFor={galleryInputId}
        aria-disabled={isDisabled}
        className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white font-medium text-slate-700 transition hover:bg-slate-50 ${paddingClass} ${
          isDisabled ? 'pointer-events-none opacity-50' : ''
        }`}
      >
        <ImagePlus className="h-4 w-4" aria-hidden="true" />
        <span>{galleryLabel}</span>
      </label>
    </div>
  );
}
