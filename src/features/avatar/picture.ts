// From a full character to the round picture next to a name: the head, cut from the top of the image.
import { uploadMedia } from "@/lib/api";
import type { AppError } from "@/lib/errors";
import { headSquare } from "./headSquare";

/** Cuts the head out of a finished character and saves it as the member's own profile picture file. Returns its address. */
export async function savePictureFrom(userId: string, url: string): Promise<string> {
  const fail: AppError = { code: "network", message: "The picture didn't load. Check your connection and try again.", retryable: true };
  const r = await fetch(url).catch(() => null);
  if (!r?.ok) throw fail;
  const bmp = await createImageBitmap(await r.blob()).catch(() => null);
  if (!bmp) throw fail;
  const { x, y, size } = headSquare(bmp.width, bmp.height);
  const c = document.createElement("canvas");
  c.width = c.height = Math.min(1024, size);
  c.getContext("2d")!.drawImage(bmp, x, y, size, size, 0, 0, c.width, c.height);
  bmp.close();
  const blob = await new Promise<Blob | null>((res) => c.toBlob(res, "image/jpeg", 0.92));
  if (!blob) throw fail;
  return uploadMedia(userId, blob, "profile-images");
}
