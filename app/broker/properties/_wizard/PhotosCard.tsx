"use client";

import { useEffect, useRef, useState } from "react";
import { deletePropertyPhoto, reorderPropertyPhotos, uploadPropertyPhoto, type Photo, type PhotosResult } from "@/app/actions/property-photos";
import { Check, Spinner, X } from "@/components/ops/icons";
import { UploadIcon } from "@/components/broker/property-icons";
import { GOOGLE_MIN_PHOTOS, MAX_PHOTOS, MAX_UPLOAD_BYTES, MIN_EDGE, checkPicked, fitSize, moveItem } from "@/lib/photo-rules";
import type { Lang } from "@/lib/i18n";
import type { PropertyDict } from "@/lib/property-i18n";
import { Card } from "./fields";

type Props = {
  p: PropertyDict;
  lang: Lang;
  propertyId: string | null;
  photos: Photo[];
  setPhotos: (photos: Photo[]) => void;
  ready: boolean;
};

// Shrinks a picked photo in the browser (longest side 2400 px, JPEG), turned
// the right way up. Returns null when the browser can't read it.
async function shrink(file: File): Promise<{ blob: Blob; width: number; height: number } | null> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return null;
  }
  const { width, height } = fitSize(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  // PNGs may be see-through: put them on white, as platforms show them.
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  for (const quality of [0.85, 0.72, 0.6]) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (blob && blob.size <= MAX_UPLOAD_BYTES) return { blob, width, height };
  }
  return null;
}

