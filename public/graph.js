import { linkIndex, linksFor } from "./links.js";
import { catalog, matches, pathOf } from "./library.js";

export function buildGraph(notes) {
  const lookup = linkIndex(notes);
  const nodes = new Map(
    notes.map((note) => [
      note.id,
      { note, neighbors: new Set(), missing: [], ambiguous: [] },
    ]),
  );
  for (const node of nodes.values()) {
    for (const name of linksFor(node.note)) {
      const targets = lookup(name);
      if (targets.length !== 1) {
        node[targets.length ? "ambiguous" : "missing"].push(name);
        continue;
      }
      const other = nodes.get(targets[0].id);
      node.neighbors.add(other);
      other.neighbors.add(node);
    }
  }
  return nodes;
}
export function subset(
  nodes,
  center,
  depth,
  { query = "", folder = "", tag = "" } = {},
) {
  let scope = nodes.values();
  if (depth) {
    const first = nodes.get(center);
    const seen = new Set(first ? [first] : []);
    let wave = [...seen];
    for (let i = 0; i < depth && wave.length; i++) {
      const next = [];
      for (const node of wave)
        for (const peer of node.neighbors)
          if (!seen.has(peer)) {
            next.push(peer);
            seen.add(peer);
          }
      wave = next;
    }
    scope = seen;
  }
  const term = query.trim().toLowerCase();
  return [...scope].filter(
    ({ note }) =>
      matches(note, folder, tag) && note.title.toLowerCase().includes(term),
  );
}

