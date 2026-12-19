import type { ThemeMode } from '../types';
import { getThemeMeta } from '../data/themes';

/** Compresses any image File/Blob down to a compact WebP (or JPEG fallback) Data URL safe for Firestore. */
export async function compressImageToDataUrl(
  blob: Blob,
  maxDimension = 640,
  quality = 0.8
): Promise<string> {
  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image load failed'));
      el.src = objectUrl;
    });

    const scale = Math.min(1, maxDimension / Math.max(img.width, img.height, 1));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    ctx.drawImage(img, 0, 0, width, height);

    let result = canvas.toDataURL('image/webp', quality);
    if (!result.startsWith('data:image/webp')) {
      result = canvas.toDataURL('image/jpeg', quality);
    }
    return result;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export interface ShareCardInput {
  theme: ThemeMode;
  coupleTitle: string;
  motto: string;
  nameA: string;
  nameB: string;
  startDateFormatted: string;
  daysTogether: number;
  coverPhotoUrl?: string;
}

/** Generates a 1080×1350 luxury keepsake PNG card of the couple's relationship milestone. */
export async function renderRelationshipShareCard(input: ShareCardInput): Promise<Blob> {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const meta = getThemeMeta(input.theme);

  // Background gradient
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, meta.swatches[0]);
  bg.addColorStop(0.55, meta.isLight ? '#ffffff' : '#161626');
  bg.addColorStop(1, meta.swatches[0]);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Optional cover photo at top
  if (input.coverPhotoUrl) {
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.crossOrigin = 'anonymous';
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('cover load failed'));
        el.src = input.coverPhotoUrl!;
      });
      ctx.save();
      ctx.globalAlpha = meta.isLight ? 0.42 : 0.36;
      const ratio = Math.max(W / img.width, H / img.height);
      const dw = img.width * ratio;
      const dh = img.height * ratio;
      ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
      ctx.restore();
    } catch {
      // skip external CORS cover
    }
  }

  // Ambient glow orbs
  const g1 = ctx.createRadialGradient(260, 320, 20, 260, 320, 520);
  g1.addColorStop(0, `${meta.swatches[1]}66`);
  g1.addColorStop(1, 'transparent');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, W, H);

  const g2 = ctx.createRadialGradient(840, 1020, 20, 840, 1020, 540);
  g2.addColorStop(0, `${meta.swatches[2]}66`);
  g2.addColorStop(1, 'transparent');
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, W, H);

  // Glass frame
  const ink = meta.isLight ? '#141522' : '#f7f5f8';
  const muted = meta.isLight ? 'rgba(20,21,34,0.68)' : 'rgba(247,245,248,0.68)';
  ctx.fillStyle = meta.isLight ? 'rgba(255,255,255,0.72)' : 'rgba(15,16,25,0.68)';
  ctx.strokeStyle = meta.isLight ? 'rgba(20,21,34,0.14)' : 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(72, 120, W - 144, H - 240, 56);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';

  // Brand mark
  ctx.fillStyle = meta.swatches[1];
  ctx.font = '700 28px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('L O V E', W / 2, 240);

  // Couple title
  ctx.fillStyle = ink;
  ctx.font = '700 64px Outfit, "Vazirmatn", system-ui, sans-serif';
  ctx.fillText(input.coupleTitle || `${input.nameA} & ${input.nameB}`, W / 2, 360, W - 220);

  // Giant Day Count
  const numGrad = ctx.createLinearGradient(280, 520, 800, 680);
  numGrad.addColorStop(0, meta.swatches[1]);
  numGrad.addColorStop(1, meta.swatches[2]);
  ctx.fillStyle = numGrad;
  ctx.font = '700 220px Outfit, system-ui, sans-serif';
  ctx.fillText(String(input.daysTogether), W / 2, 680);

  ctx.fillStyle = ink;
  ctx.font = '600 38px "Plus Jakarta Sans", "Vazirmatn", system-ui, sans-serif';
  ctx.fillText('DAYS TOGETHER', W / 2, 750);

  // Divider
  ctx.strokeStyle = `${meta.swatches[1]}66`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 140, 820);
  ctx.lineTo(W / 2 + 140, 820);
  ctx.stroke();

  // Names & start date
  ctx.fillStyle = ink;
  ctx.font = '600 42px Outfit, "Vazirmatn", system-ui, sans-serif';
  ctx.fillText(`${input.nameA}  ✦  ${input.nameB}`, W / 2, 910, W - 220);

  ctx.fillStyle = muted;
  ctx.font = '500 30px "Plus Jakarta Sans", "Vazirmatn", system-ui, sans-serif';
  ctx.fillText(`Since ${input.startDateFormatted}`, W / 2, 975);

  if (input.motto) {
    ctx.fillStyle = ink;
    ctx.font = 'italic 30px "Plus Jakarta Sans", "Vazirmatn", system-ui, sans-serif';
    ctx.fillText(`“${input.motto.slice(0, 72)}”`, W / 2, 1080, W - 220);
  }

  ctx.fillStyle = muted;
  ctx.font = '500 24px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('velvetlove.web.app', W / 2, 1170);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to render card'));
    }, 'image/png');
  });
}
