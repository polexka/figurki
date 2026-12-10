/* ============================================================================
   3D-конструктор фигурки (three.js).
   ----------------------------------------------------------------------------
   Модель собирается из простых форм прямо в браузере: тело-заготовка в стиле
   наших фигурок (большая голова, глазки-бусинки, маленькое тело), поверх —
   причёски, одежда, аксессуары, питомец, подставка с надписью.

   Цены, ссылки на Telegram/Авито и палитры цветов берутся из
   constructor/parts.js (FIG_CONFIG и FIG_PARTS) — менять их нужно там.
   Набор деталей 3D-конструктора — ниже, в OPTIONS.

   Единицы: высота фигурки ~7.2, верх подставки — y = 0, лицо смотрит на +z.
   ========================================================================== */
import * as THREE from "three";
import { OrbitControls } from "three/addons/OrbitControls.js";
import { RoundedBoxGeometry } from "three/addons/RoundedBoxGeometry.js";

const C = window.FIG_CONFIG;
const P2 = window.FIG_PARTS;
const cat2 = k => P2.categories.find(c => c.key === k);
const PAL = {
  skin: cat2("skin").colors, hair: cat2("hair").colors,
  cloth: cat2("top").colors, pet: cat2("pet").colors,
};
const SIZES = cat2("size").options;

/* ---------------- что можно выбрать ---------------- */
const OPTIONS = {
  hair: [
    { id: "short",    label: "короткая" },
    { id: "buzz",     label: "под машинку" },
    { id: "quiff",    label: "с укладкой" },
    { id: "bob",      label: "каре" },
    { id: "bobB",     label: "каре с чёлкой" },
    { id: "long",     label: "длинные" },
    { id: "longB",    label: "длинные с чёлкой" },
    { id: "pony",     label: "хвост" },
    { id: "bun",      label: "пучок" },
    { id: "curly",    label: "кудри" },
    { id: "bald",     label: "лысый" },
  ],
  face: [ // можно несколько
    { id: "blush",    label: "румянец" },
    { id: "freckles", label: "веснушки" },
    { id: "stubble",  label: "щетина" },
    { id: "beard",    label: "борода" },
    { id: "mous",     label: "усы" },
  ],
  top: [
    { id: "tshirt",   label: "футболка" },
    { id: "long",     label: "лонгслив" },
    { id: "sweater",  label: "свитер" },
    { id: "hoodie",   label: "худи" },
    { id: "shirt",    label: "рубашка" },
    { id: "jacket",   label: "пиджак" },
    { id: "dress",    label: "платье", hides: "bottom" },
  ],
  bottom: [
    { id: "jeans",    label: "брюки / джинсы" },
    { id: "wide",     label: "широкие брюки" },
    { id: "shorts",   label: "шорты" },
    { id: "skirt",    label: "юбка" },
  ],
  shoes: [
    { id: "sneakers", label: "кроссовки" },
    { id: "boots",    label: "ботинки" },
    { id: "shoes",    label: "туфли" },
  ],
  acc: [ // можно несколько
    { id: "glasses",  label: "очки" },
    { id: "sun",      label: "солнечные очки" },
    { id: "cap",      label: "кепка" },
    { id: "beanie",   label: "шапка" },
    { id: "phones",   label: "наушники" },
    { id: "bow",      label: "бантик" },
    { id: "bag",      label: "сумка" },
    { id: "flowers",  label: "букет" },
    { id: "keychain", label: "брелок (+500 ₽)", price: 500 },
  ],
  pet: [
    { id: "none",     label: "без питомца" },
    { id: "cat",      label: "котик" },
    { id: "dog",      label: "собачка" },
  ],
};

const TABS = [
  { key: "size",   tab: "Размер" },
  { key: "skin",   tab: "Кожа" },
  { key: "hair",   tab: "Причёска" },
  { key: "face",   tab: "Лицо" },
  { key: "top",    tab: "Верх" },
  { key: "bottom", tab: "Низ" },
  { key: "shoes",  tab: "Обувь" },
  { key: "acc",    tab: "Аксессуары" },
  { key: "pet",    tab: "Питомец" },
  { key: "text",   tab: "Подставка" },
];

const DEFAULTS = {
  size: "c10", skin: "light", hair: "bob", hairC: "dkbrown", face: ["blush"],
  top: "sweater", topC: "pink", bottom: "jeans", bottomC: "denim", shoes: "sneakers", shoesC: "white",
  acc: [], accC: "black", pet: "none", petC: "ginger", text: "",
};
const MULTI = ["face", "acc"];

/* ---------------- состояние и ссылка ---------------- */
let state = { ...DEFAULTS };
const opt = (k, id) => (k === "size" ? SIZES : OPTIONS[k]).find(o => o.id === id);
const col = (pal, id) => PAL[pal].find(c => c.id === id) || PAL[pal][0];

function toHash() {
  const p = new URLSearchParams();
  for (const k of Object.keys(DEFAULTS)) {
    const v = state[k];
    p.set(k, Array.isArray(v) ? v.join(".") : v);
  }
  return p.toString();
}
function fromHash() {
  const s = { ...DEFAULTS, face: [...DEFAULTS.face], acc: [] };
  const h = location.hash.slice(1);
  if (!h.includes("=")) return s;
  const p = new URLSearchParams(h);
  for (const k of Object.keys(DEFAULTS)) {
    if (!p.has(k)) continue;
    const v = p.get(k);
    if (MULTI.includes(k)) s[k] = v ? v.split(".").filter(id => opt(k, id)) : [];
    else if (k === "text") s[k] = v.slice(0, 24);
    else if (k.endsWith("C") || k === "skin") s[k] = v;
    else if (opt(k, v)) s[k] = v;
  }
  return s;
}
const saveHash = () => history.replaceState(null, "", "#" + toHash());

/* ============================================================================
   3D-сцена
   ========================================================================== */