// Stable initial positions and bounded relaxation. No animation or background loop.
export function layout(rows) {
  const points = rows.map((node, i) => {
    const angle = i * 2.39996,
      r = 56 * Math.sqrt(i);
    return { node, x: r * Math.cos(angle), y: r * Math.sin(angle), i };
  });
  const index = new Map(points.map((p) => [p.node, p]));
  const edges = [];
  for (const a of points)
    for (const peer of a.node.neighbors) {
      const b = index.get(peer);
      if (b && a.i <= b.i) edges.push([a, b]);
    }
  function move(a, b, min, k) {
    const dx = b.x - a.x,
      dy = b.y - a.y,
      d = Math.max(0.01, Math.hypot(dx, dy));
    const shift = ((d - min) * k) / d;
    a.x += dx * shift;
    a.y += dy * shift;
    b.x -= dx * shift;
    b.y -= dy * shift;
  }
  for (let step = 0; step < 65; step++) {
    for (const [a, b] of edges) move(a, b, 144, 0.07 / (1 + step / 12));
    for (const a of points)
      for (let j = 0; j < a.i; j++) {
        const b = points[j];
        if (Math.abs(a.x - b.x) < 130 && Math.abs(a.y - b.y) < 66)
          move(a, b, 150, 0.23);
      }
  }
  return { points, edges };
}
const $ = (id) => document.getElementById(id);
const title = (node) => node.note.title || "Untitled";
const pageSize = 40;
const limit = 150;
function svg(name, attrs) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", name);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
}
export function setupGraph({ notes, current, open, options }) {
  const dialog = $("graph"),
    map = $("graphMap"),
    list = $("graphList"),
    pane = $("graphPane");
  let nodes,
    rows = [],
    selected,
    page = 0,
    zoom = 1,
    x = 0,
    y = 0,
    drag,
    marks = [],
    lines = [],
    listOnly = false;
  function view() {
    map.setAttribute(
      "viewBox",
      [x - 450 / zoom, y - 320 / zoom, 900 / zoom, 640 / zoom].join(" "),
    );
  }
  function scale(amount) {
    zoom = Math.max(0.15, Math.min(10, zoom * amount));
    view();
  }
  function fit() {
    const xs = marks.map((p) => p.x),
      ys = marks.map((p) => p.y);
    if (!xs.length) return;
    x = (Math.min(...xs) + Math.max(...xs)) / 2;
    y = (Math.min(...ys) + Math.max(...ys)) / 2;
    zoom = Math.min(
      1.6,
      900 / (Math.max(...xs) - Math.min(...xs) + 180),
      640 / (Math.max(...ys) - Math.min(...ys) + 112),
    );
    view();
  }
  function choose(node) {
    selected = node;
    page = Math.floor(rows.indexOf(selected) / pageSize);
    for (const p of marks) {
      p.el.classList.toggle("chosen", p.node === node);
      p.el.classList.toggle("neighbor", node.neighbors.has(p.node));
    }
    for (const edge of lines)
      edge.el.classList.toggle("near", edge.a === node || edge.b === node);
    $("graphTitle").textContent = title(node);
    $("graphDetails").textContent = [
      pathOf(node.note) || "Root",
      node.neighbors.size ? node.neighbors.size + " connected" : "Isolated",
    ].join(" · ");
    $("graphWarnings").textContent = [
      ["Missing", node.missing],
      ["Ambiguous", node.ambiguous],
    ]
      .filter(([, items]) => items.length)
      .map(([type, items]) => type + " — " + items.join(", "))
      .join("\n");
    const links = $("graphNeighbors");
    links.replaceChildren();
    for (const other of node.neighbors) {
      if (!visible.has(other)) continue;
      if (links.childElementCount === 40) {
        links.append("Filter to narrow the first 40 connections.");
        break;
      }
      const b = document.createElement("button");
      b.textContent = title(other);
      b.onclick = () => choose(other);
      links.append(b);
    }
    showPage();
  }
  let visible = new Set();
  function showPage() {
    list.replaceChildren();
    for (const node of rows.slice(page * pageSize, (page + 1) * pageSize)) {
      const b = document.createElement("button");
      b.setAttribute("aria-pressed", String(node === selected));
      const info = document.createElement("span");
      info.textContent = [
        pathOf(node.note),
        !node.neighbors.size ? "Isolated" : "",
        node.missing.length ? "Missing" : "",
        node.ambiguous.length ? "Ambiguous" : "",
      ]
        .filter(Boolean)
        .join(" · ");
      b.textContent = title(node);
      b.append(info);
      b.onclick = () => {
        choose(node);
        list.querySelector("[aria-pressed=true]").focus();
      };
      list.append(b);
    }
    $("graphPrev").disabled = !page;
    $("graphNext").disabled = (page + 1) * pageSize >= rows.length;
    $("graphPages").hidden = rows.length <= pageSize;
    $("graphPage").textContent =
      page + 1 + " / " + Math.ceil(rows.length / pageSize);
  }
  function draw() {
    const level = Number($("graphDepth").value);
    rows = subset(nodes, current()?.id, level, {
      query: $("graphSearch").value,
      folder: $("graphFolder").value,
      tag: $("graphTag").value,
    });
    visible = new Set(rows);
    const large = rows.length > limit;
    pane.hidden = listOnly || large || !rows.length;
    $("graphToggle").disabled = large || !rows.length;
    $("graphToggle").textContent = listOnly ? "Show map" : "List only";
    $("graphCount").textContent = !rows.length
      ? "No matching notes"
      : rows.length +
        (rows.length === 1 ? " note" : " notes") +
        (large ? " · Filter to 150 or fewer to draw the map." : "");
    $("graphSelection").hidden = !rows.length;
    marks = [];
    lines = [];
    map.replaceChildren();
    if (!pane.hidden) {
      const { points, edges } = layout(rows);
      for (const [a, b] of edges) {
        const el =
          a === b
            ? svg("circle", { cx: a.x + 10, cy: a.y - 10, r: 11, fill: "none" })
            : svg("line", { x1: a.x, y1: a.y, x2: b.x, y2: b.y });
        el.classList.add("edge");
        map.append(el);
        lines.push({ el, a: a.node, b: b.node });
      }
      marks = points;
      for (const p of points) {
        const node = p.node;
        const el = svg("g", {
          transform: "translate(" + p.x + " " + p.y + ")",
        });
        p.el = el;
        const radius = 7 + Math.min(8, node.neighbors.size);
        const dot = svg("circle", { r: radius });
        if (!node.neighbors.size) dot.classList.add("isolated");
        const label = svg("text", { y: 31, "text-anchor": "middle" });
        const name = title(node);
        label.textContent = name.length > 17 ? name.slice(0, 16) + "…" : name;
        const tip = svg("title", {});
        tip.textContent = name;
        el.append(tip, dot, label);
        if (node.missing.length || node.ambiguous.length) {
          const flag = svg("text", { x: radius + 3, y: -8 });
          flag.textContent =
            (node.missing.length ? "?" : "") +
            (node.ambiguous.length ? "≋" : "");
          el.append(flag);
        }
        el.onclick = () => choose(node);
        el.ondblclick = () => go(node);
        map.append(el);
      }
      fit();
    }
    if (rows.length)
      choose(
        rows.find((n) => n.note.id === selected?.note.id) ||
          rows.find((n) => n.note.id === current()?.id) ||
          rows[0],
      );
    else {
      selected = null;
      page = 0;
      showPage();
    }
  }
  function go(node) {
    if (!node) return;
    dialog.close();
    open(node.note);
  }
  function refresh() {
    if (!dialog.open) return;
    nodes = buildGraph(notes());
    const idx = catalog(notes());
    options($("graphFolder"), idx.paths.keys(), "All folders");
    options($("graphTag"), idx.tags, "All tags");
    draw();
  }
  $("openGraph").onclick = () => {
    dialog.showModal();
    refresh();
  };
  $("graphClose").onclick = () => dialog.close();
  dialog.onclose = () => {
    nodes = selected = null;
    rows = [];
    marks = [];
    lines = [];
    visible.clear();
    map.replaceChildren();
    list.replaceChildren();
    $("graphNeighbors").replaceChildren();
    for (const id of ["graphTitle", "graphWarnings", "graphDetails"])
      $(id).textContent = "";
    for (const id of ["graphFolder", "graphTag"]) $(id).replaceChildren();
    $("graphSearch").value = "";
  };
  $("graphOpen").onclick = () => go(selected);
  $("graphSearch").oninput = draw;
  for (const id of ["graphFolder", "graphTag", "graphDepth"])
    $(id).onchange = draw;
  $("graphToggle").onclick = () => {
    listOnly = !listOnly;
    draw();
  };
  $("graphPrev").onclick = () => {
    page--;
    showPage();
    list.scrollTop = 0;
  };
  $("graphNext").onclick = () => {
    page++;
    showPage();
    list.scrollTop = 0;
  };
  $("graphFit").onclick = fit;
  $("graphIn").onclick = () => scale(1.25);
  $("graphOut").onclick = () => scale(0.8);
  map.onwheel = (e) => {
    e.preventDefault();
    scale(e.deltaY < 0 ? 1.14 : 1 / 1.14);
  };
  map.onpointerdown = (e) => {
    if (e.target.closest("g")) return;
    map.setPointerCapture(e.pointerId);
    drag = { x, y, a: e.clientX, b: e.clientY };
  };
  map.onpointermove = (e) => {
    if (!drag || !map.hasPointerCapture(e.pointerId)) return;
    const ratio =
      Math.max(900 / map.clientWidth, 640 / map.clientHeight) / zoom;
    x = drag.x + (drag.a - e.clientX) * ratio;
    y = drag.y + (drag.b - e.clientY) * ratio;
    view();
  };
  map.onlostpointercapture = () => (drag = null);
  dialog.onkeydown = (e) => {
    if (e.isComposing || e.target.tagName === "SELECT" || !rows.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      choose(
        rows[
          (rows.indexOf(selected) +
            (e.key === "ArrowUp" ? -1 : 1) +
            rows.length) %
            rows.length
        ],
      );
      list.querySelector("[aria-pressed=true]").focus();
    } else if (
      e.key === "Enter" &&
      (list.contains(e.target) || e.target === $("graphSearch"))
    ) {
      e.preventDefault();
      go(selected);
    }
  };
  return refresh;
}
