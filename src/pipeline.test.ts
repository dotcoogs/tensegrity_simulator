import { describe, it, expect } from "vitest";
import { designPrestress, type V3 } from "./physics";
import { sizeMember, getMaterialById, epsilon } from "./materials";
import { tbarMu } from "./massModel";

// End-to-end: geometry → equilibrium solver → sizing engine → total mass,
// against the closed-form mass ratio μ1 of eq. 3.17. Two independent routes.
const steel = getMaterialById("steel-textbook")!;

describe("S6: simulator mass = closed-form mass ratio (T-Bar, n = 1)", () => {
  const cases: [number, number, number][] = [   // α (deg), f(ℓ0) (N), ℓ0 (m)
    [14.04, 2.942, 1],
    [20, 1000, 2],
    [30, 50, 0.5],
  ];

  for (const [deg, F, l0] of cases) {
    it(`α = ${deg}°, f = ${F} N, ℓ0 = ${l0} m`, () => {
      const a = (deg * Math.PI) / 180;
      const half = l0 / 2;                       // ℓ1 = ℓ0 / 2
      const lv = half * Math.tan(a);             // ℓv1 = (ℓ0 / 2) tan α
      const nodes: V3[] = [
        { x: 0, y: 0, z: 0 }, { x: 0, y: half, z: 0 }, { x: 0, y: 2 * half, z: 0 },
        { x: lv, y: half, z: 0 }, { x: -lv, y: half, z: 0 },
      ];
      const members = [
        { a: 0, b: 1, rigid: true }, { a: 1, b: 2, rigid: true },     // ℓ1
        { a: 1, b: 3, rigid: true }, { a: 1, b: 4, rigid: true },     // ℓv1
        { a: 0, b: 3, rigid: false }, { a: 3, b: 2, rigid: false },   // s1
        { a: 0, b: 4, rigid: false }, { a: 4, b: 2, rigid: false },
      ];

      // 1. solver: self-stress, scaled so the bars ℓ1 carry f(ℓ0)
      const d = designPrestress(nodes, members, 1);
      const k = F / -d.forces[0];

      // 2. sizing: every member at its own force (bars buckle, strings yield)
      const L = members.map((m) => Math.hypot(nodes[m.b].x - nodes[m.a].x, nodes[m.b].y - nodes[m.a].y));
      const mass = members.reduce((s, m, i) => s + sizeMember(k * d.forces[i], L[i], steel, m.rigid).mass, 0);

      // 3. compare with the closed form
      const m0 = sizeMember(-F, l0, steel, true).mass;   // the single bar it replaces
      const eps = epsilon(F, l0, steel, steel);
      expect(mass / m0).toBeCloseTo(tbarMu(1, a, eps), 6);
    });
  }
});