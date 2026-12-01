// ============================================================
// analysis.ts — S3: minimal-mass analysis page (Ch. 3)
// Plots μn (mass / mass of the single bar) against complexity n,
// marks the current design, the optimum n*, and the yield region n > n**.
// ============================================================
import "./analysis.css";
import { MATERIALS, getMaterialById, epsilon, sizeMember } from "./materials";
import { tbarMu, tbarNStar, tbarNYield, dbarMu, dbarNStar, dbarNYield,
         columnMu, columnNStar, recommendedN } from "./massModel";

type Kind = "tbar" | "dbar" | "column";

// Defaults reproduce Example 3.17: steel, f(ℓ0) = 2.942 ℓ0² → ε = 0.001, tan α = 0.25 → n* = 9
const state = {
  kind: "tbar" as Kind,
  alphaDeg: 14.04,      // α, degrees (T-Bar, D-Bar)
  n: 6,                 // current design complexity
  f: 2.942,             // f(ℓ0), N
  l0: 1,                // ℓ0, m
  p: 3,                 // bars per prism (column)
  slender: 10,          // ℓ0 / w (column)
  barId: "steel-textbook",
  stringId: "steel-textbook",
};

// ---------- the model for the current inputs ----------
function model() {
  const bar = getMaterialById(state.barId)!;
  const str = getMaterialById(state.stringId)!;
  const alpha = (state.alphaDeg * Math.PI) / 180;
  const eps = epsilon(state.f, state.l0, bar, str);

  let mu: (n: number) => number;
  let nStar: number;
  let nYield: number;           // Infinity = no yield ceiling modelled
  if (state.kind === "tbar") {
    mu = (n) => tbarMu(n, alpha, eps);
    nStar = tbarNStar(alpha, eps);
    nYield = tbarNYield(eps, (str.density / str.yieldStrength) / (bar.density / bar.yieldStrength));
  } else if (state.kind === "dbar") {
    mu = (n) => dbarMu(n, alpha, eps);
    nStar = dbarNStar(alpha, eps);
    nYield = dbarNYield(alpha, state.l0, state.f, bar.youngsModulus, bar.yieldStrength);
  } else {
    mu = (n) => columnMu(n, state.p, state.slender, eps);
    nStar = columnNStar(state.p, state.slender);
    nYield = Infinity;
  }
  const m0 = sizeMember(-state.f, state.l0, bar, true).mass;   // the single bar, kg
  return { eps, mu, nStar, nYield, rec: recommendedN(nStar, nYield), m0 };
}

// ---------- the plot (hand-drawn SVG, MATLAB style) ----------
const W = 680, H = 420, ML = 64, MR = 20, MT = 36, MB = 52;

function niceStep(range: number, ticks: number): number {
  const raw = range / ticks, mag = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map((k) => k * mag).find((s) => s >= raw)!;
}

