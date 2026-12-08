import { describe, expect, it } from "vitest";
import { toCsv } from "./csv";
import {
  domainAllows,
  parseBody,
  safeUrl,
  split,
  submitterEmail,
  validate,
} from "./intake";

function post(body: BodyInit, type?: string): Request {
  return new Request("https://app.test/f/x", {
    method: "POST",
    body,
    headers: type ? { "content-type": type } : {},
  });
}

describe("parseBody", () => {
  it("keeps field order and moves control fields aside", async () => {
    const parsed = await parseBody(
      post("b=2&_gotcha=&a=1&_subject=Hi", "application/x-www-form-urlencoded"),
    );
    expect(parsed.fields).toEqual([
      ["b", "2"],
      ["a", "1"],
    ]);
    expect(parsed.control).toEqual({ _gotcha: "", _subject: "Hi" });
  });

  it("reads JSON objects, arrays as repeated fields", async () => {
    const parsed = await parseBody(
      post(JSON.stringify({ tags: ["x", "y"], n: 3 }), "application/json"),
    );
    expect(parsed.fields).toEqual([
      ["tags", "x"],
      ["tags", "y"],
      ["n", "3"],
    ]);
  });

  it("separates files in multipart", async () => {
    const data = new FormData();
    data.append("name", "Ada");
    data.append("cv", new Blob(["x"]), "cv.txt");
    const parsed = await parseBody(
      new Request("https://app.test/f/x", { method: "POST", body: data }),
    );
    expect(parsed.fields).toEqual([["name", "Ada"]]);
    expect(parsed.uploads[0]?.file.name).toBe("cv.txt");
  });
});

describe("validate", () => {
  it("refuses empty submissions and bad emails", () => {
    expect(validate(split([]))[0]?.field).toBe("_form");
    expect(validate(split([["email", "nope"]]))[0]?.field).toBe("email");
    expect(validate(split([["email", "a@b.co"]]))).toEqual([]);
  });

  it("limits field count and length", () => {
    const many = Array.from({ length: 101 }, (_, i): [string, string] => [
      `f${i}`,
      "x",
    ]);
    expect(validate(split(many)).length).toBeGreaterThan(0);
    expect(validate(split([["m", "x".repeat(10_001)]]))[0]?.field).toBe("m");
  });
});

describe("helpers", () => {
  it("matches the domain and its subdomains only", () => {
    expect(domainAllows("site.example", "https://site.example")).toBe(true);
    expect(domainAllows("site.example", "https://www.site.example")).toBe(true);
    expect(domainAllows("site.example", "https://evilsite.example")).toBe(
      false,
    );
    expect(domainAllows("site.example", null)).toBe(false);
  });

  it("only lets http(s) URLs through", () => {
    expect(safeUrl("javascript:alert(1)")).toBeNull();
    expect(safeUrl("https://a.example/x")).toBe("https://a.example/x");
  });

  it("finds the submitter's address", () => {
    expect(submitterEmail([["Email", " a@b.co "]])).toBe("a@b.co");
    expect(submitterEmail([["email", "bad"]])).toBeNull();
  });

  it("writes CSV with a column per field and neutralises formulas", () => {
    const csv = toCsv([
      {
        id: "1",
        createdAt: "2026-01-01T00:00:00.000Z",
        spam: false,
        origin: null,
        fields: [
          { name: "name", value: "=SUM(A1)" },
          { name: "note", value: 'say "hi", ok' },
        ],
        files: [],
      },
    ]);
    expect(csv.split("\r\n")[0]).toBe("received_at,name,note,files");
    expect(csv).toContain("'=SUM(A1)");
    expect(csv).toContain('"say ""hi"", ok"');
  });
});
