import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import ts from "typescript";
const require = createRequire(import.meta.url);
require.extensions[".ts"] = (module, path) =>
  module._compile(ts.transpileModule(readFileSync(path, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText.replaceAll(/require\("(\.\.?\/[^".]+)"\)/g, 'require("$1.ts")'), path);
const { strategyStations } = require("../src/scouting/scout-lead.ts");
const report = (match_key, team_number, alliance, station) => ({
  kind: "match", match_key, team_number, data: { alliance, station },
});
const match = { key: "p1", label: "Practice 1", red: [], blue: [] };

test("manual lineup uses only unambiguous same-match station evidence", () => {
  const stations = strategyStations(match, [
    report("p2", 104, "blue", 1),
    report("p1", 202, "red", 2),
    report("p1", 202, "red", 2),
    report("p1", 102, "red", 3),
    report("p1", 103, "red", 3),
    report("p1", 999, "unknown", null),
  ]);
  assert.deepEqual(stations.map(s => s.team), [null, 202, null, null, null, null]);
  assert.match(stations[1].detail, /From scouting reports/);
  assert.match(stations[2].detail, /Conflicting reports/);
});

test("official driver station stays authoritative when a report disagrees", () => {
  const stations = strategyStations(
    { ...match, key: "2026test_qm7", red: ["4418", "200", "201"] },
    [report("qm7", 999, "red", 2)],
  );
  assert.deepEqual(stations.map(s => s.team), [4418, 200, 201, null, null, null]);
  assert.match(stations[1].detail, /Conflicting reports/);
});