// Step 7, "Property photos" (Claude Design PropWizContent): up to 30 photos,
// JPG or PNG, drag to reorder, the first is the cover. Each photo is saved
// as soon as it is added, moved or removed.
export function PhotosCard({ p, lang, propertyId, photos, setPhotos, ready }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(0);
  const [problems, setProblems] = useState<string[]>([]);
  const [order, setOrder] = useState<Photo[] | null>(null); // while dragging
  const drag = useRef<{ id: string; pointerId: number; x: number; y: number; active: boolean; timer: number | null; start: Photo[] } | null>(null);
  const shown = order ?? photos;
  const e = p.photoErrors;

  // While a photo is being dragged with a finger, the page mustn't scroll.
  useEffect(() => {
    const stop = (ev: TouchEvent) => {
      if (drag.current?.active) ev.preventDefault();
    };
    document.addEventListener("touchmove", stop, { passive: false });
    return () => document.removeEventListener("touchmove", stop);
  }, []);

  const apply = (res: PhotosResult, fallback: string) => {
    if (res.ok) {
      setPhotos(res.photos);
      return true;
    }
    if (res.error === "signedOut") window.location.assign("/broker/login");
    setProblems((list) => [...list, res.error === "full" ? e.full : fallback]);
    return false;
  };

  const addFiles = async (files: File[]) => {
    if (!propertyId || !files.length) return;
    setProblems([]);
    let have = photos.length;
    const queue: File[] = [];
    const found: string[] = [];
    for (const file of files) {
      const problem = checkPicked(file, have + queue.length);
      if (problem === "full") {
        if (!found.includes(e.full)) found.push(e.full);
      } else if (problem) found.push(e[problem](file.name));
      else queue.push(file);
    }
    setProblems(found);
    setPending(queue.length);
    for (const file of queue) {
      const small = await shrink(file);
      if (!small) {
        setProblems((list) => [...list, e.type(file.name)]);
      } else if (Math.max(small.width, small.height) < MIN_EDGE) {
        setProblems((list) => [...list, e.tooSmall(file.name)]);
      } else {
        const data = new FormData();
        data.set("propertyId", propertyId);
        data.set("file", small.blob, "photo.jpg");
        data.set("width", String(small.width));
        data.set("height", String(small.height));
        try {
          const res = await uploadPropertyPhoto(data);
          if (!res.ok && (res.error === "type" || res.error === "tooSmall" || res.error === "tooBig")) setProblems((list) => [...list, e[res.error as "type"](file.name)]);
          else if (apply(res, e.failed(file.name))) have += 1;
        } catch {
          setProblems((list) => [...list, e.failed(file.name)]);
        }
      }
      setPending((n) => Math.max(0, n - 1));
    }
  };

  const remove = async (id: string) => {
    if (!propertyId) return;
    setProblems([]);
    try {
      apply(await deletePropertyPhoto(propertyId, id), e.remove);
    } catch {
      setProblems([e.remove]);
    }
  };

  const saveOrder = async (next: Photo[], before: Photo[]) => {
    if (!propertyId || next.every((ph, i) => ph.id === before[i]?.id)) return;
    setPhotos(next);
    try {
      const res = await reorderPropertyPhotos(propertyId, next.map((ph) => ph.id));
      if (!apply(res, e.order)) setPhotos(before);
    } catch {
      setPhotos(before);
      setProblems([e.order]);
    }
  };

  // Drag to reorder, with a mouse or a finger. A finger holds still for a
  // moment first, so a normal swipe still scrolls the page.
  const onPointerDown = (ev: React.PointerEvent, id: string) => {
    if (ev.button !== 0 || pending > 0) return;
    const touch = ev.pointerType !== "mouse";
    const state = { id, pointerId: ev.pointerId, x: ev.clientX, y: ev.clientY, active: false, timer: null as number | null, start: photos };
    drag.current = state;
    if (touch) {
      state.timer = window.setTimeout(() => {
        if (drag.current === state) {
          state.active = true;
          setOrder(photos);
          navigator.vibrate?.(10);
        }
      }, 280);
    }
  };
  const onPointerMove = (ev: React.PointerEvent) => {
    const d = drag.current;
    if (!d || ev.pointerId !== d.pointerId) return;
    if (!d.active) {
      const moved = Math.hypot(ev.clientX - d.x, ev.clientY - d.y) > 6;
      if (!moved) return;
      if (ev.pointerType !== "mouse") {
        // The finger moved before the hold: it's a scroll, not a drag.
        if (d.timer) window.clearTimeout(d.timer);
        drag.current = null;
        return;
      }
      d.active = true;
      setOrder(photos);
    }
    (ev.currentTarget as HTMLElement).setPointerCapture?.(ev.pointerId);
    const over = document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>("[data-photo-id]");
    const overId = over?.dataset.photoId;
    if (!overId || overId === d.id) return;
    setOrder((list) => {
      const cur = list ?? photos;
      return moveItem(cur, cur.findIndex((ph) => ph.id === d.id), cur.findIndex((ph) => ph.id === overId));
    });
  };
  const endDrag = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (d.timer) window.clearTimeout(d.timer);
    if (d.active && order) void saveOrder(order, d.start);
    setOrder(null);
  };

  // Keyboard: arrows move the focused photo one place (start/end follow the
  // reading direction).
  const onKeyDown = (ev: React.KeyboardEvent, index: number) => {
    const forward = lang === "ar" ? "ArrowLeft" : "ArrowRight";
    const back = lang === "ar" ? "ArrowRight" : "ArrowLeft";
    const to = ev.key === forward ? index + 1 : ev.key === back ? index - 1 : null;
    if (to === null || to < 0 || to >= photos.length) return;
    ev.preventDefault();
    void saveOrder(moveItem(photos, index, to), photos);
    window.setTimeout(() => document.querySelector<HTMLElement>(`[data-photo-id="${photos[index].id}"]`)?.focus(), 50);
  };

  const n = photos.length;
  const canAdd = Boolean(propertyId) && ready && n + pending < MAX_PHOTOS;

  return (
    <Card title={p.photos} body={p.photosHint}>
      <div className="flex flex-wrap items-center gap-2 text-[13px]">
        <span className="inline-flex h-6 items-center rounded-md bg-[#EAF3DE] px-2.5 text-[12px] font-semibold whitespace-nowrap text-[#27500A]">{p.photoCount(n)}</span>
        {n >= GOOGLE_MIN_PHOTOS ? (
          <span className="flex items-center gap-1 text-[#15803D]">
            <Check size={14} />
            {p.photosEnough}
          </span>
        ) : (
          <span className="text-[#4B5563]">{p.photosNeedMore(GOOGLE_MIN_PHOTOS - n)}</span>
        )}
      </div>

      {problems.length > 0 && (
        <ul role="alert" className="m-0 flex list-none flex-col gap-1 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3 text-[13px] text-[#B91C1C]">
          {problems.map((msg, i) => (
            <li key={i}>{msg}</li>
          ))}
        </ul>
      )}

      {!propertyId ? (
        <p className="m-0 text-[14px] text-[#4B5563]">{p.photosSaveFirst}</p>
      ) : (
        <div
          className="grid grid-cols-3 gap-3 min-[700px]:grid-cols-5"
          onDragOver={(ev) => canAdd && ev.preventDefault()}
          onDrop={(ev) => {
            if (!canAdd) return;
            ev.preventDefault();
            void addFiles(Array.from(ev.dataTransfer.files));
          }}
        >
          {shown.map((ph, i) => {
            const dragging = order !== null && drag.current?.id === ph.id;
            return (
              <div
                key={ph.id}
                data-photo-id={ph.id}
                tabIndex={0}
                role="group"
                aria-label={p.photoMove(i + 1)}
                onPointerDown={(ev) => onPointerDown(ev, ph.id)}
                onPointerMove={onPointerMove}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                onKeyDown={(ev) => onKeyDown(ev, i)}
                onContextMenu={(ev) => order !== null && ev.preventDefault()}
                className={`relative aspect-[4/3] cursor-grab overflow-hidden rounded-[10px] bg-[#E5E7EB] outline-offset-2 select-none [-webkit-touch-callout:none] focus-visible:outline-2 focus-visible:outline-[#54821C] ${dragging ? "z-10 scale-[1.04] opacity-80 shadow-lg" : ""}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- photos come from Vercel Blob's own CDN, already sized */}
                <img src={ph.url} alt="" draggable={false} loading="lazy" className="pointer-events-none h-full w-full object-cover" />
                {i === 0 && <span className="absolute start-2 top-2 rounded-md bg-[#111827] px-2 py-0.5 text-[11px] font-semibold text-white">{p.photoCover}</span>}
                <button
                  type="button"
                  aria-label={p.photoRemove(i + 1)}
                  onPointerDown={(ev) => ev.stopPropagation()}
                  onClick={() => remove(ph.id)}
                  className="absolute end-1 top-1 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#111827]/75 text-white">
                    <X size={14} />
                  </span>
                </button>
              </div>
            );
          })}
          {Array.from({ length: pending }, (_, i) => (
            <div key={`up-${i}`} className="flex aspect-[4/3] flex-col items-center justify-center gap-1.5 rounded-[10px] bg-[#F3F4F6] text-[12px] text-[#4B5563]">
              <Spinner />
              {p.photoUploading}
            </div>
          ))}
          {ready && n + pending < MAX_PHOTOS && (
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={pending > 0}
              className="flex aspect-[4/3] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[10px] border-[1.5px] border-dashed border-[#9CA3AF] bg-white text-[13px] font-semibold text-[#3B6D11] disabled:cursor-wait disabled:opacity-60"
            >
              <UploadIcon />
              {p.photoUpload}
            </button>
          )}
        </div>
      )}
      {propertyId && !ready && <p className="m-0 text-[13px] text-[#4B5563]">{p.photosNotSetUp}</p>}
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png"
        multiple
        hidden
        onChange={(ev) => {
          const files = Array.from(ev.target.files ?? []);
          ev.target.value = "";
          void addFiles(files);
        }}
      />
    </Card>
  );
}
