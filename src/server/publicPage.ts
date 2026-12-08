import appCss from "@/client/styles/app.css?url";

function escape(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** A small standalone page for visitors who aren't members. */
export function publicPage({
  status,
  title,
  lines = [],
  back,
}: {
  status: number;
  title: string;
  lines?: string[];
  back?: string | null;
}): Response {
  const body = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${escape(title)}</title>
<link rel="stylesheet" href="${appCss}">
</head>
<body class="bg-background text-foreground">
<main class="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-4 px-6 py-16">
<h1 class="text-2xl font-semibold tracking-tight">${escape(title)}</h1>
${lines.map((line) => `<p class="text-sm text-muted-foreground">${escape(line)}</p>`).join("\n")}
${back ? `<p><a class="text-sm text-primary underline-offset-4 hover:underline" data-testid="back-link" href="${escape(back)}">Go back</a></p>` : ""}
</main>
</body>
</html>`;
  return new Response(body, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "access-control-allow-origin": "*",
    },
  });
}
