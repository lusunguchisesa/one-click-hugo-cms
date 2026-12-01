/* =========================================================================
   AIRPLANE: one whole flight, takeoff to landing, driven by a single
   "flight progress" angle (0..360). Everything (speed, height, pitch, flaps,
   gear, thrust) is a closed-form function of that angle.
   ========================================================================= */
import { HUES, D2R, mod, clamp01 } from '../kit.js';

// ---------- keyframed curves: smooth ease between [theta, value] pairs ----------
const ease = (k) => k * k * (3 - 2 * k);
function curve(keys) {
  return (t) => {
    t = mod(t, 360);
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      if (t <= keys[i][0]) {
        const [t0, v0] = keys[i - 1], [t1, v1] = keys[i];
        return v0 + (v1 - v0) * ease((t - t0) / (t1 - t0));
      }
    }
    return keys[keys.length - 1][1];
  };
}
const speed = curve([[0, 0], [85, 150], [180, 450], [270, 450], [330, 140], [360, 0]]);                      // knots
const alt = curve([[0, 0], [82, 0], [180, 35000], [270, 35000], [330, 0], [360, 0]]);                         // feet
const pitch = curve([[0, 0], [70, 0], [88, 12], [130, 9], [180, 2], [270, 2], [310, -3], [324, 5], [334, 0], [360, 0]]);   // degrees
const elevator = curve([[0, 0], [68, 0], [80, -18], [96, -5], [130, -2], [180, 0], [270, 0], [308, -2], [322, -14], [334, 0], [360, 0]]);
const flaps = curve([[0, 0.5], [85, 0.5], [110, 0], [260, 0], [285, 0.4], [310, 1], [345, 1], [360, 0.5]]);   // 0 up .. 1 full
const gearDown = curve([[0, 1], [92, 1], [104, 0], [262, 0], [274, 1], [360, 1]]);                            // 1 down, 0 tucked in
const throttle = curve([[0, 0.15], [12, 1], [100, 0.95], [180, 0.65], [270, 0.5], [300, 0.15], [332, 0.15], [342, 0.6], [360, 0.15]]);

const V_LIFTOFF = 150;
const onGround = (t) => alt(t) <= 0.5;
const sinkRate = (t) => (alt(t + 0.5) - alt(t - 0.5));            // feet per degree-ish, for lift above/below weight
const dragOf = (t) => 0.07 + 0.42 * (speed(t) / 450) ** 2 + 0.1 * gearDown(t) + 0.11 * flaps(t) + (onGround(t) && t > 300 ? 0.28 * clamp01(speed(t) / 60) : 0);
const liftOf = (t) => (onGround(t) ? Math.min(1, (speed(t) / V_LIFTOFF) ** 2) : 1 + 0.25 * sinkRate(t) / 600);
const thrustOf = (t) => Math.min(1.1, Math.max(0.05, dragOf(t) + 0.45 * (speed(t + 0.5) - speed(t - 0.5)) / 1.8 + (alt(t + 1) > alt(t - 1) ? 0.12 : 0)));

const GROUND_Y = -0.97;                       // wheel bottom when the plane is parked
const heightVis = (t) => (alt(t) / 35000) * 2.6;

