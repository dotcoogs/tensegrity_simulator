import { describe, it, expect } from "vitest";
import { solveLoaded, type V3 } from "./physics";
import { makeMichell, michellGH } from "./strcture";

const phi = Math.PI / 16, beta = Math.PI / 6, W = 100;   // Fig. 4.3 parameters, load 100 N

function loaded(q: number, theta: number) {
  const d = makeMichell(q, phi, beta);
  const nodes = d.generatePoints(d.params);
  const members = [
    ...d.strutIndexPairs.map(([a, b]) => ({ a, b })),
    ...d.cableIndexPairs.map(([a, b]) => ({ a, b })),
  ];
  const loads: V3[] = nodes.map(() => ({ x: 0, y: 0, z: 0 }));
  loads[0] = { x: W * Math.cos(theta), y: W * Math.sin(theta), z: 0 };   // w at n00
  const r = solveLoaded(nodes, members, loads, new Set(d.anchors));
  const nb = d.strutIndexPairs.length;
  return { d, nodes, members, r, bars: r.forces.slice(0, nb), strings: r.forces.slice(nb) };
}

describe("S4/S6: Michell topology (Ch. 4)", () => {
  it("g + h = 2 (eq. 4.17)", () => {
    const { g, h } = michellGH(phi, beta);
    expect(g + h).toBeCloseTo(2, 12);
  });

  it("q = 1 matches Example 4.32 at θ = 60°", () => {
    const th = Math.PI / 3;
    const { bars, strings } = loaded(1, th);
    // book: + = compression; code: − = compression
    expect(-bars[0]).toBeCloseTo(W * Math.sin(th - beta) / Math.sin(2 * beta), 6);
    expect(-strings[0]).toBeCloseTo(-W * Math.sin(th + beta) / Math.sin(2 * beta), 6);
  });

  for (const q of [1, 2, 4]) {
    it(`q = ${q}: ${(q + 1) * (q + 2) / 2} nodes, ${q * (q + 1)} members, equilibrium`, () => {
      const { nodes, members, r } = loaded(q, Math.PI / 2);
      expect(nodes.length).toBe((q + 1) * (q + 2) / 2);
      expect(members.length).toBe(q * (q + 1));
      expect(r.residual).toBeLessThan(1e-9);
    });

    it(`q = ${q}: Theorem 4.2, bending load → all bars push, all strings pull`, () => {
      const { bars, strings } = loaded(q, Math.PI / 2);       // β < θ < π − β
      bars.forEach((f) => expect(f).toBeLessThan(0));
      strings.forEach((t) => expect(t).toBeGreaterThan(0));
    });
  }
});

import { makeTBarColumn } from "./strcture";

describe("S6: T-Bar column member count (§3.2.2, p. 110)", () => {
  for (const n of [1, 2, 3, 4, 5, 6]) {
    it(`n = ${n}: 3·2ⁿ − 2 = ${3 * 2 ** n - 2} bars, 4(2ⁿ − 1) = ${4 * (2 ** n - 1)} strings`, () => {
      const d = makeTBarColumn(n);
      expect(d.strutIndexPairs.length).toBe(3 * 2 ** n - 2);
      expect(d.cableIndexPairs.length).toBe(4 * (2 ** n - 1));
    });
  }
});