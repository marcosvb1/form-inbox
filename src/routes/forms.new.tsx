import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { AppShell } from "@/client/components/AppShell";
import {
  emptyForm,
  FormSettingsForm,
} from "@/client/components/FormSettingsForm";
import { PageHeader } from "@/client/components/PageHeader";
import { createForm, getNewFormDefaults } from "@/serverFunctions/forms";

export const Route = createFileRoute("/forms/new")({
  loader: () => getNewFormDefaults(),
  head: () => ({ meta: [{ title: "New form · Form Inbox" }] }),
  component: NewFormPage,
});

function NewFormPage() {
  const { email } = Route.useLoaderData();
  const navigate = useNavigate();
  return (
    <AppShell>
      <PageHeader
        title="New form"
        backLink={
          <Link
            to="/"
            className="inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ChevronLeft className="size-4" aria-hidden />
            Forms
          </Link>
        }
      />
      <FormSettingsForm
        initial={emptyForm(email)}
        submitLabel="Create form"
        onSubmit={async (values) => {
          const { id } = await createForm({ data: values });
          await navigate({
            to: "/forms/$formId/setup",
            params: { formId: id },
          });
        }}
      />
    </AppShell>
  );
}
