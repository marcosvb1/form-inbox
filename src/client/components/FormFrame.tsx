import { Link } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { AppShell } from "@/client/components/AppShell";
import { CopyButton } from "@/client/components/CopyButton";
import { PageHeader } from "@/client/components/PageHeader";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/client/components/ui/alert";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";

type Tab = "inbox" | "spam" | "setup" | "settings";

export interface FrameForm {
  form: {
    id: string;
    name: string;
    enabled: boolean;
    ownerEmail: string | null;
  };
  endpoint: string;
  emailReady: boolean;
  ownedByViewer: boolean;
}

/** The header and tabs every page of one form shares. */
export function FormFrame({
  data,
  tab,
  children,
}: {
  data: FrameForm;
  tab: Tab;
  children: ReactNode;
}) {
  const { form, endpoint } = data;
  const formId = form.id;
  const tabs: { id: Tab; label: string; link: ReactElement }[] = [
    {
      id: "inbox",
      label: "Submissions",
      link: <Link to="/forms/$formId" params={{ formId }} />,
    },
    {
      id: "spam",
      label: "Spam",
      link: (
        <Link
          to="/forms/$formId"
          params={{ formId }}
          search={{ view: "spam" }}
        />
      ),
    },
    {
      id: "setup",
      label: "Setup",
      link: <Link to="/forms/$formId/setup" params={{ formId }} />,
    },
    {
      id: "settings",
      label: "Settings",
      link: <Link to="/forms/$formId/settings" params={{ formId }} />,
    },
  ];
  return (
    <AppShell>
      <div className="space-y-6">
        <PageHeader
          backLink={
            <Link
              to="/"
              className="inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              <ChevronLeft className="size-4" aria-hidden />
              Forms
            </Link>
          }
          title={
            <span className="inline-flex flex-wrap items-center gap-2">
              {form.name}
              {form.enabled ? null : <Badge variant="secondary">Off</Badge>}
            </span>
          }
          description={
            <span className="inline-flex min-w-0 max-w-full items-center gap-2">
              <code className="truncate">{endpoint}</code>
              <CopyButton
                value={endpoint}
                label="Copy endpoint"
                size="icon-xs"
                successMessage="Endpoint copied."
              />
              {data.ownedByViewer || !form.ownerEmail ? null : (
                <span>· {form.ownerEmail}</span>
              )}
            </span>
          }
        />
        <nav className="-mx-1 flex flex-wrap gap-1" aria-label="Form">
          {tabs.map((t) => (
            <Button
              key={t.id}
              size="sm"
              variant={t.id === tab ? "secondary" : "ghost"}
              nativeButton={false}
              render={t.link}
              aria-current={t.id === tab ? "page" : undefined}
            >
              {t.label}
            </Button>
          ))}
        </nav>
        {data.emailReady ? null : (
          <Alert data-testid="notifications-off">
            <AlertTitle>Email notifications are off</AlertTitle>
            <AlertDescription>
              Submissions are kept here but not emailed. An admin turns email on
              with <code>everyapp configure</code>.
            </AlertDescription>
          </Alert>
        )}
      </div>
      {children}
    </AppShell>
  );
}
