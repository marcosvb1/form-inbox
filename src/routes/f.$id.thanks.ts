import { createFileRoute } from "@tanstack/react-router";
import { safeUrl } from "@/server/intake";
import { publicPage } from "@/server/publicPage";
import { formByPublicId } from "@/server/receive";

/** Where a plain HTML form lands after sending, unless it has its own page. */
export const Route = createFileRoute("/f/$id/thanks")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const form = await formByPublicId(params.id);
        if (!form) return publicPage({ status: 404, title: "Page not found" });
        const back = safeUrl(new URL(request.url).searchParams.get("back"));
        return publicPage({
          status: 200,
          title: "Thanks, your message was sent.",
          back,
        });
      },
    },
  },
});
