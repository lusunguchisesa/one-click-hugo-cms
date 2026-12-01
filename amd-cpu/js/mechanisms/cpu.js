/* =========================================================================
   AMD CPU CORE (Zen-style, simplified): four instructions flow through the
   pipeline, each one step behind the last. One driver angle = progress of an
   instruction through Fetch, Decode, Execute and Retire.
   Block sizes and counts are illustrative, not a die photo.
   ========================================================================= */
import { HUES, mod, clamp01, smooth } from '../kit.js';

const INSTR = [
  { asm: 'ADD rax, rbx',      kind: 'whole-number maths',    unit: 'Integer ALU',        uz: -1.65 },
  { asm: 'MOV rcx, [rsi]',    kind: 'load from memory',      unit: 'Load/store unit',    uz: 2.3 },
  { asm: 'MULPD xmm0, xmm1',  kind: 'decimal (vector) maths', unit: 'Floating-point unit', uz: 0.85 },
  { asm: 'SUB rdx, 1',        kind: 'whole-number maths',    unit: 'Integer ALU',        uz: -0.35 },
];
const LANES = [-1.2, -0.4, 0.4, 1.2];       // decoder lane used by each instruction
const TOK_Y = 0.95;
const UX = 2.0;                              // execution column

// where instruction i is at pipeline angle phi: waypoints with dwell time at each block
function waypoints(i) {
  const lane = LANES[i], uz = INSTR[i].uz;
  return [
    [0, -6.3, 0.1], [45, -5.0, 0.1], [90, -3.9, 0.1], [135, -2.8, lane], [172, -1.6, lane * 0.5],
    [200, -0.6, uz * 0.4], [225, UX, uz], [268, UX, uz], [300, 4.9, 0.3], [330, 4.9, 0], [360, 6.4, 0],
  ];
}
const mix = (t) => 0.4 * t + 0.6 * t * t * (3 - 2 * t);
function posAt(wp, phi, out) {
  phi = mod(phi, 360);
  for (let k = 1; k < wp.length; k++) {
    if (phi <= wp[k][0]) {
      const a = wp[k - 1], b = wp[k], t = mix((phi - a[0]) / (b[0] - a[0]));
      return out.set(a[1] + (b[1] - a[1]) * t, TOK_Y, a[2] + (b[2] - a[2]) * t);
    }
  }
  return out.set(wp[wp.length - 1][1], TOK_Y, wp[wp.length - 1][2]);
}
const bump = (phi, a, b) => Math.sin(Math.PI * clamp01((mod(phi, 360) - a) / (b - a)));

