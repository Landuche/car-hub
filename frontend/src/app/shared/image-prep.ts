/**
 * Prepara a foto no navegador antes do upload: reduz para no máximo
 * `maxWidth` e exporta JPEG. O upload fica leve (foto de celular de 8 MB
 * vira ~300 KB) e a orientação do EXIF já sai aplicada. O servidor
 * re-encoda de novo de qualquer jeito — isto é conforto, não segurança.
 */
export const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_INPUT_BYTES = 30 * 1024 * 1024;

export class ImagePrepError extends Error {}

export async function prepareImage(file: File, maxWidth = 1600, quality = 0.88, minWidth = 400): Promise<Blob> {
  if (!ACCEPTED.includes(file.type)) {
    throw new ImagePrepError('Use uma foto JPG, PNG ou WebP.');
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new ImagePrepError('Arquivo grande demais (máx. 30 MB).');
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new ImagePrepError('Não consegui abrir essa imagem.');
  }

  try {
    if (bitmap.width < minWidth) {
      throw new ImagePrepError(`A foto precisa ter pelo menos ${minWidth} px de largura.`);
    }
    const scale = Math.min(1, maxWidth / bitmap.width);
    const w = Math.round(bitmap.width * scale);
    const h = Math.round(bitmap.height * scale);

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#fff'; // PNG transparente: JPEG não tem alfa
    ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, w, h);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (!blob) throw new ImagePrepError('Não consegui converter a imagem.');
    return blob;
  } finally {
    bitmap.close();
  }
}