const canvas = document.getElementById("gl");
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
} catch (e) {
  canvas.insertAdjacentHTML("afterend", '<p class="nogl">Ваш браузер не показывает 3D. Можно сразу оформить заявку по фото ↓</p>');
}
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 200);
let controls;
if (renderer) {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minDistance = 9; controls.maxDistance = 30;
  controls.minPolarAngle = 0.15 * Math.PI; controls.maxPolarAngle = 0.56 * Math.PI;
  controls.target.set(0, 3.7, 0);
  controls.autoRotate = true; controls.autoRotateSpeed = 1.6;
  camera.position.set(0, 4.6, 19);
  controls.addEventListener("start", () => setView(null));
}

scene.add(new THREE.HemisphereLight(0xfff4f7, 0xc9a9b4, 1.5));
const key = new THREE.DirectionalLight(0xffffff, 2.0);
key.position.set(4, 10, 8); key.castShadow = true;
key.shadow.mapSize.set(1024, 1024);
Object.assign(key.shadow.camera, { left: -7, right: 7, top: 9, bottom: -7, near: 1, far: 40 });
key.shadow.bias = -0.0008; key.shadow.normalBias = 0.04;
scene.add(key);
const fill = new THREE.DirectionalLight(0xffe6ee, 0.7); fill.position.set(-6, 4, 3); scene.add(fill);
const rim = new THREE.DirectionalLight(0xffffff, 0.8); rim.position.set(0, 6, -8); scene.add(rim);

/* материалы — кэш по цвету */
const matCache = new Map();
let RAW = false; // белая фигурка без покраски
const RAW_HEX = "#eeebe5";
function mat(hex, o = {}) {
  if (RAW && !o.keep) hex = o.rawHex || RAW_HEX;
  const k = hex + JSON.stringify(o);
  if (!matCache.has(k)) {
    matCache.set(k, new THREE.MeshStandardMaterial({
      color: new THREE.Color(hex), roughness: o.rough ?? 0.72, metalness: o.metal ?? 0,
      side: o.double ? THREE.DoubleSide : THREE.FrontSide,
      transparent: o.opacity != null, opacity: o.opacity ?? 1,
    }));
  }
  return matCache.get(k);
}
function shade(hex, amt) {
  const c = new THREE.Color(hex), hsl = {};
  c.getHSL(hsl); c.setHSL(hsl.h, hsl.s, Math.max(0, Math.min(1, hsl.l + amt)));
  return "#" + c.getHexString();
}

/* ---------- помощники для форм ---------- */
let G; // группа текущей фигурки
function add(geo, m, pos, opts = {}) {
  const mesh = new THREE.Mesh(geo, m);
  if (pos) mesh.position.set(...pos);
  if (opts.rot) mesh.rotation.set(...opts.rot);
  if (opts.scale) mesh.scale.set(...opts.scale);
  mesh.castShadow = opts.shadow !== false; mesh.receiveShadow = true;
  (opts.parent || G).add(mesh);
  return mesh;
}
const sph = (r = 1, w = 32, h = 24) => new THREE.SphereGeometry(r, w, h);
/* капсула между двумя точками */
function limb(a, b, r, m, parent) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const len = A.distanceTo(B);
  const mesh = add(new THREE.CapsuleGeometry(r, len, 8, 20), m, null, { parent });
  mesh.position.copy(A).add(B).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
  return mesh;
}
/* усечённый конус между двумя точками по вертикали */
function cone(rTop, rBot, yTop, yBot, m, x = 0, z = 0, open = false, sz = 1) {
  const g = new THREE.CylinderGeometry(rTop, rBot, yTop - yBot, 40, 1, open);
  const mesh = add(g, m, [x, (yTop + yBot) / 2, z]);
  mesh.scale.z = sz;
  return mesh;
}

/* ---------- голова ---------- */
const H = { y: 5.15, a: 1.78, b: 1.58, c: 1.6 };
/* точка на поверхности головы (по x, y спереди) */
function headZ(x, y, k = 1) {
  const t = 1 - (x / (H.a * k)) ** 2 - ((y - H.y) / (H.b * k)) ** 2;
  return H.c * k * Math.sqrt(Math.max(0, t));
}
/* часть оболочки-эллипсоида вокруг головы.
   phi: 0 — левый бок, π/2 — лицо, π — правый бок, 3π/2 — затылок; theta: 0 — макушка, π — низ */
function shell(k, m, phiStart, phiLen, thStart, thLen, tilt = 0, ky = k) {
  const g = new THREE.SphereGeometry(1, 64, 40, phiStart, phiLen, thStart, thLen);
  if (tilt) g.rotateX(tilt);
  g.scale(H.a * k, H.b * ky, H.c * k);
  return add(g, m, [0, H.y, 0]);
}
/* поставить мелкую деталь на поверхность головы и развернуть по нормали */
function onHead(geo, m, x, y, k = 1, lift = 0, scale) {
  const z = headZ(x, y, k);
  const n = new THREE.Vector3(x / (H.a * H.a), (y - H.y) / (H.b * H.b), z / (H.c * H.c)).normalize();
  const mesh = add(geo, m, [x + n.x * lift, y + n.y * lift, z + n.z * lift], { scale });
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
  return mesh;
}

/* ============================================================================
   Сборка фигурки
   ========================================================================== */