function plot(m: ReturnType<typeof model>): string {
  const focus = Math.max(state.n, m.rec, m.nStar);          // always show the optimum
  const nMax = Math.min(150, Math.max(15, Math.ceil(1.4 * focus)));
  const ns = Array.from({ length: nMax }, (_, i) => i + 1);
  const mus = ns.map(m.mu);
  const yMax = Math.min(2, Math.max(1.05, ...mus.filter((v) => v <= 2)));
  const x = (n: number) => ML + ((n - 1) / (nMax - 1)) * (W - ML - MR);
  const y = (v: number) => MT + (1 - Math.min(v, yMax) / yMax) * (H - MT - MB);

  let s = `<svg width="${W}" height="${H}" font-family="Helvetica, Arial" font-size="12">`;
  // yield region n > n**
  if (Number.isFinite(m.nYield) && m.nYield < nMax) {
    const x0 = x(Math.max(1, m.nYield + 0.5));          // n** itself is still valid
    s += `<rect x="${x0}" y="${MT}" width="${W - MR - x0}" height="${H - MT - MB}" fill="#f6d5d2"/>`;
    s += `<text x="${W - MR - 6}" y="${(MT + H - MB) / 2}" text-anchor="end" fill="#b3261e">n > n** = ${m.nYield}: bars yield</text>`;
  }
  // grid + ticks
  const yStep = niceStep(yMax, 6);
  for (let v = 0; v <= yMax + 1e-9; v += yStep)
    s += `<line x1="${ML}" x2="${W - MR}" y1="${y(v)}" y2="${y(v)}" stroke="#e3e5e8"/>` +
         `<text x="${ML - 8}" y="${y(v) + 4}" text-anchor="end">${v.toFixed(yStep < 0.1 ? 2 : 1)}</text>`;
  const xStep = niceStep(nMax, 10);
  for (let n = xStep; n <= nMax; n += xStep)
    s += `<line x1="${x(n)}" x2="${x(n)}" y1="${MT}" y2="${H - MB}" stroke="#e3e5e8"/>` +
         `<text x="${x(n)}" y="${H - MB + 18}" text-anchor="middle">${n}</text>`;
  // μ = 1: the single bar
  s += `<line x1="${ML}" x2="${W - MR}" y1="${y(1)}" y2="${y(1)}" stroke="#7a7f87" stroke-dasharray="5 4"/>`;
  s += `<text x="${W - MR - 4}" y="${y(1) - 6}" text-anchor="end" fill="#5b616b">single bar (μ = 1)</text>`;
  // μn curve
  s += `<polyline fill="none" stroke="#0072bd" stroke-width="2" points="${ns.map((n, i) => `${x(n)},${y(mus[i])}`).join(" ")}"/>`;
  if (nMax <= 40) ns.forEach((n, i) => (s += `<circle cx="${x(n)}" cy="${y(mus[i])}" r="3" fill="#0072bd"/>`));
  // recommended n (orange square) and current design (green dot)
  if (m.rec >= 1 && m.rec <= nMax)
    s += `<rect x="${x(m.rec) - 6}" y="${y(m.mu(m.rec)) - 6}" width="12" height="12" fill="none" stroke="#d95319" stroke-width="2.5"/>`;
  if (state.n <= nMax)
    s += `<circle cx="${x(state.n)}" cy="${y(m.mu(state.n))}" r="7" fill="#77ac30" stroke="#fff" stroke-width="2"/>`;
  // axes box + labels
  s += `<rect x="${ML}" y="${MT}" width="${W - ML - MR}" height="${H - MT - MB}" fill="none" stroke="#1d1f23"/>`;
  s += `<text x="${(ML + W - MR) / 2}" y="${H - 12}" text-anchor="middle" font-size="13">complexity n</text>`;
  s += `<text transform="translate(16 ${(MT + H - MB) / 2}) rotate(-90)" text-anchor="middle" font-size="13">mass ratio μn</text>`;
  const title = { tbar: "T-Bar column, eq. 3.17", dbar: "D-Bar column, eq. 3.41", column: `${state.p}-bar prism column, eq. 3.52–3.53` }[state.kind];
  s += `<text x="${(ML + W - MR) / 2}" y="22" text-anchor="middle" font-size="14" font-weight="600">${title}</text>`;
  s += `<g font-size="12"><circle cx="${ML + 14}" cy="${MT + 16}" r="6" fill="#77ac30"/><text x="${ML + 26}" y="${MT + 20}">current design</text>` +
       `<rect x="${ML + 8}" y="${MT + 30}" width="12" height="12" fill="none" stroke="#d95319" stroke-width="2.5"/><text x="${ML + 26}" y="${MT + 40}">recommended n</text></g>`;
  return s + "</svg>";
}

