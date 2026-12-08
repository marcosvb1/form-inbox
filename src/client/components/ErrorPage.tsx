import type { ErrorComponentProps } from "@tanstack/react-router";
import { useRouter } from "@tanstack/react-router";
import { AppShell } from "@/client/components/AppShell";
import { EmptyState } from "@/client/components/EmptyState";
import { Button } from "@/client/components/ui/button";

export function ErrorPage({ error }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <AppShell>
      <EmptyState
        kind="error"
        title="Something went wrong"
        description={error instanceof Error ? error.message : undefined}
        action={
          <Button variant="outline" onClick={() => void router.invalidate()}>
            Try again
          </Button>
        }
      />
    </AppShell>
  );
}
