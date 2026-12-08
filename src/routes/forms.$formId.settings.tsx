import {
  createFileRoute,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/client/components/ConfirmDialog";
import { FormFrame } from "@/client/components/FormFrame";
import { FormSettingsForm } from "@/client/components/FormSettingsForm";
import { Button } from "@/client/components/ui/button";
import { deleteForm, getForm, updateForm } from "@/serverFunctions/forms";

export const Route = createFileRoute("/forms/$formId/settings")({
  loader: ({ params }) => getForm({ data: { formId: params.formId } }),
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.form.name ?? "Form"} · Settings` }],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const data = Route.useLoaderData();
  const { form } = data;
  const router = useRouter();
  const navigate = useNavigate();
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  return (
    <FormFrame data={data} tab="settings">
      <FormSettingsForm
        key={form.id}
        initial={form}
        submitLabel="Save"
        onSubmit={async (values) => {
          await updateForm({ data: { formId: form.id, form: values } });
          toast.success("Settings saved");
          await router.invalidate();
        }}
      />
      <section className="space-y-3 border-t border-border pt-8">
        <h2 className="text-base font-semibold">Delete form</h2>
        <p className="text-sm text-muted-foreground">
          The endpoint stops working and every submission and file is deleted.
        </p>
        <Button
          variant="destructive"
          data-testid="delete-form"
          onClick={() => setConfirming(true)}
        >
          Delete
        </Button>
      </section>
      {confirming ? (
        <ConfirmDialog
          title={`Delete ${form.name}?`}
          confirmLabel="Delete form"
          destructive
          pending={deleting}
          onClose={() => setConfirming(false)}
          onConfirm={async () => {
            setDeleting(true);
            try {
              await deleteForm({ data: { formId: form.id } });
              await navigate({ to: "/" });
            } catch {
              toast.error("The form wasn't deleted. Try again.");
              setDeleting(false);
            }
          }}
        >
          This can't be undone.
        </ConfirmDialog>
      ) : null}
    </FormFrame>
  );
}