function build() {
  if (G) { scene.remove(G); G.traverse(o => o.geometry && o.geometry.dispose()); }
  G = new THREE.Group(); scene.add(G);
  RAW = state.size.startsWith("w");

  const skin = col("skin", state.skin).hex, skinD = shade(skin, -0.08);
  const hair = col("hair", state.hairC).hex;
  const top = col("cloth", state.topC).hex, bottom = col("cloth", state.bottomC).hex;
  const shoes = col("cloth", state.shoesC).hex, acc = col("cloth", state.accC).hex;
  const S = mat(skin), HAIR = mat(hair, { double: true, rough: 0.6 }), T = mat(top), B = mat(bottom);
  const dress = state.top === "dress";

  /* --- подставка --- */
  const baseM = mat("#f7f4ef", { keep: true, rough: 0.85 });
  add(new THREE.CylinderGeometry(2.6, 2.7, 0.42, 72), baseM, [0, -0.21, 0]);
  if (state.text.trim()) baseLabel(state.text.trim());

  /* --- ноги и обувь --- */
  const legTop = 1.7, ankle = 0.42;
  for (const sx of [-1, 1]) {
    const x = 0.34 * sx;
    // кожа ног видна под юбкой/платьем/шортами
    limb([x, legTop, 0], [x, ankle, 0.02], 0.26, S);
    if (!dress) {
      if (state.bottom === "jeans") limb([x, legTop, 0], [x, ankle + 0.12, 0.02], 0.3, B);
      if (state.bottom === "wide") cone(0.34, 0.44, legTop, ankle + 0.12, B, x, 0.02);
      if (state.bottom === "shorts") limb([x, legTop, 0], [x, 1.12, 0.01], 0.31, B);
    }
    buildShoe(x, mat(shoes), state.shoes);
  }

  /* --- торс (он же одежда) --- */
  const prof = [[0.0, 1.5], [0.6, 1.52], [0.74, 1.8], [0.74, 2.3], [0.71, 2.8], [0.62, 3.12], [0.4, 3.34], [0.0, 3.38]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  const torso = add(new THREE.LatheGeometry(prof, 48), T); torso.scale.z = 0.74;
  if (!dress) { // пояс/бёдра цвета низа
    const hp = [[0.0, 1.48], [0.63, 1.5], [0.77, 1.8], [0.765, 2.02], [0.0, 2.02]].map(([r, y]) => new THREE.Vector2(r, y));
    const hips = add(new THREE.LatheGeometry(hp, 48), B); hips.scale.z = 0.76;
    if (state.bottom === "skirt") cone(0.78, 1.05, 2.02, 1.1, B, 0, 0, false, 0.82);
    if (state.bottom === "jeans" || state.bottom === "wide") // ремень
      cone(0.775, 0.775, 2.02, 1.93, mat(shade(bottom, -0.18)), 0, 0, false, 0.765);
  } else {
    cone(0.74, 1.2, 2.15, 1.02, T, 0, 0, false, 0.85); // юбка платья
    cone(0.745, 0.745, 2.2, 2.1, mat(shade(top, -0.12)), 0, 0, false, 0.75); // поясок
  }

  /* --- руки --- */
  const sleeve = { tshirt: "short", dress: "short" }[state.top] || "long";
  for (const sx of [-1, 1]) {
    const sh = [0.66 * sx, 3.0, 0], hand = [1.02 * sx, 1.95, 0.12];
    limb(sh, hand, 0.2, S);
    add(sph(0.23), S, [hand[0] * 1.02, hand[1] - 0.12, hand[2]]);
    if (sleeve === "short") limb(sh, [0.8 * sx, 2.55, 0.04], 0.245, T);
    else limb(sh, [hand[0] * 0.98, hand[1] + 0.2, hand[2]], 0.235, T);
  }

  /* --- детали верха --- */
  const dark = mat(shade(top, -0.15));
  if (state.top === "tshirt" || state.top === "dress") cone(0.36, 0.42, 3.4, 3.28, dark, 0, 0, false, 0.8);
  if (state.top === "sweater" || state.top === "long") cone(0.38, 0.44, 3.44, 3.26, state.top === "sweater" ? dark : T, 0, 0, false, 0.85);
  if (state.top === "hoodie") {
    const hood = add(new THREE.TorusGeometry(0.55, 0.26, 16, 40), T, [0, 3.45, -0.25], { rot: [Math.PI / 2 - 0.35, 0, 0] });
    hood.scale.set(1.15, 1, 1);
    add(new RoundedBoxGeometry(0.95, 0.42, 0.12, 3, 0.06), dark, [0, 2.15, 0.56]);
    for (const sx of [-1, 1]) limb([0.17 * sx, 3.28, 0.5], [0.2 * sx, 2.75, 0.56], 0.035, mat("#f7f5f0"));
  }
  if (state.top === "shirt" || state.top === "jacket") {
    const collarM = state.top === "shirt" ? T : mat("#f7f5f0");
    for (const sx of [-1, 1]) {
      add(new THREE.BoxGeometry(0.34, 0.1, 0.3), collarM, [0.2 * sx, 3.32, 0.28], { rot: [0.5, 0, -0.55 * sx] });
    }
  }
  if (state.top === "shirt") for (let i = 0; i < 4; i++) add(sph(0.045, 10, 8), mat(shade(top, -0.3)), [0, 3.1 - i * 0.32, 0.555 - i * 0.002]);
  if (state.top === "jacket") {
    // светлая футболка в вырезе и лацканы
    const tee = add(new THREE.CylinderGeometry(0.24, 0.42, 1.25, 24, 1, false, -0.7, 1.4), mat("#f7f5f0"), [0, 2.65, 0.02]);
    tee.scale.z = 1.32;
    for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.14, 0.8, 0.05), dark, [0.3 * sx, 2.85, 0.5], { rot: [-0.2, 0, 0.18 * sx] });
  }

  /* --- шея и голова --- */
  cone(0.25, 0.27, 3.62, 3.25, S);
  add(sph(1, 64, 48), S, [0, H.y, 0], { scale: [H.a, H.b, H.c] });
  for (const sx of [-1, 1]) add(sph(1), S, [H.a * 0.98 * sx, H.y - 0.15, -0.05], { scale: [0.2, 0.32, 0.17] });
  buildFace(skin, hair);
  buildHair(HAIR, hair);
  buildAcc(acc, hair);
  if (state.pet !== "none") buildPet();
}

/* ---------- обувь ---------- */
function buildShoe(x, m, kind) {
  const sole = mat("#f3f1ec");
  if (kind === "sneakers") {
    add(new RoundedBoxGeometry(0.58, 0.16, 0.92, 3, 0.07), sole, [x, 0.08, 0.14]);
    add(new RoundedBoxGeometry(0.54, 0.34, 0.82, 4, 0.16), m, [x, 0.3, 0.1]);
  } else if (kind === "boots") {
    add(new RoundedBoxGeometry(0.6, 0.14, 0.9, 3, 0.06), mat(shade(col("cloth", state.shoesC).hex, -0.25)), [x, 0.07, 0.14]);
    add(new RoundedBoxGeometry(0.56, 0.36, 0.84, 4, 0.16), m, [x, 0.3, 0.12]);
    cone(0.31, 0.31, 0.95, 0.35, m, x, 0);
  } else {
    add(new RoundedBoxGeometry(0.5, 0.26, 0.82, 4, 0.12), m, [x, 0.13, 0.12]);
  }
}

