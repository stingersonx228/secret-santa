/**
 * Растеризовать SVG с нашего домена в квадратный JPEG. Грузим через Image с заданным размером:
 * Safari не рисует SVG без width/height, а createImageBitmap для SVG там не поддерживается.
 */
export async function svgToJpeg(src: string, side = 512, quality = 0.9): Promise<Blob> {
  const img = new Image(side, side);
  img.decoding = "async";
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("svg load failed"));
    img.src = src;
  });
  const canvas = document.createElement("canvas");
  canvas.width = side;
  canvas.height = side;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas unavailable");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, side, side);
  ctx.drawImage(img, 0, 0, side, side);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  if (!blob) throw new Error("encode failed");
  return blob;
}
