import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { files, forms, submissions, users } from "@/db/schema";
import type { Viewer } from "@/server/access";
import { isEmail } from "@/server/intake";
import { deleteObjects } from "@/server/storage";

const DOMAIN =
  /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

export const formInput = z
  .object({
    name: z.string().trim().min(1, "Give the form a name.").max(120),
    emails: z
      .array(z.string().trim())
      .min(1, "Add at least one address.")
      .max(10, "At most 10 addresses.")
      .refine((list) => list.every(isEmail), "Each address must be valid."),
    allowedDomain: z
      .string()
      .trim()
      .toLowerCase()
      .transform((value) =>
        value.replace(/^https?:\/\//, "").replace(/\/.*$/, ""),
      )
      .refine(
        (value) => value === "" || DOMAIN.test(value),
        "Enter a domain such as example.com.",
      )
      .optional(),
    redirectUrl: z
      .string()
      .trim()
      .refine(
        (value) => value === "" || /^https?:\/\/[^\s]+$/i.test(value),
        "Enter a full http or https address.",
      )
      .optional(),
    enabled: z.boolean(),
    autoresponseEnabled: z.boolean(),
    autoresponseSubject: z.string().trim().max(200).optional(),
    autoresponseMessage: z.string().trim().max(5000).optional(),
  })
  .strict()
  .refine(
    (form) =>
      !form.autoresponseEnabled ||
      (Boolean(form.autoresponseSubject) && Boolean(form.autoresponseMessage)),
    {
      message: "An autoresponse needs a subject and a message.",
      path: ["autoresponseSubject"],
    },
  );
export type FormInput = z.infer<typeof formInput>;

export const formIdInput = z
  .object({ formId: z.string().min(1).max(64) })
  .strict();
export const updateFormInput = z
  .object({ formId: z.string().min(1).max(64), form: formInput })
  .strict();

export interface FormSettings {
  id: string;
  name: string;
  emails: string[];
  allowedDomain: string;
  redirectUrl: string;
  enabled: boolean;
  autoresponseEnabled: boolean;
  autoresponseSubject: string;
  autoresponseMessage: string;
  ownerId: string;
  ownerEmail: string | null;
}

/** A random public id: 20 characters from 62, about 119 bits. */
function newPublicId(): string {
  const alphabet =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const bytes = crypto.getRandomValues(new Uint8Array(40));
  let id = "";
  for (const byte of bytes) {
    if (byte >= 248) continue; // 248 = 62 * 4: keeps the pick uniform.
    id += alphabet[byte % 62];
    if (id.length === 20) break;
  }
  return id.length === 20 ? id : newPublicId();
}

/** Rows this viewer may see: their own, or every form for an admin. */
export function visibleTo(viewer: Viewer) {
  return viewer.admin ? undefined : eq(forms.userId, viewer.id);
}

/** The form when this viewer may manage it, else null. */
export async function findForm(viewer: Viewer, formId: string) {
  const [row] = await db
    .select({ form: forms, ownerEmail: users.email })
    .from(forms)
    .leftJoin(users, eq(users.id, forms.userId))
    .where(and(eq(forms.id, formId), visibleTo(viewer)))
    .limit(1);
  return row ?? null;
}

export async function getFormSettings(
  viewer: Viewer,
  formId: string,
): Promise<FormSettings | null> {
  const row = await findForm(viewer, formId);
  if (!row) return null;
  const { form } = row;
  return {
    id: form.id,
    name: form.name,
    emails: JSON.parse(form.emails) as string[],
    allowedDomain: form.allowedDomain ?? "",
    redirectUrl: form.redirectUrl ?? "",
    enabled: form.enabled,
    autoresponseEnabled: form.autoresponseEnabled,
    autoresponseSubject: form.autoresponseSubject ?? "",
    autoresponseMessage: form.autoresponseMessage ?? "",
    ownerId: form.userId,
    ownerEmail: row.ownerEmail,
  };
}

function columns(input: FormInput) {
  return {
    name: input.name,
    emails: JSON.stringify([...new Set(input.emails.map((e) => e.trim()))]),
    allowedDomain: input.allowedDomain || null,
    redirectUrl: input.redirectUrl || null,
    enabled: input.enabled,
    autoresponseEnabled: input.autoresponseEnabled,
    autoresponseSubject: input.autoresponseSubject || null,
    autoresponseMessage: input.autoresponseMessage || null,
  };
}

export async function createForm(
  viewer: Viewer,
  input: FormInput,
): Promise<{ id: string }> {
  const id = newPublicId();
  await db
    .insert(forms)
    .values({
      id,
      userId: viewer.id,
      createdAt: Date.now(),
      ...columns(input),
    });
  return { id };
}

export async function updateForm(
  viewer: Viewer,
  formId: string,
  input: FormInput,
): Promise<boolean> {
  const updated = await db
    .update(forms)
    .set(columns(input))
    .where(and(eq(forms.id, formId), visibleTo(viewer)))
    .returning({ id: forms.id });
  return updated.length > 0;
}

/** Deletes the form, its submissions and their files. */
export async function deleteForm(
  viewer: Viewer,
  formId: string,
): Promise<boolean> {
  const row = await findForm(viewer, formId);
  if (!row) return false;
  const keys = await db
    .select({ key: files.key })
    .from(files)
    .where(eq(files.formId, formId));
  await db.batch([
    db.delete(files).where(eq(files.formId, formId)),
    db.delete(submissions).where(eq(submissions.formId, formId)),
    db.delete(forms).where(eq(forms.id, formId)),
  ]);
  await deleteObjects(keys.map((k) => k.key));
  return true;
}

export interface FormSummary {
  id: string;
  name: string;
  enabled: boolean;
  ownerEmail: string | null;
  mine: boolean;
  total: number;
  unread: number;
  lastSubmissionAt: number | null;
}

export async function listForms(viewer: Viewer): Promise<FormSummary[]> {
  const rows = await db
    .select({
      id: forms.id,
      name: forms.name,
      enabled: forms.enabled,
      userId: forms.userId,
      ownerEmail: users.email,
      createdAt: forms.createdAt,
    })
    .from(forms)
    .leftJoin(users, eq(users.id, forms.userId))
    .where(visibleTo(viewer))
    .orderBy(desc(forms.createdAt));
  if (rows.length === 0) return [];
  const counts = await db
    .select({
      formId: submissions.formId,
      total: sql<number>`count(*)`,
      unread: sql<number>`sum(case when ${submissions.read} = 0 then 1 else 0 end)`,
      last: sql<number | null>`max(${submissions.createdAt})`,
    })
    .from(submissions)
    .innerJoin(forms, eq(forms.id, submissions.formId))
    .where(and(visibleTo(viewer), eq(submissions.spam, false)))
    .groupBy(submissions.formId);
  const byForm = new Map(counts.map((c) => [c.formId, c]));
  return rows.map((row) => {
    const count = byForm.get(row.id);
    return {
      id: row.id,
      name: row.name,
      enabled: row.enabled,
      ownerEmail: row.ownerEmail,
      mine: row.userId === viewer.id,
      total: Number(count?.total ?? 0),
      unread: Number(count?.unread ?? 0),
      lastSubmissionAt: count?.last ?? null,
    };
  });
}
