import { describe, it, expect } from "vitest";
import { designPrestress, solveLoaded, type V3 } from "./physics";

// Book's planar T-Bar (§3.2.1, Fig. 3.5): ℓ0 split at the kink, cross arms ℓv1, 4 strings s1
const half = 0.15;                       // ℓ0 / 2
const lv = 0.10;                         // ℓv1
const tanA = lv / half;                  // tan α1
const cosA = Math.cos(Math.atan(tanA));

const nodes: V3[] = [
  { x: 0, y: 0, z: 0 },                  // 0  bottom end
  { x: 0, y: half, z: 0 },               // 1  kink
  { x: 0, y: 2 * half, z: 0 },           // 2  top end
  { x: lv, y: half, z: 0 },              // 3  cross +X
  { x: -lv, y: half, z: 0 },             // 4  cross −X
];
const members = [
  { a: 0, b: 1, rigid: true }, { a: 1, b: 2, rigid: true },     // ℓ1 (×2)
  { a: 1, b: 3, rigid: true }, { a: 1, b: 4, rigid: true },     // ℓv1 (×2)
  { a: 0, b: 3, rigid: false }, { a: 3, b: 2, rigid: false },   // s1 (×4)
  { a: 0, b: 4, rigid: false }, { a: 4, b: 2, rigid: false },
];

describe("S2: T-Bar matches the closed form (§3.2.1)", () => {
  const pre = designPrestress(nodes, members, 50);
  const f0 = -pre.forces[0];             // f̄(ℓ1) = f(ℓ0)

  it("unloaded: f̄(ℓv1) = f(ℓ0) tan α1", () => {
    expect(-pre.forces[2] / f0).toBeCloseTo(tanA, 6);
  });

  it("unloaded: t̄(s1) = f(ℓ0) / (2 cos α1)", () => {
    expect(pre.forces[4] / f0).toBeCloseTo(1 / (2 * cosA), 6);
  });

  it("loaded: f(ℓ1) = f(ℓ0), f(ℓv1) = 0, t(s1) = 0", () => {
    const F = 100;                                         // f(ℓ0), N
    const loads: V3[] = nodes.map(() => ({ x: 0, y: 0, z: 0 }));
    loads[0].y = F;                                        // push the ends together
    loads[2].y = -F;
    const ln = solveLoaded(nodes, members, loads);
    expect(ln.residual).toBeLessThan(1e-9);

    // least-norm + the self-stress multiple that leaves the strings slack
    const c = -ln.forces[4] / pre.forces[4];
    const t = ln.forces.map((x, k) => x + c * pre.forces[k]);

    expect(t[0]).toBeCloseTo(-F, 6);                      // f(ℓ1) = f(ℓ0)
    expect(t[1]).toBeCloseTo(-F, 6);
    expect(t[2]).toBeCloseTo(0, 6);                       // f(ℓv1) = 0
    expect(t[3]).toBeCloseTo(0, 6);
    [4, 5, 6, 7].forEach((k) => expect(t[k]).toBeCloseTo(0, 6));   // t(s1) = 0
  });
});