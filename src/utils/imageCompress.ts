export interface CompressResult {
  file: File;
  compressed: boolean;
  originalBytes: number;
  finalBytes: number;
  width: number;
  height: number;
}

const loadDrawable = async (file: File): Promise<{ source: CanvasImageSource; width: number; height: number; dispose: () => void }> => {
  if (typeof createImageBitmap === "function") {
    const bitmap = await createImageBitmap(file);
    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      dispose: () => bitmap.close(),
    };
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("无法解析图片"));
      img.src = objectUrl;
    });
    return {
      source: image,
      width: image.naturalWidth || image.width,
      height: image.naturalHeight || image.height,
      dispose: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (error) {
    URL.revokeObjectURL(objectUrl);
    throw error;
  }
};

export const compressWallpaperToWebp = async (
  file: File,
  maxDimension: number,
  quality = 0.88,
): Promise<CompressResult> => {
  const originalBytes = file.size;
  let drawable: Awaited<ReturnType<typeof loadDrawable>> | null = null;
  try {
    drawable = await loadDrawable(file);
    const { width, height } = drawable;
    if (!width || !height) {
      return { file, compressed: false, originalBytes, finalBytes: originalBytes, width: 0, height: 0 };
    }

    const longest = Math.max(width, height);
    const scale = maxDimension > 0 && longest > maxDimension ? maxDimension / longest : 1;
    const targetWidth = Math.max(1, Math.round(width * scale));
    const targetHeight = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return { file, compressed: false, originalBytes, finalBytes: originalBytes, width, height };
    }
    ctx.drawImage(drawable.source, 0, 0, targetWidth, targetHeight);

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((result) => resolve(result), "image/webp", quality);
    });
    if (!blob || blob.type !== "image/webp") {
      return { file, compressed: false, originalBytes, finalBytes: originalBytes, width, height };
    }
    if (scale === 1 && blob.size >= originalBytes) {
      return { file, compressed: false, originalBytes, finalBytes: originalBytes, width, height };
    }

    const baseName = file.name.replace(/\.[^.]+$/, "") || "wallpaper";
    const nextFile = new File([blob], `${baseName}.webp`, { type: "image/webp", lastModified: Date.now() });
    return {
      file: nextFile,
      compressed: true,
      originalBytes,
      finalBytes: nextFile.size,
      width: targetWidth,
      height: targetHeight,
    };
  } catch {
    return { file, compressed: false, originalBytes, finalBytes: originalBytes, width: 0, height: 0 };
  } finally {
    drawable?.dispose();
  }
};
