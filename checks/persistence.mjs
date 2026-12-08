import {
  startRuntime,
  expect,
} from "/home/user/oss-new/control/runtime/index.mjs";
import { createForm, postMultipart, listApi } from "./helpers.mjs";

const runtime = await startRuntime();
try {
  const form = await createForm(runtime, "member", {
    name: "Support requests",
    emails: "help@example.com",
  });
  const fd = new FormData();
  fd.append("name", "Dorothy Vaughan");
  fd.append("email", "dorothy@example.com");
  fd.append("message", "The export button is greyed out.");
  fd.append(
    "screenshot",
    new Blob(["png-bytes-here"], { type: "image/png" }),
    "screen.png",
  );
  expect((await postMultipart(runtime, form.id, fd)).status).toBe(200);

  await runtime.restart();

  const list = await listApi(runtime, "member", form.id);
  expect(list.status).toBe(200);
  const { submissions } = await list.json();
  expect(submissions.length).toBe(1);
  expect(submissions[0].fields.find((f) => f.name === "message").value).toBe(
    "The export button is greyed out.",
  );
  expect(submissions[0].files[0].name).toBe("screen.png");
  const page = await (await runtime.context("member")).newPage();
  await page.goto("/");
  await expect(
    page.getByTestId("form-row").filter({ hasText: "Support requests" }),
  ).toHaveCount(1);
  await page.goto(`/forms/${form.id}`);
  await page.getByTestId("submission-row").getByRole("link").first().click();
  const href = await page.getByTestId("file-link").getAttribute("href");
  const file = await runtime.fetch(href, { role: "member" });
  expect(file.status).toBe(200);
  expect(await file.text()).toBe("png-bytes-here");
  await page.goto(`/forms/${form.id}/settings`);
  await expect(page.getByLabel("Notification emails")).toHaveValue(
    "help@example.com",
  );
  console.log("persistence: ok");
} finally {
  await runtime.close();
}
