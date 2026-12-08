import { createFileRoute } from "@tanstack/react-router";
import { env, waitUntil } from "cloudflare:workers";
import {
  BadBody,
  domainAllows,
  parseBody,
  requestOrigin,
  safeUrl,
  validate,
  wantsJson,
  type FieldError,
} from "@/server/intake";
import { deliver } from "@/server/notify";
import { publicPage } from "@/server/publicPage";
import { formByPublicId, storeSubmission } from "@/server/receive";

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers": "content-type, accept",
  "access-control-max-age": "86400",
};

function reply(
  request: Request,
  status: number,
  message: string,
  errors?: FieldError[],
): Response {
  if (wantsJson(request)) {
    return Response.json(
      errors ? { errors } : { errors: [{ field: "_form", message }] },
      { status, headers: CORS },
    );
  }
  return publicPage({
    status,
    title: "Your message wasn't sent",
    lines: errors
      ? errors.map((e) =>
          e.field.startsWith("_") ? e.message : `${e.field}: ${e.message}`,
        )
      : [message],
    back: safeUrl(request.headers.get("referer")),
  });
}

/** The public endpoint other websites' forms post to. */
export const Route = createFileRoute("/f/$id")({
  server: {
    handlers: {
      OPTIONS: () => new Response(null, { status: 204, headers: CORS }),
      POST: async ({ request, params }) => {
        const form = await formByPublicId(params.id);
        if (!form) return reply(request, 404, "This form doesn't exist.");
        if (!form.enabled)
          return reply(request, 403, "This form isn't accepting submissions.");
        const origin = requestOrigin(request);
        if (form.allowedDomain && !domainAllows(form.allowedDomain, origin)) {
          return reply(
            request,
            403,
            "This form doesn't accept submissions from this site.",
          );
        }
        let parsed;
        try {
          parsed = await parseBody(request);
        } catch (error) {
          if (error instanceof BadBody)
            return reply(request, 422, error.message);
          throw error;
        }
        const back = safeUrl(request.headers.get("referer"));
        const success = (): Response => {
          if (wantsJson(request))
            return Response.json({ ok: true }, { headers: CORS });
          const target =
            safeUrl(form.redirectUrl) ??
            `${new URL(request.url).origin}/f/${form.id}/thanks${back ? `?back=${encodeURIComponent(back)}` : ""}`;
          return new Response(null, {
            status: 303,
            headers: { location: target, ...CORS },
          });
        };
        // The honeypot: a filled hidden field means a bot. Say yes, keep nothing.
        if ((parsed.control["_gotcha"] ?? "").trim() !== "") return success();
        const errors = validate(parsed);
        if (errors.length)
          return reply(request, 422, errors[0]!.message, errors);
        const { id } = await storeSubmission(form, parsed, {
          origin,
          userAgent: request.headers.get("user-agent"),
        });
        waitUntil(
          deliver({
            env,
            form,
            submissionId: id,
            fields: parsed.fields,
            control: parsed.control,
            files: parsed.uploads.map((u) => ({
              name: u.file.name,
              size: u.file.size,
            })),
            appOrigin: new URL(request.url).origin,
          }),
        );
        return success();
      },
    },
  },
});
