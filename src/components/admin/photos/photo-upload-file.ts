import { PHOTO_MAX_PIXELS } from '@/contracts/event-photos';
import { COVER_MAX_BYTES } from '@/lib/local-cover';

export async function previewUploadFile(file: File) {
  if (!file.size || file.size > COVER_MAX_BYTES) return null;

  const bytes = new Uint8Array(await file.arrayBuffer());
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const png = [137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => bytes[index] === byte);
  const text = (start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));
  const webp = text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP';

  if (!jpeg && !png && !webp) return null;
  if (webp && text(12, 16) === 'VP8X' && (bytes[20] & 2)) return null;
  if (png) {
    const view = new DataView(bytes.buffer);

    if (bytes.length < 24 || view.getUint32(16) * view.getUint32(20) > PHOTO_MAX_PIXELS) return null;

    for (let offset = 8; offset + 12 <= bytes.length;) {
      const chunk = text(offset + 4, offset + 8);

      if (chunk === 'acTL') return null;
      if (chunk === 'IDAT' || chunk === 'IEND') break;
      offset += view.getUint32(offset) + 12;
    }
  }

  // Use the detected format for the preview, even if the picker left the MIME type blank.
  const blob = new Blob([bytes], { type: jpeg ? 'image/jpeg' : png ? 'image/png' : 'image/webp' });
  const src = URL.createObjectURL(blob);

  try {
    const image = new Image();

    image.src = src;
    await image.decode();
    const { naturalWidth: width, naturalHeight: height } = image;

    if (width && height && width * height <= PHOTO_MAX_PIXELS) return { src, width, height, alt: file.name };
  } catch {
    // A file can have a valid signature and still fail to decode.
  }
  URL.revokeObjectURL(src);

  return null;
}
