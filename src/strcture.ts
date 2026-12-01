
import * as BABYLON from "babylonjs";
// If you load Babylon from a <script> tag instead of npm, delete the import above —
// the global BABYLON namespace is already in scope.

export interface StructureDef {
  /** Stable key used for lookup and mesh-name prefixing. */
  id: string;
  /** Human-readable label for UI (dropdown, HUD). */
  name: string;
  /** Tunable geometry parameters. Mutate a copy of these to drive live sliders. */
  params: Record<string, number>;
  /** Returns node positions in index order. Index = node id used by the pair arrays. */
  generatePoints: (p: Record<string, number>) => BABYLON.Vector3[];
  /** Compression members (bars). */
  strutIndexPairs: [number, number][];
  /** Tension members (cables/strings). */
  cableIndexPairs: [number, number][];
  /** Nodes bolted to the ground / test rig: they never move. */
  anchors: number[];
  /** true = self-equilibrates standalone; false = needs pinned nodes or an external load. */
  selfStressed: boolean;
  /** Nodes where external axial load is applied (only meaningful when selfStressed = false). */
  loadNodes?: number[];
}

/* ------------------------------------------------------------------ *
 * S4: regular p-bar prism, any p ≥ 3
 * Twist computed, not hard-coded: α = π/2 − π/p (Skelton & de Oliveira §1)
 * Nodes 0…p−1 = bottom ring, p…2p−1 = top ring.
 * ------------------------------------------------------------------ */
export function makePrism(p: number): StructureDef {
  const bottom = Array.from({ length: p }, (_, i) => i);   // 0 … p−1
  const next = (i: number) => (i + 1) % p;

  return {
    id: `prism${p}`,
    name: `${p}-Strut Prism`,
    params: { radius: 0.2, height: 0.3, startY: 0.1 },      // bottom on the floor
    generatePoints: ({ radius, height, startY }) => {
      const alpha = Math.PI / 2 - Math.PI / p;
      const at = (i: number, y: number, twist: number) => {
        const a = (2 * Math.PI * i) / p + twist;
        return new BABYLON.Vector3(radius * Math.cos(a), y, radius * Math.sin(a));
      };
      return [
        ...bottom.map((i) => at(i, startY, 0)),              // bottom ring
        ...bottom.map((i) => at(i, startY + height, alpha)), // top ring, twisted by α
      ];
    },
    strutIndexPairs: bottom.map((i) => [i, p + next(i)] as [number, number]),
    cableIndexPairs: [
      ...bottom.map((i) => [p + i, p + next(i)] as [number, number]),  // top ring
      ...bottom.map((i) => [i, next(i)] as [number, number]),          // bottom ring
      ...bottom.map((i) => [i, p + i] as [number, number]),            // verticals
    ],
    anchors: [],          // free: nothing bolted down, grab it like a real object
    selfStressed: true,
  };
}

/* ------------------------------------------------------------------ *
 * S4: stacked prism column (§3.7): n regular p-bar prisms, class 2
 * Unit k's top ring IS unit k+1's bottom ring (shared nodes).
 * Unit length ℓn = ℓ0 / n; each ring twisted a further α = π/2 − π/p.
 * Node index: ring k (0…n), position i (0…p−1) → k·p + i
 * ------------------------------------------------------------------ */
