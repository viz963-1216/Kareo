import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../../" + path, import.meta.url));
const providers = JSON.parse(read("staging/providers.json"));
const areas = JSON.parse(read("staging/provider-service-areas.json"));
const evidence = JSON.parse(read("qa/a-003-evidence.json"));

import { directory, sha256, rows, districtsFor } from "../lib/taipei-original-areas.mjs";

test("SRC-001 original Taipei coverage uses the reviewed directory", () => {
  assert.equal(createHash("sha256").update(read(directory)).digest("hex"), sha256);
  assert.equal(evidence.sources.find(s => s.sourceId === "SRC-001")?.sha256, sha256);
});

for (const [row, id, name, sourceText] of rows) {
  test("SRC-001 Taipei home care row " + row + " " + id, () => {
    assert.equal(providers.find(p => p.id === id)?.name, name);
    const expected = districtsFor(sourceText);
    // TP-HC-006 also has New Taipei coverage under a separate official source.
    const active = areas.filter(a => a.active && a.providerId === id && a.city === "臺北市");
    assert.deepEqual(active.map(a => a.district).sort(), expected.sort());
  });
}
