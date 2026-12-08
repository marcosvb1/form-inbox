import { createFileRoute } from "@tanstack/react-router";
import { CopyButton } from "@/client/components/CopyButton";
import { FormFrame } from "@/client/components/FormFrame";
import { getForm } from "@/serverFunctions/forms";

export const Route = createFileRoute("/forms/$formId/setup")({
  loader: ({ params }) => getForm({ data: { formId: params.formId } }),
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.form.name ?? "Form"} · Setup` }],
  }),
  component: SetupPage,
});

function snippetFor(endpoint: string): string {
  return `<form action="${endpoint}" method="POST" enctype="multipart/form-data">
  <label>
    Your email
    <input type="email" name="email" required>
  </label>
  <label>
    Message
    <textarea name="message" required></textarea>
  </label>
  <!-- Bots fill this in; people never see it. -->
  <input type="text" name="_gotcha" style="display:none" tabindex="-1" autocomplete="off">
  <button type="submit">Send</button>
</form>`;
}

function SetupPage() {
  const data = Route.useLoaderData();
  const snippet = snippetFor(data.endpoint);
  return (
    <FormFrame data={data} tab="setup">
      <section className="space-y-3">
        <h2 className="text-base font-semibold">Endpoint</h2>
        <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-3">
          <code
            className="min-w-0 flex-1 truncate text-sm"
            data-testid="endpoint-url"
          >
            {data.endpoint}
          </code>
          <CopyButton value={data.endpoint} successMessage="Endpoint copied." />
        </div>
        <p className="text-sm text-muted-foreground">
          Post urlencoded, multipart or JSON. Send{" "}
          <code>Accept: application/json</code> to get a JSON reply instead of a
          redirect.
        </p>
      </section>
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold">HTML</h2>
          <CopyButton value={snippet} successMessage="HTML copied." />
        </div>
        <pre
          className="overflow-x-auto rounded-lg border border-border bg-muted p-4 text-xs leading-relaxed"
          data-testid="html-snippet"
        >
          {snippet}
        </pre>
        <p className="text-sm text-muted-foreground">
          A field named <code>email</code> becomes the reply-to address, and{" "}
          <code>_subject</code> sets the email's subject. Up to 5 files of 25 MB
          each.
        </p>
      </section>
    </FormFrame>
  );
}