/* ---------- лицо ---------- */
function buildFace(skin, hair) {
  const eyeM = mat("#151214", { rough: 0.15, rawHex: "#d9d5cf" });
  const hiM = mat("#ffffff", { rough: 0.2 });
  for (const sx of [-1, 1]) {
    const x = 0.64 * sx, y = H.y - 0.12;
    onHead(sph(1, 32, 24), eyeM, x, y, 1, -0.06, [0.27, 0.35, 0.15]);
    if (!RAW) onHead(sph(0.075, 12, 10), hiM, x + 0.09, y + 0.13, 1, 0.07);
    // брови
    const bm = mat(state.hair === "bald" ? shade(skin, -0.35) : shade(hair, -0.05));
    const br = onHead(new THREE.CapsuleGeometry(0.045, 0.3, 4, 10), bm, 0.66 * sx, H.y + 0.42, 1, 0.01);
    br.rotateZ(Math.PI / 2 + 0.12 * sx);
  }
  onHead(sph(1, 20, 16), mat(skin), 0, H.y - 0.42, 1, -0.02, [0.13, 0.1, 0.09]); // носик

  const f = state.face;
  if (f.includes("blush") && !RAW)
    for (const sx of [-1, 1]) onHead(new THREE.CircleGeometry(0.24, 24), mat("#f19bb2", { opacity: 0.55 }), 0.98 * sx, H.y - 0.55, 1, 0.012);
  if (f.includes("freckles") && !RAW)
    for (const sx of [-1, 1]) for (const [dx, dy] of [[0, 0], [0.16, 0.08], [0.1, -0.12], [-0.1, -0.06], [0.24, -0.06]])
      onHead(sph(0.03, 8, 6), mat("#a0613f"), (0.86 + dx) * sx, H.y - 0.42 + dy, 1, 0.005);
  const beardHex = state.hair === "bald" ? "#3b2b22" : hair;
  if (f.includes("stubble") && !f.includes("beard"))
    shell(1.012, mat(shade(skin, -0.12), { double: true }), 0.12 * Math.PI, 0.76 * Math.PI, 0.6 * Math.PI, 0.32 * Math.PI);
  if (f.includes("beard")) {
    shell(1.03, mat(beardHex, { double: true, rough: 0.6 }), 0.06 * Math.PI, 0.88 * Math.PI, 0.64 * Math.PI, 0.3 * Math.PI);
    add(sph(1), mat(beardHex, { rough: 0.6 }), [0, H.y - 1.25, 0.95], { scale: [0.6, 0.3, 0.42] });
  }
  if (f.includes("mous") || f.includes("beard")) {
    for (const sx of [-1, 1]) {
      const m = onHead(new THREE.CapsuleGeometry(0.075, 0.26, 4, 10), mat(beardHex, { rough: 0.6 }), 0.17 * sx, H.y - 0.6, 1, 0.04);
      m.rotateZ(Math.PI / 2 - 0.35 * sx);
    }
  }
}

/* ---------- причёски ---------- */
function buildHair(M, hex) {
  const h = state.hair, PI = Math.PI;
  if (h === "bald") return;
  const cap = (k = 1.06, len = 0.5, tilt = -0.38) => shell(k, M, 0, 2 * PI, 0, len * PI, tilt);
  const bangs = () => shell(1.1, M, 0.5 * PI - 0.36 * PI, 0.72 * PI, 0.08 * PI, 0.26 * PI);
  const sides = (to) => { // бока и затылок, лицо открыто
    const gap = 0.74 * PI;
    return shell(1.1, M, 0.5 * PI + gap / 2, 2 * PI - gap, 0.18 * PI, to * PI);
  };

  if (h === "buzz") { cap(1.025, 0.5, -0.32); return; }
  if (h === "short" || h === "quiff") {
    cap(1.07, 0.52, -0.42);
    shell(1.07, M, 0.5 * PI + 0.55 * PI, 0.9 * PI, 0.3 * PI, 0.32 * PI); // затылок
    for (const sx of [-1, 1]) shell(1.065, M, sx < 0 ? 0.02 * PI : 0.68 * PI, 0.3 * PI, 0.3 * PI, 0.2 * PI); // виски
    if (h === "quiff") add(sph(1), M, [0.15, H.y + 1.35, 0.85], { scale: [1.05, 0.55, 0.65], rot: [0.5, 0, 0.1] });
    else for (let i = -2; i <= 2; i++) add(sph(1, 16, 12), M, [i * 0.42, H.y + 1.08 - Math.abs(i) * 0.08, 1.0], { scale: [0.32, 0.28, 0.3], rot: [0.4, 0, -i * 0.15] });
    return;
  }
  if (h === "bob" || h === "bobB" || h === "long" || h === "longB") {
    cap(1.1, 0.48, -0.15);
    sides(h.startsWith("bob") ? 0.56 : 0.66);
    if (h.endsWith("B")) bangs();
    else for (const sx of [-1, 1]) // пробор и пряди у лица
      add(sph(1), M, [0.75 * sx, H.y + 0.95, 1.1], { scale: [0.85, 0.45, 0.4], rot: [0.5, 0, -0.45 * sx] });
    if (h.startsWith("long")) {
      // волосы сзади — мягкая «капля» до лопаток, спереди — пряди на плечи
      add(sph(1, 48, 32), M, [0, H.y - 1.35, -0.72], { scale: [1.62, 1.75, 0.95] });
      for (const sx of [-1, 1]) limb([1.5 * sx, H.y - 0.7, 0.2], [1.12 * sx, 3.05, 0.42], 0.3, M);
    }
    return;
  }
  if (h === "pony" || h === "bun") {
    cap(1.06, 0.56, -0.15);
    if (h === "pony") {
      add(sph(0.32), M, [0, H.y + 0.75, -1.55]);
      const t = limb([0, H.y + 0.65, -1.75], [0, H.y - 1.6, -1.95], 0.42, M);
      t.scale.set(1, 1, 0.8);
      add(new THREE.TorusGeometry(0.28, 0.08, 10, 24), mat(col("cloth", state.accC).hex), [0, H.y + 0.72, -1.62], { rot: [1.2, 0, 0] });
    } else {
      add(sph(0.75), M, [0, H.y + H.b + 0.35, -0.45]);
      add(new THREE.TorusGeometry(0.5, 0.1, 10, 28), M, [0, H.y + H.b + 0.05, -0.38], { rot: [PI / 2 - 0.3, 0, 0] });
    }
    for (const sx of [-1, 1]) add(sph(1), M, [0.7 * sx, H.y + 0.9, 1.12], { scale: [0.8, 0.42, 0.38], rot: [0.5, 0, -0.45 * sx] });
    return;
  }
  if (h === "curly") {
    cap(1.06, 0.42, -0.3);
    const g = sph(1, 16, 12);
    for (let th = 0.05; th <= 0.66; th += 0.085) {
      const ring = Math.max(1, Math.round(26 * Math.sin(th * PI)));
      for (let i = 0; i < ring; i++) {
        const ph = (i / ring) * 2 * PI + th * 3;
        const fx = Math.cos(ph), fz = Math.sin(ph);
        if (fz > 0.35 && th > 0.34) continue; // лицо открыто
        const r = 1.12, s = Math.sin(th * PI);
        add(g, M, [-fx * s * H.a * r, H.y + Math.cos(th * PI) * H.b * r, fz * s * H.c * r], { scale: [0.36, 0.36, 0.36], shadow: false });
      }
    }
  }
}

