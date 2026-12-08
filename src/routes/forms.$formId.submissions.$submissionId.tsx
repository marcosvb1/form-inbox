import {
  createFileRoute,
  Link,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import { ChevronLeft, Paperclip } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/client/components/AppShell";
import { ConfirmDialog } from "@/client/components/ConfirmDialog";
import { PageHeader } from "@/client/components/PageHeader";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import { formatBytes, formatTime } from "@/client/lib/format";
import {
  deleteSubmission,
  getSubmission,
  setSpam,
} from "@/serverFunctions/forms";

export const Route = createFileRoute(
  "/forms/$formId/submissions/$submissionId",
)({
  loader: ({ params }) =>
    getSubmission({
      data: { formId: params.formId, submissionId: params.submissionId },
    }),
  head: ({ loaderData }) => ({
    meta: [{ title: `Submission · ${loaderData?.form.name ?? "Form"}` }],
  }),
  component: SubmissionPage,
});

function SubmissionPage() {
  const { form, submission } = Route.useLoaderData();
  const router = useRouter();
  const navigate = useNavigate();
  const [pending, setPending] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const ids = { formId: form.id, submissionId: submission.id };

  async function toggleSpam() {
    setPending(true);
    try {
      await setSpam({ data: { ...ids, spam: !submission.spam } });
      await router.invalidate();
    } catch {
      toast.error("That didn't save. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <AppShell>
      <PageHeader
        backLink={
          <Link
            to="/forms/$formId"
            params={{ formId: form.id }}
            search={submission.spam ? { view: "spam" } : {}}
            className="inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ChevronLeft className="size-4" aria-hidden />
            {form.name}
          </Link>
        }
        title={
          <span className="inline-flex flex-wrap items-center gap-2">
            {formatTime(submission.createdAt)}
            {submission.spam ? <Badge variant="secondary">Spam</Badge> : null}
          </span>
        }
        actions={
          <>
            {submission.spam ? (
              <Button
                variant="outline"
                pending={pending}
                onClick={toggleSpam}
                data-testid="mark-not-spam"
              >
                Not spam
              </Button>
            ) : (
              <Button
                variant="outline"
                pending={pending}
                onClick={toggleSpam}
                data-testid="mark-spam"
              >
                Mark as spam
              </Button>
            )}
            <Button
              variant="destructive"
              onClick={() => setConfirming(true)}
              data-testid="delete-submission"
            >
              Delete
            </Button>
          </>
        }
      />

      {submission.deliveryStatus === "failed" ||
      submission.deliveryStatus === "off" ? (
        <Alert data-testid="delivery-status">
          <AlertDescription>
            {submission.deliveryStatus === "off"
              ? "Not emailed: email isn't set up for this app."
              : `Email failed: ${submission.deliveryError ?? "unknown error"}`}
          </AlertDescription>
        </Alert>
      ) : null}

      <dl
        className="divide-y divide-border rounded-lg border border-border bg-card"
        data-testid="submission-fields"
      >
        {submission.fields.map(([name, value], index) => (
          <div
            key={index}
            className="grid gap-1 px-4 py-3 sm:grid-cols-[10rem_1fr] sm:gap-4"
          >
            <dt className="text-sm text-muted-foreground break-words">
              {name}
            </dt>
            <dd className="text-sm break-words whitespace-pre-wrap">
              {value || "—"}
            </dd>
          </div>
        ))}
      </dl>

      {submission.files.length ? (
        <section className="space-y-3">
          <h2 className="text-base font-semibold">Files</h2>
          <ul className="divide-y divide-border rounded-lg border border-border bg-card">
            {submission.files.map((file) => (
              <li
                key={file.id}
                className="flex items-center gap-3 px-4 py-3 text-sm"
              >
                <Paperclip
                  className="size-4 shrink-0 text-muted-foreground"
                  aria-hidden
                />
                <a
                  href={`/files/${file.id}`}
                  download
                  className="min-w-0 truncate font-medium hover:underline"
                  data-testid="file-link"
                >
                  {file.name}
                </a>
                <span className="ml-auto shrink-0 text-muted-foreground">
                  {formatBytes(file.size)} · {file.type}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[10rem_1fr]">
        <dt className="text-muted-foreground">From</dt>
        <dd data-testid="submission-origin" className="break-words">
          {submission.origin ?? "Unknown"}
        </dd>
        <dt className="text-muted-foreground">Browser</dt>
        <dd className="break-words text-muted-foreground">
          {submission.userAgent ?? "Unknown"}
        </dd>
      </dl>

      {confirming ? (
        <ConfirmDialog
          title="Delete this submission?"
          confirmLabel="Delete submission"
          destructive
          pending={pending}
          onClose={() => setConfirming(false)}
          onConfirm={async () => {
            setPending(true);
            try {
              await deleteSubmission({ data: ids });
              await navigate({
                to: "/forms/$formId",
                params: { formId: form.id },
              });
            } catch {
              toast.error("The submission wasn't deleted. Try again.");
              setPending(false);
            }
          }}
        >
          Its files are deleted too.
        </ConfirmDialog>
      ) : null}
    </AppShell>
  );
}
