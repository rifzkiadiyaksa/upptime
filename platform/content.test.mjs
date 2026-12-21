import test from "node:test";
import assert from "node:assert/strict";
import {
  contentInput,
  withoutMessage,
  automaticIncidentContent,
  automaticUpdateContent,
} from "./sso/lib/status/content.mjs";
import { localizedContent, contentDraft } from "../web/src/lib/content.mjs";

const copies = {
  "en-US": { title: "Storage expansion", description: "Additional storage" },
  "id-ID": { title: "Penambahan storage", description: "Storage tambahan" },
};
test("manual content retains both languages and rejects partial or oversized translations", () => {
  assert.deepEqual(contentInput(copies, "maintenance"), copies);
  for (const value of [
    null,
    [],
    {},
    { ...copies, "fr-FR": {} },
    { ...copies, "id-ID": { title: "", description: "Ada" } },
    { ...copies, "id-ID": { title: "Ada", description: "" } },
    { ...copies, "id-ID": { title: "x".repeat(181) } },
  ])
    assert.throws(() => contentInput(value, "maintenance"));
  assert.equal(contentInput(undefined, "maintenance"), null);
  assert.throws(() =>
    contentInput({ ...copies, "en-US": { title: 42 } }, "maintenance"),
  );
});
test("optional fields may be empty in both languages; updates and causes require matching copies", () => {
  const complete = contentInput(
    {
      "en-US": { title: "Issue", message: "Recovered" },
      "id-ID": { title: "Gangguan", message: "Pulih" },
    },
    "incidents",
  );
  assert.equal(complete["id-ID"].rootCause, "");
  assert.equal(withoutMessage(complete)["en-US"].message, undefined);
  assert.throws(() =>
    contentInput(
      {
        "en-US": { title: "Issue", rootCause: "Cause" },
        "id-ID": { title: "Gangguan" },
      },
      "incidents",
    ),
  );
});
test("language selection respects intentional blanks, falls back safely, and handles legacy prose", () => {
  const record = { ...copies["en-US"], translations: copies };
  assert.equal(
    localizedContent(record, "title", "id-ID"),
    "Penambahan storage",
  );
  assert.equal(localizedContent(record, "title", "en-US"), "Storage expansion");
  assert.equal(
    localizedContent({ title: "Original" }, "title", "id-ID"),
    "Original",
  );
  assert.equal(
    localizedContent(
      { title: "Original", translations: { "en-US": { title: "English" } } },
      "title",
      "id-ID",
    ),
    "English",
  );
  assert.equal(
    localizedContent(
      { description: "Old", translations: { "id-ID": { description: "" } } },
      "description",
      "id-ID",
    ),
    "",
  );
  assert.equal(localizedContent(null, "title", "en-US"), "");
});
test("editor never labels unclassified original prose as an English or Indonesian translation", () => {
  const draft = contentDraft(
    { title: "Penambahan storage", description: "Teks lama" },
    "maintenance",
  );
  assert.equal(draft["en-US"].title, "");
  assert.equal(draft["id-ID"].title, "");
  const editing = contentDraft(
    {
      translations: {
        ...copies,
        "en-US": { ...copies["en-US"], message: "Previous update" },
      },
    },
    "incidents",
  );
  assert.equal(editing["en-US"].title, "Storage expansion");
  assert.equal(editing["en-US"].message, "");
});
test("automatic failures and recoveries have both languages without altering technical evidence", () => {
  const record = automaticIncidentContent("example.com", 2, "HTTP 503");
  assert.equal(record["id-ID"].title, "example.com tidak tersedia");
  assert.match(record["id-ID"].description, /2 pemeriksaan.*HTTP 503/);
  assert.match(automaticUpdateContent(true)["id-ID"].message, /pulih/);
  assert.notEqual(
    automaticUpdateContent()["en-US"].message,
    automaticUpdateContent()["id-ID"].message,
  );
});

test("legacy system templates translate while retaining names, commit IDs, duration, and HTTP evidence", () => {
  const message =
    "Resolved: blog.rifzki.my.id is back up in 9132a62 after 19 minutes.";
  assert.equal(
    localizedContent({ message }, "message", "id-ID"),
    "Selesai: blog.rifzki.my.id kembali beroperasi pada commit 9132a62 setelah 19 menit.",
  );
  assert.equal(localizedContent({ message }, "message", "en-US"), message);
  assert.equal(
    localizedContent(
      { description: "Original report: https://example.com/issue/1" },
      "description",
      "id-ID",
    ),
    "Laporan asli: https://example.com/issue/1",
  );
  assert.match(
    localizedContent(
      {
        message:
          "In 1d686d6, blog.rifzki.my.id (https://blog.rifzki.my.id) was down:\n- HTTP code: 429\n- Response time: 435 ms",
      },
      "message",
      "id-ID",
    ),
    /Kode HTTP: 429\n- Waktu respons: 435 ms/,
  );
});
