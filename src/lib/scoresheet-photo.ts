import { createStore, get, set } from 'idb-keyval';
const photos = () => createStore('chessquest-scoresheet-photos', 'photos');
export const saveScoresheetPhoto = (id: string, image: string) => set(id, image, photos());
export const getScoresheetPhoto = (id: string) => get<string>(id, photos());

/** Decode locally, respect browser orientation, strip EXIF, and bound upload size. */
export async function prepareScoresheetPhoto(file: File): Promise<string> {
  if (file.size > 25_000_000) throw new Error('Choose a photo smaller than 25 MB.');
  if (!file.type.startsWith('image/')) throw new Error('Choose a scoresheet photo (JPEG, PNG, HEIC or WebP).');
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url;
    try { await img.decode(); } catch { throw new Error('This photo format cannot be opened here. Use JPEG or PNG, or take a new photo.'); }
    if (!img.naturalWidth || !img.naturalHeight) throw new Error('The photo is empty.');
    const scale = Math.min(1, 2200 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas'); canvas.width = Math.round(img.naturalWidth * scale); canvas.height = Math.round(img.naturalHeight * scale);
    const context = canvas.getContext('2d'); if (!context) throw new Error('Photo processing is unavailable in this browser.');
    context.fillStyle = 'white'; context.fillRect(0, 0, canvas.width, canvas.height); context.drawImage(img, 0, 0, canvas.width, canvas.height);
    let data = canvas.toDataURL('image/jpeg', .88);
    if (data.length > 3_200_000) data = canvas.toDataURL('image/jpeg', .65);
    if (data.length > 3_200_000) throw new Error('This photo is too large. Crop to just the scoresheet and try again.');
    return data;
  } finally { URL.revokeObjectURL(url); }
}