/* ---------- аксессуары ---------- */
function buildAcc(accHex) {
  const A = state.acc, PI = Math.PI;
  const AM = mat(accHex), dark = mat("#231f22", { rough: 0.35 });
  const eyeY = H.y - 0.12;
  if (A.includes("glasses") || A.includes("sun")) {
    const sun = A.includes("sun");
    const frame = sun ? dark : mat(accHex === "#f7f5f0" ? "#231f22" : accHex, { rough: 0.35 });
    for (const sx of [-1, 1]) {
      const r = onHead(new THREE.TorusGeometry(0.36, 0.05, 10, 32), frame, 0.66 * sx, eyeY, 1, 0.1);
      if (sun) onHead(new THREE.CircleGeometry(0.36, 32), mat("#1d1a1c", { rough: 0.1, opacity: 0.92 }), 0.66 * sx, eyeY, 1, 0.1);
      limb([1.0 * sx, eyeY + 0.05, headZ(1.0, eyeY) + 0.08], [H.a * 1.0 * sx, eyeY + 0.08, -0.2], 0.035, frame);
    }
    onHead(new THREE.CapsuleGeometry(0.035, 0.22, 4, 8), frame, 0, eyeY + 0.1, 1, 0.12).rotateZ(PI / 2);
  }
  if (A.includes("cap")) {
    shell(1.13, mat(accHex, { double: true }), 0, 2 * PI, 0, 0.42 * PI, -0.12);
    const v = add(new THREE.CylinderGeometry(1.25, 1.25, 0.08, 40, 1, false, -0.55 * PI / 1, 1.1), AM, [0, H.y + 0.78, 0.6]);
    v.rotation.x = 0.18; v.scale.set(1.1, 1, 1.25);
    add(sph(0.12, 12, 10), AM, [0, H.y + H.b * 1.13 + 0.02, -0.35]);
  }
  if (A.includes("beanie")) {
    shell(1.13, mat(accHex, { double: true }), 0, 2 * PI, 0, 0.4 * PI, -0.2);
    const band = add(new THREE.TorusGeometry(1, 0.16, 12, 48), mat(shade(accHex, -0.08)), [0, H.y + 0.62, -0.28], { rot: [PI / 2 - 0.2, 0, 0] });
    band.scale.set(H.a * 0.98, H.c * 0.96, 1);
    add(sph(0.36), mat(shade(accHex, 0.15)), [0, H.y + H.b * 1.15 + 0.15, -0.55]);
  }
  if (A.includes("phones")) {
    const band = add(new THREE.TorusGeometry(H.a * 1.12, 0.1, 10, 48, PI), AM, [0, H.y - 0.1, -0.1]);
    band.scale.set(1, 1.06, 1);
    for (const sx of [-1, 1]) add(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 32), AM, [H.a * 1.06 * sx, H.y - 0.15, -0.1], { rot: [0, 0, PI / 2] });
  }
  if (A.includes("bow")) {
    const bm = mat(accHex), x = 1.0, y = H.y + 1.15, z = headZ(x, y, 1.12) + 0.05;
    for (const sx of [-1, 1]) add(new THREE.ConeGeometry(0.3, 0.55, 20), bm, [x + 0.3 * sx, y, z], { rot: [0, 0, -sx * PI / 2] });
    add(sph(0.14), bm, [x, y, z + 0.02]);
  }
  if (A.includes("bag")) {
    const strap = add(new THREE.TorusGeometry(1.05, 0.04, 8, 48), AM, [0, 2.6, 0]);
    strap.rotation.set(0, 0, 0.75); strap.scale.set(0.9, 1, 0.75);
    add(new RoundedBoxGeometry(0.62, 0.48, 0.22, 3, 0.08), AM, [-0.88, 1.85, 0.2]);
  }
  if (A.includes("flowers")) {
    const hx = 1.02, hy = 1.8, hz = 0.75;
    add(new THREE.ConeGeometry(0.42, 0.95, 20, 1, true), mat("#f3e6d4", { double: true }), [hx, hy + 0.25, hz], { rot: [0.25, 0, PI] });
    const fl = ["#f28bab", "#ffffff", "#f7c84b", "#e8668f", "#c9b6ec"];
    [[0, 0.82, 0], [-0.2, 0.74, 0.12], [0.2, 0.74, 0.1], [0.05, 0.72, -0.18], [-0.12, 0.66, -0.12]].forEach(([dx, dy, dz], i) =>
      add(sph(0.17, 14, 10), mat(fl[i]), [hx + dx, hy + dy, hz + dz]));
    add(sph(0.11, 10, 8), mat("#6da15f"), [hx + 0.25, hy + 0.6, hz - 0.05]);
  }
  if (A.includes("keychain")) {
    const metal = mat("#c9c9cf", { rough: 0.25, metal: 0.9, keep: true });
    add(new THREE.TorusGeometry(0.12, 0.03, 8, 20), metal, [0, H.y + H.b + 0.12, 0], { rot: [0, PI / 2, 0] });
    add(new THREE.TorusGeometry(0.42, 0.04, 8, 40), metal, [0, H.y + H.b + 0.62, 0], { rot: [0, PI / 2, 0] });
  }
}

