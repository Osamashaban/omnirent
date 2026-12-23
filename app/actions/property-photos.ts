"use server";

// Property photos (Add property step 7). Like every Properties action, each
// one looks up the signed-in broker again, needs the Properties area at
// "edit", and only touches that broker company's own, non-archived
// properties inside the person's property scope. Anything else is "not found".

import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/db";
import { getCurrentBroker } from "@/lib/broker-auth";
import { isRowId } from "@/lib/action-args";
import { may, propertyInScope } from "@/lib/team-access";
import { photoStorageConfigured, removePhotoFiles, storePhoto } from "@/lib/photo-storage";
import { MAX_PHOTOS, checkUpload, isSameSet, photoPath, sniffImage, type UploadProblem } from "@/lib/photo-rules";

export type Photo = { id: string; url: string; width: number; height: number };

type Fail = { ok: false; error: "signedOut" | "noRole" | "notFound" | "notSetUp" | "failed" | UploadProblem };
export type PhotosResult = { ok: true; photos: Photo[] } | Fail;

const toPhoto = (p: { id: string; url: string; width: number; height: number }): Photo => ({ id: p.id, url: p.url, width: p.width, height: p.height });

async function editableProperty(propertyId: unknown): Promise<{ propertyId: string; userId: string } | Fail> {
  const current = await getCurrentBroker();
  if (!current) return { ok: false, error: "signedOut" };
  if (!isRowId(propertyId)) return { ok: false, error: "notFound" };
  if (!may(current, "props") || !propertyInScope(current, propertyId)) return { ok: false, error: "noRole" };
  const property = await prisma.property.findFirst({ where: { id: propertyId, brokerId: current.broker.id, archivedAt: null }, select: { id: true } });
  if (!property) return { ok: false, error: "notFound" };
  return { propertyId: property.id, userId: current.user.id };
}

async function listPhotos(propertyId: string): Promise<Photo[]> {
  const rows = await prisma.propertyPhoto.findMany({ where: { propertyId }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] });
  return rows.map(toPhoto);
}

// One photo, already shrunk in the browser: form fields propertyId, file,
// width, height.
export async function uploadPropertyPhoto(data: FormData): Promise<PhotosResult> {
  const who = await editableProperty(data.get("propertyId"));
  if ("ok" in who) return who;
  if (!photoStorageConfigured()) return { ok: false, error: "notSetUp" };
  const file = data.get("file");
  if (!(file instanceof Blob)) return { ok: false, error: "type" };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const width = Number(data.get("width"));
  const height = Number(data.get("height"));
  const alreadyHave = await prisma.propertyPhoto.count({ where: { propertyId: who.propertyId } });
  const problem = checkUpload({ bytes, width, height, alreadyHave });
  if (problem) return { ok: false, error: problem };
  const kind = sniffImage(bytes)!;

  let stored: { url: string; pathname: string };
  try {
    stored = await storePhoto(photoPath(who.propertyId, randomBytes(12).toString("hex"), kind), bytes, kind === "png" ? "image/png" : "image/jpeg");
  } catch (err) {
    console.error("Photo upload to storage failed", err);
    return { ok: false, error: "failed" };
  }

  // Count again inside the transaction, so two uploads at once can't pass 30.
  const added = await prisma.$transaction(async (tx) => {
    const n = await tx.propertyPhoto.count({ where: { propertyId: who.propertyId } });
    if (n >= MAX_PHOTOS) return false;
    const last = await tx.propertyPhoto.aggregate({ where: { propertyId: who.propertyId }, _max: { position: true } });
    await tx.propertyPhoto.create({
      data: {
        propertyId: who.propertyId,
        url: stored.url,
        pathname: stored.pathname,
        position: (last._max.position ?? -1) + 1,
        width,
        height,
        sizeBytes: bytes.length,
        createdById: who.userId,
      },
    });
    return true;
  });
  if (!added) {
    await removePhotoFiles([stored.url]);
    return { ok: false, error: "full" };
  }
  return { ok: true, photos: await listPhotos(who.propertyId) };
}

export async function deletePropertyPhoto(propertyId: unknown, photoId: unknown): Promise<PhotosResult> {
  const who = await editableProperty(propertyId);
  if ("ok" in who) return who;
  if (!isRowId(photoId)) return { ok: false, error: "notFound" };
  const photo = await prisma.propertyPhoto.findFirst({ where: { id: photoId, propertyId: who.propertyId } });
  if (!photo) return { ok: false, error: "notFound" };
  await prisma.propertyPhoto.delete({ where: { id: photo.id } });
  await removePhotoFiles([photo.url]);
  return { ok: true, photos: await listPhotos(who.propertyId) };
}

// The new order, cover first. It must name exactly the property's photos.
export async function reorderPropertyPhotos(propertyId: unknown, photoIds: unknown): Promise<PhotosResult> {
  const who = await editableProperty(propertyId);
  if ("ok" in who) return who;
  const current = (await prisma.propertyPhoto.findMany({ where: { propertyId: who.propertyId }, select: { id: true } })).map((p) => p.id);
  if (!isSameSet(current, photoIds)) return { ok: false, error: "failed" };
  await prisma.$transaction(photoIds.map((id, position) => prisma.propertyPhoto.update({ where: { id }, data: { position } })));
  return { ok: true, photos: await listPhotos(who.propertyId) };
}
