import { describe, it, expect } from "vitest";
import { designPrestress, restLengthFor, memberForce, type PNode, type PMember } from "./physics";
import { structureCatalogue, makePrism } from "./strcture";
import { sizeMember, bucklingForce, getMaterialById } from "./materials";


const PRESTRESS = 50;            // same as PRESTRESS_CABLE in main.ts
const SF = 2;                    // same as STRUT_SAFETY_FACTOR in main.ts
const steel = getMaterialById("steel-textbook")!;
const alu = getMaterialById("al-6061-t6")!;

// Build one structure exactly the way main.ts does
function build(id: string) {
  const def = structureCatalogue[id];
  const nodes = def.generatePoints(def.params);
  const members = [
    ...def.strutIndexPairs.map(([a, b]) => ({ a, b, rigid: true })),
    ...def.cableIndexPairs.map(([a, b]) => ({ a, b, rigid: false })),
  ];
  const design = designPrestress(nodes, members, PRESTRESS);
  const L = members.map((m) => nodes[m.a].subtract(nodes[m.b]).length());
  return { nodes, members, design, L };
}

for (const id of Object.keys(structureCatalogue).filter((id)=> structureCatalogue[id].selfStressed)) {
  describe(`Prestress: ${id}`, () => {
    const { nodes, members, design, L } = build(id);

    it("a valid self-stress state exists", () => {
      expect(design.ok).toBe(true);
    });

    it("bars push (−), strings pull (+)", () => {
      members.forEach((m, k) =>
        m.rigid ? expect(design.forces[k]).toBeLessThan(0)
                : expect(design.forces[k]).toBeGreaterThan(0));
    });

    it("mean string tension = 50 N (the starting point)", () => {
      const t = design.forces.filter((_, k) => !members[k].rigid);
      expect(t.reduce((a, x) => a + x, 0) / t.length).toBeCloseTo(PRESTRESS, 6);
    });

    it("every node is in equilibrium: Σ t·û = 0", () => {
      const net = nodes.map(() => [0, 0, 0]);
      members.forEach((m, k) => {
        const u = nodes[m.b].subtract(nodes[m.a]).scale(1 / L[k]);   // unit vector a → b
        const t = design.forces[k];
        net[m.a][0] += t * u.x; net[m.a][1] += t * u.y; net[m.a][2] += t * u.z;
        net[m.b][0] -= t * u.x; net[m.b][1] -= t * u.y; net[m.b][2] -= t * u.z;
      });
      const worst = Math.max(...net.flat().map(Math.abs));
      expect(worst).toBeLessThan(1e-6 * PRESTRESS);
    });

    it("rest lengths reproduce the design forces at the design shape", () => {
      const pn: PNode[] = nodes.map((p) => ({ position: p, prevPosition: p }));
      const EA = 1e6;
      members.forEach((m, k) => {
        const pm = { ...m, EA, restLength: restLengthFor(L[k], design.forces[k], EA) } as PMember;
        expect(memberForce(pn, pm)).toBeCloseTo(design.forces[k], 6);
      });
    });

    it("auto-sized struts sit at 1/SF = 50 % of buckling", () => {
      members.forEach((m, k) => {
        if (!m.rigid) return;
        const f = design.forces[k];
        const r = sizeMember(SF * f, L[k], alu, true).radius;
        const pcr = bucklingForce(L[k], alu, { kind: "solidCircle", diameter: 2 * r });
        expect(Math.abs(f) / pcr).toBeCloseTo(1 / SF, 6);
      });
    });
  });
}

describe("Material comparison (same force, same length)", () => {
  const al = sizeMember(-100, 0.3, alu, true);
  const st = sizeMember(-100, 0.3, steel, true);

  it("steel strut is thinner: r ∝ E^(−1/4)", () => {
    expect(st.radius / al.radius).toBeCloseTo((alu.youngsModulus / steel.youngsModulus) ** 0.25, 6);
    expect(st.radius).toBeLessThan(al.radius);
  });

  it("…but heavier: m ∝ ρ/√E (book §3.2: bar property ρ²/E)", () => {
    const expected = (steel.density / Math.sqrt(steel.youngsModulus))
                   / (alu.density / Math.sqrt(alu.youngsModulus));
    expect(st.mass / al.mass).toBeCloseTo(expected, 6);
    expect(st.mass).toBeGreaterThan(al.mass);
  });
});

describe("Prism matches the closed form, eq. 3.49 (§3.6.1)", () => {
  for (const p of [3, 4, 5, 6, 8]) {
    it(`p = ${p}: γv = λb and γt = γb = λb / (2 sin(π/p))`, () => {
      const def = makePrism(p);
      const nodes = def.generatePoints(def.params);
      const members = [
        ...def.strutIndexPairs.map(([a, b]) => ({ a, b, rigid: true })),
        ...def.cableIndexPairs.map(([a, b]) => ({ a, b, rigid: false })),
      ];
      const d = designPrestress(nodes, members, PRESTRESS);
      const q = d.forces.map((t, k) =>                       // force density = force / length
        t / nodes[members[k].a].subtract(nodes[members[k].b]).length());

      // makePrism order: p bars, p top strings, p bottom strings, p verticals
      const lambdaB = -q[0];
      const ring = lambdaB / (2 * Math.sin(Math.PI / p));
      for (let i = 0; i < p; i++) {
        expect(-q[i]).toBeCloseTo(lambdaB, 6);              // all bars equal
        expect(q[p + i]).toBeCloseTo(ring, 6);              // γt
        expect(q[2 * p + i]).toBeCloseTo(ring, 6);          // γb
        expect(q[3 * p + i]).toBeCloseTo(lambdaB, 6);       // γv = λb
      }
    });
  }
});