/* ---------- питомец ---------- */
function buildPet() {
  const c = col("pet", state.petC).hex, M = mat(c), D = mat(shade(c, -0.12));
  const eye = mat("#151214", { rough: 0.15, rawHex: "#d9d5cf" });
  const g = new THREE.Group(); g.position.set(1.75, 0, 0.75); g.rotation.y = -0.35; G.add(g);
  const P = { parent: g };
  if (state.pet === "cat") {
    add(sph(1), M, [0, 0.55, -0.05], { ...P, scale: [0.55, 0.58, 0.5] });
    add(sph(1), M, [0, 1.35, 0.1], { ...P, scale: [0.55, 0.47, 0.48] });
    for (const sx of [-1, 1]) {
      add(new THREE.ConeGeometry(0.17, 0.32, 16), M, [0.3 * sx, 1.78, 0.08], { ...P, rot: [0, 0, -0.35 * sx] });
      add(sph(1), eye, [0.2 * sx, 1.38, 0.55], { ...P, scale: [0.07, 0.09, 0.04] });
      add(sph(0.1, 12, 10), M, [0.17 * sx, 0.12, 0.4], P);
    }
    add(sph(0.045, 8, 6), mat("#e88a9e"), [0, 1.26, 0.58], P);
    limb([0.2, 0.25, -0.45], [0.55, 0.9, -0.55], 0.08, M, g);
  } else {
    add(sph(1), M, [0, 0.55, -0.1], { ...P, scale: [0.52, 0.55, 0.62] });
    add(sph(1), M, [0, 1.3, 0.12], { ...P, scale: [0.5, 0.46, 0.46] });
    add(sph(1), M, [0, 1.18, 0.5], { ...P, scale: [0.24, 0.18, 0.22] });
    add(sph(0.075, 10, 8), mat("#151214", { rawHex: "#d9d5cf" }), [0, 1.24, 0.71], P);
    for (const sx of [-1, 1]) {
      add(sph(1), D, [0.46 * sx, 1.25, 0.05], { ...P, scale: [0.14, 0.36, 0.22], rot: [0, 0, 0.25 * sx] });
      add(sph(1), eye, [0.2 * sx, 1.4, 0.52], { ...P, scale: [0.07, 0.09, 0.04] });
      add(sph(0.12, 12, 10), M, [0.2 * sx, 0.12, 0.38], P);
    }
    limb([0, 0.55, -0.7], [0, 0.95, -0.95], 0.08, M, g);
  }
}

/* ---------- надпись на подставке ---------- */
function baseLabel(text) {
  const cv = document.createElement("canvas"); cv.width = 1024; cv.height = 96;
  const x = cv.getContext("2d");
  x.fillStyle = "#7a2e4a"; x.textAlign = "center"; x.textBaseline = "middle";
  let fs = 64; x.font = `800 ${fs}px Nunito, sans-serif`;
  while (x.measureText(text).width > 980 && fs > 20) { fs -= 2; x.font = `800 ${fs}px Nunito, sans-serif`; }
  x.fillText(text, 512, 50);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const len = 1.75;
  const g = new THREE.CylinderGeometry(2.66, 2.68, 0.3, 64, 1, true, -len / 2, len);
  add(g, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, transparent: true }), [0, -0.21, 0], { shadow: false });
}

/* ---------- рендер и ракурсы ---------- */
let viewAnim = null;
function setView(v) {
  document.querySelectorAll("[data-view]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.view === (v || ""))));
  if (!controls) return;
  controls.autoRotate = v === "spin";
  if (!v || v === "spin") { viewAnim = null; return; }
  viewAnim = { front: 0, side: Math.PI / 2.3, back: Math.PI }[v];
}
const sph0 = new THREE.Spherical();
function stepView() { // облёт по кругу на нужный ракурс, расстояние не меняется
  const off = camera.position.clone().sub(controls.target);
  sph0.setFromVector3(off);
  let d = viewAnim - sph0.theta; d = Math.atan2(Math.sin(d), Math.cos(d));
  sph0.theta += d * 0.14; sph0.phi += (1.47 - sph0.phi) * 0.14;
  camera.position.copy(controls.target).add(off.setFromSpherical(sph0));
  if (Math.abs(d) < 0.003) viewAnim = null;
}
document.querySelectorAll("[data-view]").forEach(b => b.addEventListener("click", () => setView(b.dataset.view)));

function resize() {
  if (!renderer) return;
  const r = canvas.parentElement.getBoundingClientRect();
  const w = Math.max(1, r.width), h = Math.max(1, r.height);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  // подбираем расстояние, чтобы фигурка (~9 единиц с подставкой и волосами) влезла целиком, с запасом под кнопки сверху
  const vf = THREE.MathUtils.degToRad(camera.fov) / 2;
  const need = Math.max(4.9 / Math.tan(vf), 3.4 / (Math.tan(vf) * camera.aspect));
  const dir = camera.position.clone().sub(controls.target).normalize();
  camera.position.copy(controls.target).addScaledVector(dir, need);
  controls.maxDistance = need * 1.6;
}
new ResizeObserver(resize).observe(canvas.parentElement);

function loop() {
  requestAnimationFrame(loop);
  if (!renderer) return;
  if (viewAnim != null) stepView();
  controls.update();
  renderer.render(scene, camera);
}

/* снимок модели спереди — для картинки и заявки */
function snapshot(w = 900, h = 1200) {
  if (!renderer) return Promise.resolve(null);
  const cam = new THREE.PerspectiveCamera(26, w / h, 0.1, 200);
  cam.position.set(3.2, 5.6, 23.5); cam.lookAt(0, 3.55, 0);
  const rt = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: false });
  rt.setSize(w, h, false); rt.outputColorSpace = THREE.SRGBColorSpace;
  rt.shadowMap.enabled = true; rt.shadowMap.type = THREE.PCFSoftShadowMap;
  scene.background = new THREE.Color("#fadfe9");
  rt.render(scene, cam);
  scene.background = null;
  return new Promise(res => rt.domElement.toBlob(b => { rt.dispose(); rt.forceContextLoss(); res(b); }, "image/png"));
}

