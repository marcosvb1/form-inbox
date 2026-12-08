import { createFileRoute, Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { AppShell } from "@/client/components/AppShell";
import { EmptyState } from "@/client/components/EmptyState";
import { PageHeader } from "@/client/components/PageHeader";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import {
  Table,
  TableBody,
  TableCard,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/client/components/ui/table";
import { formatTime } from "@/client/lib/format";
import { getForms } from "@/serverFunctions/forms";

export const Route = createFileRoute("/")({
  loader: () => getForms(),
  head: () => ({ meta: [{ title: "Forms · Form Inbox" }] }),
  component: FormsPage,
});

function FormsPage() {
  const { forms, origin, admin } = Route.useLoaderData();
  const newForm = (
    <Button
      nativeButton={false}
      render={<Link to="/forms/new" />}
      data-testid="new-form"
    >
      <Plus aria-hidden />
      New form
    </Button>
  );
  return (
    <AppShell>
      <PageHeader title="Forms" actions={forms.length ? newForm : null} />
      {forms.length === 0 ? (
        <EmptyState
          media="rows"
          title="No forms yet"
          description="Create a form to get an endpoint your website's forms can post to."
          action={newForm}
        />
      ) : (
        <TableCard>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Form</TableHead>
                <TableHead className="text-right">New</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="hidden sm:table-cell">
                  Last submission
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {forms.map((form) => (
                <TableRow key={form.id} data-testid="form-row">
                  <TableCell className="max-w-0 w-full">
                    <div className="flex items-center gap-2">
                      <Link
                        to="/forms/$formId"
                        params={{ formId: form.id }}
                        className="truncate font-medium hover:underline"
                      >
                        {form.name}
                      </Link>
                      {form.enabled ? null : (
                        <Badge variant="secondary">Off</Badge>
                      )}
                    </div>
                    <div className="truncate text-xs text-muted-foreground">
                      <code data-testid="form-endpoint">
                        {origin}/f/{form.id}
                      </code>
                      {admin && !form.mine && form.ownerEmail ? (
                        <> · {form.ownerEmail}</>
                      ) : null}
                    </div>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    <span
                      data-testid="form-new-count"
                      className={
                        form.unread
                          ? "font-semibold text-primary"
                          : "text-muted-foreground"
                      }
                    >
                      {form.unread}
                    </span>
                  </TableCell>
                  <TableCell
                    className="text-right tabular-nums"
                    data-testid="form-total-count"
                  >
                    {form.total}
                  </TableCell>
                  <TableCell
                    className="hidden whitespace-nowrap text-muted-foreground sm:table-cell"
                    data-testid="form-last-submission"
                  >
                    {form.lastSubmissionAt
                      ? formatTime(form.lastSubmissionAt)
                      : "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableCard>
      )}
    </AppShell>
  );
}
