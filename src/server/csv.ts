import type { ApiSubmission } from "@/server/submissions";

function cell(value: string): string {
  // A leading =, +, - or @ would run as a formula in a spreadsheet.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** One row per submission, one column per field name seen, oldest first. */
export function toCsv(rows: ApiSubmission[]): string {
  const names: string[] = [];
  for (const row of rows) {
    for (const { name } of row.fields)
      if (!names.includes(name)) names.push(name);
  }
  const header = ["received_at", ...names, "files"];
  const lines = [header.map(cell).join(",")];
  for (const row of [...rows].reverse()) {
    const values = names.map((name) =>
      row.fields
        .filter((f) => f.name === name)
        .map((f) => f.value)
        .join(", "),
    );
    lines.push(
      [row.createdAt, ...values, row.files.map((f) => f.name).join(", ")]
        .map(cell)
        .join(","),
    );
  }
  return `${lines.join("\r\n")}\r\n`;
}
