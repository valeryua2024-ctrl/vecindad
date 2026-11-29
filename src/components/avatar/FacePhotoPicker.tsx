"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import { cropFace, findFace, initialCrop, loadPhoto } from "@/lib/face";
import type { FaceCrop } from "@/lib/state";

type Dimensions = { w: number; h: number };
type FaceWindow = { w: number; h: number };
type Point = { x: number; y: number };
type GuideStep = "drag" | "pinch" | null;
type Gesture =
  | { kind: "pan"; pointerId: number; start: Point; base: FaceCrop }
  | { kind: "pinch"; pointerIds: [number, number]; distance: number; midpoint: Point; base: FaceCrop };

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const midpoint = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export default function FacePhotoPicker({ face, faceSrc, crop: savedCrop, dimensions: savedDimensions, faceWindow, stage, disabled = false, onAdjustmentComplete, onFace, onError }: {
  face: string | null;
  faceSrc: string | null;
  crop: FaceCrop | null;
  dimensions: Dimensions | null;
  faceWindow?: FaceWindow;
  stage?: HTMLDivElement | null;
  disabled?: boolean;
  onAdjustmentComplete?: () => void;
  onFace: (face: string, source: string, crop: FaceCrop, dimensions: Dimensions) => void;
  onError: (message: string) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const latest = useRef(0);
  const sourceRef = useRef<string | null>(faceSrc);
  const cropRef = useRef<FaceCrop | null>(savedCrop);
  const dimensionsRef = useRef<Dimensions | null>(savedDimensions);
  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef<Gesture | null>(null);
  const pendingApply = useRef<number | null>(null);
  const guideStepRef = useRef<GuideStep>(face ? "drag" : null);
  const horizontalDrag = useRef(false);
  const [source, setSource] = useState<string | null>(faceSrc);
  const [crop, setCrop] = useState<FaceCrop | null>(savedCrop);
  const [dimensions, setDimensions] = useState<Dimensions | null>(savedDimensions);
  const [baseWidth, setBaseWidth] = useState(savedCrop?.w || 0);
  const [guideStep, setGuideStep] = useState<GuideStep>(face ? "drag" : null);

  const updateGuideStep = (step: GuideStep) => {
    guideStepRef.current = step;
    setGuideStep(step);
  };

  useEffect(() => {
    cropRef.current = crop;
    dimensionsRef.current = dimensions;
  }, [crop, dimensions]);

  useEffect(() => {
    if (faceSrc && sourceRef.current !== faceSrc) {
      sourceRef.current = faceSrc;
      setSource(faceSrc);
      setCrop(savedCrop);
      setDimensions(savedDimensions);
      setBaseWidth(savedCrop?.w || 0);
      updateGuideStep("drag");
    }
  }, [faceSrc, savedCrop, savedDimensions]);

  const apply = async (src: string, next: FaceCrop, size: Dimensions) => {
    const ticket = ++latest.current;
    setCrop(next);
    cropRef.current = next;
    try {
      const result = await cropFace(src, next, "#F0C6A7");
      if (ticket === latest.current) onFace(result, src, next, size);
    } catch (error) {
      onError(error instanceof Error ? error.message : "No pude ajustar esa foto. Pruebe con otra.");
    }
  };

  const saveGestureCrop = (next: FaceCrop) => {
    const src = sourceRef.current, size = dimensionsRef.current;
    if (!src || !size) return;
    cropRef.current = next;
    setCrop(next);
    if (pendingApply.current !== null) window.clearTimeout(pendingApply.current);
    pendingApply.current = window.setTimeout(() => {
      pendingApply.current = null;
      void apply(src, next, size);
    }, 70);
  };

  const upload = async (file: File) => {
    try {
      const canvas = await loadPhoto(file);
      const found = await findFace(canvas);
      const next = initialCrop(canvas, found);
      const src = canvas.toDataURL("image/jpeg", 0.88);
      const size = { w: canvas.width, h: canvas.height };
      sourceRef.current = src;
      cropRef.current = next;
      dimensionsRef.current = size;
      setSource(src);
      setCrop(next);
      setDimensions(size);
      setBaseWidth(next.w);
      updateGuideStep("drag");
      await apply(src, next, size);
    } catch (error) {
      onError(error instanceof Error ? error.message : "No pude abrir esa foto. Pruebe con otra.");
    }
  };

  const pointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const currentCrop = cropRef.current;
    if (!sourceRef.current || !currentCrop || !dimensionsRef.current || !faceWindow) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    if (pointers.current.size === 0) horizontalDrag.current = false;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size === 1) {
      gesture.current = { kind: "pan", pointerId: event.pointerId, start: { x: event.clientX, y: event.clientY }, base: currentCrop };
    } else if (pointers.current.size === 2) {
      const [firstId, secondId] = Array.from(pointers.current.keys()) as [number, number];
      const first = pointers.current.get(firstId)!, second = pointers.current.get(secondId)!;
      gesture.current = { kind: "pinch", pointerIds: [firstId, secondId], distance: Math.max(1, distance(first, second)), midpoint: midpoint(first, second), base: currentCrop };
    }
  };

  const pointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(event.pointerId)) return;
    event.preventDefault();
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const currentGesture = gesture.current, size = dimensionsRef.current;
    const canvasRect = stage?.querySelector("canvas")?.getBoundingClientRect();
    if (!currentGesture || !size || !canvasRect || !faceWindow) return;
    const faceWidth = Math.max(24, canvasRect.width * faceWindow.w);
    const faceHeight = Math.max(24, canvasRect.height * faceWindow.h);
    const scaleX = currentGesture.base.w / faceWidth;
    const scaleY = (currentGesture.base.w * 344 / 280) / faceHeight;
    let next: FaceCrop;

    if (currentGesture.kind === "pan") {
      const point = pointers.current.get(currentGesture.pointerId);
      if (!point) return;
      const deltaX = point.x - currentGesture.start.x;
      const deltaY = point.y - currentGesture.start.y;
      if (guideStepRef.current === "drag" && Math.abs(deltaX) >= 24 && Math.abs(deltaX) > Math.abs(deltaY) * 1.25) horizontalDrag.current = true;
      next = {
        ...currentGesture.base,
        cx: clamp(currentGesture.base.cx - deltaX * scaleX, 0, size.w),
        cy: clamp(currentGesture.base.cy - deltaY * scaleY, 0, size.h),
      };
    } else {
      const first = pointers.current.get(currentGesture.pointerIds[0]);
      const second = pointers.current.get(currentGesture.pointerIds[1]);
      if (!first || !second) return;
      const currentDistance = Math.max(1, distance(first, second));
      const pinchRatio = currentDistance / currentGesture.distance;
      if (guideStepRef.current === "pinch" && (pinchRatio >= 1.12 || pinchRatio <= 0.88)) {
        updateGuideStep(null);
        onAdjustmentComplete?.();
      }
      const center = midpoint(first, second);
      const minWidth = (baseWidth || currentGesture.base.w) / 2.4;
      const maxWidth = (baseWidth || currentGesture.base.w) / 0.55;
      next = {
        ...currentGesture.base,
        cx: clamp(currentGesture.base.cx - (center.x - currentGesture.midpoint.x) * scaleX, 0, size.w),
        cy: clamp(currentGesture.base.cy - (center.y - currentGesture.midpoint.y) * scaleY, 0, size.h),
        w: clamp(currentGesture.base.w * currentGesture.distance / currentDistance, minWidth, maxWidth),
      };
    }
    saveGestureCrop(next);
  };

  const pointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    pointers.current.delete(event.pointerId);
    const size = dimensionsRef.current, currentCrop = cropRef.current;
    if (pointers.current.size === 1 && currentCrop) {
      const [pointerId, point] = Array.from(pointers.current.entries())[0];
      gesture.current = { kind: "pan", pointerId, start: point, base: currentCrop };
    } else if (!pointers.current.size) {
      gesture.current = null;
      if (guideStepRef.current === "drag" && horizontalDrag.current) updateGuideStep("pinch");
      horizontalDrag.current = false;
      if (pendingApply.current !== null) window.clearTimeout(pendingApply.current);
      pendingApply.current = null;
      const src = sourceRef.current;
      if (src && size && currentCrop) void apply(src, currentCrop, size);
    }
  };

  return <div className="face-photo-picker">
    <input ref={fileRef} type="file" accept="image/*" hidden onChange={(event) => { const file = event.target.files?.[0]; if (file) void upload(file); event.target.value = ""; }} />
    <button className="btn photo-upload" type="button" disabled={disabled} onClick={() => fileRef.current?.click()}>{face ? "Cambiar foto" : "Subir foto de la cara"}</button>
    {stage && source && crop && dimensions && faceWindow && createPortal(
      <>
        <div
          className="face-gesture-layer"
          role="group"
          aria-label="Arrastre la foto para acomodarla o pellizque para acercar y alejar."
          onPointerDown={pointerDown}
          onPointerMove={pointerMove}
          onPointerUp={pointerEnd}
          onPointerCancel={pointerEnd}
        />
        {guideStep && <div className="face-gesture-guide" aria-hidden="true">
          {guideStep === "drag" ? <span className="face-guide-hand">
            <svg viewBox="0 0 72 72" focusable="false">
              <path d="M25 39V20c0-5 7-5 7 0v12-19c0-5 7-5 7 0v19-16c0-5 7-5 7 0v16-10c0-5 7-5 7 0v19c0 12-8 20-20 20h-2c-7 0-12-4-15-11l-5-12c-1-4 4-6 6-2l5 8" />
              <path className="face-guide-cuff" d="m16 52 8-3" />
            </svg>
          </span> : <span className="face-guide-pinch">
            <svg viewBox="0 0 72 52" focusable="false">
              <path className="pinch-finger pinch-left" d="M22 42V18c0-8 11-8 11 0v23c0 4-3 7-7 7h-1" />
              <path className="pinch-finger pinch-right" d="M50 42V18c0-8-11-8-11 0v23c0 4 3 7 7 7h1" />
            </svg>
          </span>}
          <span className="face-guide-phrases">
            {guideStep === "drag" ? "Arrastra de lado a lado" : "Pellizca para acercar"}
          </span>
        </div>}
        <div className="face-stage-rotate" role="group" aria-label="Girar la foto">
          <button type="button" aria-label="Girar un poco a la izquierda" onClick={() => void apply(source, { ...crop, rotation: ((crop.rotation || 0) - 5 + 360) % 360 }, dimensions)}>↶</button>
          <button type="button" aria-label="Girar un poco a la derecha" onClick={() => void apply(source, { ...crop, rotation: ((crop.rotation || 0) + 5) % 360 }, dimensions)}>↷</button>
        </div>
      </>,
      stage,
    )}
  </div>;
}