export default {
  id: 'airplane',
  meta: {
    pageTitle: 'How an Airplane Flies',
    fig: 'Fig. 03',
    caption: 'Twin-jet airliner · one whole flight · cutaway',
    title: 'How an airplane <em>flies</em>',
    lede: 'Wings turn moving air downwards, and the air pushes the wing up in return. Watch lift, weight, thrust and drag trade places through one flight.',
    titleBlock: { title: 'Twin-jet airliner', dwg: 'AIR-03-001' },
    alt: 'Interactive 3D airplane flying through takeoff, climb, cruise and landing',
    layout: 'sheet',
  },
  cycle: 360,
  start: 20,
  phases: [
    { name: 'Takeoff', nick: 'run', list: 'Takeoff', short: 'TAKEOFF', key: 'Takeoff roll', color: HUES.blue,
      text: 'The engines shove the plane forward and the wings start slicing through the air. Lift grows with the square of the speed, so twice as fast means four times the lift. At about 150 knots the lift beats the weight, the pilot raises the nose with the elevator, and the wheels leave the ground.' },
    { name: 'Climb', nick: 'rise', list: 'Climb', short: 'CLIMB', key: 'Climb', color: HUES.ochre,
      text: 'With the nose up the wings meet the air at a steeper angle, which makes extra lift, so the plane gains height. The wheels fold away and the flaps tuck in to cut drag. Higher up the air is thinner, so there is less drag but also less for the engines to bite on.' },
    { name: 'Cruise', nick: 'glide', list: 'Cruise', short: 'CRUISE', key: 'Cruise', color: HUES.red,
      text: 'All four forces are in balance. Lift equals weight and thrust equals drag, so the plane flies level at a steady speed. The engines only push as hard as the air pulls back. Nothing is accelerating, which is why a cruise feels so calm.' },
    { name: 'Landing', nick: 'land', list: 'Landing', short: 'LAND', key: 'Descent and landing', color: HUES.grey,
      text: 'The pilot cuts power and the plane sinks gently. Flaps and gear come out: the flaps make the wing curvier so it still lifts at low speed, and both add drag. A small raise of the nose, the flare, softens the touchdown, then brakes and reverse thrust stop the plane.' },
  ],
  instances: { count: 1, label: 'Flight', short: 'Flight', offset: [0] },
  driver: {
    inputLabel: 'Flight pace',
    inputHint: 'How fast the whole flight is replayed.',
    input: 0.4,
    target: (x) => 10 + 50 * x,
    inputFormat: (x) => `${(10 + 50 * x).toFixed(0)}° / s`,
    inertia: 3,
    degPerSec: (rate) => rate,
  },
  speeds: [4, 2, 1],
  speed: 2,
  gauge: { max: 500, red: 460, minor: 10, major: 100, label: 'AIRSPEED', unit: 'kt', value: (s) => speed(s.theta), readout: (v) => Math.round(v) },
  plot: { label: 'Height vs flight progress', x: (phi) => phi / 360, y: (phi) => alt(phi) / 1000, yUnit: 'kft',
    xTicks: ['takeoff', 'flight progress', 'landing'], yMin: 35 },
  chart: { label: 'Flight chart', note: 'Drag to scrub through one whole flight.',
    markers: [{ at: 82, kind: 'tick' }, { at: 330, kind: 'tick' }] },
  layers: [
    { key: 'forces', label: 'Forces', on: true },
    { key: 'air', label: 'Airflow', on: true },
    { key: 'ground', label: 'Ground', on: true },
  ],
  view: { target: [0, -0.6, 0], dir: [5.2, 2.4, 6.6], radius: 4.6, radiusFigure: 4.8, radiusCompact: 5.6, minDist: 6, maxDist: 34,
    box: [[-3.4, -1.6, -3.7], [3.4, 1.7, 3.7]] },
  compactCallouts: [2, 4, 9, 10, 11, 12],

  build(kit, { state }) {
    const { THREE, part, ghost, M, lineMat, stream, scene, INK } = kit;
    const root = new THREE.Group();
    scene.add(root);
    const plane = new THREE.Group();            // everything that pitches
    root.add(plane);
    const mirror = (fn) => [1, -1].map((s) => { const g = new THREE.Group(); g.scale.z = s; fn(g, s); plane.add(g); return g; });

    // ---------- fuselage (lathe around X, nose toward +X) ----------
    const prof = [[0, -2.7], [0.1, -2.5], [0.2, -2.0], [0.34, -1.2], [0.42, -0.4], [0.43, 0.8], [0.4, 1.5], [0.3, 2.1], [0.14, 2.45], [0, 2.55]]
      .map(([r, y]) => new THREE.Vector2(r, y));
    const fuseGeo = new THREE.LatheGeometry(prof, 40).rotateZ(-Math.PI / 2);
    const fuselage = part(fuseGeo, M.alloy);
    plane.add(fuselage);
    const cockpit = part(new THREE.BoxGeometry(0.28, 0.12, 0.5).translate(2.03, 0.2, 0), M.glass, { outline: false });
    plane.add(cockpit);

    // ---------- wing: NACA 2412-ish section, tapered, swept ----------
    const SPAN = 3.4, CHORD = 1.5, LE_X = 0.55, WING_Y = -0.16, SWEEP = 1.1, TAPER = 0.5;
    const af = [];
    const N = 24;
    const yt = (x) => 0.6 * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1015 * x ** 4);
    const yc = (x) => (x < 0.4 ? (0.02 / 0.16) * (0.8 * x - x * x) : (0.02 / 0.36) * (0.2 + 0.8 * x - x * x));
    for (let i = 0; i <= N; i++) { const x = (i / N) ** 1.5; af.push([x, yc(x) + yt(x)]); }
    for (let i = N - 1; i >= 1; i--) { const x = (i / N) ** 1.5; af.push([x, yc(x) - yt(x)]); }
    const shape = new THREE.Shape(af.map(([x, y]) => new THREE.Vector2(-x * CHORD, y * CHORD)));
    const wingGeo = new THREE.ExtrudeGeometry(shape, { depth: SPAN, bevelEnabled: false, curveSegments: 1, steps: 6 });
    {
      const p = wingGeo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const f = p.getZ(i) / SPAN, k = 1 - (1 - TAPER) * f;
        p.setXYZ(i, p.getX(i) * k + LE_X - SWEEP * f, p.getY(i) * k, p.getZ(i));
      }
      wingGeo.computeVertexNormals();
    }
    const wings = mirror((g) => { const w = part(wingGeo, M.steel); w.position.y = WING_Y; g.add(w); });
    // wing x position helpers (leading edge and trailing edge at span fraction f)
    const leX = (f) => LE_X - SWEEP * f;
    const teX = (f) => LE_X - SWEEP * f - CHORD * (1 - (1 - TAPER) * f);

    // ---------- flaps (inboard, trailing edge) ----------
    const flapF = 0.22, flapLen = 1.2, flapZ = 0.55 + flapLen / 2;
    const flapChord = 0.4;
    const flapGroups = mirror((g) => {
      const hinge = new THREE.Group();
      hinge.position.set(teX(flapF) + flapChord, WING_Y - 0.01, flapZ);
      hinge.add(part(new THREE.BoxGeometry(flapChord, 0.035, flapLen).translate(-flapChord / 2, 0, 0), M.dark));
      g.add(hinge);
      g.userData.hinge = hinge;
    });

    // ---------- engines under the wings ----------
    const ENG_Z = 1.25, ENG_X = leX(ENG_Z / SPAN) + 0.3, ENG_Y = WING_Y - 0.36;
    const engProf = [[0, -0.7], [0.08, -0.65], [0.2, -0.5], [0.27, -0.1], [0.28, 0.4], [0.3, 0.6], [0.26, 0.64]].map(([r, y]) => new THREE.Vector2(r, y));
    const fans = [];
    mirror((g) => {
      const nac = new THREE.Group();
      nac.position.set(ENG_X, ENG_Y, ENG_Z);
      const body = part(new THREE.LatheGeometry(engProf, 32).rotateZ(-Math.PI / 2), M.alloy);
      nac.add(body);
      const pylon = part(new THREE.BoxGeometry(0.5, 0.3, 0.06).translate(-0.1, 0.22, 0), M.dark);
      nac.add(pylon);
      const fan = new THREE.Group();
      fan.position.x = 0.5;
      for (let b = 0; b < 8; b++) {
        const blade = part(new THREE.BoxGeometry(0.02, 0.2, 0.06).translate(0, 0.1, 0), M.steel, { outline: false });
        blade.rotation.x = (b / 8) * Math.PI * 2;
        fan.add(blade);
      }
      fan.add(part(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 12).rotateZ(Math.PI / 2), M.dark, { outline: false }));
      nac.add(fan);
      fans.push(fan);
      g.add(nac);
    });

    // ---------- tail: fin and tailplane with elevators ----------
    const finShape = new THREE.Shape([[0, 0], [-0.9, 0], [-1.25, 1.05], [-0.85, 1.05]].map(([x, y]) => new THREE.Vector2(x, y)));
    const fin = part(new THREE.ExtrudeGeometry(finShape, { depth: 0.06, bevelEnabled: false }).translate(-1.55, 0.25, -0.03), M.steel);
    plane.add(fin);
    const stabShape = new THREE.Shape([[0, 0], [-0.8, 0], [-1.15, 1.25], [-0.85, 1.25]].map(([x, y]) => new THREE.Vector2(x, y)));
    const stabGeo = new THREE.ExtrudeGeometry(stabShape, { depth: 0.05, bevelEnabled: false }).rotateX(Math.PI / 2);   // y -> z
    const elevators = [];
    mirror((g) => {
      const st = part(stabGeo, M.steel); st.position.set(-1.7, 0.15, 0.0); g.add(st);
      const hinge = new THREE.Group();
      hinge.position.set(-2.38, 0.125, 0.62);
      hinge.add(part(new THREE.BoxGeometry(0.3, 0.035, 0.62).translate(-0.15, 0, 0), M.dark));
      g.add(hinge);
      elevators.push(hinge);
    });

    // ---------- landing gear ----------
    const gearParts = [];
    const strut = (len) => part(new THREE.CylinderGeometry(0.035, 0.035, len, 10).translate(0, -len / 2, 0), M.dark, { outline: false });
    const wheel = (r, w) => part(new THREE.CylinderGeometry(r, r, w, 22).rotateX(Math.PI / 2), M.rubber, { edges: false });
    const noseGear = new THREE.Group();
    noseGear.position.set(1.4, -0.12, 0);
    noseGear.add(strut(0.65));
    { const w = wheel(0.16, 0.14); w.position.y = -0.65; noseGear.add(w); }
    plane.add(noseGear);
    const mains = [1, -1].map((s) => {
      const g = new THREE.Group();
      g.position.set(-0.1, -0.12, 0.5 * s);
      g.add(strut(0.65));
      const w = wheel(0.2, 0.2); w.position.y = -0.65; g.add(w);
      plane.add(g);
      return { g, s };
    });
    gearParts.push(noseGear, ...mains.map((m) => m.g));

    // ---------- airflow streams over and under the wing (local plane coords) ----------
    const airGroup = new THREE.Group();
    plane.add(airGroup);
    const SZ = 2.2, sf = SZ / SPAN;
    const wy = WING_Y, tx = teX(sf), lx = leX(sf);
    const upper = [0.16, 0.32, 0.5], lower = [-0.22, -0.4];
    const streams = [];
    const lineGeo = (pts) => new THREE.BufferGeometry().setFromPoints(new THREE.CatmullRomCurve3(pts, false, 'centripetal').getPoints(60));
    for (const d of upper) {
      const pts = [[3.0, d + 0.05], [lx + 0.9, d + 0.04], [lx + 0.1, wy + 0.12 + d * 0.6], [(lx + tx) / 2, wy + 0.15 + d * 0.55], [tx - 0.1, wy + 0.05 + d * 0.4], [tx - 1.1, wy - 0.12 + d * 0.2], [-3.4, wy - 0.3]]
        .map(([x, y]) => new THREE.Vector3(x, y, SZ));
      const ln = new THREE.Line(lineGeo(pts), lineMat); ln.material = lineMat.clone(); ln.material.opacity = 0.25; ln.material.transparent = true;
      airGroup.add(ln);
      streams.push({ s: stream(pts, HUES.blue, { count: 14, size: 5, parent: airGroup }), k: 1.25 });
    }
    for (const d of lower) {
      const pts = [[3.0, d], [lx + 0.9, d + 0.04], [lx + 0.1, wy + d * 0.7], [(lx + tx) / 2, wy + d * 0.8], [tx - 0.1, wy + d * 0.6 - 0.04], [tx - 1.1, wy - 0.2 + d * 0.3], [-3.4, wy - 0.38]]
        .map(([x, y]) => new THREE.Vector3(x, y, SZ));
      const ln = new THREE.Line(lineGeo(pts), lineMat); ln.material = lineMat.clone(); ln.material.opacity = 0.25; ln.material.transparent = true;
      airGroup.add(ln);
      streams.push({ s: stream(pts, HUES.grey, { count: 10, size: 5, parent: airGroup }), k: 0.9 });
    }

    // ---------- force arrows (world-aligned, drawn at the plane's centre) ----------
    const forces = new THREE.Group();
    root.add(forces);
    const arrow = (mat, dir) => {
      const g = new THREE.Group();
      const shaft = part(new THREE.CylinderGeometry(0.045, 0.045, 1, 12).translate(0, 0.5, 0), mat, { outline: false });
      const head = part(new THREE.ConeGeometry(0.13, 0.28, 16), mat, { outline: false });
      g.add(shaft, head);
      g.userData = { shaft, head };
      g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      forces.add(g);
      return g;
    };
    const setArrow = (a, origin, len) => {
      a.position.copy(origin);
      a.userData.shaft.scale.y = Math.max(len, 0.001);
      a.userData.head.position.y = len + 0.14;
      a.visible = len > 0.04;
    };
    const aLift = arrow(M.steel, new THREE.Vector3(0, 1, 0));
    const aWeight = arrow(M.steel, new THREE.Vector3(0, -1, 0));
    const aThrust = arrow(M.copper, new THREE.Vector3(1, 0, 0));
    const aDrag = arrow(M.copper, new THREE.Vector3(-1, 0, 0));

    // ---------- ground: scrolling grid and runway marks ----------
    const ground = new THREE.Group();
    root.add(ground);
    const GX = 9, GZ = 4.6, GSP = 1.2;
    const gpts = [];
    const nLines = Math.round((GX * 2) / GSP) + 2;
    for (let i = 0; i < nLines; i++) gpts.push(0, 0, -GZ, 0, 0, GZ);
    const gGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(gpts, 3));
    const gMat = new THREE.LineBasicMaterial({ color: INK, transparent: true, opacity: 0.35 });
    const gLines = new THREE.LineSegments(gGeo, gMat);
    ground.add(gLines);
    const edgeGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-GX, 0, -GZ), new THREE.Vector3(GX, 0, -GZ), new THREE.Vector3(-GX, 0, GZ), new THREE.Vector3(GX, 0, GZ), new THREE.Vector3(-GX, 0, 0), new THREE.Vector3(GX, 0, 0)]);
    const edgeIdx = new THREE.LineSegments(edgeGeo, gMat); edgeIdx.geometry.setIndex([0, 1, 2, 3, 4, 5]);
    ground.add(edgeIdx);

    // ---------- pose ----------
    let lastTheta = null;
    state.mech.dist ??= 0;
    state.mech.fan ??= 0;
    function pose(theta) {
      const t = mod(theta, 360);
      const d = lastTheta == null ? 0 : theta - lastTheta;
      lastTheta = theta;
      const dd = Math.abs(d) > 180 ? 0 : d;    // ignore the wrap and big jumps (scrubbing)
      state.mech.dist += dd * speed(t) * 0.0045;
      state.mech.fan += dd * (0.2 + throttle(t) * 2.4);

      plane.rotation.z = pitch(t) * D2R;
      for (const g of flapGroups) g.userData.hinge.rotation.z = flaps(t) * 0.6;
      for (const e of elevators) e.rotation.z = elevator(t) * D2R * 1.2;
      for (const f of fans) f.rotation.x = state.mech.fan;
      const up = 1 - gearDown(t);
      noseGear.rotation.z = -up * Math.PI / 2;
      for (const { g, s } of mains) g.rotation.x = s * up * Math.PI / 2;
      for (const g of gearParts) g.visible = up < 0.98;

      // streams: faster over the top (that is the point), all scaled by airspeed
      const vis = clamp01(speed(t) / 60);
      for (const { s, k } of streams) { s.advance(dd * speed(t) * 0.00045 * k); s.mat.opacity = 0.9 * vis; }

      // forces
      const lift = liftOf(t), drag = dragOf(t), thr = thrustOf(t);
      const o = (x, y) => new THREE.Vector3(x, y, 0);
      setArrow(aLift, o(-0.1, 0.5), lift * 1.5);
      setArrow(aWeight, o(-0.1, -0.5), 1.5);
      setArrow(aThrust, o(2.75, 0.0), thr * 1.9);
      setArrow(aDrag, o(-3.0, 0.0), drag * 1.9);
      aThrust.userData.shaft.position.y = 0; aDrag.userData.shaft.position.y = 0;
      state.mech.arrows = { lift, thr, drag };

      // ground scrolls back; it drops away as the plane climbs
      ground.position.y = GROUND_Y - heightVis(t);
      const sp = GSP;
      const off = -mod(state.mech.dist, sp);
      const arr = gGeo.attributes.position;
      for (let i = 0; i < nLines; i++) {
        const x = -GX + off + i * sp;
        const edgeFade = Math.abs(x) > GX;
        arr.setXYZ(i * 2, edgeFade ? 0 : x, 0, edgeFade ? 0 : -GZ);
        arr.setXYZ(i * 2 + 1, edgeFade ? 0 : x, 0, edgeFade ? 0 : GZ);
      }
      arr.needsUpdate = true;
      gMat.opacity = 0.35 - 0.12 * clamp01(alt(t) / 20000);
    }

    const v = new THREE.Vector3();
    return {
      root,
      pose,
      setLayer(key, on) {
        if (key === 'forces') forces.visible = on;
        if (key === 'air') airGroup.visible = on;
        if (key === 'ground') ground.visible = on;
      },
      callouts: [
        { n: 1, name: 'Fuselage', at: (p) => fuselage.localToWorld(p.set(1.0, 0.43, 0)) },
        { n: 2, name: 'Wing', at: (p) => plane.localToWorld(p.set(leX(0.6) - 0.5, WING_Y + 0.08, 0.6 * SPAN)) },
        { n: 3, name: 'Flap', at: (p) => flapGroups[0].userData.hinge.localToWorld(p.set(-0.2, 0, 0.0)) },
        { n: 4, name: 'Jet engine', at: (p) => fans[0].localToWorld(p.set(0.0, 0.25, 0)) },
        { n: 5, name: 'Tail fin', at: (p) => plane.localToWorld(p.set(-2.2, 1.0, 0)) },
        { n: 6, name: 'Elevator', at: (p) => elevators[0].localToWorld(p.set(-0.15, 0, 0.3)) },
        { n: 7, name: 'Main gear', at: (p) => mains[0].g.localToWorld(p.set(0, -0.4, 0.0)) },
        { n: 8, name: 'Nose gear', at: (p) => noseGear.localToWorld(p.set(0, -0.4, 0)) },
        { n: 9, name: 'Lift', at: (p) => p.set(-0.1, 0.5 + liftOf(mod(state.theta, 360)) * 1.5 * 0.9, 0) },
        { n: 10, name: 'Weight', at: (p) => p.set(-0.1, -0.5 - 1.5 * 0.9, 0) },
        { n: 11, name: 'Thrust', at: (p) => p.set(2.75 + thrustOf(mod(state.theta, 360)) * 1.9 * 0.6, 0, 0) },
        { n: 12, name: 'Drag', at: (p) => p.set(-3.0 - dragOf(mod(state.theta, 360)) * 1.9 * 0.6, 0, 0) },
        { n: 13, name: 'Airflow', at: (p) => plane.localToWorld(p.set(tx + 0.1, wy + 0.5, SZ)) },
      ],
      readouts: [
        { label: 'Airspeed', value: ({ phi }) => `${Math.round(speed(phi))} kt` },
        { label: 'Height', value: ({ phi }) => (alt(phi) < 1 ? 'on the ground' : { text: `${Math.round(alt(phi) / 100) * 100} ft`, cls: 'on' }) },
        { label: 'Lift vs weight', value: ({ phi }) => { const l = liftOf(phi); return { text: `${Math.round(l * 100)}%`, cls: l >= 1 ? 'on' : undefined }; } },
        { label: 'Thrust vs drag', value: ({ phi }) => `${Math.round(thrustOf(phi) * 100)} / ${Math.round(dragOf(phi) * 100)}` },
        { label: 'Nose', value: ({ phi }) => `${pitch(phi) >= 0 ? '+' : ''}${pitch(phi).toFixed(0)}° · flaps ${Math.round(flaps(phi) * 40)}°` },
      ],
    };
  },
};
