import { MAX_USER_AVATAR_BYTES } from "@/domain/avatar";

const MAX_AVATAR_DIMENSION = 512;

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Bild konnte nicht gelesen werden."));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

/**
 * Skaliert und schneidet große Smartphone-Fotos clientseitig quadratisch auf
 * maximal 512×512 px zu, damit der Upload schnell bleibt und unter 2 MB liegt.
 * Fällt bei Bedarf (z. B. animierte GIFs oder fehlende Canvas-Unterstützung)
 * transparent auf die Originaldatei zurück.
 */
export async function prepareAvatarUploadFile(file: File): Promise<File> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return file;
  }

  // Kleine GIFs unverändert lassen (Animation bleibt erhalten)
  if (file.type === "image/gif" && file.size <= MAX_USER_AVATAR_BYTES) {
    return file;
  }

  try {
    const img = await loadImageElement(file);
    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (!srcW || !srcH) return file;

    // Bereits quadratisch, kompakt und unter Limit -> Original direkt nutzen
    if (
      srcW === srcH &&
      srcW <= MAX_AVATAR_DIMENSION &&
      file.size <= 350 * 1024 &&
      ["image/png", "image/jpeg", "image/webp"].includes(file.type)
    ) {
      return file;
    }

    const cropSize = Math.min(srcW, srcH);
    const offsetX = Math.floor((srcW - cropSize) / 2);
    const offsetY = Math.floor((srcH - cropSize) / 2);
    const targetSize = Math.min(cropSize, MAX_AVATAR_DIMENSION);

    const canvas = document.createElement("canvas");
    canvas.width = targetSize;
    canvas.height = targetSize;

    const ctx = canvas.getContext("2d");
    if (!ctx) return file;

    ctx.drawImage(
      img,
      offsetX,
      offsetY,
      cropSize,
      cropSize,
      0,
      0,
      targetSize,
      targetSize
    );

    // WebP bevorzugen, sonst JPEG als universeller Fallback
    let blob = await canvasToBlob(canvas, "image/webp", 0.86);
    let mimeType = "image/webp";
    let ext = "webp";

    if (!blob || blob.type !== "image/webp") {
      blob = await canvasToBlob(canvas, "image/jpeg", 0.88);
      mimeType = "image/jpeg";
      ext = "jpg";
    }

    if (!blob || blob.size === 0 || blob.size > MAX_USER_AVATAR_BYTES) {
      return file;
    }

    return new File([blob], `avatar.${ext}`, { type: mimeType });
  } catch {
    return file;
  }
}
