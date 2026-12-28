"use server";

// Changes made from Ops › Leads (Claude Design Ops_Leads, v98): status,
// owner, notes, and archiving or restoring a lead (Claude Design LeadArchive). Every action checks again that
// the signed-in person's role has the Leads module: hiding a button is not a
// permission check. Each one answers with the page's fresh data.

import { revalidatePath } from "next/cache";
import { getCurrentUser, type CurrentUser } from "@/lib/auth";
import { canAct } from "@/lib/access";
import { isRowId } from "@/lib/action-args";
import { archiveLead, loadLeads, restoreLead, saveNote, saveOwner, saveStatus } from "@/lib/leads-data";
import { NOTE_MAX, PICKABLE, type LeadStatus } from "@/lib/leads-rules";

export type LeadsPage = Awaited<ReturnType<typeof loadLeads>>;
type Fail = { ok: false; error: "signedOut" | "failed" };
type Done = { ok: true; data: LeadsPage } | Fail;
const signedOut: Fail = { ok: false, error: "signedOut" };
const failed: Fail = { ok: false, error: "failed" };

async function member(): Promise<CurrentUser | null> {
  const user = await getCurrentUser();
  return user && canAct(user.actKeys, "leads") ? user : null;
}

async function fresh(): Promise<Done> {
  revalidatePath("/leads");
  return { ok: true, data: await loadLeads() };
}

export async function setLeadStatus(input: { id: unknown; status: unknown }): Promise<Done> {
  const me = await member();
  if (!me) return signedOut;
  if (!isRowId(input?.id) || !(PICKABLE as unknown[]).includes(input.status)) return failed;
  if (!(await saveStatus(input.id, { id: me.id, name: me.name }, input.status as LeadStatus))) return failed;
  return fresh();
}

export async function setLeadOwner(input: { id: unknown; ownerId: unknown }): Promise<Done> {
  const me = await member();
  if (!me) return signedOut;
  if (!isRowId(input?.id)) return failed;
  const ownerId = input.ownerId === "" || input.ownerId === null ? null : isRowId(input.ownerId) ? input.ownerId : undefined;
  if (ownerId === undefined) return failed;
  if (!(await saveOwner(input.id, ownerId))) return failed;
  return fresh();
}

export async function addLeadNote(input: { id: unknown; text: unknown }): Promise<Done> {
  const me = await member();
  if (!me) return signedOut;
  if (!isRowId(input?.id) || typeof input.text !== "string") return failed;
  const text = input.text.trim().slice(0, NOTE_MAX);
  if (!text) return failed;
  if (!(await saveNote(input.id, { id: me.id, name: me.name }, text))) return failed;
  return fresh();
}

export async function archiveLeadAction(input: { id: unknown }): Promise<Done> {
  const me = await member();
  if (!me) return signedOut;
  if (!isRowId(input?.id)) return failed;
  if (!(await archiveLead(input.id, { id: me.id, name: me.name }))) return failed;
  return fresh();
}

// Restore from Archived, and the toast's Undo.
export async function restoreLeadAction(input: { id: unknown }): Promise<Done> {
  const me = await member();
  if (!me) return signedOut;
  if (!isRowId(input?.id)) return failed;
  if (!(await restoreLead(input.id))) return failed;
  return fresh();
}
