import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Download, Paperclip, Search } from "lucide-react";
import { useState } from "react";
import { EmptyState } from "@/client/components/EmptyState";
import { FormFrame } from "@/client/components/FormFrame";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import { Input } from "@/client/components/ui/input";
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
import { getForm, getSubmissions } from "@/serverFunctions/forms";

interface InboxSearch {
  view?: "spam";
  q?: string;
  page?: number;
}

export const Route = createFileRoute("/forms/$formId/")({
  validateSearch: (search: Record<string, unknown>): InboxSearch => {
    const page = Number(search.page);
    return {
      view: search.view === "spam" ? "spam" : undefined,
      q:
        typeof search.q === "string" && search.q.trim()
          ? search.q.slice(0, 200)
          : undefined,
      page: Number.isInteger(page) && page > 1 ? page : undefined,
    };
  },
  loaderDeps: ({ search }) => search,
  loader: async ({ params, deps }) => {
    const [frame, list] = await Promise.all([
      getForm({ data: { formId: params.formId } }),
      getSubmissions({
        data: {
          formId: params.formId,
          view: deps.view ?? "inbox",
          q: deps.q,
          page: deps.page ?? 1,
        },
      }),
    ]);
    return { frame, list };
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.frame.form.name ?? "Form"} · Submissions` }],
  }),
  component: InboxPage,
});

/** The first few values, as a one-line preview. */
function preview(fields: [string, string][]): string {
  return fields
    .slice(0, 4)
    .map(([, value]) => value.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join(" · ");
}

function InboxPage() {
  const { frame, list } = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const [query, setQuery] = useState(search.q ?? "");
  const spam = search.view === "spam";
  const page = search.page ?? 1;
  const formId = frame.form.id;

  return (
    <FormFrame data={frame} tab={spam ? "spam" : "inbox"}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <form
            className="relative min-w-48 flex-1"
            role="search"
            onSubmit={(event) => {
              event.preventDefault();
              void navigate({
                search: { view: search.view, q: query.trim() || undefined },
              });
            }}
          >
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              type="search"
              aria-label="Search submissions"
              placeholder="Search"
              className="pl-9"
              value={query}
              data-testid="search-input"
              onChange={(event) => setQuery(event.target.value)}
            />
          </form>
          {spam ? null : (
            <>
              <Button
                variant="outline"
                nativeButton={false}
                render={
                  <a href={`/api/forms/${formId}/export?format=csv`} download />
                }
                data-testid="export-csv"
              >
                <Download aria-hidden />
                CSV
              </Button>
              <Button
                variant="outline"
                nativeButton={false}
                render={
                  <a
                    href={`/api/forms/${formId}/export?format=json`}
                    download
                  />
                }
                data-testid="export-json"
              >
                <Download aria-hidden />
                JSON
              </Button>
            </>
          )}
        </div>

        {list.rows.length === 0 ? (
          search.q ? (
            <EmptyState
              kind="filtered"
              title="No matches"
              description="No submission contains that text."
            />
          ) : spam ? (
            <EmptyState
              title="No spam"
              description="Submissions you mark as spam show up here."
            />
          ) : (
            <EmptyState
              media="rows"
              title="No submissions yet"
              description="Add the endpoint to a form on your site. What people send shows up here."
              action={
                <Button
                  nativeButton={false}
                  variant="outline"
                  render={
                    <Link to="/forms/$formId/setup" params={{ formId }} />
                  }
                >
                  Get the HTML
                </Button>
              }
            />
          )
        ) : (
          <TableCard>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Submission</TableHead>
                  <TableHead className="hidden text-right sm:table-cell">
                    Received
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.rows.map((row) => (
                  <TableRow key={row.id} data-testid="submission-row">
                    <TableCell className="w-full max-w-0">
                      <Link
                        to="/forms/$formId/submissions/$submissionId"
                        params={{ formId, submissionId: row.id }}
                        className="flex min-w-0 items-center gap-2"
                      >
                        {row.read ? null : (
                          <Badge data-testid="new-badge" className="shrink-0">
                            New
                          </Badge>
                        )}
                        <span
                          className={`truncate ${row.read ? "" : "font-medium"}`}
                        >
                          {preview(row.fields)}
                        </span>
                        {row.fileCount ? (
                          <span className="inline-flex shrink-0 items-center gap-0.5 text-xs text-muted-foreground">
                            <Paperclip
                              className="size-3.5"
                              aria-label="Files"
                            />
                            {row.fileCount}
                          </span>
                        ) : null}
                      </Link>
                      <div className="text-xs text-muted-foreground sm:hidden">
                        {formatTime(row.createdAt)}
                      </div>
                    </TableCell>
                    <TableCell className="hidden whitespace-nowrap text-right text-muted-foreground sm:table-cell">
                      {formatTime(row.createdAt)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableCard>
        )}

        {list.pages > 1 ? (
          <div className="flex items-center justify-between gap-2">
            <span
              className="text-sm text-muted-foreground"
              data-testid="page-label"
            >
              Page {page} of {list.pages}
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                data-testid="pagination-prev"
                onClick={() =>
                  void navigate({
                    search: {
                      ...search,
                      page: page - 1 > 1 ? page - 1 : undefined,
                    },
                  })
                }
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= list.pages}
                data-testid="pagination-next"
                onClick={() =>
                  void navigate({ search: { ...search, page: page + 1 } })
                }
              >
                Next
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </FormFrame>
  );
}
