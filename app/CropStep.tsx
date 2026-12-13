"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Cropper from "react-easy-crop";
import {
  DIE_SAFE_PX,
  FILL_MAX_ZOOM,
  FIT_MAX_ZOOM,
  PRINT_CELL_PX,
  canFill,
  clampFitOffset,
  defaultCropMode,
  fitCellSourcePx,
  fitSlack,
  getCroppedImg,
  getFitImg,
  getFitPreviewSource,
  isSoftCrop,
  renderFit,
  type CropArea,
  type CropMode,
} from "@/lib/cropImage";

/** Live FIT preview side while zooming/dragging (the real render runs on Use Photo). */
const FIT_PREVIEW_PX = 400;
const fitKeyOf = (zoom: number, x: number, y: number) => `${zoom}|${x}|${y}`;

/** Resolve after the browser has painted, so a busy label shows before a blocking render. */
const nextPaint = () => new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r, 0)));

export type PickedImage = { src: string; width: number; height: number };

/**
 * Photo can't print sharp at all — rejected at upload.
 *   Square: long edge < 720 (FIT still works down to that).
 *   2x3:    no FIT fallback, so a 2:3 crop at least 720 wide must fit.
 */
export function isTooSmallToPrint(img: { width: number; height: number }, square: boolean): boolean {
  return square
    ? Math.max(img.width, img.height) < PRINT_CELL_PX
    : !canFill(img.width, img.height, 2 / 3);
}

/**
 * Crop step shared by /order and /shop.
 *   FILL — the classic crop (pinch/drag), zoom to 3x. A crop under 720px is
 *          upscaled to 720 on export, with a soft-print note — never blocked.
 *          The default, and the only mode for 2x3.
 *   FIT  — square only: the whole photo inside the die-safe area, bleed filled
 *          from its own edges. Zoom 1..3 grows it from there (zoom 1 = plain
 *          FIT); once it overflows the cell on an axis it can be dragged along
 *          that axis. Offered side by side with FILL; auto-selected only for
 *          extreme shapes, or forced when the photo is too narrow for a 720px
 *          square crop.
 */
