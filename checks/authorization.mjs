import {
  startRuntime,
  expect,
} from "/home/user/oss-new/control/runtime/index.mjs";
import { createForm, postJson, postMultipart, listApi } from "./helpers.mjs";

const pick = (headers) =>
  Object.fromEntries(
    Object.entries(headers).filter(([k]) =>
      ["content-type", "accept", "x-tsr-serverfn", "x-tsr-redirect"].includes(
        k.toLowerCase(),
      ),
    ),
  );
const runtime = await startRuntime();
try {
  await runtime.assertPrivateAccess(["/", "/forms/new"]);

  const mine = await createForm(runtime, "member", {
    name: "Member feedback form",
    emails: "member-inbox@example.com",
  });
  const theirs = await createForm(runtime, "owner", {
    name: "Owner hiring form",
    emails: "owner-inbox@example.com",
  });
  const fd = new FormData();
  fd.append("name", "Applicant");
  fd.append("cv", new Blob(["curriculum vitae"]), "cv.txt");
  expect((await postMultipart(runtime, theirs.id, fd)).status).toBe(200);
  expect(
    (
      await postJson(runtime, mine.id, {
        name: "Member visitor",
        email: "visitor@example.com",
      })
    ).status,
  ).toBe(200);

  // Anonymous and outsider are refused on private paths.
  for (const path of [
    `/forms/${mine.id}`,
    `/forms/${mine.id}/settings`,
    `/api/forms/${mine.id}/submissions`,
    `/api/forms/${mine.id}/export?format=csv`,
  ]) {
    expect((await runtime.fetch(path)).status, `anonymous ${path}`).not.toBe(
      200,
    );
    expect(
      (await runtime.fetch(path, { role: "outsider" })).status,
      `outsider ${path}`,
    ).not.toBe(200);
  }

  // Owner's file id, read as the owner (admin).
  const ownerList = await (await listApi(runtime, "owner", theirs.id)).json();
  const fileId = ownerList.submissions[0].files[0].id;
  const ownerPage = await (await runtime.context("owner")).newPage();
  await ownerPage.goto(`/forms/${theirs.id}`);
  await ownerPage
    .getByTestId("submission-row")
    .getByRole("link")
    .first()
    .click();
  const fileHref = await ownerPage
    .getByTestId("file-link")
    .getAttribute("href");
  expect(fileHref).toContain(fileId);
  const submissionPath = new URL(ownerPage.url()).pathname;
  expect((await runtime.fetch(fileHref, { role: "owner" })).status).toBe(200);

  // A member never reads or changes another member's form.
  expect((await listApi(runtime, "member", theirs.id)).status).toBe(404);
  expect(
    (
      await runtime.fetch(`/api/forms/${theirs.id}/export?format=json`, {
        role: "member",
      })
    ).status,
  ).toBe(404);
  expect((await runtime.fetch(fileHref, { role: "member" })).status).toBe(404);
  expect((await runtime.fetch(fileHref)).status).not.toBe(200);
  expect((await runtime.fetch(fileHref, { role: "outsider" })).status).not.toBe(
    200,
  );
  const memberPage = await (await runtime.context("member")).newPage();
  for (const path of [
    `/forms/${theirs.id}`,
    `/forms/${theirs.id}/setup`,
    `/forms/${theirs.id}/settings`,
    submissionPath,
  ]) {
    await memberPage.goto(path);
    await expect(memberPage.getByTestId("not-found")).toBeVisible();
    await expect(memberPage.getByText("Owner hiring form")).toHaveCount(0);
    await expect(memberPage.getByText("Applicant")).toHaveCount(0);
  }
  await memberPage.goto("/");
  await expect(
    memberPage
      .getByTestId("form-row")
      .filter({ hasText: "Member feedback form" }),
  ).toHaveCount(1);
  await expect(memberPage.getByText("Owner hiring form")).toHaveCount(0);

  // A member's server functions refuse another's form even when called directly.
  await memberPage.goto(`/forms/${mine.id}/settings`);
  const captured = await Promise.all([
    memberPage.waitForRequest(
      (r) => r.url().includes("/_serverFn/") && r.method() === "POST",
    ),
    memberPage.getByTestId("save-form").click(),
  ]).then(([request]) => request);
  const forged = captured.postData().replaceAll(mine.id, theirs.id);
  const forgedResponse = await runtime.fetch(
    new URL(captured.url()).pathname + new URL(captured.url()).search,
    {
      role: "member",
      method: "POST",
      headers: pick(await captured.allHeaders()),
      body: forged,
    },
  );
  expect(forgedResponse.status).not.toBe(0);
  const ownerAfter = await (await listApi(runtime, "owner", theirs.id)).json();
  expect(ownerAfter.submissions.length).toBe(1);
  await ownerPage.goto(`/forms/${theirs.id}/settings`);
  await expect(ownerPage.getByLabel("Name", { exact: true })).toHaveValue(
    "Owner hiring form",
  );
  await expect(ownerPage.getByLabel("Notification emails")).toHaveValue(
    "owner-inbox@example.com",
  );

  // An org admin sees and manages every form.
  await ownerPage.goto("/");
  await expect(
    ownerPage
      .getByTestId("form-row")
      .filter({ hasText: "Member feedback form" }),
  ).toHaveCount(1);
  expect((await listApi(runtime, "owner", mine.id)).status).toBe(200);
  await ownerPage.goto(`/forms/${mine.id}`);
  await expect(ownerPage.getByTestId("submission-row")).toContainText(
    "Member visitor",
  );

  // Public routes expose only the endpoint and its thank-you page.
  const anonymousGet = await runtime.fetch(`/f/${mine.id}`);
  expect(anonymousGet.status).not.toBe(200);
  const thanks = await runtime.fetch(`/f/${mine.id}/thanks`);
  expect(thanks.status).toBe(200);
  const thanksText = await thanks.text();
  for (const secret of [
    "Member feedback form",
    "member-inbox@example.com",
    "Member visitor",
    "visitor@example.com",
  ])
    expect(thanksText).not.toContain(secret);
  const injected = await runtime.fetch(
    `/f/${mine.id}/thanks?back=${encodeURIComponent("javascript:alert(1)")}`,
  );
  expect(await injected.text()).not.toContain("javascript:alert");
  expect((await runtime.fetch(`/f/unknownformid000000/thanks`)).status).toBe(
    404,
  );
  const postReply = await postJson(runtime, mine.id, { name: "Probe" });
  expect(await postReply.text()).not.toContain("member-inbox@example.com");

  // Only admins manage someone else's form: the admin deletes the member's form.
  await ownerPage.goto(`/forms/${mine.id}/settings`);
  await ownerPage.getByTestId("delete-form").click();
  await Promise.all([
    ownerPage.waitForURL(/\/$/),
    ownerPage.getByRole("button", { name: "Delete form" }).click(),
  ]);
  expect((await listApi(runtime, "member", mine.id)).status).toBe(404);

  // No sign-in page of its own.
  for (const path of [
    "/login",
    "/signin",
    "/sign-in",
    "/signup",
    "/register",
    "/logout",
    "/password",
  ]) {
    const anon = await runtime.fetch(path);
    expect(anon.status, `anonymous ${path}`).not.toBe(200);
    await memberPage.goto(path);
    await expect(memberPage.locator("input[type=password]")).toHaveCount(0);
  }
  await memberPage.goto("/");
  await expect(memberPage.locator("input[type=password]")).toHaveCount(0);
  console.log("authorization: ok");
} finally {
  await runtime.close();
}
