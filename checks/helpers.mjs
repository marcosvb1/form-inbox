import { expect } from "/home/user/oss-new/control/runtime/index.mjs";

/** Creates a form through the app's own page and returns its public id and endpoint. */
export async function createForm(
  runtime,
  role,
  { name, emails, domain, redirect } = {},
) {
  const context = await runtime.context(role);
  const page = await context.newPage();
  await page.goto("/forms/new");
  await page.getByLabel("Name", { exact: true }).fill(name);
  if (emails !== undefined)
    await page.getByLabel("Notification emails").fill(emails);
  if (domain) await page.getByLabel("Allowed domain").fill(domain);
  if (redirect) await page.getByLabel("Redirect URL").fill(redirect);
  await Promise.all([
    page.waitForURL(/\/forms\/[^/]+\/setup$/),
    page.getByTestId("save-form").click(),
  ]);
  const endpoint = (
    await page.getByTestId("endpoint-url").textContent()
  ).trim();
  const id = new URL(endpoint).pathname.split("/").pop();
  await context.close();
  return { id, endpoint };
}

/** Posts JSON to a form's public endpoint the way a script on another site does. */
export function postJson(runtime, id, fields, headers = {}) {
  return runtime.fetch(`/f/${id}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json",
      origin: "https://site.example",
      "sec-fetch-site": "cross-site",
      ...headers,
    },
    body: JSON.stringify(fields),
  });
}

export function postForm(runtime, id, fields, headers = {}) {
  return runtime.fetch(`/f/${id}`, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      origin: "https://site.example",
      referer: "https://site.example/contact",
      "sec-fetch-site": "cross-site",
      ...headers,
    },
    body: new URLSearchParams(fields).toString(),
  });
}

export function postMultipart(runtime, id, formData, headers = {}) {
  return runtime.fetch(`/f/${id}`, {
    method: "POST",
    headers: {
      accept: "application/json",
      origin: "https://site.example",
      "sec-fetch-site": "cross-site",
      ...headers,
    },
    body: formData,
  });
}

export async function listApi(runtime, role, id, query = "") {
  const response = await runtime.fetch(`/api/forms/${id}/submissions${query}`, {
    role,
  });
  return response;
}

export async function poll(fn, { tries = 40, delay = 250 } = {}) {
  let last;
  for (let i = 0; i < tries; i++) {
    last = await fn();
    if (last) return last;
    await new Promise((r) => setTimeout(r, delay));
  }
  return last;
}

export { expect };
