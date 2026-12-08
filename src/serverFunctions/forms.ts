import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { notFound } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { ensureUserMiddleware } from "@every-app/sdk/tanstack-start";
import { rememberMember, viewerOf } from "@/server/access";
import * as forms from "@/server/forms";
import { emailReady } from "@/server/notify";
import * as submissions from "@/server/submissions";

function appOrigin(): string {
  return new URL(getRequest().url).origin;
}

export const getForms = createServerFn()
  .middleware([ensureUserMiddleware])
  .handler(async ({ context }) => {
    const viewer = viewerOf(context.user);
    await rememberMember(viewer);
    return {
      forms: await forms.listForms(viewer),
      origin: appOrigin(),
      admin: viewer.admin,
    };
  });

export const getNewFormDefaults = createServerFn()
  .middleware([ensureUserMiddleware])
  .handler(({ context }) => ({ email: context.user.email }));

export const createForm = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => forms.formInput.parse(data))
  .handler(async ({ data, context }) => {
    const viewer = viewerOf(context.user);
    await rememberMember(viewer);
    return forms.createForm(viewer, data);
  });

/** The form's settings, its endpoint and whether mail goes out. */
export const getForm = createServerFn()
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => forms.formIdInput.parse(data))
  .handler(async ({ data, context }) => {
    const viewer = viewerOf(context.user);
    const form = await forms.getFormSettings(viewer, data.formId);
    if (!form) throw notFound();
    return {
      form,
      endpoint: `${appOrigin()}/f/${form.id}`,
      emailReady: await emailReady(env),
      ownedByViewer: form.ownerId === viewer.id,
    };
  });

export const updateForm = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => forms.updateFormInput.parse(data))
  .handler(async ({ data, context }) => {
    const ok = await forms.updateForm(
      viewerOf(context.user),
      data.formId,
      data.form,
    );
    if (!ok) throw notFound();
    return { ok };
  });

export const deleteForm = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => forms.formIdInput.parse(data))
  .handler(async ({ data, context }) => {
    const ok = await forms.deleteForm(viewerOf(context.user), data.formId);
    if (!ok) throw notFound();
    return { ok };
  });

export const getSubmissions = createServerFn()
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => submissions.listInput.parse(data))
  .handler(async ({ data, context }) => {
    const result = await submissions.listSubmissions(
      viewerOf(context.user),
      data,
    );
    if (!result) throw notFound();
    return result;
  });

export const getSubmission = createServerFn()
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => submissions.submissionIdInput.parse(data))
  .handler(async ({ data, context }) => {
    const result = await submissions.openSubmission(
      viewerOf(context.user),
      data.formId,
      data.submissionId,
    );
    if (!result) throw notFound();
    return result;
  });

export const setSpam = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => submissions.spamInput.parse(data))
  .handler(async ({ data, context }) => {
    const ok = await submissions.setSpam(viewerOf(context.user), data);
    if (!ok) throw notFound();
    return { ok };
  });

export const deleteSubmission = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => submissions.submissionIdInput.parse(data))
  .handler(async ({ data, context }) => {
    const ok = await submissions.deleteSubmission(viewerOf(context.user), data);
    if (!ok) throw notFound();
    return { ok };
  });
