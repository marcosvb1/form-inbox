import { and, count, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { files, forms, submissions } from "@/db/schema";
import type { Viewer } from "@/server/access";
import { findForm, visibleTo } from "@/server/forms";
import type { Field } from "@/server/intake";
import { deleteObjects } from "@/server/storage";

const PAGE_SIZE = 25;

export const listInput = z
  .object({
    formId: z.string().min(1).max(64),
    view: z.enum(["inbox", "spam"]),
    q: z.string().max(200).optional(),
    page: z.number().int().min(1).max(100_000),
  })
  .strict();
export const submissionIdInput = z
  .object({
    formId: z.string().min(1).max(64),
    submissionId: z.string().uuid(),
  })
  .strict();
export const spamInput = submissionIdInput
  .extend({ spam: z.boolean() })
  .strict();

export interface FileInfo {
  id: string;
  fieldName: string;
  name: string;
  size: number;
  type: string;
}

export interface SubmissionRow {
  id: string;
  fields: Field[];
  createdAt: number;
  read: boolean;
  spam: boolean;
  fileCount: number;
}

function parseFields(json: string): Field[] {
  return JSON.parse(json) as Field[];
}

function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (c) => `\\${c}`);
}

export async function listSubmissions(
  viewer: Viewer,
  input: z.infer<typeof listInput>,
) {
  const form = await findForm(viewer, input.formId);
  if (!form) return null;
  const query = input.q?.trim().toLowerCase();
  const where = and(
    eq(submissions.formId, input.formId),
    eq(submissions.spam, input.view === "spam"),
    query
      ? sql`${submissions.searchText} like ${`%${escapeLike(query)}%`} escape '\\'`
      : undefined,
  );
  const [totals] = await db
    .select({ n: count() })
    .from(submissions)
    .where(where);
  const total = totals?.n ?? 0;
  const rows = await db
    .select({
      id: submissions.id,
      fields: submissions.fields,
      createdAt: submissions.createdAt,
      read: submissions.read,
      spam: submissions.spam,
      fileCount: sql<number>`(select count(*) from ${files} where ${files.submissionId} = ${submissions.id})`,
    })
    .from(submissions)
    .where(where)
    .orderBy(desc(submissions.createdAt), desc(submissions.id))
    .limit(PAGE_SIZE)
    .offset((input.page - 1) * PAGE_SIZE);
  return {
    total,
    pages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    rows: rows.map(
      (row): SubmissionRow => ({
        ...row,
        fields: parseFields(row.fields),
        fileCount: Number(row.fileCount),
      }),
    ),
  };
}

async function filesOf(
  submissionIds: string[],
): Promise<Map<string, FileInfo[]>> {
  const map = new Map<string, FileInfo[]>();
  // D1 binds at most 100 parameters per statement.
  for (let i = 0; i < submissionIds.length; i += 90) {
    const chunk = submissionIds.slice(i, i + 90);
    const rows = await db
      .select({
        id: files.id,
        submissionId: files.submissionId,
        fieldName: files.fieldName,
        name: files.name,
        size: files.size,
        type: files.type,
      })
      .from(files)
      .where(inArray(files.submissionId, chunk));
    for (const { submissionId, ...info } of rows) {
      map.set(submissionId, [...(map.get(submissionId) ?? []), info]);
    }
  }
  return map;
}

/** One submission, marked read on opening. */
export async function openSubmission(
  viewer: Viewer,
  formId: string,
  submissionId: string,
) {
  const form = await findForm(viewer, formId);
  if (!form) return null;
  const [row] = await db
    .select()
    .from(submissions)
    .where(
      and(eq(submissions.id, submissionId), eq(submissions.formId, formId)),
    )
    .limit(1);
  if (!row) return null;
  if (!row.read) {
    await db
      .update(submissions)
      .set({ read: true })
      .where(eq(submissions.id, row.id));
  }
  const attached = (await filesOf([row.id])).get(row.id) ?? [];
  return {
    form: { id: form.form.id, name: form.form.name },
    submission: {
      id: row.id,
      fields: parseFields(row.fields),
      createdAt: row.createdAt,
      origin: row.origin,
      userAgent: row.userAgent,
      spam: row.spam,
      deliveryStatus: row.deliveryStatus,
      deliveryError: row.deliveryError,
      files: attached,
    },
  };
}

export async function setSpam(
  viewer: Viewer,
  input: z.infer<typeof spamInput>,
): Promise<boolean> {
  if (!(await findForm(viewer, input.formId))) return false;
  const changed = await db
    .update(submissions)
    .set({ spam: input.spam })
    .where(
      and(
        eq(submissions.id, input.submissionId),
        eq(submissions.formId, input.formId),
      ),
    )
    .returning({ id: submissions.id });
  return changed.length > 0;
}

export async function deleteSubmission(
  viewer: Viewer,
  input: z.infer<typeof submissionIdInput>,
): Promise<boolean> {
  if (!(await findForm(viewer, input.formId))) return false;
  const where = and(
    eq(submissions.id, input.submissionId),
    eq(submissions.formId, input.formId),
  );
  const [row] = await db
    .select({ id: submissions.id })
    .from(submissions)
    .where(where);
  if (!row) return false;
  const keys = await db
    .select({ key: files.key })
    .from(files)
    .where(eq(files.submissionId, row.id));
  await db.batch([
    db.delete(files).where(eq(files.submissionId, row.id)),
    db.delete(submissions).where(where),
  ]);
  await deleteObjects(keys.map((k) => k.key));
  return true;
}

export interface ApiSubmission {
  id: string;
  createdAt: string;
  spam: boolean;
  origin: string | null;
  fields: { name: string; value: string }[];
  files: FileInfo[];
}

/** Newest first, for the API and the JSON export. */
export async function submissionsForApi(
  viewer: Viewer,
  formId: string,
  {
    limit,
    offset,
    includeSpam,
  }: { limit: number; offset: number; includeSpam: boolean },
): Promise<ApiSubmission[] | null> {
  if (!(await findForm(viewer, formId))) return null;
  const rows = await db
    .select()
    .from(submissions)
    .where(
      and(
        eq(submissions.formId, formId),
        includeSpam ? undefined : eq(submissions.spam, false),
      ),
    )
    .orderBy(desc(submissions.createdAt), desc(submissions.id))
    .limit(limit)
    .offset(offset);
  const attached = await filesOf(rows.map((r) => r.id));
  return rows.map((row) => ({
    id: row.id,
    createdAt: new Date(row.createdAt).toISOString(),
    spam: row.spam,
    origin: row.origin,
    fields: parseFields(row.fields).map(([name, value]) => ({ name, value })),
    files: attached.get(row.id) ?? [],
  }));
}

/** A file when the viewer may download it. */
export async function findFile(viewer: Viewer, fileId: string) {
  const [row] = await db
    .select({
      key: files.key,
      name: files.name,
      type: files.type,
      size: files.size,
    })
    .from(files)
    .innerJoin(forms, eq(forms.id, files.formId))
    .where(and(eq(files.id, fileId), visibleTo(viewer)))
    .limit(1);
  return row ?? null;
}
