// Where property photos are kept: a public Vercel Blob store. Server only.
//
// BLOB_READ_WRITE_TOKEN comes from Vercel (Storage > the Blob store, connected
// to the project). Staging uses the store "omnirent-staging-photos"
// (Preview + Development only). Without the token, uploads are refused with
// "not set up yet" and nothing else changes.

import { del, put } from "@vercel/blob";

export function photoStorageConfigured(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

export async function storePhoto(pathname: string, bytes: Uint8Array, contentType: "image/jpeg" | "image/png"): Promise<{ url: string; pathname: string }> {
  const blob = await put(pathname, Buffer.from(bytes), {
    access: "public",
    contentType,
    addRandomSuffix: false,
    // Photos never change in place (a new photo is a new file), so browsers
    // and the CDN may keep them for a year.
    cacheControlMaxAge: 365 * 24 * 60 * 60,
  });
  return { url: blob.url, pathname: blob.pathname };
}

// Removing the file is best effort: the photo row is already gone, and a
// file left behind costs storage only.
export async function removePhotoFiles(urls: string[]): Promise<void> {
  if (!urls.length || !photoStorageConfigured()) return;
  try {
    await del(urls);
  } catch (err) {
    console.error("Couldn't delete photo files", err);
  }
}