export function makeColumn(p: number, n: number): StructureDef {
  const idx = (ring: number, i: number) => ring * p + (i % p);
  const units = Array.from({ length: n }, (_, k) => k);        // 0 … n−1
  const rings = Array.from({ length: n + 1 }, (_, k) => k);    // 0 … n
  const side = Array.from({ length: p }, (_, i) => i);         // 0 … p−1

  return {
    id: `column${p}x${n}`,
    name: `${p}-Bar Column ×${n}`,
    params: { radius: 0.15, length: 1.2, startY: 0.1 },        // length = ℓ0
    generatePoints: ({ radius, length, startY }) => {
      const alpha = Math.PI / 2 - Math.PI / p;
      return rings.flatMap((k) => side.map((i) => {
        const a = (2 * Math.PI * i) / p + k * alpha;
        return new BABYLON.Vector3(radius * Math.cos(a), startY + (k * length) / n, radius * Math.sin(a));
      }));
    },
    strutIndexPairs: units.flatMap((k) =>
      side.map((i) => [idx(k, i), idx(k + 1, i + 1)] as [number, number])),
    cableIndexPairs: [
      ...rings.flatMap((k) =>                                   // one ring of strings per level
        side.map((i) => [idx(k, i), idx(k, i + 1)] as [number, number])),
      ...units.flatMap((k) =>                                   // verticals in each unit
        side.map((i) => [idx(k, i), idx(k + 1, i)] as [number, number])),
    ],
    anchors: [],
    selfStressed: true,
  };
}

/* ------------------------------------------------------------------ *
 * S4: planar Michell topology of order q (Ch. 4, §4.1)
 * Node n_ik (i, k ≥ 0, i + k ≤ q): radius r0·a^(i+k), angle (i − k)φ
 * a = sin β / sin(β + φ)   (eq. 4.2)
 * Two member families: n_ik → n_(i+1)k (bars), n_ik → n_i(k+1) (strings)
 * Support = innermost ring (i + k = q); load at n00
 * ------------------------------------------------------------------ */
export function michellGH(phi: number, beta: number) {      // eq. 4.17
  return {
    g: 1 + Math.tan(beta) / Math.tan(beta + phi),
    h: Math.sin(phi) / (Math.cos(beta) * Math.sin(beta + phi)),
  };
}

export function makeMichell(q: number, phi = Math.PI / 16, beta = Math.PI / 6): StructureDef {
  const a = Math.sin(beta) / Math.sin(beta + phi);
  const ik: [number, number][] = [];                         // node list, n00 first
  for (let s = 0; s <= q; s++) for (let i = s; i >= 0; i--) ik.push([i, s - i]);
  const idx = (i: number, k: number) => ik.findIndex(([x, y]) => x === i && y === k);

  const bars: [number, number][] = [];
  const strings: [number, number][] = [];
  ik.forEach(([i, k]) => {
    if (i + k >= q) return;                                  // outer ring: no members beyond
    bars.push([idx(i, k), idx(i + 1, k)]);
    strings.push([idx(i, k), idx(i, k + 1)]);
  });

  return {
    id: `michell${q}`,
    name: `Michell q=${q}`,
    params: { r0: 0.6, startY: 0.8 },
    generatePoints: ({ r0, startY }) => ik.map(([i, k]) => {
      const r = r0 * Math.pow(a, i + k);
      const ang = (i - k) * phi;
      return new BABYLON.Vector3(r * Math.cos(ang), startY + r * Math.sin(ang), 0);
    }),
    strutIndexPairs: bars,
    cableIndexPairs: strings,
    anchors: ik.map(([i, k], n) => (i + k === q ? n : -1)).filter((n) => n >= 0),
    selfStressed: false,                                     // carries force only when loaded
    loadNodes: [0],                                          // n00
  };
}

/* ------------------------------------------------------------------ *
 * S4/S6: T-Bar self-similar column, n iterations (§3.2.2, Fig. 3.7)
 * Each bar is replaced by a T-Bar unit of the same length: two half bars
 * along the axis, two cross bars ℓv = (ℓ/2) tan α at the midpoint,
 * four strings from the cross tips to the ends. Repeat on the half bars.
 * Bars after n iterations: 2ⁿ (axis) + Σ 2ⁱ (cross) = 3·2ⁿ − 2   (p. 110)
 * Planar (x, y). Topology built once, for a unit length.
 * ------------------------------------------------------------------ */
