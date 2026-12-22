import React, { useCallback, useEffect, useRef, useState } from 'react';
import { UploadCloud, Trash2, Film, Image as ImageIcon, AlertCircle, X, ChevronLeft, ChevronRight } from 'lucide-react';
import { getMediaConfig, addRoofMedia, deleteRoofMedia } from '../services/api';

/**
 * Photo and video upload for a rooftop.
 *
 * The browser sends the file straight to Cloudinary with an unsigned preset,
 * then tells our backend the resulting URL. Nothing large passes through the
 * Render server, and no API secret lives in this bundle.
 *
 * If the deployment has no Cloudinary configured, this renders an honest
 * note instead of a button that would fail.
 */
/** Reads a video file's length in seconds, so an over-long clip is caught
 *  before it costs an upload. */
function videoDuration(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const el = document.createElement('video');
    el.preload = 'metadata';
    el.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      resolve(el.duration || 0);
    };
    el.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(0);
    };
    el.src = url;
  });
}

export default function MediaUploader({ roofId, media = [], onChange }) {
  const [config, setConfig] = useState(null);
  const [items, setItems] = useState(media || []);
  const [uploads, setUploads] = useState([]); // { id, name, pct, type }
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);
  const [preview, setPreview] = useState(null); // index into items
  const inputRef = useRef(null);

  useEffect(() => {
    setItems(media || []);
  }, [media]);

  useEffect(() => {
    if (preview === null) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setPreview(null);
      if (e.key === 'ArrowRight') setPreview((i) => (i + 1) % items.length);
      if (e.key === 'ArrowLeft') setPreview((i) => (i - 1 + items.length) % items.length);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [preview, items.length]);

  useEffect(() => {
    let alive = true;
    getMediaConfig()
      .then((res) => {
        if (alive) setConfig(res?.data ?? res);
      })
      .catch(() => alive && setConfig({ enabled: false }));
    return () => {
      alive = false;
    };
  }, []);

  const photos = items.filter((m) => String(m.media_type).includes('photo'));
  const videos = items.filter((m) => String(m.media_type).includes('video'));

  const uploadOne = useCallback(
    (file, kind) =>
      new Promise((resolve, reject) => {
        const form = new FormData();
        form.append('file', file);
        form.append('upload_preset', config.upload_preset);

        const endpoint = `https://api.cloudinary.com/v1_1/${config.cloud_name}/${
          kind === 'video' ? 'video' : 'image'
        }/upload`;

        const xhr = new XMLHttpRequest();
        xhr.open('POST', endpoint);

        const id = `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

        xhr.upload.onprogress = (e) => {
          if (!e.lengthComputable) return;
          const pct = Math.round((e.loaded / e.total) * 100);
          setUploads((prev) => prev.map((u) => (u.id === id ? { ...u, pct } : u)));
        };
        xhr.onload = () => {
          try {
            const body = JSON.parse(xhr.responseText);
            if (xhr.status >= 200 && xhr.status < 300 && body.secure_url) {
              resolve({ url: body.secure_url, public_id: body.public_id, kind });
            } else {
              reject(new Error(body?.error?.message || 'The upload was rejected.'));
            }
          } catch {
            reject(new Error('The upload returned an unexpected response.'));
          }
        };
        xhr.onerror = () => reject(new Error('Upload failed. Check your connection.'));

        setUploads((prev) => [...prev, { id, name: file.name, pct: 0, type: kind }]);
        xhr.send(form);
      }),
    [config]
  );

  const handleFiles = useCallback(
    async (fileList) => {
      if (!config?.enabled) return;
      setError('');
      const files = Array.from(fileList || []);
      if (!files.length) return;

      let photoRoom = config.max_photos - photos.length;
      let videoRoom = config.max_videos - videos.length;

      for (const file of files) {
        const isVideo = file.type.startsWith('video/');
        const isImage = file.type.startsWith('image/');

        if (!isVideo && !isImage) {
          setError('Only photos and videos can be uploaded.');
          continue;
        }
        if (isVideo && videoRoom <= 0) {
          setError(`A listing can have at most ${config.max_videos} videos.`);
          continue;
        }
        if (isVideo) {
          const seconds = await videoDuration(file);
          if (seconds && seconds > config.max_video_seconds) {
            setError(
              `That video is ${Math.round(seconds)}s long. Keep it under ${config.max_video_seconds} seconds.`
            );
            continue;
          }
        }
        if (!isVideo && photoRoom <= 0) {
          setError(`A listing can have at most ${config.max_photos} photos.`);
          continue;
        }

        try {
          const uploaded = await uploadOne(file, isVideo ? 'video' : 'photo');
          const res = await addRoofMedia(roofId, {
            url: uploaded.url,
            media_type: uploaded.kind,
            public_id: uploaded.public_id,
          });
          const saved = res?.data ?? res;
          setItems((prev) => {
            const next = [...prev, saved];
            onChange?.(next);
            return next;
          });
          if (isVideo) videoRoom -= 1;
          else photoRoom -= 1;
        } catch (err) {
          setError(err?.response?.data?.message || err?.message || 'That file could not be uploaded.');
        } finally {
          setUploads((prev) => prev.filter((u) => !u.name.startsWith(file.name) || u.pct < 100));
        }
      }
      setUploads([]);
    },
    [config, photos.length, videos.length, roofId, uploadOne, onChange]
  );

  async function remove(item) {
    try {
      await deleteRoofMedia(roofId, item.id);
      setItems((prev) => {
        const next = prev.filter((m) => m.id !== item.id);
        onChange?.(next);
        return next;
      });
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not remove that file.');
    }
  }

  if (!config) {
    return <p className="text-xs text-[#5E6B62]">Checking upload settings…</p>;
  }

  if (!config.enabled) {
    return (
      <div className="rounded-xl border border-[#E5C463]/25 bg-[#E5C463]/[0.06] px-4 py-3 text-[13px] leading-relaxed text-[#E5C463]">
        <span className="font-semibold">Photo upload is not switched on yet.</span> Add
        CLOUDINARY_CLOUD_NAME and CLOUDINARY_UPLOAD_PRESET on the server and it will appear here.
      </div>
    );
  }

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <p className="text-sm font-semibold text-[#F4F8F5]">Photos and videos</p>
        <p className="text-xs text-[#5E6B62]">
          {photos.length}/{config.max_photos} photos · {videos.length}/{config.max_videos} videos
        </p>
      </div>

      {/* what the listing needs before anyone will verify it */}
      <div
        className={
          'mb-3 rounded-xl border px-3.5 py-2.5 text-[12px] leading-relaxed ' +
          (photos.length >= config.min_photos && videos.length >= config.min_videos
            ? 'border-[#00E585]/25 bg-[#00E585]/[0.06] text-[#4FFFAB]'
            : 'border-[#E8894E]/30 bg-[#E8894E]/[0.07] text-[#E8894E]')
        }
      >
        {photos.length >= config.min_photos && videos.length >= config.min_videos ? (
          <>Minimum met — this listing can be verified.</>
        ) : (
          <>
            Needed before verification: <strong>{config.min_photos} photos</strong> and{' '}
            <strong>{config.min_videos} video</strong> (max {config.max_video_seconds}s).
            You have {photos.length} photo{photos.length === 1 ? '' : 's'} and {videos.length}{' '}
            video{videos.length === 1 ? '' : 's'}.
          </>
        )}
      </div>

      {/* drop zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleFiles(e.dataTransfer.files);
        }}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => e.key === 'Enter' && inputRef.current?.click()}
        className={
          'flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-4 py-7 text-center transition-all duration-300 ' +
          (dragging
            ? 'border-[#00E585]/70 bg-[#00E585]/[0.06]'
            : 'border-[#24352B] bg-[#0A1410] hover:border-[#00E585]/40 hover:bg-[#0F1A14]')
        }
      >
        <UploadCloud size={22} className="text-[#00E585]" />
        <p className="mt-2 text-sm text-[#E7EFE9]">Drag photos or a short video here</p>
        <p className="mt-0.5 text-[11px] text-[#5E6B62]">
          or click to choose — JPG, PNG, MP4 up to {config.max_video_seconds}s
        </p>
        <input
          ref={inputRef}
          type="file"
          accept="image/*,video/*"
          multiple
          className="hidden"
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = '';
          }}
        />
      </div>

      {/* progress */}
      {uploads.length > 0 && (
        <div className="mt-3 space-y-2">
          {uploads.map((u) => (
            <div key={u.id} className="rounded-lg border border-[#1C2A22] bg-[#071009] px-3 py-2">
              <div className="flex items-center justify-between text-[11px] text-[#93A096]">
                <span className="truncate">{u.name}</span>
                <span>{u.pct}%</span>
              </div>
              <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-[#1C2A22]">
                <div
                  className="h-full rounded-full bg-[#00E585] transition-all duration-200"
                  style={{ width: `${u.pct}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {error && (
        <p className="mt-3 flex items-start gap-1.5 text-xs text-red-300">
          <AlertCircle size={13} className="mt-0.5 flex-none" />
          {error}
        </p>
      )}

      {/* thumbnails */}
      {items.length > 0 && (
        <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4">
          {items.map((m) => {
            const isVideo = String(m.media_type).includes('video');
            return (
              <div
                key={m.id}
                className="group relative aspect-square overflow-hidden rounded-lg border border-[#1C2A22] bg-[#071009]"
              >
                <button
                  type="button"
                  onClick={() => setPreview(items.findIndex((x) => x.id === m.id))}
                  aria-label="View larger"
                  className="h-full w-full cursor-zoom-in"
                >
                  {isVideo ? (
                    <video src={m.url} className="h-full w-full object-cover" muted playsInline />
                  ) : (
                    <img
                      src={m.url}
                      alt=""
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      loading="lazy"
                    />
                  )}
                </button>
                <span className="absolute left-1 top-1 rounded bg-black/60 p-1 text-[#F4F8F5]">
                  {isVideo ? <Film size={11} /> : <ImageIcon size={11} />}
                </span>
                <button
                  type="button"
                  onClick={() => remove(m)}
                  aria-label="Remove"
                  className="absolute right-1 top-1 rounded bg-black/60 p-1 text-[#F4F8F5] opacity-0 transition-opacity hover:text-red-400 group-hover:opacity-100"
                >
                  <Trash2 size={11} />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Full-screen preview — the owner should see what they uploaded,
          not just a 90px thumbnail. */}
      {preview !== null && items[preview] && (
        <div
          className="fixed inset-0 z-[3000] flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
          onClick={() => setPreview(null)}
          role="dialog"
          aria-modal="true"
        >
          <button
            type="button"
            onClick={() => setPreview(null)}
            aria-label="Close"
            className="absolute right-4 top-4 rounded-full border border-white/20 bg-black/40 p-2 text-white/80 transition-colors hover:text-white"
          >
            <X size={18} />
          </button>

          {items.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setPreview((i) => (i - 1 + items.length) % items.length);
                }}
                aria-label="Previous"
                className="absolute left-3 rounded-full border border-white/20 bg-black/40 p-2 text-white/80 hover:text-white"
              >
                <ChevronLeft size={20} />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setPreview((i) => (i + 1) % items.length);
                }}
                aria-label="Next"
                className="absolute right-3 rounded-full border border-white/20 bg-black/40 p-2 text-white/80 hover:text-white"
              >
                <ChevronRight size={20} />
              </button>
            </>
          )}

          <div className="max-h-full max-w-5xl" onClick={(e) => e.stopPropagation()}>
            {String(items[preview].media_type).includes('video') ? (
              <video
                src={items[preview].url}
                controls
                autoPlay
                className="max-h-[82vh] w-full rounded-xl"
              />
            ) : (
              <img
                src={items[preview].url}
                alt=""
                className="max-h-[82vh] w-full rounded-xl object-contain"
              />
            )}

            <div className="mt-3 flex items-center justify-center gap-4 text-xs text-white/60">
              <span>
                {preview + 1} / {items.length}
              </span>
              <button
                type="button"
                onClick={() => {
                  const target = items[preview];
                  setPreview(null);
                  remove(target);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-red-400/40 px-3 py-1 text-red-300 transition-colors hover:bg-red-500/10"
              >
                <Trash2 size={12} />
                Remove
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
