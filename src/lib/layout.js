/* ------------------------------------------------------------------ *
 *  Generational tree layout.
 *
 *  1. Assign every person a generation (parents always sit one row
 *     above their children; spouses share a row).
 *  2. Order people inside each row: roots are visited depth-first,
 *     spouses are kept side-by-side, and rows are then re-sorted so
 *     children sit roughly beneath their parents.
 *  3. Emit node rectangles + SVG edge geometry.
 * ------------------------------------------------------------------ */

export const NODE_W = 176;
export const NODE_H = 92;
export const COL_STEP = NODE_W + 30; // horizontal pitch
export const ROW_STEP = 168; // vertical pitch
export const MARGIN = 48;

export function computeLayout(people, relationships) {
  if (!people?.length) return { nodes: [], edges: [], width: 0, height: 0 };

  const ids = new Set(people.map((p) => p.id));
  const parentsOf = new Map(); // child -> Set(parent)
  const childrenOf = new Map(); // parent -> Set(child)
  const spousesOf = new Map(); // id -> Set(spouse)

  const add = (map, key, val) => {
    if (!map.has(key)) map.set(key, new Set());
    map.get(key).add(val);
  };

  for (const r of relationships || []) {
    if (r.type === 'parent' && ids.has(r.person_a) && ids.has(r.person_b)) {
      add(parentsOf, r.person_b, r.person_a);
      add(childrenOf, r.person_a, r.person_b);
    } else if (r.type === 'spouse' && ids.has(r.person_a) && ids.has(r.person_b)) {
      add(spousesOf, r.person_a, r.person_b);
      add(spousesOf, r.person_b, r.person_a);
    }
  }

  /* ---- generation assignment -------------------------------------- */
  const gen = new Map(people.map((p) => [p.id, 0]));
  for (let pass = 0; pass <= people.length; pass++) {
    let changed = false;
    for (const [child, ps] of parentsOf) {
      const g = Math.max(...[...ps].map((p) => gen.get(p) ?? 0)) + 1;
      if (g > (gen.get(child) ?? 0)) {
        gen.set(child, g);
        changed = true;
      }
    }
    for (const [id, ss] of spousesOf) {
      const g = Math.max(gen.get(id) ?? 0, ...[...ss].map((s) => gen.get(s) ?? 0));
      for (const member of [id, ...ss]) {
        if ((gen.get(member) ?? 0) < g) {
          gen.set(member, g);
          changed = true;
        }
      }
    }
    if (!changed) break;
  }

  /* ---- visit order (roots → spouses → children) ------------------- */
  const visited = new Set();
  const order = [];
  const visit = (id) => {
    if (visited.has(id)) return;
    visited.add(id);
    order.push(id);
    for (const s of spousesOf.get(id) || []) {
      if (!visited.has(s)) {
        visited.add(s);
        order.push(s);
      }
    }
    for (const c of childrenOf.get(id) || []) visit(c);
  };

  const roots = people
    .filter((p) => !parentsOf.has(p.id))
    .map((p) => p.id)
    .sort(
      (a, b) =>
        (gen.get(a) ?? 0) - (gen.get(b) ?? 0) ||
        (childrenOf.get(b)?.size ?? 0) - (childrenOf.get(a)?.size ?? 0)
    );
  roots.forEach(visit);
  people.forEach((p) => visit(p.id)); // catch leftovers / cycles

  /* ---- group into rows ------------------------------------------- */
  const rowMap = new Map();
  for (const id of order) {
    const g = gen.get(id) ?? 0;
    if (!rowMap.has(g)) rowMap.set(g, []);
    rowMap.get(g).push(id);
  }
  const rowKeys = [...rowMap.keys()].sort((a, b) => a - b);

  /* ---- couple units (spouse components) --------------------------- */
  const unitOf = new Map();
  const units = [];
  for (const id of order) {
    if (unitOf.has(id)) continue;
    const stack = [id];
    const members = [];
    const seen = new Set();
    while (stack.length) {
      const cur = stack.pop();
      if (seen.has(cur)) continue;
      seen.add(cur);
      members.push(cur);
      for (const s of spousesOf.get(cur) || []) stack.push(s);
    }
    const unitId = [...members].sort()[0];
    for (const m of members) unitOf.set(m, unitId);
    units.push(members);
  }

  /* ---- position nodes -------------------------------------------- */
  const pos = new Map(); // id -> {x, y}
  let maxRight = 0;

  rowKeys.forEach((g, rowIndex) => {
    const row = rowMap.get(g);
    const y = MARGIN + rowIndex * ROW_STEP;

    // average parent x per person (parents always live in earlier rows)
    const parentKey = (id) => {
      const ps = [...(parentsOf.get(id) || [])].filter((p) => pos.has(p));
      if (!ps.length) return null;
      return ps.reduce((sum, p) => sum + pos.get(p).x + NODE_W / 2, 0) / ps.length;
    };

    // sort units (couples move together), stable on original order
    const unitOrder = [];
    const seenU = new Set();
    row.forEach((id) => {
      const u = unitOf.get(id);
      if (!seenU.has(u)) {
        seenU.add(u);
        unitOrder.push(u);
      }
    });
    const unitKeys = new Map();
    for (const u of unitOrder) {
      const members = units.find((m) => unitOf.get(m[0]) === u) || [u];
      const keys = members.map(parentKey).filter((k) => k !== null);
      unitKeys.set(u, keys.length ? keys.reduce((a, b) => a + b, 0) / keys.length : null);
    }
    const sortedUnits = unitOrder.slice().sort((a, b) => {
      const ka = unitKeys.get(a);
      const kb = unitKeys.get(b);
      if (ka === null && kb === null) return 0; // keep visit order (stable sort)
      if (ka === null) return 1;
      if (kb === null) return -1;
      return ka - kb;
    });

    let x = MARGIN;
    for (const u of sortedUnits) {
      const members = units.find((m) => unitOf.get(m[0]) === u) || [u];
      for (const m of members) {
        if (!row.includes(m)) continue; // unit may span rows after relaxation
        pos.set(m, { x, y });
        x += COL_STEP;
      }
    }
    // safety: any row member without a position (unit spanning rows)
    for (const id of row) {
      if (!pos.has(id)) {
        pos.set(id, { x, y });
        x += COL_STEP;
      }
    }
    maxRight = Math.max(maxRight, x - COL_STEP + NODE_W);
  });

  /* ---- emit nodes -------------------------------------------------- */
  const byId = new Map(people.map((p) => [p.id, p]));
  const nodes = [...pos.entries()].map(([id, p]) => ({
    id,
    person: byId.get(id),
    x: p.x,
    y: p.y,
  }));

  /* ---- emit edges -------------------------------------------------- */
  const edges = [];
  for (const r of relationships || []) {
    if (r.type === 'parent') {
      const a = pos.get(r.person_a);
      const b = pos.get(r.person_b);
      if (!a || !b) continue;
      const x1 = a.x + NODE_W / 2;
      const y1 = a.y + NODE_H;
      const x2 = b.x + NODE_W / 2;
      const y2 = b.y;
      const dy = Math.max(24, (y2 - y1) / 2);
      edges.push({
        key: `p-${r.id}`,
        kind: 'parent',
        d: `M ${x1} ${y1} C ${x1} ${y1 + dy}, ${x2} ${y2 - dy}, ${x2} ${y2}`,
      });
    } else if (r.type === 'spouse') {
      const a = pos.get(r.person_a);
      const b = pos.get(r.person_b);
      if (!a || !b) continue;
      const left = a.x <= b.x ? a : b;
      const right = a.x <= b.x ? b : a;
      const y = left.y + NODE_H / 2;
      edges.push({
        key: `s-${r.id}`,
        kind: 'spouse',
        d: `M ${left.x + NODE_W} ${y} L ${right.x} ${y}`,
      });
    }
  }

  const height =
    MARGIN * 2 + (rowKeys.length ? (rowKeys.length - 1) * ROW_STEP + NODE_H : 0);
  const width = Math.max(maxRight + MARGIN, 640);

  return { nodes, edges, width, height };
}