// ---------- readouts ----------
function readout(m: ReturnType<typeof model>): string {
  const muN = m.mu(state.n);
  const yieldText = Number.isFinite(m.nYield) ? String(m.nYield) : "not modelled";
  return [
    `ε               = ${m.eps.toPrecision(4)}`,
    `n*  (optimum)   = ${m.nStar}`,
    `n** (yield)     = ${yieldText}`,
    `recommended n   = ${m.rec}`,
    ``,
    `μ(n = ${state.n})${" ".repeat(Math.max(0, 9 - String(state.n).length))}= ${muN.toFixed(4)}`,
    `single bar      = ${(m.m0 * 1000).toFixed(2)} g`,
    `this design     = ${(muN * m.m0 * 1000).toFixed(2)} g`,
    `saving          = ${((1 - muN) * 100).toFixed(1)} %`,
  ].join("\n");
}

// ---------- page ----------
const app = document.getElementById("app")!;
const panel = document.createElement("div");
panel.className = "panel";
const figure = document.createElement("div");
figure.className = "figure";
app.append(panel, figure);

function control(label: string, input: HTMLElement): void {
  const l = document.createElement("label");
  l.textContent = label;
  panel.append(l, input);
}

function slider(key: "alphaDeg" | "n" | "p" | "slender", min: number, max: number, step: number, label: () => string) {
  const input = document.createElement("input");
  input.type = "range";
  input.min = String(min); input.max = String(max); input.step = String(step);
  input.value = String(state[key]);
  const l = document.createElement("label");
  const refresh = () => (l.textContent = label());
  input.addEventListener("input", () => { state[key] = Number(input.value); refresh(); render(); });
  refresh();
  panel.append(l, input);
  return { l, input };
}

function select<K extends "kind" | "barId" | "stringId">(key: K, options: [string, string][], label: string) {
  const sel = document.createElement("select");
  options.forEach(([v, t]) => sel.add(new Option(t, v, false, v === state[key])));
  sel.addEventListener("change", () => { (state[key] as string) = sel.value; build(); });
  control(label, sel);
}

function numberBox(key: "f" | "l0", label: string) {
  const input = document.createElement("input");
  input.type = "number"; input.step = "any"; input.value = String(state[key]);
  input.addEventListener("input", () => {
    const v = Number(input.value);
    if (v > 0) { state[key] = v; render(); }           // ignore empty / zero while typing
  });
  control(label, input);
}

const out = document.createElement("pre");
out.className = "readout";
const status = document.createElement("div");

function build() {
  panel.innerHTML = "<h1>Minimal-mass analysis</h1><div>Skelton &amp; de Oliveira, Ch. 3</div>";
  panel.insertAdjacentHTML("beforeend", "<h2>Structure</h2>");
  select("kind", [["tbar", "T-Bar column"], ["dbar", "D-Bar column"], ["column", "Prism column"]], "Self-similar rule");
  if (state.kind === "column") {
    slider("p", 3, 8, 1, () => `bars per prism p = ${state.p}`);
    slider("slender", 2, 100, 1, () => `slenderness ℓ0/w = ${state.slender}`);
  } else {
    slider("alphaDeg", 1, 44, 0.01, () => `angle α = ${state.alphaDeg.toFixed(2)}°`);
  }
  slider("n", 1, state.kind === "column" ? 150 : 40, 1, () => `current design n = ${state.n}`);
  panel.insertAdjacentHTML("beforeend", "<h2>Load and materials</h2>");
  numberBox("f", "load f(ℓ0), N");
  numberBox("l0", "length ℓ0, m");
  const mats = MATERIALS.map((m) => [m.id, m.name] as [string, string]);
  select("barId", mats, "bar material");
  select("stringId", mats, "string material");
  panel.insertAdjacentHTML("beforeend", "<h2>Results</h2>");
  panel.append(out, status);
  render();
}

function render() {
  const m = model();
  figure.innerHTML = plot(m);
  out.textContent = readout(m);
  const tooFar = Number.isFinite(m.nYield) && state.n > m.nYield;
  status.className = tooFar ? "warn" : "ok";
  status.textContent = tooFar
    ? `n = ${state.n} is past n** = ${m.nYield}: bars yield before they buckle. Not recommended.`
    : state.n === m.rec ? "Current design is the recommended complexity." : `Recommended complexity: n = ${m.rec}.`;
}

build();