export default {
  id: 'cpu',
  meta: {
    pageTitle: 'How an AMD CPU Thinks',
    fig: 'Fig. 04',
    caption: 'Zen-style CPU core · four instructions in flight · simplified',
    title: 'How an AMD CPU <em>thinks</em>',
    lede: 'A program is a list of instructions, and a Ryzen core works on several at once. Follow four of them through the core, each one a step behind the last.',
    titleBlock: { title: 'Zen-style CPU core', dwg: 'CPU-04-001' },
    alt: 'Interactive 3D diagram of four instructions moving through an AMD Zen-style CPU core',
    layout: 'sheet',
  },
  cycle: 360,
  start: 30,
  phases: [
    { name: 'Fetch', nick: 'grab', list: 'Fetch', short: 'FETCH', key: 'Fetch', color: HUES.blue,
      text: 'The core has to know what to run next before the last instruction has even finished. The branch predictor makes that guess, and the instruction cache hands over a chunk of machine code from memory that is already close by. Modern predictors are right nearly all the time.' },
    { name: 'Decode', nick: 'split', list: 'Decode', short: 'DECODE', key: 'Decode', color: HUES.ochre,
      text: 'x86 instructions come in all shapes and lengths, which makes them awkward to run. The decoders chop them into small, uniform pieces called micro-ops. Busy loops are kept in the op cache already chopped up, so they can skip this step next time.' },
    { name: 'Execute', nick: 'crunch', list: 'Execute', short: 'EXECUTE', key: 'Execute', color: HUES.red,
      text: 'Micro-ops get fresh register names so they do not trip over each other, then wait in the scheduler until their inputs are ready. Each one goes to a free unit: integer ALUs for whole numbers, the floating-point unit for decimals, the load and store unit for memory. Ready work can jump the queue.' },
    { name: 'Retire', nick: 'commit', list: 'Retire', short: 'RETIRE', key: 'Retire', color: HUES.grey,
      text: 'Finished results wait in the reorder buffer until every older instruction is done, then they are committed in the original program order. The program never notices the shuffling. If a guess turned out wrong, the unfinished work after it is simply thrown away.' },
  ],
  // instruction n is 90 degrees behind instruction n-1, so all four phases are busy at once
  instances: { count: 4, label: 'Instruction', short: 'Instr', offset: [0, 270, 180, 90] },
  driver: {
    inputLabel: 'Clock speed',
    inputHint: 'More gigahertz means more pipeline steps every second.',
    input: 0.5,
    start: 4.3,
    target: (x) => 3 + 2.7 * x,
    inputFormat: (x) => `${(3 + 2.7 * x).toFixed(1)} GHz`,
    inertia: 2,
    degPerSec: (ghz) => ghz * 60,
  },
  speeds: [60, 12, 4],
  speed: 12,
  gauge: { max: 60, red: 55, minor: 2, major: 10, tick: (v) => v / 10, label: 'CLOCK', unit: 'GHz', value: (s) => s.rate * 10, readout: (v) => (v / 10).toFixed(1) },
  chart: { label: 'Pipeline chart', note: 'Drag to scrub. Four instructions are in the pipeline at once.', markers: [] },
  layers: [
    { key: 'caches', label: 'Caches', on: true },
    { key: 'paths', label: 'Paths', on: true },
  ],
  view: { target: [0, 0.3, 0], dir: [-0.5, 7, 6.4], radius: 7.2, radiusFigure: 7.6, radiusCompact: 10, minDist: 8, maxDist: 40,
    box: [[-6.8, -0.4, -3.9], [6.8, 1.3, 3.9]] },
  compactCallouts: [1, 3, 5, 6, 9],

  build(kit, api) {
    const { state } = api;
    const { THREE, part, M, lineMat, scene, HUES: H } = kit;
    const root = new THREE.Group();
    scene.add(root);

    // ---------- package and die ----------
    const sub = part(new THREE.BoxGeometry(14.4, 0.16, 8.4).translate(0, -0.3, 0), M.dark);
    root.add(sub);
    const die = part(new THREE.BoxGeometry(13.2, 0.2, 7.6).translate(0, -0.1, 0), M.alloy);
    root.add(die);
    for (let k = 0; k < 14; k++) {           // gold-ish pads along the package edge
      for (const z of [-4.0, 4.0]) {
        const pad = part(new THREE.BoxGeometry(0.34, 0.04, 0.12).translate(-6.4 + k * 0.99, -0.2, z), M.copper, { edges: false, outline: false });
        root.add(pad);
      }
    }

    // ---------- blocks (each gets its own material so it can heat up) ----------
    const RED = new THREE.Color(H.red);
    const blocks = {};
    const heatable = [];
    function block(id, cx, cz, w, h, d, base = M.steel, group = root) {
      const mat = base.clone();
      const obj = part(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), mat);
      obj.position.set(cx, 0, cz);
      group.add(obj);
      const rec = { id, obj, mat, base: mat.color.clone(), h, cx, cz, w, d, heat: 0 };
      blocks[id] = rec; heatable.push(rec);
      return rec;
    }
    const cacheGroup = new THREE.Group(); root.add(cacheGroup);

    block('bp', -5.0, -1.7, 1.6, 0.45, 1.1);
    block('l1i', -5.0, 0.1, 1.6, 0.5, 1.5);
    block('opc', -2.8, 2.5, 1.7, 0.4, 0.8, M.alloy);
    LANES.forEach((z, j) => block(`dec${j}`, -2.8, z, 1.1, 0.4, 0.62));
    block('disp', -0.6, 0, 1.4, 0.7, 3.4, M.valve);
    [-2.3, -1.65, -1.0, -0.35].forEach((z, j) => block(`alu${j}`, UX, z, 1.0, 0.35, 0.5));
    block('fpu', UX, 0.85, 1.5, 0.45, 1.1);
    block('lsu', UX, 2.3, 1.5, 0.4, 0.8);
    block('l1d', 3.8, 2.3, 1.1, 0.4, 0.9, M.alloy);
    block('rob', 4.9, 0, 1.3, 0.55, 2.8, M.valve);
    block('l2', -0.6, -2.35, 2.4, 0.35, 1.0, M.alloy, cacheGroup);
    block('l3', 0.5, -3.3, 9.4, 0.3, 0.5, M.alloy, cacheGroup);

    // ink cell grids on the caches, so they read as memory
    const cells = (rec, nx, nz) => {
      const pts = [];
      const x0 = rec.cx - rec.w / 2, z0 = rec.cz - rec.d / 2, y = rec.h + 0.004;
      for (let a = 1; a < nx; a++) pts.push(x0 + (rec.w * a) / nx, y, z0, x0 + (rec.w * a) / nx, y, z0 + rec.d);
      for (let b = 1; b < nz; b++) pts.push(x0, y, z0 + (rec.d * b) / nz, x0 + rec.w, y, z0 + (rec.d * b) / nz);
      const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x161b26, transparent: true, opacity: 0.35 }));
      (cacheGroup.children.includes(rec.obj) ? cacheGroup : root).add(l);
    };
    cells(blocks.l1i, 8, 5); cells(blocks.l1d, 6, 4); cells(blocks.opc, 8, 3); cells(blocks.l2, 12, 4); cells(blocks.l3, 40, 2);

    // ---------- faint paths along the main route ----------
    const pathGroup = new THREE.Group(); root.add(pathGroup);
    const pathMat = lineMat.clone(); pathMat.opacity = 0.28;
    INSTR.forEach((_, i) => {
      const wp = waypoints(i), v = new THREE.Vector3(), pts = [];
      for (let p = 0; p <= 360; p += 6) { posAt(wp, p, v); pts.push(v.clone().setY(0.62)); }
      pathGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), pathMat));
    });

    // ---------- instruction tokens ----------
    const tokens = INSTR.map((_, i) => {
      const mat = M.steel.clone();
      const t = part(new THREE.BoxGeometry(0.4, 0.2, 0.4), mat);
      root.add(t);
      return { obj: t, mat };
    });
    const wps = INSTR.map((_, i) => waypoints(i));
    const tmp = new THREE.Vector3();

    function pose(theta) {
      for (const b of heatable) b.heat = 0;
      const set = (id, v) => { if (blocks[id]) blocks[id].heat = Math.max(blocks[id].heat, v); };
      for (let i = 0; i < 4; i++) {
        const phi = mod(state.phi[i], 360);
        posAt(wps[i], phi, tmp);
        const tk = tokens[i];
        tk.obj.position.copy(tmp);
        tk.obj.position.y += 0.05 * Math.sin(phi * 0.12);
        const s = Math.min(smooth(0, 10, phi), smooth(360, 348, phi));
        tk.obj.scale.setScalar(Math.max(s, 0.001));
        tk.mat.color.set(H[['blue', 'ochre', 'red', 'grey'][api.phaseOf(phi)]]);
        // block activity as this instruction passes
        set('bp', bump(phi, 20, 70));
        set('l1i', bump(phi, 30, 90));
        set(`dec${i}`, bump(phi, 110, 160));
        set('opc', 0.35 * bump(phi, 100, 140));
        set('disp', bump(phi, 180, 220));
        const u = i === 0 ? 'alu1' : i === 1 ? 'lsu' : i === 2 ? 'fpu' : 'alu3';
        set(u, bump(phi, 215, 272));
        if (i === 1) set('l1d', bump(phi, 225, 272));
        set('rob', bump(phi, 295, 345));
      }
      for (const b of heatable) b.mat.color.copy(b.base).lerp(RED, 0.8 * b.heat);
    }

    return {
      root,
      pose,
      setLayer(key, on) {
        if (key === 'caches') cacheGroup.visible = on;
        if (key === 'paths') pathGroup.visible = on;
      },
      tagAnchor(i, v, where) {
        posAt(wps[i], state.phi[i], v);
        if (where === 'below') return v.set(v.x, 0.2, v.z + 0.95);
        if (where === 'above') return v.set(v.x, 1.7, v.z);
        return v.set(v.x, TOK_Y + 0.1, v.z);
      },
      callouts: [
        { n: 1, name: 'Branch predictor', at: (v) => v.set(-5.0, 0.45, -1.7) },
        { n: 2, name: 'Instruction cache', at: (v) => v.set(-5.4, 0.5, 0.7) },
        { n: 3, name: 'Decoders', at: (v) => v.set(-2.8, 0.4, -1.5) },
        { n: 4, name: 'Op cache', at: (v) => v.set(-2.8, 0.4, 2.5) },
        { n: 5, name: 'Scheduler', at: (v) => v.set(-0.6, 0.7, 1.3) },
        { n: 6, name: 'Integer ALUs', at: (v) => v.set(UX, 0.35, -2.1) },
        { n: 7, name: 'Floating-point unit', at: (v) => v.set(UX + 0.4, 0.45, 0.85) },
        { n: 8, name: 'Load/store unit', at: (v) => v.set(UX, 0.4, 2.6) },
        { n: 9, name: 'Reorder buffer', at: (v) => v.set(4.9, 0.55, -0.9) },
        { n: 10, name: 'L1 data cache', at: (v) => v.set(3.8, 0.4, 2.75) },
        { n: 11, name: 'L2 cache', at: (v) => v.set(-0.6, 0.35, -2.4) },
        { n: 12, name: 'L3 cache', at: (v) => v.set(3.2, 0.3, -3.3) },
      ],
      readouts: [
        { label: 'Instruction', value: ({ i }) => INSTR[i].asm },
        { label: 'Kind', value: ({ i }) => INSTR[i].kind },
        { label: 'Stage', value: ({ phase, phi }) => ({ text: ['Fetch', 'Decode', 'Execute', 'Retire'][phase], cls: phi >= 180 && phi < 270 ? 'hot' : 'on' }) },
        { label: 'Unit', value: ({ i, phi }) => (phi >= 180 && phi < 270 ? { text: INSTR[i].unit, cls: 'hot' } : 'waiting') },
        { label: 'In flight', value: () => '4 instructions' },
      ],
    };
  },
};
