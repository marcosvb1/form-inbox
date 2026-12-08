import {
  GatewayRefusalError,
  integrationStatus,
  sendEmail,
} from "@every-app/sdk/server";
import type { Field } from "@/server/intake";
import { submitterEmail } from "@/server/intake";
import type { PublicForm } from "@/server/receive";
import { recordDelivery } from "@/server/receive";

interface Notice {
  env: object;
  form: PublicForm;
  submissionId: string;
  fields: Field[];
  control: Record<string, string>;
  files: { name: string; size: number }[];
  appOrigin: string;
}

function oneLine(text: string, max = 200): string {
  return text.replace(/\s+/g, " ").trim().slice(0, max);
}

function notificationMessage({
  form,
  submissionId,
  fields,
  control,
  files,
  appOrigin,
}: Notice) {
  const subjectField = fields.find(
    ([name]) => name.toLowerCase() === "subject",
  )?.[1];
  const subject =
    oneLine(control["_subject"] ?? "") ||
    oneLine(subjectField ?? "") ||
    `New submission to ${oneLine(form.name)}`;
  const lines = fields.map(([name, value]) => `${name}:\n${value}\n`);
  if (files.length) {
    lines.push(
      `Files:\n${files.map((f) => `${f.name} (${formatBytes(f.size)})`).join("\n")}\n`,
    );
  }
  lines.push(
    `Open it: ${appOrigin}/forms/${form.id}/submissions/${submissionId}`,
  );
  const replyTo = submitterEmail(fields);
  return {
    to: JSON.parse(form.emails) as string[],
    subject,
    text: lines.join("\n"),
    ...(replyTo ? { replyTo } : {}),
  };
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function describe(error: unknown): string {
  if (error instanceof GatewayRefusalError) {
    return error.code === "integration_not_configured"
      ? "Email isn't set up for this app."
      : `${error.code}: ${error.message}`;
  }
  return error instanceof Error ? error.message : "Sending failed.";
}

/** Sends the notification and the autoresponse, then records how it went. */
export async function deliver(notice: Notice): Promise<void> {
  const failures: string[] = [];
  let notConfigured = false;
  const send = async (message: Parameters<typeof sendEmail>[0]["message"]) => {
    try {
      await sendEmail({ env: notice.env, message, for: { background: true } });
    } catch (error) {
      if (
        error instanceof GatewayRefusalError &&
        error.code === "integration_not_configured"
      ) {
        notConfigured = true;
      }
      failures.push(describe(error));
    }
  };
  await send(notificationMessage(notice));
  const { form } = notice;
  const submitter = submitterEmail(notice.fields);
  if (
    form.autoresponseEnabled &&
    submitter &&
    form.autoresponseSubject &&
    form.autoresponseMessage
  ) {
    await send({
      to: submitter,
      subject: oneLine(form.autoresponseSubject),
      text: form.autoresponseMessage,
    });
  }
  const status =
    failures.length === 0 ? "sent" : notConfigured ? "off" : "failed";
  await recordDelivery(
    notice.submissionId,
    status,
    failures.length ? [...new Set(failures)].join(" ") : null,
  );
}

/** Whether mail can go out now. */
export async function emailReady(env: object): Promise<boolean> {
  try {
    const status = await integrationStatus({ env, provider: "email" });
    return status.ready;
  } catch {
    return false;
  }
}
