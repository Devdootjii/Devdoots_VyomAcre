import React, { useEffect, useState } from 'react';
import { X, Film, Image as ImageIcon, ChevronLeft, ChevronRight } from 'lucide-react';

/**
 * Thumbnails for a roof listing, plus a lightbox.
 *
 * Used on the seeker side: a broker who cannot see the roof will not send a
 * request, so the photos are the point, not decoration.
 */
export default function MediaGallery({ media = [], compact = false }) {
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);

  const items = Array.isArray(media) ? media.filter((m) => m?.url) : [];

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
      if (e.key === 'ArrowRight') setIndex((i) => (i + 1) % items.length);
      if (e.key === 'ArrowLeft') setIndex((i) => (i - 1 + items.length) % items.length);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, items.length]);

  if (items.length === 0) return null;

  const current = items[Math.min(index, items.length - 1)];
  const isVideo = (m) => String(m?.media_type).includes('video');

  return (
    <>
      <div className={'grid gap-1.5 ' + (compact ? 'grid-cols-4' : 'grid-cols-3')}>
        {items.slice(0, 4).map((m, i) => (
          <button
            key={m.id || i}
            type="button"
            onClick={() => {
              setIndex(i);
              setOpen(true);
            }}
            className="group relative aspect-square overflow-hidden rounded-lg border border-[#1C2A22] bg-[#071009]"
          >
            {isVideo(m) ? (
              <>
                <video src={m.url} className="h-full w-full object-cover" muted playsInline />
                <span className="absolute inset-0 grid place-items-center bg-black/30 text-white">
                  <Film size={16} />
                </span>
              </>
            ) : (
              <img
                src={m.url}
                alt=""
                loading="lazy"
                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
            )}
            {i === 3 && items.length > 4 && (
              <span className="absolute inset-0 grid place-items-center bg-black/60 text-sm font-semibold text-white">
                +{items.length - 4}
              </span>
            )}
          </button>
        ))}
      </div>

      {open && (
        <div
          className="fixed inset-0 z-[3000] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          onClick={() => setOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close"
            className="absolute right-4 top-4 rounded-full border border-white/20 p-2 text-white/80 hover:text-white"
          >
            <X size={18} />
          </button>

          {items.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIndex((i) => (i - 1 + items.length) % items.length);
                }}
                aria-label="Previous"
                className="absolute left-3 rounded-full border border-white/20 p-2 text-white/80 hover:text-white"
              >
                <ChevronLeft size={20} />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIndex((i) => (i + 1) % items.length);
                }}
                aria-label="Next"
                className="absolute right-3 rounded-full border border-white/20 p-2 text-white/80 hover:text-white"
              >
                <ChevronRight size={20} />
              </button>
            </>
          )}

          <div className="max-h-full max-w-4xl" onClick={(e) => e.stopPropagation()}>
            {isVideo(current) ? (
              <video
                src={current.url}
                controls
                autoPlay
                className="max-h-[80vh] w-full rounded-xl"
              />
            ) : (
              <img
                src={current.url}
                alt=""
                className="max-h-[80vh] w-full rounded-xl object-contain"
              />
            )}
            <p className="mt-3 flex items-center justify-center gap-2 text-xs text-white/60">
              {isVideo(current) ? <Film size={12} /> : <ImageIcon size={12} />}
              {index + 1} / {items.length}
            </p>
          </div>
        </div>
      )}
    </>
  );
}
