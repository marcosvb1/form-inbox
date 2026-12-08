import { useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/client/components/ui/button";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";
import { Switch } from "@/client/components/ui/switch";
import { Textarea } from "@/client/components/ui/textarea";

export interface FormValues {
  name: string;
  emails: string[];
  allowedDomain: string;
  redirectUrl: string;
  enabled: boolean;
  autoresponseEnabled: boolean;
  autoresponseSubject: string;
  autoresponseMessage: string;
}

function Row({
  id,
  label,
  hint,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function SwitchRow({
  id,
  label,
  checked,
  onChange,
  testId,
}: {
  id: string;
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  testId: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <Label htmlFor={id}>{label}</Label>
      <Switch
        id={id}
        data-testid={testId}
        checked={checked}
        onCheckedChange={onChange}
      />
    </div>
  );
}

/** A form's settings, for creating one and for editing it. */
export function FormSettingsForm({
  initial,
  submitLabel,
  onSubmit,
}: {
  initial: FormValues;
  submitLabel: string;
  onSubmit: (values: FormValues) => Promise<void>;
}) {
  const [values, setValues] = useState(initial);
  const [emails, setEmails] = useState(initial.emails.join(", "));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof FormValues>(key: K, value: FormValues[K]) =>
    setValues((current) => ({ ...current, [key]: value }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      await onSubmit({
        name: values.name,
        allowedDomain: values.allowedDomain,
        redirectUrl: values.redirectUrl,
        enabled: values.enabled,
        autoresponseEnabled: values.autoresponseEnabled,
        autoresponseSubject: values.autoresponseSubject,
        autoresponseMessage: values.autoresponseMessage,
        emails: emails
          .split(/[,\s;]+/)
          .map((e) => e.trim())
          .filter(Boolean),
      });
    } catch (cause) {
      setError(readError(cause));
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-6">
      <Row id="name" label="Name">
        <Input
          id="name"
          value={values.name}
          onChange={(e) => set("name", e.target.value)}
          required
          maxLength={120}
        />
      </Row>
      <Row
        id="emails"
        label="Notification emails"
        hint="Separate addresses with commas."
      >
        <Input
          id="emails"
          value={emails}
          onChange={(e) => setEmails(e.target.value)}
          required
        />
      </Row>
      <Row
        id="allowedDomain"
        label="Allowed domain"
        hint="Pages on this domain and its subdomains only. Blank allows any site."
      >
        <Input
          id="allowedDomain"
          value={values.allowedDomain}
          placeholder="example.com"
          onChange={(e) => set("allowedDomain", e.target.value)}
        />
      </Row>
      <Row
        id="redirectUrl"
        label="Redirect URL"
        hint="Blank shows a plain thank-you page."
      >
        <Input
          id="redirectUrl"
          type="url"
          value={values.redirectUrl}
          placeholder="https://example.com/thanks"
          onChange={(e) => set("redirectUrl", e.target.value)}
        />
      </Row>
      <SwitchRow
        id="enabled"
        label="Accepting submissions"
        testId="enabled-switch"
        checked={values.enabled}
        onChange={(v) => set("enabled", v)}
      />
      <div className="space-y-4 rounded-lg border border-border p-4">
        <SwitchRow
          id="autoresponse"
          label="Send an autoresponse"
          testId="autoresponse-switch"
          checked={values.autoresponseEnabled}
          onChange={(v) => set("autoresponseEnabled", v)}
        />
        {values.autoresponseEnabled ? (
          <>
            <p className="text-xs text-muted-foreground">
              Goes to the address in the submission's email field.
            </p>
            <Row id="autoresponseSubject" label="Autoresponse subject">
              <Input
                id="autoresponseSubject"
                value={values.autoresponseSubject}
                onChange={(e) => set("autoresponseSubject", e.target.value)}
                required
                maxLength={200}
              />
            </Row>
            <Row id="autoresponseMessage" label="Autoresponse message">
              <Textarea
                id="autoresponseMessage"
                rows={5}
                value={values.autoresponseMessage}
                onChange={(e) => set("autoresponseMessage", e.target.value)}
                required
                maxLength={5000}
              />
            </Row>
          </>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <Button type="submit" pending={pending} data-testid="save-form">
        {submitLabel}
      </Button>
    </form>
  );
}

/** The first message of a validation error, or the error's own. */
function readError(cause: unknown): string {
  if (!(cause instanceof Error)) return "That didn't work. Try again.";
  try {
    const issues = JSON.parse(cause.message) as { message?: string }[];
    if (Array.isArray(issues) && issues[0]?.message) return issues[0].message;
  } catch {
    // Not a list of issues.
  }
  return cause.message;
}

export const emptyForm = (email: string): FormValues => ({
  name: "",
  emails: [email],
  allowedDomain: "",
  redirectUrl: "",
  enabled: true,
  autoresponseEnabled: false,
  autoresponseSubject: "",
  autoresponseMessage: "",
});