export function CropStep({
  image,
  square,
  onConfirm,
  onCancel,
}: {
  image: PickedImage;
  square: boolean;
  /**
   * cropPx: source px spanning the print cell — FILL: the crop's short side;
   * FIT: fitCellSourcePx at the chosen zoom. Under 720 = upscaled ("low res").
   */
  onConfirm: (blob: Blob, cropPx: number | null) => void;
  onCancel: () => void;
}) {
  const { src, width, height } = image;
  const aspect = square ? 1 : 2 / 3;
  const fillAllowed = canFill(width, height, aspect);
  const autoMode: CropMode = !square ? "fill" : !fillAllowed ? "fit" : defaultCropMode(width, height);
  const [mode, setMode] = useState<CropMode>(autoMode);

  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [cropAreaPx, setCropAreaPx] = useState<CropArea | null>(null);
  const onCropComplete = useCallback((_: CropArea, areaPx: CropArea) => {
    setCropAreaPx(areaPx);
  }, []);
  // Short side of the live crop in source px (width, for 1:1 and 2:3 alike).
  const cropPx = cropAreaPx ? Math.min(cropAreaPx.width, cropAreaPx.height * aspect) : null;
  const soft = mode === "fill" && cropPx !== null && isSoftCrop(cropPx);
  // Fill tile thumbnail: the live crop, or (before the cropper has reported
  // one, e.g. when FIT was auto-selected) the centred zoom-1 square.
  const side = Math.min(width, height);
  const thumbArea: CropArea = cropAreaPx ?? { x: (width - side) / 2, y: (height - side) / 2, width: side, height: side };

  // FIT view: zoom from plain FIT, pan offset in 720-cell px (always clamped).
  const [fitZoom, setFitZoom] = useState(1);
  const [fitOff, setFitOff] = useState({ x: 0, y: 0 });
  const fitKey = fitKeyOf(fitZoom, fitOff.x, fitOff.y);
  const slack = fitSlack(width, height, fitZoom);
  const canPan = slack.x > 0 || slack.y > 0;
  const fitSoft = isSoftCrop(fitCellSourcePx(width, height, fitZoom));

  const zoomFit = (z: number) => {
    // Zoom about the cell centre: scale the offset with the photo, then clamp.
    setFitOff((o) => clampFitOffset(width, height, z, (o.x * z) / fitZoom, (o.y * z) / fitZoom));
    setFitZoom(z);
  };

  // Plain FIT (zoom 1), rendered once up front for square photos as before,
  // so its tile can sit next to FILL's from the start. Zooming and dragging
  // never re-render it at full size — they only redraw the live preview. The
  // full-size render for a changed view runs once, on Use Photo.
  const [fit, setFit] = useState<{ blob: Blob; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The view is still plain FIT, so `fit` is exactly what Use Photo uploads. */
  const fitFresh = fit !== null && fitKey === fitKeyOf(1, 0, 0);
  /** Set from the first Use Photo tap until it finishes: blocks a second render. */
  const fitRendering = useRef(false);

  useEffect(() => {
    if (!square) return;
    let cancelled = false;
    let url: string | null = null;
    getFitImg(src)
      .then((blob) => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setFit({ blob, url });
      })
      .catch(() => {
        if (!cancelled) setError("Could not process that photo. Try another.");
      });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [square, src]);

  // Live preview: renderFit (the same renderer) at ~400px from a downscaled
  // copy, redrawn once per frame on any view change, into the big preview and
  // the FIT tile. Each sits under the zoom-1 image, which hides once the view
  // differs from it.
  const previewRef = useRef<HTMLCanvasElement>(null);
  const tileRef = useRef<HTMLCanvasElement>(null);
  const [previewSrc, setPreviewSrc] = useState<HTMLCanvasElement | null>(null);
  useEffect(() => {
    if (!square) return;
    let cancelled = false;
    getFitPreviewSource(src).then((c) => !cancelled && setPreviewSrc(c), () => {});
    return () => {
      cancelled = true;
    };
  }, [square, src]);
  const hasFit = fit !== null; // the canvas only mounts once there is a fit
  useEffect(() => {
    if (!previewSrc || !hasFit) return;
    const raf = requestAnimationFrame(() => {
      const r = renderFit(previewSrc, width, height, FIT_PREVIEW_PX, {
        zoom: fitZoom,
        offsetX: fitOff.x,
        offsetY: fitOff.y,
      });
      for (const c of [previewRef.current, tileRef.current]) c?.getContext("2d")?.drawImage(r, 0, 0);
    });
    return () => cancelAnimationFrame(raf);
  }, [previewSrc, hasFit, fitZoom, fitOff.x, fitOff.y, width, height]);

  // Pan by drag (pointer events: touch, pen and mouse alike). Screen px are
  // converted to 720-cell px from the preview's on-screen width. No slack on
  // either axis → nothing happens.
  const drag = useRef<{ id: number; x: number; y: number; ox: number; oy: number; k: number } | null>(null);
  // touch-action: none alone still lets Chrome's gesture detector see a fast
  // flick as a fling, and the next tap (e.g. Use Photo) is then spent stopping
  // it — no click. Cancelling touchmove while the photo can pan prevents that,
  // as react-easy-crop does for FILL. Native listener: React's is passive.
  const panRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = panRef.current;
    if (!el || !canPan) return;
    const stop = (e: TouchEvent) => e.preventDefault();
    el.addEventListener("touchmove", stop, { passive: false });
    return () => el.removeEventListener("touchmove", stop);
  }, [canPan, hasFit, mode]);
  const onPanStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canPan || drag.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      ox: fitOff.x,
      oy: fitOff.y,
      k: PRINT_CELL_PX / e.currentTarget.getBoundingClientRect().width,
    };
  };
  const onPanMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    setFitOff(
      clampFitOffset(width, height, fitZoom, d.ox + (e.clientX - d.x) * d.k, d.oy + (e.clientY - d.y) * d.k)
    );
  };
  const onPanEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (drag.current?.id !== e.pointerId) return;
    drag.current = null;
  };

  const confirm = async () => {
    // A tap that slips in before the button re-renders disabled must not
    // start a second FIT render.
    if (fitRendering.current) return;
    let handedOff = false;
    setBusy(true);
    setError(null);
    try {
      if (mode === "fit") {
        if (!fit) return;
        fitRendering.current = true;
        let blob = fit.blob; // untouched view: the up-front render is this exact output
        if (!fitFresh) {
          await nextPaint(); // show "Preparing your photo…" before the render blocks
          blob = await getFitImg(src, undefined, { zoom: fitZoom, offsetX: fitOff.x, offsetY: fitOff.y });
        }
        onConfirm(blob, Math.floor(fitCellSourcePx(width, height, fitZoom)));
        // The parent closes this step once it has the photo; stay locked until
        // then so a late tap can't render again. (An error unlocks for retry.)
        handedOff = true;
      } else {
        if (!cropAreaPx || cropPx === null) return;
        // react-easy-crop can report a square off by a pixel; trim it so a
        // soft crop upscales to exactly 720x720.
        const area = square ? { ...cropAreaPx, width: cropPx, height: cropPx } : cropAreaPx;
        const blob = await getCroppedImg(
          src,
          area,
          square
            ? { maxW: 1200, maxH: 1200, minW: PRINT_CELL_PX }
            : { maxW: 800, maxH: 1200, minW: PRINT_CELL_PX }
        );
        onConfirm(blob, Math.round(cropPx));
      }
    } catch {
      setError("Could not process that photo. Try another.");
    } finally {
      if (!handedOff) {
        fitRendering.current = false;
        setBusy(false);
      }
    }
  };

  // Die-safe guide inset, as a % of the square (60/720 per side).
  const guideInset = `${((PRINT_CELL_PX - DIE_SAFE_PX) / 2 / PRINT_CELL_PX) * 100}%`;

  return (
    <div className="parlor-card mt-6 overflow-hidden">
      <div className="relative w-full bg-charcoal" style={{ height: 360 }}>
        {mode === "fill" ? (
          <Cropper
            image={src}
            crop={crop}
            zoom={zoom}
            maxZoom={FILL_MAX_ZOOM}
            aspect={aspect}
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropComplete={onCropComplete}
            showGrid
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center p-4">
            {fit ? (
              <div
                ref={panRef}
                className={`relative h-full aspect-square select-none ${canPan ? "cursor-move" : ""}`}
                style={{ touchAction: canPan ? "none" : "auto" }}
                onPointerDown={onPanStart}
                onPointerMove={onPanMove}
                onPointerUp={onPanEnd}
                onPointerCancel={onPanEnd}
                data-testid="fit-preview"
              >
                <canvas
                  ref={previewRef}
                  width={FIT_PREVIEW_PX}
                  height={FIT_PREVIEW_PX}
                  className="absolute inset-0 w-full h-full"
                  aria-hidden
                />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={fit.url}
                  alt="Your whole photo, fitted to the magnet"
                  draggable={false}
                  className={`relative w-full h-full ${fitFresh ? "" : "invisible"}`}
                />
                {/* Faint magnet-edge guide: everything inside it is on the magnet. */}
                <div
                  className="absolute border border-dashed border-white/60 pointer-events-none"
                  style={{ inset: guideInset }}
                  aria-hidden
                />
              </div>
            ) : (
              <p className="text-xs text-cream/80 uppercase tracking-widest">Preparing preview…</p>
            )}
          </div>
        )}
      </div>
      <div className="p-4 space-y-3">
        {mode === "fill" && (
          <div>
            <input
              type="range"
              min={1}
              max={FILL_MAX_ZOOM}
              step={0.01}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="w-full"
              aria-label="Zoom"
            />
            {soft && (
              <p className="text-xs text-warmgray text-center mt-1" role="status">
                Zoomed in this far, this photo will print a little soft.
              </p>
            )}
          </div>
        )}
        {mode === "fit" && (
          <div>
            <input
              type="range"
              min={1}
              max={FIT_MAX_ZOOM}
              step={0.01}
              value={fitZoom}
              onChange={(e) => zoomFit(Number(e.target.value))}
              className="w-full"
              aria-label="Zoom"
            />
            {fitSoft && (
              <p className="text-xs text-warmgray text-center mt-1" role="status">
                Zoomed in this far, this photo will print a little soft.
              </p>
            )}
          </div>
        )}
        {square && (
          <div>
            {autoMode === "fit" && (
              <p className="text-sm text-navy text-center mb-2">
                {fillAllowed
                  ? "We fit your whole photo so nothing gets cut off. Prefer to crop? Tap Fill."
                  : "This photo is too narrow to crop sharply, so we fit the whole thing."}
              </p>
            )}
            <div role="radiogroup" aria-label="Crop mode" className="grid grid-cols-2 gap-2">
              <ModeTile
                label="Fill — crop to square"
                checked={mode === "fill"}
                disabled={!fillAllowed}
                onSelect={() => setMode("fill")}
              >
                {fillAllowed && (
                  // Live thumbnail of the current crop, positioned from the
                  // known natural size (no re-decode while dragging).
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={src}
                    alt=""
                    style={{
                      position: "absolute",
                      maxWidth: "none",
                      width: `${(width / thumbArea.width) * 100}%`,
                      height: `${(height / thumbArea.height) * 100}%`,
                      left: `${-(thumbArea.x / thumbArea.width) * 100}%`,
                      top: `${-(thumbArea.y / thumbArea.height) * 100}%`,
                    }}
                  />
                )}
              </ModeTile>
              <ModeTile
                label="Fit — whole photo"
                checked={mode === "fit"}
                onSelect={() => setMode("fit")}
              >
                {fit && (
                  <>
                    <canvas
                      ref={tileRef}
                      width={FIT_PREVIEW_PX}
                      height={FIT_PREVIEW_PX}
                      className="absolute inset-0 w-full h-full"
                    />
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={fit.url}
                      alt=""
                      className={`absolute inset-0 w-full h-full ${fitFresh ? "" : "invisible"}`}
                    />
                  </>
                )}
              </ModeTile>
            </div>
          </div>
        )}
        {error && <p className="text-sm text-red-700">{error}</p>}
        <div className="flex gap-2">
          <button className="btn-outline flex-1" onClick={onCancel}>Cancel</button>
          <button
            className="btn-primary flex-1 disabled:opacity-50"
            onClick={confirm}
            disabled={busy || (mode === "fit" ? !fit : !cropAreaPx)}
            aria-busy={busy}
          >
            {busy && mode === "fit" ? (
              <span className="inline-flex items-center justify-center gap-2">
                <span
                  className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
                  aria-hidden
                />
                Preparing your photo…
              </span>
            ) : (
              "Use Photo"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

function ModeTile({
  label,
  checked,
  disabled,
  onSelect,
  children,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onSelect: () => void;
  children?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onSelect}
      className={`rounded border-2 p-1.5 text-left transition disabled:opacity-40 ${
        checked ? "border-navy" : "border-bordercream hover:border-goldmuted"
      }`}
    >
      <div className="relative aspect-square w-full overflow-hidden rounded-sm bg-charcoal">{children}</div>
      <p className={`mt-1.5 text-xs text-center ${checked ? "text-navy font-semibold" : "text-warmgray"}`}>
        {label}
      </p>
    </button>
  );
}
