import { createFileRoute } from "@tanstack/react-router";
import { requireEveryAppUser } from "@every-app/sdk/server";
import { env } from "cloudflare:workers";
import { viewerOf } from "@/server/access";
import { toCsv } from "@/server/csv";
import { submissionsForApi } from "@/server/submissions";

/** Every non-spam submission of a form, as CSV or JSON. */
export const Route = createFileRoute("/api/forms/$formId/export")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const viewer = viewerOf(await requireEveryAppUser(request, env));
        const format =
          new URL(request.url).searchParams.get("format") === "json"
            ? "json"
            : "csv";
        const rows = await submissionsForApi(viewer, params.formId, {
          limit: 1_000_000,
          offset: 0,
          includeSpam: false,
        });
        if (!rows)
          return Response.json({ error: "not_found" }, { status: 404 });
        const name = `submissions-${params.formId}.${format}`;
        const headers = {
          "content-disposition": `attachment; filename="${name}"`,
          "cache-control": "no-store",
        };
        if (format === "json") {
          return new Response(JSON.stringify(rows, null, 2), {
            headers: {
              ...headers,
              "content-type": "application/json; charset=utf-8",
            },
          });
        }
        return new Response(toCsv(rows), {
          headers: { ...headers, "content-type": "text/csv; charset=utf-8" },
        });
      },
    },
  },
});
