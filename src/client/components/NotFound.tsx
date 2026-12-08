import { Link } from "@tanstack/react-router";
import { SearchX } from "lucide-react";
import { AppShell } from "@/client/components/AppShell";
import { EmptyState } from "@/client/components/EmptyState";
import { Button } from "@/client/components/ui/button";

/** An address with nothing behind it, or a form this member can't open. */
export function NotFound() {
  return (
    <AppShell>
      <div data-testid="not-found">
        <EmptyState
          icon={SearchX}
          title="Page not found"
          description="There is nothing at this address."
          action={
            <Button nativeButton={false} render={<Link to="/" />}>
              Go to forms
            </Button>
          }
        />
      </div>
    </AppShell>
  );
}
