import assert from "node:assert/strict";
import { test } from "node:test";
import { jsonLd } from "./jsonLd.ts";

test("jsonLd leaves no '<' in the output, so a value cannot close the script element", () => {
  const data = { name: "</script><script>alert(1)</script>", note: "<!-- a < b" };
  const text = jsonLd(data);
  assert.ok(!text.includes("<"));
  assert.ok(text.includes("\\u003c/script>"));
});

test("jsonLd output parses back to the same data", () => {
  const data = { "@type": "Person", name: "a < b", sameAs: ["https://example.com/?a=1&b=2"] };
  assert.deepEqual(JSON.parse(jsonLd(data)), data);
});
