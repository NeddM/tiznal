import { buildGraph, layout, subset } from "../public/graph.js";
import assert from "node:assert/strict";
import test from "node:test";

test("graph traverses cycles and keeps disconnected or unresolved targets distinct", () => {
  const notes = ["A", "B", "C", "D", "E", "E", "F", "G"].map((title, i) => ({
    title,
    id: String(i),
    text: [
      "[[B]] [[E]] [[Gone]]",
      "[[C]]",
      "[[A]] [[D]]",
      "",
      "",
      "",
      "[[G]]",
      "",
    ][i],
  }));
  notes[3].tags = ["work"];
  notes[3].folder = [{ name: "Team" }];
  const nodes = buildGraph(notes);
  assert.deepEqual(nodes.get("0").missing, ["Gone"]);
  assert.deepEqual(nodes.get("0").ambiguous, ["E"]);
  assert.equal(nodes.get("4").neighbors.size, 0);
  assert.equal(subset(nodes, "0", 1).length, 3);
  assert.equal(subset(nodes, "0", 2).length, 4);
  assert.equal(
    subset(nodes, "0", 3, { tag: "work", folder: "Team" }).length,
    1,
  );
  const result = layout([...nodes.values()]);
  assert.equal(result.edges.length, 5);
  assert(
    result.points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)),
  );
  notes[1].title = "Renamed";
  assert(buildGraph(notes).get("0").missing.includes("B"));
  notes[1].title = "B";
  assert(!buildGraph(notes).get("0").missing.includes("B"));
});
test("large synthetic graph keeps local traversal bounded", (t) => {
  const notes = Array.from({ length: 10000 }, (_, i) => ({
    id: String(i),
    title: String(i),
    text: "[[" + ((i + 1) % 10000) + "]]",
  }));
  const start = performance.now();
  const nodes = buildGraph(notes);
  t.diagnostic(
    "10,000 notes indexed in " + Math.round(performance.now() - start) + " ms",
  );
  assert.equal(subset(nodes, "0", 3).length, 7);
  assert.equal(subset(nodes, "0", 0, { query: "9999" }).length, 1);
});
