import { useEffect, useRef, useState, type ChangeEvent, type PointerEvent } from "react";
import { AlertCircle, Camera, RotateCcw, RotateCw, Trash2, Upload, ZoomIn } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { saveLocalProfilePhoto, removeLocalProfilePhoto } from "@/lib/localProfilePhoto";
import { triggerHaptic } from "@/lib/haptics";

interface ProfilePhotoDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId?: string | null;
  currentPhotoUrl?: string;
}

const PREVIEW_SIZE = 240;
const EXPORT_SIZE = 512;
const MAX_SOURCE_BYTES = 12 * 1024 * 1024; // 12 MB input safety cap

function clampOffset(
  offset: { x: number; y: number },
  imgW: number,
  imgH: number,
  rotation: number,
  zoom: number,
  frameSize: number,
): { x: number; y: number } {
  if (imgW <= 0 || imgH <= 0) return { x: 0, y: 0 };
  const swapped = rotation % 180 !== 0;
  const effW = swapped ? imgH : imgW;
  const effH = swapped ? imgW : imgH;
  const baseScale = Math.max(frameSize / effW, frameSize / effH);
  const scale = baseScale * zoom;
  const drawnW = effW * scale;
  const drawnH = effH * scale;
  const maxX = Math.max(0, (drawnW - frameSize) / 2);
  const maxY = Math.max(0, (drawnH - frameSize) / 2);
  return {
    x: Math.max(-maxX, Math.min(maxX, offset.x)),
    y: Math.max(-maxY, Math.min(maxY, offset.y)),
  };
}

function drawCroppedToCanvas(
  canvas: HTMLCanvasElement,
  img: HTMLImageElement,
  size: number,
  offset: { x: number; y: number },
  rotation: number,
  zoom: number,
  previewSize: number,
) {
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.clearRect(0, 0, size, size);

  const imgW = img.naturalWidth;
  const imgH = img.naturalHeight;
  if (imgW <= 0 || imgH <= 0) return;

  const swapped = rotation % 180 !== 0;
  const effW = swapped ? imgH : imgW;
  const effH = swapped ? imgW : imgH;
  const ratio = size / previewSize;
  const baseScale = Math.max(size / effW, size / effH);
  const scale = baseScale * zoom;

  ctx.save();
  ctx.translate(size / 2 + offset.x * ratio, size / 2 + offset.y * ratio);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.scale(scale, scale);
  ctx.drawImage(img, -imgW / 2, -imgH / 2, imgW, imgH);
  ctx.restore();
}

