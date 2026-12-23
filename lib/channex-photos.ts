// Sends a property's photos to Channex as part of "Photos and content" on
// publish. Server only. See channexPhotoCalls in photo-rules.ts for why the
// old list is removed and ours attached again.

import { prisma } from "@/lib/db";
import { channex } from "@/lib/channex";
import { channexPhotoCalls } from "@/lib/photo-rules";

function existingPhotos(body: unknown): { id: string; url: string }[] {
  const photos = (body as { data?: { attributes?: { content?: { photos?: unknown } } } } | null)?.data?.attributes?.content?.photos;
  if (!Array.isArray(photos)) return [];
  return photos
    .map((p) => p as { id?: unknown; url?: unknown })
    .filter((p): p is { id: string; url: string } => typeof p.id === "string" && typeof p.url === "string");
}

export async function pushPhotos(propertyId: string, channexPropertyId: string): Promise<void> {
  const ours = await prisma.propertyPhoto.findMany({ where: { propertyId }, select: { url: true, position: true }, orderBy: { position: "asc" } });
  const current = existingPhotos((await channex("GET", `/properties/${channexPropertyId}`)).body);
  if (!ours.length && !current.length) return;
  const { remove, add } = channexPhotoCalls(current, ours);
  if (remove.length) await channex("PUT", `/properties/${channexPropertyId}`, { property: { content: { photos: remove } } });
  if (add.length) await channex("PUT", `/properties/${channexPropertyId}`, { property: { content: { photos: add } } });
}
