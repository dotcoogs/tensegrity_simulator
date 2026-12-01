import { describe, it, expect } from "vitest";
import { sizeMember, getMaterialById, epsilon, memberUtilisation } from "./materials";

describe("S1 member sizing", () => {
  it("textbook benchmark: 6 m steel bar carrying 20 kN", () => {
    const steel = getMaterialById("steel-textbook")!;
    const s = sizeMember(-20e3, 6, steel, true);   // −20 kN = compression

    expect(s.radius * 1000).toBeCloseTo(25.9, 1);  // mm
    expect(s.mass).toBeCloseTo(99.5, 1);           // kg
    expect(s.governs).toBe("buckling");
  });
    it("epsilon matches Example 3.14 (ε = 0.001)", () => {
    const steel = getMaterialById("steel-textbook")!;
    const l0 = 1;
    expect(epsilon(2.942 * l0 * l0, l0, steel, steel)).toBeCloseTo(0.001, 5);
  });

  it("a bar sized by sizeMember sits exactly at utilisation 1.0", () => {
    const steel = getMaterialById("steel-textbook")!;
    const s = sizeMember(-20e3, 6, steel, true);
    const u = memberUtilisation(-20e3, 6, steel,
      { kind: "solidCircle", diameter: 2 * s.radius }, true);
    expect(u).toBeCloseTo(1.0, 6);
  });
});