export function ProfilePhotoDialog({
  open,
  onOpenChange,
  userId,
  currentPhotoUrl,
}: ProfilePhotoDialogProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  const [sourceImg, setSourceImg] = useState<HTMLImageElement | null>(null);
  const [sourceObjectUrl, setSourceObjectUrl] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Reset transient editor state when dialog closes
  useEffect(() => {
    if (!open) {
      setErrorMsg(null);
      setZoom(1);
      setRotation(0);
      setOffset({ x: 0, y: 0 });
      setSourceImg(null);
      setSourceObjectUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    }
  }, [open]);

  // Cleanup any created object URL on unmount
  useEffect(() => {
    return () => {
      if (sourceObjectUrl) URL.revokeObjectURL(sourceObjectUrl);
    };
  }, [sourceObjectUrl]);

  // Redraw live preview canvas whenever transform changes
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas || !sourceImg) return;
    drawCroppedToCanvas(canvas, sourceImg, PREVIEW_SIZE, offset, rotation, zoom, PREVIEW_SIZE);
  }, [sourceImg, offset, rotation, zoom]);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setErrorMsg(null);
    if (!file.type.startsWith("image/")) {
      setErrorMsg("Please choose an image file (JPG, PNG, or WebP).");
      return;
    }
    if (file.size > MAX_SOURCE_BYTES) {
      setErrorMsg("That image is too large. Choose one under 12 MB.");
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setSourceObjectUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return objectUrl;
      });
      setSourceImg(img);
      setZoom(1);
      setRotation(0);
      setOffset({ x: 0, y: 0 });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      setErrorMsg("Couldn't open that image. Try another photo.");
    };
    img.src = objectUrl;
  };

  const handlePointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!sourceImg) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: offset.x,
      origY: offset.y,
    };
  };

  const handlePointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current || !sourceImg) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    const next = clampOffset(
      { x: dragRef.current.origX + dx, y: dragRef.current.origY + dy },
      sourceImg.naturalWidth,
      sourceImg.naturalHeight,
      rotation,
      zoom,
      PREVIEW_SIZE,
    );
    setOffset(next);
  };

  const handlePointerEnd = () => {
    dragRef.current = null;
  };

  const handleZoomChange = (nextZoom: number) => {
    setZoom(nextZoom);
    if (sourceImg) {
      setOffset((prev) =>
        clampOffset(prev, sourceImg.naturalWidth, sourceImg.naturalHeight, rotation, nextZoom, PREVIEW_SIZE),
      );
    }
  };

  const handleRotate = () => {
    const nextRot = (rotation + 90) % 360;
    setRotation(nextRot);
    if (sourceImg) {
      setOffset((prev) =>
        clampOffset(prev, sourceImg.naturalWidth, sourceImg.naturalHeight, nextRot, zoom, PREVIEW_SIZE),
      );
    }
    triggerHaptic("light");
  };

  const handleReset = () => {
    setZoom(1);
    setRotation(0);
    setOffset({ x: 0, y: 0 });
    triggerHaptic("light");
  };

  const handleSave = async () => {
    if (!sourceImg) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const exportCanvas = document.createElement("canvas");
      drawCroppedToCanvas(exportCanvas, sourceImg, EXPORT_SIZE, offset, rotation, zoom, PREVIEW_SIZE);
      const blob = await new Promise<Blob>((resolve, reject) => {
        exportCanvas.toBlob(
          (result) => {
            if (result) resolve(result);
            else reject(new Error("Could not process your photo."));
          },
          "image/jpeg",
          0.88,
        );
      });
      await saveLocalProfilePhoto(userId, blob);
      triggerHaptic("success");
      onOpenChange(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not save your photo. Try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async () => {
    setRemoving(true);
    setErrorMsg(null);
    try {
      await removeLocalProfilePhoto(userId);
      triggerHaptic("light");
      onOpenChange(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not remove your photo. Try again.");
    } finally {
      setRemoving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100%-2rem)] max-w-sm rounded-[20px] border border-border bg-card p-5 sm:p-6 space-y-5">
        <DialogHeader className="text-left space-y-1 pr-10">
          <DialogTitle className="text-[17px] font-semibold tracking-tight text-foreground">
            Profile photo
          </DialogTitle>
          <DialogDescription className="text-[13px] text-muted-foreground leading-relaxed">
            Saved privately on this device. Removing the original won&apos;t erase it.
          </DialogDescription>
        </DialogHeader>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="sr-only"
          aria-label="Choose profile photo"
        />

        {/* Circular Crop Preview */}
        <div className="flex flex-col items-center gap-4">
          {sourceImg ? (
            <div className="relative flex flex-col items-center gap-3">
              <div
                className="relative overflow-hidden rounded-full border-2 border-border bg-muted touch-none cursor-grab active:cursor-grabbing"
                style={{ width: PREVIEW_SIZE, height: PREVIEW_SIZE }}
              >
                <canvas
                  ref={previewCanvasRef}
                  width={PREVIEW_SIZE}
                  height={PREVIEW_SIZE}
                  className="block w-full h-full"
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerEnd}
                  onPointerCancel={handlePointerEnd}
                  onLostPointerCapture={handlePointerEnd}
                />
              </div>
              <p className="text-[12px] text-muted-foreground">
                Drag to position
              </p>
            </div>
          ) : (
            <div className="size-36 rounded-full border border-dashed border-border bg-muted/60 overflow-hidden flex items-center justify-center">
              {currentPhotoUrl ? (
                <img
                  src={currentPhotoUrl}
                  alt="Current profile photo"
                  className="w-full h-full object-cover"
                />
              ) : (
                <Camera className="size-8 text-muted-foreground" aria-hidden="true" />
              )}
            </div>
          )}

          {/* Editor Tools (shown once a photo is selected) */}
          {sourceImg && (
            <div className="w-full space-y-3 pt-1">
              <label className="flex items-center gap-3 w-full">
                <ZoomIn className="size-4 text-muted-foreground shrink-0" aria-hidden="true" />
                <span className="sr-only">Zoom</span>
                <input
                  type="range"
                  min={1}
                  max={3}
                  step={0.02}
                  value={zoom}
                  onChange={(e) => handleZoomChange(Number(e.target.value))}
                  aria-label="Zoom photo"
                  className="w-full accent-primary h-6 cursor-pointer"
                />
                <span className="text-[12px] font-mono text-muted-foreground tabular-nums w-9 text-right shrink-0">
                  {zoom.toFixed(1)}×
                </span>
              </label>

              <div className="grid grid-cols-2 gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleRotate}
                  className="min-h-[44px] px-4 rounded-[12px] text-[13px] font-medium gap-1.5 whitespace-nowrap"
                >
                  <RotateCw className="size-4 shrink-0" aria-hidden="true" />
                  <span>Rotate</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleReset}
                  className="min-h-[44px] px-4 rounded-[12px] text-[13px] font-medium gap-1.5 whitespace-nowrap"
                >
                  <RotateCcw className="size-4 shrink-0" aria-hidden="true" />
                  <span>Reset</span>
                </Button>
              </div>
            </div>
          )}
        </div>

        {errorMsg && (
          <p className="flex items-center gap-2 text-[13px] text-destructive" role="alert">
            <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
            <span>{errorMsg}</span>
          </p>
        )}

        {/* Primary & Secondary Actions */}
        <div className="flex flex-col gap-2.5 pt-1">
          {sourceImg ? (
            <>
              <Button
                type="button"
                loading={saving}
                disabled={saving}
                onClick={() => void handleSave()}
                className="w-full min-h-[44px] rounded-[12px] text-[14px] font-semibold bg-primary hover:bg-primary-hover text-primary-foreground whitespace-nowrap"
              >
                {saving ? "Saving…" : "Save photo"}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={() => fileInputRef.current?.click()}
                className="w-full min-h-[44px] rounded-[12px] text-[14px] font-medium gap-2 whitespace-nowrap"
              >
                <Upload className="size-4 shrink-0" aria-hidden="true" />
                <span>Choose another</span>
              </Button>
            </>
          ) : (
            <>
              <Button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full min-h-[44px] rounded-[12px] text-[14px] font-semibold bg-primary hover:bg-primary-hover text-primary-foreground gap-2 whitespace-nowrap"
              >
                <Upload className="size-4 shrink-0" aria-hidden="true" />
                <span>{currentPhotoUrl ? "Choose new photo" : "Choose photo"}</span>
              </Button>
              {currentPhotoUrl && (
                <Button
                  type="button"
                  variant="destructive"
                  disabled={removing}
                  onClick={() => void handleRemove()}
                  className="w-full min-h-[44px] rounded-[12px] text-[14px] font-medium gap-2 whitespace-nowrap"
                >
                  <Trash2 className="size-4 shrink-0" aria-hidden="true" />
                  <span>{removing ? "Removing…" : "Remove photo"}</span>
                </Button>
              )}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
