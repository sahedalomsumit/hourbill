/** Resizes an uploaded image to a compact data URL suitable for IndexedDB. */
const MAX_IMAGE_DATA_URL_LENGTH = 900_000;

export async function fileToDataUrl(file: File, maxSize = 420): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please choose an image file");
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error("Image must be smaller than 5 MB");
  }
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read the image"));
    reader.readAsDataURL(file);
  });

  if (file.type === "image/svg+xml") {
    if (dataUrl.length > MAX_IMAGE_DATA_URL_LENGTH) {
      throw new Error("Image is too large after processing. Choose a smaller image.");
    }
    return dataUrl;
  }

  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not read the image"));
    img.src = dataUrl;
  });

  const scale = Math.min(maxSize / image.width, maxSize / image.height, 1);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return dataUrl;
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const resized = canvas.toDataURL("image/png");
  if (resized.length > MAX_IMAGE_DATA_URL_LENGTH) {
    throw new Error("Image is too large after processing. Choose a smaller image.");
  }
  return resized;
}

export async function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read the file"));
    reader.readAsText(file);
  });
}
