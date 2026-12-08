import { createFileRoute } from "@tanstack/react-router";
import { requireEveryAppUser } from "@every-app/sdk/server";
import { env } from "cloudflare:workers";
import { viewerOf } from "@/server/access";
import { submissionsForApi } from "@/server/submissions";

function bounded(value: string | null, fallback: number, max: number): number {
  const n = Number.parseInt(value ?? "", 10);
  return Number.isFinite(n) && n >= 0 ? Math.min(n, max) : fallback;
}

/** A form's submissions as JSON, for scripts holding a personal access token. */
export const Route = createFileRoute("/api/forms/$formId/submissions")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const viewer = viewerOf(await requireEveryAppUser(request, env));
        const url = new URL(request.url);
        const limit = Math.max(
          1,
          bounded(url.searchParams.get("limit"), 50, 100),
        );
        const offset = bounded(url.searchParams.get("offset"), 0, 1_000_000);
        const rows = await submissionsForApi(viewer, params.formId, {
          limit,
          offset,
          includeSpam: true,
        });
        if (!rows)
          return Response.json({ error: "not_found" }, { status: 404 });
        return Response.json({ submissions: rows, limit, offset });
      },
    },
  },
});
