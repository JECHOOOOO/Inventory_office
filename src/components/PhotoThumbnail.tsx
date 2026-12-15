import { Camera, ImageIcon } from 'lucide-react';
import { usePhotoUrl } from '../hooks/usePhotoUrl';

interface PhotoThumbnailProps {
  photoId?: string;
  alt: string;
  photoCount?: number;
  maxPhotos?: number;
  size?: 'sm' | 'md' | 'lg' | 'banner';
  onClick?: () => void;
  emptyLabel?: string;
}

export function PhotoThumbnail({
  photoId,
  alt,
  photoCount = 0,
  maxPhotos = 3,
  size = 'md',
  onClick,
  emptyLabel = 'Add photo',
}: PhotoThumbnailProps) {
  const url = usePhotoUrl(photoId);

  const sizeClass =
    size === 'sm'
      ? 'h-12 w-12 rounded-lg'
      : size === 'lg'
        ? 'h-24 w-24 rounded-xl'
        : size === 'banner'
          ? 'h-36 w-full rounded-xl'
          : 'h-[72px] w-[72px] rounded-xl';

  if (!photoId || !url) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={emptyLabel}
        className={`relative flex shrink-0 flex-col items-center justify-center gap-1 border border-dashed border-slate-300 bg-slate-50 text-slate-400 transition hover:border-sky-400 hover:bg-sky-50/60 hover:text-sky-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${sizeClass}`}
      >
        {size === 'sm' ? (
          <ImageIcon className="h-4 w-4" aria-hidden="true" />
        ) : (
          <>
            <Camera className="h-5 w-5" aria-hidden="true" />
            <span className="text-[10px] font-medium leading-none">Photo</span>
          </>
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`View photo for ${alt}`}
      className={`group relative shrink-0 overflow-hidden border border-slate-200 bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${sizeClass}`}
    >
      <img
        src={url}
        alt={alt}
        loading="lazy"
        decoding="async"
        className="h-full w-full object-cover transition duration-200 group-hover:scale-105"
      />
      {photoCount > 1 && (
        <span className="absolute right-1 bottom-1 rounded-md bg-slate-900/80 px-1.5 py-0.5 text-[10px] font-semibold text-white">
          {photoCount}/{maxPhotos}
        </span>
      )}
    </button>
  );
}
