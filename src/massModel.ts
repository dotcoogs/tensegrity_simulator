// ============================================================
// massModel.ts — S3: minimal-mass model (Skelton & de Oliveira, Ch. 3)
// ============================================================
// μn = mass of the structure after n self-similar iterations / mass of the
// single bar it replaces (same length ℓ0, same buckling load f(ℓ0)).
// ε = string-to-bar mass parameter, eq. 3.11 (see materials.ts → epsilon).
// Pure math, no Babylon: runs in tests and in the analysis page.

const SQ = (x: number) => x * x;

// ---------- T-Bar column, constant angle α (§3.2) ----------
/** eq. 3.17: μn = 2^−n + tan^(5/2)α (1 − 2^−n) + n ε (1 + tan²α) */
export function tbarMu(n: number, alpha: number, eps: number): number {
  const t = Math.tan(alpha);
  return 2 ** -n + t ** 2.5 * (1 - 2 ** -n) + n * eps * (1 + t * t);
}

/** eq. 3.20–3.21: 2^n* = ln2 (1 − tan^(5/2)α) / ((1 + tan²α) ε), rounded down */
export function tbarNStar(alpha: number, eps: number): number {
  const t = Math.tan(alpha);
  return Math.floor(Math.log2((Math.LN2 * (1 - t ** 2.5)) / ((1 + t * t) * eps)));
}

/** eq. 3.26: 2^n** = [(ρs/σs) / (ρb/σb)] / ε. Same material for bars and strings → ratio 1 */
export function tbarNYield(eps: number, materialRatio = 1): number {
  return Math.floor(Math.log2(materialRatio / eps));
}

// ---------- D-Bar column (planar), constant angle α (§3.3) ----------
/** eq. 3.41: μn = (2 cos⁵α)^(−n/2) + ε (cos^(−2n)α − 1) / sin²α */
export function dbarMu(n: number, alpha: number, eps: number): number {
  const c = Math.cos(alpha);
  return (2 * c ** 5) ** (-n / 2) + (eps * (c ** (-2 * n) - 1)) / SQ(Math.sin(alpha));
}

/** dμn/dn = 0 → (2 cos α)^(−n* / 2) = −4 ε ln(cos α) / (sin²α · ln(2 cos⁵α)), rounded down */
export function dbarNStar(alpha: number, eps: number): number {
  const c = Math.cos(alpha);
  const rhs = (-4 * eps * Math.log(c)) / (SQ(Math.sin(alpha)) * Math.log(2 * c ** 5));
  return Math.floor(Math.log(rhs) / Math.log((2 * c) ** -0.5));
}

/** eq. 3.44: (2 cos α)^n** = 4 σb² ℓ0² / (π E f(ℓ0)) */
export function dbarNYield(alpha: number, l0: number, f: number, E: number, sigmaB: number): number {
  return Math.floor(Math.log((4 * SQ(sigmaB) * SQ(l0)) / (Math.PI * E * f)) / Math.log(2 * Math.cos(alpha)));
}

// ---------- Stacked p-bar prism column, n units (§3.6–3.7) ----------
// width w = 2r, slenderness ℓ0/w, unit length ℓn = ℓ0/n, s = sin(π/p)
/** eq. 3.52–3.53: bars + strings */
export function columnMu(n: number, p: number, slender: number, eps: number): number {
  const s = Math.sin(Math.PI / p);
  const ln = 1 / n;                       // ℓn / ℓ0
  const w = 1 / slender;                  // w / ℓ0
  const bars = n * Math.sqrt(p / ln) * (SQ(ln) + (SQ(w) / 2) * (1 + s)) ** 1.25;
  const strings = eps * (1 + (SQ(n) * (1 + s)) / (2 * SQ(slender)));
  return bars + strings;
}

/** eq. 3.54: n* = ⌊ 2 (ℓ0/w) / √(3 (1 + sin(π/p))) ⌋, the minimum of the bar mass */
export function columnNStar(p: number, slender: number): number {
  return Math.floor((2 * slender) / Math.sqrt(3 * (1 + Math.sin(Math.PI / p))));
}

// ---------- What the panel recommends ----------
/** Never above the yield ceiling: past n** the buckling model is invalid */
export function recommendedN(nStar: number, nYield: number): number {
  return Math.max(0, Math.min(nStar, nYield));
}