export function makeTBarColumn(n: number, alpha = Math.atan(0.25)): StructureDef {
  type P = { x: number; y: number };
  const pts: P[] = [];
  const struts: [number, number][] = [];
  const cables: [number, number][] = [];
  const add = (p: P) => pts.push(p) - 1;          // returns the new node's index

  const build = (a: number, b: number, level: number) => {
    if (level === 0) { struts.push([a, b]); return; }    // smallest bar: keep it
    const A = pts[a], B = pts[b];
    const half = Math.hypot(B.x - A.x, B.y - A.y) / 2;
    const ux = -(B.y - A.y) / (2 * half);                // unit vector ⟂ to the bar
    const uy = (B.x - A.x) / (2 * half);
    const lv = half * Math.tan(alpha);                   // ℓv = (ℓ/2) tan α
    const m = add({ x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 });
    const c1 = add({ x: pts[m].x + ux * lv, y: pts[m].y + uy * lv });
    const c2 = add({ x: pts[m].x - ux * lv, y: pts[m].y - uy * lv });
    struts.push([m, c1], [m, c2]);                       // the two cross bars
    cables.push([a, c1], [c1, b], [a, c2], [c2, b]);     // the four strings
    build(a, m, level - 1);                              // replace each half bar
    build(m, b, level - 1);
  };
  build(add({ x: 0, y: 0 }), add({ x: 0, y: 1 }), n);   // unit length bar

  return {
    id: `tbarcol${n}`,
    name: `T-Bar Column n=${n}`,
    params: { length: 1, startY: 0.3 },                  // length = ℓ0
    generatePoints: ({ length, startY }) =>
      pts.map((p) => new BABYLON.Vector3(p.x * length, startY + p.y * length, 0)),
    strutIndexPairs: struts,
    cableIndexPairs: cables,
    anchors: [],
    selfStressed: true,
  };
}