/* ============================================================================
   Интерфейс
   ========================================================================== */
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
let activeTab = "hair";

const COLOR_OF = { skin: ["skin", "skin", "Тон кожи"], hair: ["hairC", "hair", "Цвет волос"], top: ["topC", "cloth", "Цвет верха"],
  bottom: ["bottomC", "cloth", "Цвет низа"], shoes: ["shoesC", "cloth", "Цвет обуви"], acc: ["accC", "cloth", "Цвет аксессуаров"],
  pet: ["petC", "pet", "Окрас"] };
const TITLES = { size: "Размер и покрас", skin: "", hair: "Причёска", face: "Детали лица (можно несколько)", top: "Верх",
  bottom: "Низ", shoes: "Обувь", acc: "Аксессуары (можно несколько)", pet: "Питомец рядом", text: "Надпись на подставке" };
const hidden = k => k === "bottom" && opt("top", state.top).hides === "bottom";

function renderTabs() {
  $("tabs").innerHTML = TABS.map(t =>
    `<button type="button" role="tab" data-tab="${t.key}" aria-selected="${t.key === activeTab}">${t.tab}</button>`).join("");
  $("tabs").querySelectorAll("button").forEach(b => b.onclick = () => { activeTab = b.dataset.tab; renderTabs(); renderPanel(); });
}

function renderPanel() {
  const k = activeTab; let h = "";
  if (k === "text") {
    h = `<h2>${TITLES.text}</h2><label class="field"><span>До 24 символов, +${C.price.standText} ₽</span>
      <input id="tx" maxlength="24" placeholder="Например: Лучшему врачу" value="${esc(state.text)}"></label>`;
  } else {
    if (k === "bottom" && hidden("bottom")) h += `<p class="note small" style="margin:0 0 14px">С платьем низ не нужен — выберите другой верх, чтобы настроить низ.</p>`;
    if (TITLES[k]) {
      const list = k === "size" ? SIZES : OPTIONS[k];
      const multi = MULTI.includes(k);
      h += `<h2>${TITLES[k]}</h2><div class="opts">` + list.map(o => {
        const on = multi ? state[k].includes(o.id) : state[k] === o.id;
        return `<button type="button" data-o="${o.id}" aria-pressed="${on}">${esc(o.label)}</button>`;
      }).join("") + `</div>`;
    }
    if (COLOR_OF[k] && !(k === "pet" && state.pet === "none") && !(k === "hair" && state.hair === "bald")) {
      const [sk, pal, title] = COLOR_OF[k];
      h += `<h2>${title}: <span class="cname">${esc(col(pal, state[sk]).label)}</span></h2><div class="sw">` +
        PAL[pal].map(c => `<button type="button" data-c="${c.id}" title="${esc(c.label)}" aria-label="${esc(c.label)}" aria-pressed="${state[sk] === c.id}" style="background:${c.hex}"></button>`).join("") + `</div>`;
    }
  }
  $("panel").innerHTML = h;
  $("panel").querySelectorAll("[data-o]").forEach(b => b.onclick = () => {
    const id = b.dataset.o;
    if (MULTI.includes(k)) state[k] = state[k].includes(id) ? state[k].filter(x => x !== id) : [...state[k], id];
    else state[k] = id;
    update();
  });
  $("panel").querySelectorAll("[data-c]").forEach(b => b.onclick = () => { state[COLOR_OF[k][0]] = b.dataset.c; update(); });
  const tx = $("tx"); if (tx) tx.oninput = () => { state.text = tx.value; update(false); };
}

/* ---------- цена и текст заявки ---------- */
function price() {
  let s = opt("size", state.size).price;
  for (const id of state.acc) s += opt("acc", id).price ?? C.price.accessory;
  if (state.text.trim()) s += C.price.standText;
  return s;
}
const money = n => n.toLocaleString("ru-RU") + " ₽";
const priceText = () => money(price()) + (state.pet !== "none" ? " + питомец (цену уточним)" : "");

function summary() {
  const L = [];
  const c = (pal, k) => col(pal, state[k]).label;
  L.push(`Размер: ${opt("size", state.size).short || opt("size", state.size).label}`);
  L.push(`Кожа: ${c("skin", "skin")}`);
  L.push(`Причёска: ${opt("hair", state.hair).label}${state.hair === "bald" ? "" : ", " + c("hair", "hairC")}`);
  if (state.face.length) L.push(`Лицо: ${state.face.map(id => opt("face", id).label).join(", ")}`);
  L.push(`Верх: ${opt("top", state.top).label}, ${c("cloth", "topC")}`);
  if (!hidden("bottom")) L.push(`Низ: ${opt("bottom", state.bottom).label}, ${c("cloth", "bottomC")}`);
  L.push(`Обувь: ${opt("shoes", state.shoes).label}, ${c("cloth", "shoesC")}`);
  if (state.acc.length) L.push(`Аксессуары: ${state.acc.map(id => opt("acc", id).label.replace(/ \(.*\)/, "")).join(", ")} (${c("cloth", "accC")})`);
  if (state.pet !== "none") L.push(`Питомец: ${opt("pet", state.pet).label}, ${c("pet", "petC")}`);
  if (state.text.trim()) L.push(`Надпись на подставке: «${state.text.trim()}»`);
  return L;
}
const shareURL = () => location.href.split("#")[0] + "#" + toHash();
let photoOnly = false; // заявка «просто по фото», без сборки

function orderText() {
  const L = ["Здравствуйте! Хочу заказать фигурку по фото.", ""];
  if (photoOnly) {
    L.push(`Размер: ${opt("size", state.size).short}`, "", `Ориентировочная цена: от ${money(opt("size", state.size).price)}`);
  } else {
    L.push("Собрал(а) в 3D-конструкторе:");
    summary().forEach(l => L.push("• " + l));
    L.push("", `Ориентировочная цена: ${priceText()}`);
  }
  const cm = $("oComment").value.trim();
  if (cm) L.push("", "Комментарий: " + cm);
  if (photos.length) L.push("", `Прикладываю фото: ${photos.length} шт.`);
  else L.push("", "Фото пришлю в чат.");
  if (!photoOnly) L.push("", "Моя сборка: " + shareURL());
  return L.join("\n");
}

