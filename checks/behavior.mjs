import {
  startRuntime,
  expect,
} from "/home/user/oss-new/control/runtime/index.mjs";
import {
  createForm,
  postJson,
  postForm,
  postMultipart,
  listApi,
  poll,
} from "./helpers.mjs";

const runtime = await startRuntime();
try {
  await runtime.assertPrivateAccess(["/", "/forms/new"]);

  // F001: a member creates a form; the setup page shows the endpoint and snippet.
  const memberContext = await runtime.context("member");
  const page = await memberContext.newPage();
  await page.goto("/forms/new");
  await expect(page.getByLabel("Notification emails")).toHaveValue(/@/);
  await page.getByLabel("Name", { exact: true }).fill("Website contact");
  await page
    .getByLabel("Notification emails")
    .fill("sales@northwind.example, support@northwind.example");
  await Promise.all([
    page.waitForURL(/\/forms\/[^/]+\/setup$/),
    page.getByTestId("save-form").click(),
  ]);
  const endpoint = (
    await page.getByTestId("endpoint-url").textContent()
  ).trim();
  const endpointUrl = new URL(endpoint);
  expect(endpointUrl.hostname).toBe(runtime.hostname);
  expect(endpointUrl.pathname).toMatch(/^\/f\/[A-Za-z0-9]{16,}$/);
  const id = endpointUrl.pathname.split("/").pop();
  const snippet = await page.getByTestId("html-snippet").textContent();
  expect(snippet).toContain(`action="${endpoint}"`);
  expect(snippet).toContain('name="_gotcha"');
  expect(snippet).toMatch(/method="POST"/i);
  // F005: without the email capability the form says notifications are off.
  await expect(page.getByTestId("notifications-off")).toBeVisible();

  // A second form gets a different random id.
  const other = await createForm(runtime, "member", {
    name: "Newsletter signup",
  });
  expect(other.id).not.toBe(id);

  // F002: CORS preflight and cross-origin posts.
  const preflight = await runtime.fetch(`/f/${id}`, {
    method: "OPTIONS",
    headers: {
      origin: "https://site.example",
      "access-control-request-method": "POST",
      "access-control-request-headers": "content-type",
      "sec-fetch-site": "cross-site",
    },
  });
  expect(preflight.status).toBeLessThan(300);
  expect(preflight.headers.get("access-control-allow-origin")).toBeTruthy();
  expect(preflight.headers.get("access-control-allow-methods") ?? "").toContain(
    "POST",
  );

  // urlencoded with no JSON accept: 303 to the app's own thank-you page.
  const form = await postForm(runtime, id, {
    name: "Ada Lovelace",
    email: "ada@analytical.example",
    message: "Could you send a quote for 40 seats?",
    _subject: "Quote request",
    _next: "https://evil.example/",
  });
  expect(form.status).toBe(303);
  const location = new URL(
    form.headers.get("location"),
    `https://${runtime.hostname}`,
  );
  expect(location.hostname).toBe(runtime.hostname);
  expect(location.pathname).toBe(`/f/${id}/thanks`);
  const thanks = await runtime.fetch(location.pathname + location.search);
  expect(thanks.status).toBe(200);
  const thanksHtml = await thanks.text();
  expect(thanksHtml).toContain("https://site.example/contact");

  // JSON with JSON accept: {ok:true}, with CORS on the reply.
  const json = await postJson(runtime, id, {
    name: "Grace Hopper",
    email: "grace@navy.example",
    message: "Interested in a demo next week.",
  });
  expect(json.status).toBe(200);
  expect(json.headers.get("access-control-allow-origin")).toBeTruthy();
  expect(await json.json()).toEqual({ ok: true });

  // multipart with a file (F003).
  const fd = new FormData();
  fd.append("name", "Katherine Johnson");
  fd.append("email", "katherine@orbit.example");
  fd.append("message", "Attached is the brief for the launch page.");
  fd.append(
    "brief",
    new Blob(["Launch brief: three sections, one form."], {
      type: "text/plain",
    }),
    "launch-brief.txt",
  );
  const multi = await postMultipart(runtime, id, fd);
  expect(multi.status).toBe(200);
  expect(await multi.json()).toEqual({ ok: true });

  // Rule checks.
  expect(
    (await postJson(runtime, "doesnotexist000000", { a: "b" })).status,
  ).toBe(404);
  const empty = await postJson(runtime, id, {});
  expect(empty.status).toBe(422);
  expect((await empty.json()).errors.length).toBeGreaterThan(0);
  const badEmail = await postJson(runtime, id, {
    email: "not-an-address",
    message: "hi",
  });
  expect(badEmail.status).toBe(422);
  expect((await badEmail.json()).errors).toEqual(
    expect.arrayContaining([expect.objectContaining({ field: "email" })]),
  );
  const many = Object.fromEntries(
    Array.from({ length: 101 }, (_, i) => [`f${i}`, "x"]),
  );
  expect((await postJson(runtime, id, many)).status).toBe(422);
  const long = await postJson(runtime, id, { message: "x".repeat(10001) });
  expect(long.status).toBe(422);
  expect((await long.json()).errors[0].field).toBe("message");
  const sixFiles = new FormData();
  sixFiles.append("name", "Too many");
  for (let i = 0; i < 6; i++)
    sixFiles.append("file", new Blob(["x"]), `f${i}.txt`);
  expect((await postMultipart(runtime, id, sixFiles)).status).toBe(422);
  const bigFile = new FormData();
  bigFile.append("name", "Too big");
  bigFile.append(
    "file",
    new Blob([new Uint8Array(25 * 1024 * 1024 + 1)]),
    "big.bin",
  );
  expect((await postMultipart(runtime, id, bigFile)).status).toBe(422);

  // Honeypot: accepted, not stored.
  const before = await (
    await listApi(runtime, "member", id, "?limit=100")
  ).json();
  const honey = await postJson(runtime, id, {
    name: "Bot",
    message: "cheap pills",
    _gotcha: "filled",
  });
  expect(honey.status).toBe(200);
  expect(await honey.json()).toEqual({ ok: true });
  const after = await (
    await listApi(runtime, "member", id, "?limit=100")
  ).json();
  expect(after.submissions.length).toBe(before.submissions.length);
  expect(after.submissions.length).toBe(3);

  // F006: the API, newest first, with fields in order, files metadata and no control fields.
  const api = await listApi(runtime, "member", id, "?limit=2&offset=0");
  expect(api.status).toBe(200);
  const body = await api.json();
  expect(body.submissions.length).toBe(2);
  expect(body.submissions[0].fields.map((f) => f.name)).toEqual([
    "name",
    "email",
    "message",
  ]);
  expect(body.submissions[0].fields[0].value).toBe("Katherine Johnson");
  expect(body.submissions[0].files[0]).toEqual(
    expect.objectContaining({
      name: "launch-brief.txt",
      size: 39,
      type: expect.stringContaining("text/plain"),
    }),
  );
  expect(body.submissions[0].spam).toBe(false);
  expect(body.submissions[1].fields[0].value).toBe("Grace Hopper");
  const offset = await (
    await listApi(runtime, "member", id, "?limit=2&offset=2")
  ).json();
  expect(offset.submissions.length).toBe(1);
  expect(offset.submissions[0].fields.map((f) => f.name)).toEqual([
    "name",
    "email",
    "message",
  ]);
  expect(JSON.stringify(offset.submissions[0])).not.toContain("evil.example");
  expect(offset.submissions[0].fields.some((f) => f.name.startsWith("_"))).toBe(
    false,
  );

  // F005: the notification went out after the reply, with Reply-To, subject, every field and a link.
  const calls = await poll(async () => {
    const all = (await runtime.gatewayCalls()).filter(
      (c) =>
        c.path.includes("email") && c.body && c.body.includes("Ada Lovelace"),
    );
    return all.length ? all : null;
  });
  expect(calls).toBeTruthy();
  const mail = JSON.parse(calls[0].body);
  expect(JSON.stringify(mail.to)).toContain("sales@northwind.example");
  expect(JSON.stringify(mail.to)).toContain("support@northwind.example");
  expect(mail.subject).toBe("Quote request");
  expect(JSON.stringify(mail.replyTo)).toContain("ada@analytical.example");
  expect(mail.text).toContain("Could you send a quote for 40 seats?");
  expect(mail.text).toMatch(
    new RegExp(
      `https?://${runtime.hostname.replaceAll(".", "\\.")}/forms/${id}/submissions/[0-9a-f-]{36}`,
    ),
  );
  const graceMail = await poll(async () =>
    (await runtime.gatewayCalls()).find(
      (c) => c.path.includes("email") && c.body?.includes("Grace Hopper"),
    ),
  );
  expect(JSON.parse(graceMail.body).subject).toContain("Website contact");

  // F004: the inbox, newest first, new marks, open one, files, spam view, search.
  await page.goto(`/forms/${id}`);
  await expect(page.getByTestId("notifications-off")).toBeVisible();
  const rows = page.getByTestId("submission-row");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText("Katherine Johnson");
  await expect(rows.nth(2)).toContainText("Ada Lovelace");
  await expect(rows.nth(0).getByTestId("new-badge")).toBeVisible();
  await Promise.all([
    page.waitForURL(/\/submissions\//),
    rows.nth(0).getByRole("link").first().click(),
  ]);
  await expect(page.getByTestId("submission-fields")).toContainText(
    "Attached is the brief for the launch page.",
  );
  await expect(page.getByTestId("submission-origin")).toContainText(
    "https://site.example",
  );
  // A delivery failure is recorded on the submission.
  await expect(page.getByTestId("delivery-status")).toBeVisible();
  const fileLink = page.getByTestId("file-link");
  await expect(fileLink).toContainText("launch-brief.txt");
  const fileHref = await fileLink.getAttribute("href");
  const download = await runtime.fetch(fileHref, { role: "member" });
  expect(download.status).toBe(200);
  expect(await download.text()).toBe("Launch brief: three sections, one form.");
  expect((await runtime.fetch(fileHref)).status).not.toBe(200);
  const submissionUrl = page.url();
  await page.goto(`/forms/${id}`);
  await expect(
    page.getByTestId("submission-row").nth(0).getByTestId("new-badge"),
  ).toHaveCount(0);

  // Mark Grace as spam: it leaves the inbox and appears in the Spam view.
  await page
    .getByTestId("submission-row")
    .filter({ hasText: "Grace Hopper" })
    .getByRole("link")
    .first()
    .click();
  await page.getByTestId("mark-spam").click();
  await expect(page.getByTestId("mark-not-spam")).toBeVisible();
  await page.goto(`/forms/${id}`);
  await expect(page.getByTestId("submission-row")).toHaveCount(2);
  await page.goto(`/forms/${id}?view=spam`);
  await expect(page.getByTestId("submission-row")).toHaveCount(1);
  await expect(page.getByTestId("submission-row")).toContainText(
    "Grace Hopper",
  );
  const spamApi = await (await listApi(runtime, "member", id)).json();
  expect(
    spamApi.submissions.find((s) => s.fields[0].value === "Grace Hopper").spam,
  ).toBe(true);

  // Export skips spam: CSV with one column per field name, and JSON.
  const csv = await runtime.fetch(`/api/forms/${id}/export?format=csv`, {
    role: "member",
  });
  expect(csv.status).toBe(200);
  const csvText = await csv.text();
  const header = csvText.split(/\r?\n/)[0];
  for (const col of ["name", "email", "message"]) expect(header).toContain(col);
  expect(csvText).toContain("Ada Lovelace");
  expect(csvText).not.toContain("Grace Hopper");
  const exportedJson = await (
    await runtime.fetch(`/api/forms/${id}/export?format=json`, {
      role: "member",
    })
  ).json();
  expect(exportedJson.length).toBe(2);
  expect(JSON.stringify(exportedJson)).not.toContain("Grace Hopper");

  // Not spam brings it back.
  await page.goto(`/forms/${id}?view=spam`);
  await page.getByTestId("submission-row").getByRole("link").first().click();
  await page.getByTestId("mark-not-spam").click();
  await expect(page.getByTestId("mark-spam")).toBeVisible();

  // Search across values.
  await page.goto(`/forms/${id}`);
  await page.getByTestId("search-input").fill("quote for 40");
  await page.getByTestId("search-input").press("Enter");
  await expect(page.getByTestId("submission-row")).toHaveCount(1);
  await expect(page.getByTestId("submission-row")).toContainText(
    "Ada Lovelace",
  );

  // Delete a submission removes it and its files.
  await page.goto(submissionUrl);
  await page.getByTestId("delete-submission").click();
  await Promise.all([
    page.waitForURL(new RegExp(`/forms/${id}(\\?.*)?$`)),
    page.getByRole("button", { name: "Delete submission" }).click(),
  ]);
  await expect(page.getByTestId("submission-row")).toHaveCount(2);
  expect((await runtime.fetch(fileHref, { role: "member" })).status).toBe(404);

  // F001: edit settings — allowed domain, redirect, autoresponse, on/off.
  await page.goto(`/forms/${id}/settings`);
  await page.getByLabel("Allowed domain").fill("site.example");
  await page.getByLabel("Redirect URL").fill("https://site.example/thank-you");
  await page.getByTestId("autoresponse-switch").click();
  await page.getByLabel("Autoresponse subject").fill("We got your message");
  await page
    .getByLabel("Autoresponse message")
    .fill("Thanks for writing. We reply within two working days.");
  await page.getByTestId("save-form").click();
  await expect(page.getByText("Settings saved").first()).toBeVisible();
  expect(
    (
      await postJson(
        runtime,
        id,
        { name: "X" },
        { origin: "https://other.example" },
      )
    ).status,
  ).toBe(403);
  expect(
    (
      await postJson(
        runtime,
        id,
        {
          name: "Linus Park",
          email: "linus@kernel.example",
          message: "Is there a discount for nonprofits?",
        },
        { origin: "https://www.site.example" },
      )
    ).status,
  ).toBe(200);
  const redirected = await postForm(runtime, id, {
    name: "Margaret Hamilton",
    message: "Can we book a call on Thursday afternoon?",
  });
  expect(redirected.status).toBe(303);
  expect(redirected.headers.get("location")).toBe(
    "https://site.example/thank-you",
  );
  const auto = await poll(async () =>
    (await runtime.gatewayCalls()).find(
      (c) =>
        c.path.includes("email") && c.body?.includes("We got your message"),
    ),
  );
  expect(auto).toBeTruthy();
  expect(JSON.stringify(JSON.parse(auto.body).to)).toContain(
    "linus@kernel.example",
  );
  expect(JSON.parse(auto.body).text).toContain(
    "We reply within two working days.",
  );

  await page.goto(`/forms/${id}/settings`);
  await page.getByTestId("enabled-switch").click();
  await page.getByTestId("save-form").click();
  await expect(page.getByText("Settings saved").first()).toBeVisible();
  expect((await postJson(runtime, id, { name: "Off" })).status).toBe(403);
  await page.getByTestId("enabled-switch").click();
  await page.getByTestId("save-form").click();
  await expect(page.getByText("Settings saved").first()).toBeVisible();
  expect(
    (
      await postJson(
        runtime,
        id,
        {
          name: "Priya Raman",
          email: "priya@studio.example",
          message: "Do you ship to Canada?",
        },
        { origin: "https://site.example" },
      )
    ).status,
  ).toBe(200);

  // Pagination: 30 more submissions.
  const paged = await createForm(runtime, "member", {
    name: "Event registrations",
  });
  for (let i = 1; i <= 30; i++) {
    expect(
      (
        await postJson(runtime, paged.id, {
          name: `Guest ${String(i).padStart(2, "0")}`,
          email: `guest${i}@example.com`,
        })
      ).status,
    ).toBe(200);
  }
  await page.goto(`/forms/${paged.id}`);
  await expect(page.getByTestId("submission-row")).toHaveCount(25);
  await expect(page.getByTestId("submission-row").first()).toContainText(
    "Guest 30",
  );
  await page.getByTestId("pagination-next").click();
  await expect(page.getByTestId("submission-row")).toHaveCount(5);
  await expect(page.getByTestId("submission-row").last()).toContainText(
    "Guest 01",
  );

  // Forms list: name, endpoint, new and total counts, last submission.
  await page.goto("/");
  const row = page
    .getByTestId("form-row")
    .filter({ hasText: "Event registrations" });
  await expect(row.getByTestId("form-endpoint")).toContainText(
    `/f/${paged.id}`,
  );
  await expect(row.getByTestId("form-total-count")).toHaveText("30");
  await expect(row.getByTestId("form-new-count")).toHaveText("30");
  await expect(row.getByTestId("form-last-submission")).not.toHaveText("");

  // Delete a form: its endpoint and submissions are gone.
  await page.goto(`/forms/${other.id}/settings`);
  expect(
    (await postJson(runtime, other.id, { email: "reader@example.com" })).status,
  ).toBe(200);
  await page.getByTestId("delete-form").click();
  await Promise.all([
    page.waitForURL(/\/$/),
    page.getByRole("button", { name: "Delete form" }).click(),
  ]);
  await expect(
    page.getByTestId("form-row").filter({ hasText: "Newsletter signup" }),
  ).toHaveCount(0);
  expect((await postJson(runtime, other.id, { a: "b" })).status).toBe(404);
  expect((await listApi(runtime, "member", other.id)).status).toBe(404);

  // Journey ends on the inbox with real-looking submissions.
  await page.goto(`/forms/${id}`);
  await expect(page.getByTestId("submission-row").first()).toBeVisible();
  await runtime.assertBackLink(page);
  await runtime.screenshot(page);
  await memberContext.close();

  // Phone-sized smoke.
  const phone = await runtime.context("member", {
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const phonePage = await phone.newPage();
  await phonePage.goto("/");
  await expect(phonePage.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(phonePage.getByText("Website contact")).toBeVisible();
  await phone.close();
  console.log("behavior: ok");
} finally {
  await runtime.close();
}
