import { describe, it, expect } from "vitest";
import { tbarMu, tbarNStar, tbarNYield, dbarMu, dbarNStar, dbarNYield,
         columnMu, columnNStar, recommendedN } from "./massModel";
import { epsilon, getMaterialById } from "./materials";

const steel = getMaterialById("steel-textbook")!;
const deg = (d: number) => (d * Math.PI) / 180;
const argmin = (mu: (n: number) => number, max = 200) => {
  let best = 1;
  for (let n = 2; n <= max; n++) if (mu(n) < mu(best)) best = n;
  return best;
};

describe("S3: T-Bar column (§3.2)", () => {
  const alpha = Math.atan(0.25), eps = 0.001;          // Examples 3.16–3.17

  it("Example 3.16: μ6 = 0.0528", () => {
    expect(tbarMu(6, alpha, eps)).toBeCloseTo(0.0528, 4);
  });
  it("Example 3.17: n* = 9 and μ9 = 0.0427", () => {
    expect(tbarNStar(alpha, eps)).toBe(9);
    expect(tbarMu(9, alpha, eps)).toBeCloseTo(0.0427, 4);
  });
  it("n* (rounded down) is within 1 of the best whole n", () => {
    for (const d of [10, 20, 30]) for (const e of [0.001, 0.01, 0.05]) {
      const ns = tbarNStar(deg(d), e);
      expect([ns, ns + 1]).toContain(argmin((n) => tbarMu(n, deg(d), e)));
    }
  });
  it("yield ceiling, eq. 3.26: steel, ℓ0 = 1 m, f = 1 N → n** = 10", () => {
    const eps1 = epsilon(1, 1, steel, steel);
    expect(tbarNYield(eps1)).toBe(10);                  // 2^n** = 1715
  });
});

describe("S3: D-Bar column (§3.3)", () => {
  it("Example 3.25: ε = 0.05, α = 20° → n* = 4", () => {
    expect(dbarNStar(deg(20), 0.05)).toBe(4);
  });
  it("n* (rounded down) is within 1 of the best whole n", () => {
    for (const d of [10, 20, 25]) for (const e of [0.001, 0.01, 0.05]) {
      const ns = dbarNStar(deg(d), e);
      expect([ns, ns + 1]).toContain(argmin((n) => dbarMu(n, deg(d), e)));
    }
  });
  it("Example 3.27: α = π/18, steel, ℓ0²/f = 1 → n** ≈ 22", () => {
    const exact = Math.log((4 * steel.yieldStrength ** 2) / (Math.PI * steel.youngsModulus))
                / Math.log(2 * Math.cos(Math.PI / 18));
    expect(exact).toBeCloseTo(22, 0);
    expect(dbarNYield(Math.PI / 18, 1, 1, steel.youngsModulus, steel.yieldStrength)).toBe(21);
  });
});

describe("S3: stacked prism column (§3.7), p = 3, ε = 0.001", () => {
  it("Example 3.28: n* = {4, 8, 84} for ℓ0/w = {5, 10, 100}", () => {
    expect([5, 10, 100].map((s) => columnNStar(3, s))).toEqual([4, 8, 84]);
  });
  it("Example 3.28: global minimum μ = 0.0405 at n = 82 for ℓ0/w = 100", () => {
    const n = argmin((k) => columnMu(k, 3, 100, 0.001));
    expect(n).toBe(82);
    expect(columnMu(n, 3, 100, 0.001)).toBeCloseTo(0.0405, 4);
  });
});

describe("S3: the panel never recommends past the yield ceiling", () => {
  it("recommendedN = min(n*, n**)", () => {
    expect(recommendedN(9, 10)).toBe(9);
    expect(recommendedN(12, 7)).toBe(7);
  });
});