export const structureCatalogue: Record<string, StructureDef> = {
 prism3 : makePrism(3), 
 prism4 : makePrism(4),
 prism6 : makePrism(6),
 prism8 : makePrism(8),

 column3x3 : makeColumn(3,3),

tbarcol2 : makeTBarColumn(2),
  /* ------------------------------------------------------------------ *
   * T-BAR  —  7 nodes, 6 struts, 12i addes  cables
   * Longitudinal bar split at its midpoint (node 1), with a transverse
   * cross at the kink. Cables run from each cross tip to both far ends,
   * bracing the midpoint against lateral movement — i.e. against buckling.
   *
   * NOTE: the transverse cross is modelled as FOUR separate struts all
   * pinned to node 1, not two continuous bars passing through it. A single
   * bar 3-4 would have no kinematic connection to the longitudinal member.
   * ------------------------------------------------------------------ */
  tbar: {
    id: "tbar",
    name: "T-Bar",
    params: { halfLength: 0.15, transverse: .10, startY: 0.4 },
    generatePoints: ({ halfLength: L, transverse: t, startY }) => [
      new BABYLON.Vector3(0, startY, 0), // 0  bottom end
      new BABYLON.Vector3(0, startY + L, 0), // 1  centre (kink node)
      new BABYLON.Vector3(0, startY + 2 * L, 0), // 2  top end
      new BABYLON.Vector3(t, startY + L, 0), // 3  cross +X
      new BABYLON.Vector3(-t, startY + L, 0), // 4  cross -X
      new BABYLON.Vector3(0, startY + L, t), // 5  cross +Z
      new BABYLON.Vector3(0, startY + L, -t), // 6  cross -Z
    ],
    strutIndexPairs: [
      [0, 1],
      [1, 2], // longitudinal, split at centre
      [1, 3],
      [1, 4],
      [1, 5],
      [1, 6], // transverse cross arms
    ],
    cableIndexPairs: [
      [0, 3],
      [3, 2],
      [0, 4],
      [4, 2],
      [0, 5],
      [5, 2],
      [0, 6],
      [6, 2],
      [3,6],
      [3,5],
      [6,4],
      [5,4]
    ],
    anchors: [],          // free: nothing bolted down, grab it like a real object
    selfStressed: true,
  },

  /* ------------------------------------------------------------------ *
   * D-BAR  —  4 nodes, 4 struts, 2 cables
   * Rhombus of four bars with strings on BOTH diagonals. The long-diagonal
   * string (0-2) supplies the axial compression that would otherwise have
   * to come from an external load, so the unit is self-stressed standalone.
   *
   * Equilibrium result worth checking against your force readout:
   *   q_long = q_short = -q_bar   (equal force-density magnitude everywhere)
   * Member force = q x length, so the long string always carries more than
   * the short one. Holds at ANY aspect ratio — no tuning needed.
   *
   * CAUTION: with both diagonals present this is a complete graph on 4
   * nodes — a FLAT tetrahedron. Degenerate tetrahedra are first-order
   * flexible out of plane, so Verlet noise can make it wobble or pop.
   * If that happens, nudge one node slightly off-plane or damp
   * out-of-plane velocity.
   * ------------------------------------------------------------------ */
  dbar: {
    id: "dbar",
    name: "D-Bar (flat)",
    params: { halfHeight: 0.15, width: 0.10, startY: 0.4 },
    generatePoints: ({ halfHeight: h, width: w, startY }) => [
      new BABYLON.Vector3(0, startY, 0), // 0  bottom
      new BABYLON.Vector3(w, startY + h, 0), // 1  right
      new BABYLON.Vector3(0, startY + 2 * h, 0), // 2  top
      new BABYLON.Vector3(-w, startY + h, 0), // 3  left
    ],
    strutIndexPairs: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 0],
    ],
    cableIndexPairs: [
      [1, 3], // short diagonal
      [0, 2], // long diagonal
    ],
    anchors: [],          // free: nothing bolted down, grab it like a real object
    selfStressed: true,
  },

  /* ------------------------------------------------------------------ *
   * D-BAR 3D  —  6 nodes, 8 struts, 7 strings
   * Two D-bars crossed at 90° sharing the long string (0-2), plus a ring
   * of 4 strings around the waist (1-4-3-5). The flat D-bar has a NEGATIVE
   * out-of-plane stiffness (it buckles sideways under its own prestress);
   * the ring makes the 3D version stable in every direction.
   * Checked: 3 self-stress states, 0 negative stiffness eigenvalues.
   * ------------------------------------------------------------------ */
  dbar3d: {
    id: "dbar3d",
    name: "D-Bar 3D",
    params: { halfHeight: 0.15, width: 0.10, startY: 0.4 },
    generatePoints: ({ halfHeight: h, width: w, startY }) => [
      new BABYLON.Vector3(0, startY, 0),          // 0  bottom
      new BABYLON.Vector3(w, startY + h, 0),      // 1  +X
      new BABYLON.Vector3(0, startY + 2 * h, 0),  // 2  top
      new BABYLON.Vector3(-w, startY + h, 0),     // 3  −X
      new BABYLON.Vector3(0, startY + h, w),      // 4  +Z
      new BABYLON.Vector3(0, startY + h, -w),     // 5  −Z
    ],
    strutIndexPairs: [
      [0, 1], [1, 2], [2, 3], [3, 0],             // D-bar in the XY plane
      [0, 4], [4, 2], [2, 5], [5, 0],             // D-bar in the ZY plane
    ],
    cableIndexPairs: [
      [0, 2],                                     // shared long string
      [1, 3], [4, 5],                             // short strings
      [1, 4], [4, 3], [3, 5], [5, 1],             // waist ring
    ],
    anchors: [],          // free: nothing bolted down, grab it like a real object
    selfStressed: true,
  },
};

export function getStructure(id: string): StructureDef {
  const def = structureCatalogue[id];
  if (!def) {
    throw new Error(
      `Unknown structure: "${id}". Available: ${Object.keys(structureCatalogue).join(", ")}`
    );
  }
  return def;
}

/** Convenience for building a dropdown / selector UI. */
export function listStructures(): { id: string; name: string }[] {
  return Object.values(structureCatalogue).map(({ id, name }) => ({ id, name }));
}