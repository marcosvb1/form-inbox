import { eq } from "drizzle-orm";
import { db } from "@/db";
import { files, forms, submissions } from "@/db/schema";
import type { Parsed } from "@/server/intake";
import { putObject } from "@/server/storage";

export type PublicForm = typeof forms.$inferSelect;

/** A form by its public id, for the public endpoint. */
export async function formByPublicId(id: string): Promise<PublicForm | null> {
  if (!/^[A-Za-z0-9]{1,64}$/.test(id)) return null;
  const [form] = await db.select().from(forms).where(eq(forms.id, id)).limit(1);
  return form ?? null;
}

/** Stores a submission and its files. */
export async function storeSubmission(
  form: PublicForm,
  parsed: Parsed,
  meta: { origin: string | null; userAgent: string | null },
): Promise<{ id: string }> {
  const id = crypto.randomUUID();
  const stored = [];
  for (const upload of parsed.uploads) {
    const fileId = crypto.randomUUID();
    const key = `forms/${form.id}/${id}/${fileId}`;
    await putObject(key, upload.file);
    stored.push({
      id: fileId,
      submissionId: id,
      formId: form.id,
      fieldName: upload.fieldName,
      name: (upload.file.name || "file").slice(0, 255),
      size: upload.file.size,
      type: (upload.file.type || "application/octet-stream").slice(0, 255),
      key,
    });
  }
  const insert = db.insert(submissions).values({
    id,
    formId: form.id,
    fields: JSON.stringify(parsed.fields),
    searchText: parsed.fields
      .map(([, value]) => value)
      .join("\n")
      .toLowerCase(),
    origin: meta.origin,
    userAgent: meta.userAgent?.slice(0, 500) ?? null,
    createdAt: Date.now(),
  });
  if (stored.length) {
    await db.batch([insert, db.insert(files).values(stored)]);
  } else {
    await insert;
  }
  return { id };
}

export async function recordDelivery(
  submissionId: string,
  status: "sent" | "failed" | "off",
  error: string | null,
): Promise<void> {
  await db
    .update(submissions)
    .set({ deliveryStatus: status, deliveryError: error })
    .where(eq(submissions.id, submissionId));
}
