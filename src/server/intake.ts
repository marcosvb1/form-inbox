// Turning a public POST into fields and files, and the rules a submission
// must pass. Pure functions: the route in src/routes/f.$id.ts does the I/O.

const MAX_FIELDS = 100;
const MAX_VALUE_LENGTH = 10_000;
const MAX_FILES = 5;
const MAX_FILE_BYTES = 25 * 1024 * 1024;

export type Field = [name: string, value: string];

export interface Upload {
  fieldName: string;
  file: File;
}

export interface Parsed {
  /** Data fields, in order, control fields removed. */
  fields: Field[];
  /** Control fields (`_gotcha`, `_subject`, ...), by name. */
  control: Record<string, string>;
  uploads: Upload[];
}

export interface FieldError {
  field: string;
  message: string;
}

export class BadBody extends Error {}

/** Reads urlencoded, multipart or JSON bodies. */
export async function parseBody(request: Request): Promise<Parsed> {
  const type = (request.headers.get("content-type") ?? "").toLowerCase();
  const entries: [string, string | File][] = [];
  if (type.includes("application/json")) {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new BadBody("The body is not valid JSON.");
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new BadBody("Send a JSON object of field names and values.");
    }
    for (const [name, value] of Object.entries(body)) {
      if (Array.isArray(value)) {
        for (const item of value) entries.push([name, stringify(item)]);
      } else {
        entries.push([name, stringify(value)]);
      }
    }
  } else if (
    type.includes("multipart/form-data") ||
    type.includes("application/x-www-form-urlencoded")
  ) {
    let data: FormData;
    try {
      data = await request.formData();
    } catch {
      throw new BadBody("The form body could not be read.");
    }
    for (const [name, value] of data.entries()) entries.push([name, value]);
  } else {
    const text = await request.text();
    for (const [name, value] of new URLSearchParams(text)) {
      entries.push([name, value]);
    }
  }
  return split(entries);
}

function stringify(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return JSON.stringify(value);
}

export function split(entries: [string, string | File][]): Parsed {
  const fields: Field[] = [];
  const control: Record<string, string> = {};
  const uploads: Upload[] = [];
  for (const [rawName, value] of entries) {
    const name = rawName.trim();
    if (!name) continue;
    if (typeof value !== "string") {
      // An empty file input sends a nameless, empty part.
      if (value.size === 0 && !value.name) continue;
      uploads.push({ fieldName: name, file: value });
      continue;
    }
    if (name.startsWith("_")) {
      control[name.toLowerCase()] = value;
      continue;
    }
    fields.push([name, value]);
  }
  return { fields, control, uploads };
}

const EMAIL = /^[^\s@<>()",;]+@[^\s@<>()",;]+\.[^\s@<>()",;]+$/;

export function isEmail(value: string): boolean {
  return value.length <= 254 && EMAIL.test(value.trim());
}

/** The submitter's address: the first field named "email". */
export function submitterEmail(fields: Field[]): string | null {
  const found = fields.find(([name]) => name.toLowerCase() === "email");
  if (!found) return null;
  const value = found[1].trim();
  return isEmail(value) ? value : null;
}

export function validate(parsed: Parsed): FieldError[] {
  const errors: FieldError[] = [];
  const { fields, uploads } = parsed;
  if (fields.length === 0 && uploads.length === 0) {
    errors.push({ field: "_form", message: "The submission has no fields." });
    return errors;
  }
  if (fields.length > MAX_FIELDS) {
    errors.push({
      field: "_form",
      message: `A submission can have at most ${MAX_FIELDS} fields.`,
    });
  }
  for (const [name, value] of fields) {
    if (value.length > MAX_VALUE_LENGTH) {
      errors.push({
        field: name,
        message: `Must be at most ${MAX_VALUE_LENGTH} characters.`,
      });
    }
    if (name.toLowerCase() === "email" && !isEmail(value)) {
      errors.push({ field: name, message: "Must be a valid email address." });
    }
  }
  if (uploads.length > MAX_FILES) {
    errors.push({
      field: uploads[0]!.fieldName,
      message: `At most ${MAX_FILES} files can be attached.`,
    });
  }
  for (const upload of uploads) {
    if (upload.file.size > MAX_FILE_BYTES) {
      errors.push({
        field: upload.fieldName,
        message: `${upload.file.name || "A file"} is larger than 25 MB.`,
      });
    }
  }
  return errors;
}

/** The host a request came from: Origin, else Referer. */
export function requestOrigin(request: Request): string | null {
  for (const header of ["origin", "referer"]) {
    const value = request.headers.get(header);
    if (!value || value === "null") continue;
    try {
      return new URL(value).origin;
    } catch {
      // Ignore a malformed header.
    }
  }
  return null;
}

/** True when `origin`'s host is the domain or one of its subdomains. */
export function domainAllows(domain: string, origin: string | null): boolean {
  if (!origin) return false;
  let host: string;
  try {
    host = new URL(origin).hostname.toLowerCase();
  } catch {
    return false;
  }
  const allowed = domain.toLowerCase();
  return host === allowed || host.endsWith(`.${allowed}`);
}

/** An http(s) URL, or null. */
export function safeUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:"
      ? url.toString()
      : null;
  } catch {
    return null;
  }
}

export function wantsJson(request: Request): boolean {
  return (request.headers.get("accept") ?? "").includes("application/json");
}
