import { createFileRoute } from "@tanstack/react-router";
import { requireEveryAppUser } from "@every-app/sdk/server";
import { env } from "cloudflare:workers";
import { viewerOf } from "@/server/access";
import { getObject } from "@/server/storage";
import { findFile } from "@/server/submissions";

/** Downloads a submitted file, for the form's owner or an admin. */
export const Route = createFileRoute("/files/$fileId")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const viewer = viewerOf(await requireEveryAppUser(request, env));
        const file = await findFile(viewer, params.fileId);
        const object = file ? await getObject(file.key) : null;
        if (!file || !object) return new Response("Not found", { status: 404 });
        const ascii = file.name
          .replace(/[^\x20-\x7e]/g, "_")
          .replace(/["\\]/g, "_");
        return new Response(object.body, {
          headers: {
            // Always a download: a submitted HTML file never renders on the app's origin.
            "content-type": "application/octet-stream",
            "content-disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(file.name)}`,
            "content-length": String(object.size),
            "x-content-type-options": "nosniff",
            "cache-control": "private, no-store",
          },
        });
      },
    },
  },
});