/* ---------- фото ---------- */
let photos = []; // { file, url }
function addFiles(list) {
  for (const f of list) {
    if (!f.type.startsWith("image/") || photos.length >= 8) continue;
    photos.push({ file: f, url: URL.createObjectURL(f) });
  }
  renderPhotos();
}
function renderPhotos() {
  $("oPhotos").innerHTML = photos.map((p, i) =>
    `<figure><img src="${p.url}" alt="Фото ${i + 1}"><button type="button" data-rm="${i}" aria-label="Убрать фото ${i + 1}">✕</button></figure>`).join("");
  $("oPhotos").querySelectorAll("[data-rm]").forEach(b => b.onclick = () => {
    const [p] = photos.splice(+b.dataset.rm, 1); URL.revokeObjectURL(p.url); renderPhotos();
  });
  if (!$("order").hidden) $("oText").value = orderText();
  updateShare();
}
$("oFiles").addEventListener("change", e => { addFiles(e.target.files); e.target.value = ""; });
$("photoQuick").addEventListener("change", e => {
  addFiles(e.target.files); e.target.value = "";
  if (photos.length) { photoOnly = true; openOrder(); }
});

/* ---------- заявка ---------- */
let modelBlob = null;
async function files() {
  const fs = photos.map(p => p.file);
  if ($("oModel").checked && !photoOnly) {
    modelBlob = modelBlob || await snapshot();
    if (modelBlob) fs.unshift(new File([modelBlob], "figurka-3d.png", { type: "image/png" }));
  }
  return fs;
}
function updateShare() {
  // «Поделиться» с файлами работает на телефонах: можно выбрать Telegram и отправить фото + текст разом
  const probe = new File([new Blob(["x"], { type: "image/png" })], "x.png", { type: "image/png" });
  const ok = !!(navigator.canShare && navigator.canShare({ files: [probe] }));
  $("oShare").hidden = !ok;
}
function openOrder() {
  modelBlob = null;
  $("order").hidden = false; document.body.classList.add("lock");
  $("oModel").closest("label").hidden = photoOnly;
  $("oTitle").textContent = photoOnly ? "Заявка по фото" : "Заявка на фигурку";
  $("oText").value = orderText();
  $("oPrice").textContent = photoOnly ? "от " + money(opt("size", state.size).price) : priceText();
  $("order").scrollTop = 0;
  renderPhotos();
}
function closeOrder() { $("order").hidden = true; document.body.classList.remove("lock"); photoOnly = false; }
document.querySelectorAll("[data-order]").forEach(b => b.onclick = () => { photoOnly = false; openOrder(); });
$("oClose").onclick = closeOrder;
document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("order").hidden) closeOrder(); });
$("oComment").addEventListener("input", () => ($("oText").value = orderText()));

function toast(msg) {
  const t = $("toast"); t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), 3200);
}
async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch (_) {
    const ta = document.createElement("textarea"); ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.append(ta); ta.select(); let ok = false; try { ok = document.execCommand("copy"); } catch (_) {} ta.remove(); return ok;
  }
}
function saveBlob(blob, name) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

$("oCopy").onclick = async () => toast((await copy(orderText())) ? "Текст заявки скопирован" : "Не удалось скопировать — выделите текст вручную");
$("oTg").href = C.telegram; $("oAvito").href = C.avito;
[$("oTg"), $("oAvito")].forEach(a => a.addEventListener("click", async () => {
  const ok = await copy(orderText());
  if ($("oModel").checked && !photoOnly) { const b = await snapshot(); if (b) saveBlob(b, "figurka-3d.png"); }
  toast(ok ? "Текст скопирован — вставьте его в чат и прикрепите фото" : "Скопируйте текст заявки вручную");
}));
$("oShare").onclick = async () => {
  try {
    const fs = await files();
    await navigator.share({ files: fs, text: orderText(), title: "Заявка на фигурку" });
  } catch (e) {
    if (e.name !== "AbortError") { console.error(e); toast("Не получилось — используйте кнопку Telegram или Авито"); }
  }
};

$("png").onclick = async () => {
  const b = await snapshot(1200, 1600);
  if (b) saveBlob(b, "figurka-3d.png"); else toast("3D недоступно в этом браузере");
};

/* ---------- случайно / сброс ---------- */
const pick = a => a[Math.floor(Math.random() * a.length)];
$("rand").onclick = () => {
  const ids = k => OPTIONS[k].map(o => o.id);
  state = { ...state,
    skin: pick(PAL.skin).id, hair: pick(ids("hair").filter(i => i !== "bald")), hairC: pick(PAL.hair).id,
    face: ids("face").filter(() => Math.random() < 0.2).filter((x, _, a) => !(x === "stubble" && a.includes("beard"))),
    top: pick(ids("top")), topC: pick(PAL.cloth).id, bottom: pick(ids("bottom")), bottomC: pick(PAL.cloth).id,
    shoes: pick(ids("shoes")), shoesC: pick(PAL.cloth).id,
    acc: ids("acc").filter(i => i !== "keychain" && Math.random() < 0.15).filter((x, _, a) => !(x === "cap" && a.includes("beanie")) && !(x === "sun" && a.includes("glasses"))),
    accC: pick(PAL.cloth).id, pet: Math.random() < 0.25 ? pick(["cat", "dog"]) : "none", petC: pick(PAL.pet).id };
  update();
};
$("reset").onclick = () => { state = { ...DEFAULTS, face: [...DEFAULTS.face], acc: [] }; update(); };

/* ---------- обновление ---------- */
function update(rerender = true) {
  build();
  saveHash();
  $("price").textContent = priceText();
  if (rerender) renderPanel();
}

state = fromHash();
window.addEventListener("hashchange", () => { state = fromHash(); update(); });
renderTabs(); update(); resize(); loop();
updateShare();

// для тестов
window.FIG3D = { get state() { return state; }, set state(s) { state = { ...state, ...s }; update(); }, orderText, price, snapshot, setView, scene };
