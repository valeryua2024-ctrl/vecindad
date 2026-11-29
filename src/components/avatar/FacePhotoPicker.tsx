"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { cropFace, findFace, initialCrop, loadPhoto } from "@/lib/face";
import type { FaceCrop } from "@/lib/state";

type Dimensions = { w: number; h: number };
type FaceWindow = { w: number; h: number };
type Point = { x: number; y: number };
type Gesture =
  | { kind: "pan"; pointerId: number; start: Point; base: FaceCrop }
  | { kind: "pinch"; pointerIds: [number, number]; distance: number; midpoint: Point; base: FaceCrop };

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const midpoint = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export default function FacePhotoPicker({ face, faceSrc, crop: savedCrop, dimensions: savedDimensions, faceWindow, stage, onFace, onError }: {
  face: string | null;
  faceSrc: string | null;
  crop: FaceCrop | null;
  dimensions: Dimensions | null;
  faceWindow?: FaceWindow;
  stage?: HTMLDivElement | null;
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
  const [source, setSource] = useState<string | null>(faceSrc);
  const [crop, setCrop] = useState<FaceCrop | null>(savedCrop);
  const [dimensions, setDimensions] = useState<Dimensions | null>(savedDimensions);
  const [baseWidth, setBaseWidth] = useState(savedCrop?.w || 0);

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
      next = {
        ...currentGesture.base,
        cx: clamp(currentGesture.base.cx - (point.x - currentGesture.start.x) * scaleX, 0, size.w),
        cy: clamp(currentGesture.base.cy - (point.y - currentGesture.start.y) * scaleY, 0, size.h),
      };
    } else {
      const first = pointers.current.get(currentGesture.pointerIds[0]);
      const second = pointers.current.get(currentGesture.pointerIds[1]);
      if (!first || !second) return;
      const currentDistance = Math.max(1, distance(first, second));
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
      if (pendingApply.current !== null) window.clearTimeout(pendingApply.current);
      pendingApply.current = null;
      const src = sourceRef.current;
      if (src && size && currentCrop) void apply(src, currentCrop, size);
    }
  };

  const keyboardAdjust = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const current = cropRef.current, size = dimensionsRef.current, src = sourceRef.current;
    if (!current || !size || !src) return;
    const step = Math.max(1, current.w * 0.035);
    let next: FaceCrop | null = null;
    if (event.key === "ArrowLeft") next = { ...current, cx: clamp(current.cx + step, 0, size.w) };
    if (event.key === "ArrowRight") next = { ...current, cx: clamp(current.cx - step, 0, size.w) };
    if (event.key === "ArrowUp") next = { ...current, cy: clamp(current.cy + step, 0, size.h) };
    if (event.key === "ArrowDown") next = { ...current, cy: clamp(current.cy - step, 0, size.h) };
    if (event.key === "+" || event.key === "=") next = { ...current, w: Math.max((baseWidth || current.w) / 2.4, current.w / 1.08) };
    if (event.key === "-") next = { ...current, w: Math.min((baseWidth || current.w) / 0.55, current.w * 1.08) };
    if (next) { event.preventDefault(); void apply(src, next, size); }
  };

  return <div className="face-photo-picker">
    <input ref={fileRef} type="file" accept="image/*" hidden onChange={(event) => { const file = event.target.files?.[0]; if (file) void upload(file); event.target.value = ""; }} />
    <button className="btn photo-upload" type="button" onClick={() => fileRef.current?.click()}>{face ? "Cambiar foto" : "Subir foto de la cara"}</button>
    {source && crop && dimensions && baseWidth > 0 && <div className="face-adjustments">
      <label className="adj"><span>Acercar o alejar</span><input aria-label="Zoom de la cara" type="range" min="0.55" max="2.4" step="0.01" value={baseWidth / crop.w} onChange={(event) => void apply(source, { ...crop, w: baseWidth / Number(event.target.value) }, dimensions)} /></label>
      <label className="adj"><span>Mover izquierda/derecha</span><input aria-label="Mover la cara a los lados" type="range" min="0" max={dimensions.w} step="1" value={crop.cx} onChange={(event) => void apply(source, { ...crop, cx: Number(event.target.value) }, dimensions)} /></label>
      <label className="adj"><span>Mover arriba/abajo</span><input aria-label="Mover la cara arriba o abajo" type="range" min="0" max={dimensions.h} step="1" value={crop.cy} onChange={(event) => void apply(source, { ...crop, cy: Number(event.target.value) }, dimensions)} /></label>
      <div className="face-rotate" aria-label="Girar la foto">
        <span>Girar</span>
        <button type="button" aria-label="Girar a la izquierda" onClick={() => void apply(source, { ...crop, rotation: ((crop.rotation || 0) - 5 + 360) % 360 }, dimensions)}>↶</button>
        <button type="button" aria-label="Girar a la derecha" onClick={() => void apply(source, { ...crop, rotation: ((crop.rotation || 0) + 5) % 360 }, dimensions)}>↷</button>
      </div>
    </div>}
    {stage && source && crop && dimensions && faceWindow && createPortal(
      <div
        className="face-gesture-layer"
        role="group"
        tabIndex={0}
        aria-label="Arrastre la foto para acomodarla o pellizque para acercar y alejar. También puede usar las flechas y las teclas más y menos."
        onPointerDown={pointerDown}
        onPointerMove={pointerMove}
        onPointerUp={pointerEnd}
        onPointerCancel={pointerEnd}
        onKeyDown={keyboardAdjust}
      />,
      stage,
    )}
  </div>;
}
