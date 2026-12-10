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

/* ---------- голова: скруглённый «кубик», как у наших фигурок ----------
   Поверхность — суперэллипсоид |x/a|^M + |y/b|^M + |z/c|^M = 1 (M > 2 — плоский лоб и щёки, ровный подбородок).
   Размеры по нашим моделям: голова по высоте ≈ телу от подбородка до подошвы, шеи нет. */
const H = { y: 5.12, a: 1.62, b: 1.72, c: 1.5, M: 2.7 };
const CHIN = H.y - H.b; // ≈ 3.4
/* радиальная проекция направления на поверхность головы (k — масштаб «оболочки») */
function rad(x, y, z, k = 1) {
  const s = (Math.abs(x) / H.a) ** H.M + (Math.abs(y) / H.b) ** H.M + (Math.abs(z) / H.c) ** H.M;
  return k / s ** (1 / H.M);
}
/* геометрия головы или её части: кусок сферы, спроецированный на суперэллипсоид */
function headGeo(k = 1, phiStart = 0, phiLen = 2 * Math.PI, thStart = 0, thLen = Math.PI, tilt = 0, seg = [72, 48]) {
  const g = new THREE.SphereGeometry(1, seg[0], seg[1], phiStart, phiLen, thStart, thLen);
  if (tilt) g.rotateX(tilt);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    v.multiplyScalar(rad(v.x, v.y, v.z, k));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}
/* часть оболочки вокруг головы.
   phi: 0 — левый бок, π/2 — лицо, π — правый бок, 3π/2 — затылок; theta: 0 — макушка, π — низ */
function shell(k, m, phiStart, phiLen, thStart, thLen, tilt = 0) {
  return add(headGeo(k, phiStart, phiLen, thStart, thLen, tilt), m, [0, H.y, 0]);
}
/* z передней поверхности головы в точке (x, y) */
function headZ(x, y, k = 1) {
  const t = 1 - (Math.abs(x) / (H.a * k)) ** H.M - (Math.abs(y - H.y) / (H.b * k)) ** H.M;
  return H.c * k * Math.max(0, t) ** (1 / H.M);
}
/* точка на поверхности головы по направлению из центра */
function surf(dx, dy, dz, k = 1) { const t = rad(dx, dy, dz, k); return [dx * t, H.y + dy * t, dz * t]; }
/* поставить мелкую деталь на лицо и развернуть по нормали */
function onHead(geo, m, x, y, k = 1, lift = 0, scale) {
  const z = headZ(x, y, k), yy = y - H.y, M1 = H.M - 1;
  const n = new THREE.Vector3(
    Math.sign(x) * (Math.abs(x) / H.a) ** M1 / H.a,
    Math.sign(yy) * (Math.abs(yy) / H.b) ** M1 / H.b,
    (z / H.c) ** M1 / H.c).normalize();
  const mesh = add(geo, m, [x + n.x * lift, y + n.y * lift, z + n.z * lift], { scale });
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
  return mesh;
}

/* ============================================================================
   Сборка фигурки.  Пропорции (по нашим моделям): подошва 0 → низ торса 1.75 →
   плечи 3.3 → подбородок 3.4 → макушка ~6.85. Торс ≈ 60% ширины головы,
   толстые ноги почти вплотную, руки вдоль тела, кулачки, массивная обувь.
   ========================================================================== */
const BODY = { crotch: 1.72, waist: 2.25, shoulder: 3.22, legX: 0.44, legR: 0.36, hipW: 0.94, depth: 0.7 };

function build() {
  if (G) { scene.remove(G); G.traverse(o => o.geometry && o.geometry.dispose()); }
  G = new THREE.Group(); scene.add(G);
  RAW = state.size.startsWith("w");

  const skin = col("skin", state.skin).hex;
  const hair = col("hair", state.hairC).hex;
  const top = col("cloth", state.topC).hex, bottom = col("cloth", state.bottomC).hex;
  const shoes = col("cloth", state.shoesC).hex, acc = col("cloth", state.accC).hex;
  const S = mat(skin), HAIR = mat(hair, { double: true, rough: 0.6 }), T = mat(top), B = mat(bottom);
  const dress = state.top === "dress";
  const { crotch, waist, shoulder, legX, legR, hipW, depth } = BODY;

  /* --- подставка --- */
  const baseM = mat("#f7f4ef", { keep: true, rough: 0.85 });
  add(new THREE.CylinderGeometry(2.6, 2.7, 0.42, 72), baseM, [0, -0.21, 0]);
  if (state.text.trim()) baseLabel(state.text.trim());

  /* --- ноги и обувь --- */
  const ankle = 0.45;
  for (const sx of [-1, 1]) {
    const x = legX * sx;
    limb([x, crotch, 0], [x, ankle, 0.04], legR, S); // кожа видна под юбкой, платьем, шортами
    if (!dress) {
      if (state.bottom === "jeans") {
        limb([x, crotch + 0.05, 0], [x, ankle + 0.1, 0.04], legR + 0.06, B);
        cone(legR + 0.1, legR + 0.13, ankle + 0.42, ankle + 0.1, B, x, 0.04); // складка внизу штанины
      }
      if (state.bottom === "wide") cone(legR + 0.08, legR + 0.24, crotch + 0.05, ankle + 0.04, B, x, 0.04);
      if (state.bottom === "shorts") cone(legR + 0.1, legR + 0.13, crotch + 0.05, 1.08, B, x, 0);
    }
    buildShoe(x, mat(shoes), state.shoes);
  }

  /* --- торс (он же одежда) --- */
  const prof = [[0.0, crotch - 0.08], [hipW - 0.1, crotch - 0.06], [hipW, crotch + 0.3], [hipW, waist + 0.4], [hipW - 0.02, 2.9],
    [hipW - 0.14, shoulder], [0.6, shoulder + 0.14], [0.0, shoulder + 0.18]].map(([r, y]) => new THREE.Vector2(r, y));
  const torso = add(new THREE.LatheGeometry(prof, 48), T); torso.scale.z = depth;
  if (!dress) { // бёдра цвета низа
    const hp = [[0.0, crotch - 0.1], [hipW - 0.08, crotch - 0.08], [hipW + 0.03, crotch + 0.28], [hipW + 0.03, waist], [0.0, waist]]
      .map(([r, y]) => new THREE.Vector2(r, y));
    const hips = add(new THREE.LatheGeometry(hp, 48), B); hips.scale.z = depth + 0.02;
    if (state.bottom === "skirt") cone(hipW + 0.04, hipW + 0.42, waist, 1.05, B, 0, 0, false, 0.8);
    if (state.bottom === "jeans" || state.bottom === "wide")
      cone(hipW + 0.035, hipW + 0.035, waist, waist - 0.1, mat(shade(bottom, -0.18)), 0, 0, false, depth + 0.03);
  } else {
    cone(hipW, hipW + 0.55, waist + 0.15, 0.95, T, 0, 0, false, 0.82); // юбка платья
    cone(hipW + 0.01, hipW + 0.01, waist + 0.2, waist + 0.08, mat(shade(top, -0.12)), 0, 0, false, depth + 0.02);
  }
  if (["tshirt", "long", "sweater", "hoodie"].includes(state.top)) // низ кофты чуть шире — «подол»
    cone(hipW + 0.04, hipW + 0.06, waist + 0.08, waist - 0.12, state.top === "sweater" ? mat(shade(top, -0.1)) : T, 0, 0, false, depth + 0.04);

  /* --- руки вдоль тела, кулачки --- */
  const sleeve = { tshirt: "short", dress: "short" }[state.top] || "long";
  for (const sx of [-1, 1]) {
    const sh = [(hipW - 0.02) * sx, shoulder - 0.12, 0], hand = [(hipW + 0.22) * sx, crotch + 0.32, 0.12];
    limb(sh, hand, 0.27, S);
    add(sph(1), S, [hand[0] + 0.02 * sx, hand[1] - 0.18, hand[2] + 0.04], { scale: [0.3, 0.33, 0.32] });
    if (sleeve === "short") limb(sh, [(hipW + 0.1) * sx, 2.45, 0.05], 0.33, T);
    else {
      limb(sh, [hand[0], hand[1] + 0.12, hand[2]], 0.32, T);
      cone(0.34, 0.34, hand[1] + 0.32, hand[1] + 0.12, mat(shade(top, -0.08)), hand[0], hand[2]); // манжета
    }
  }

  /* --- детали верха --- */
  const dark = mat(shade(top, -0.15)), white = mat("#f7f5f0");
  const chestZ = hipW * depth; // передняя поверхность груди
  if (state.top === "tshirt" || state.top === "dress") cone(0.62, 0.68, shoulder + 0.22, shoulder + 0.1, dark, 0, 0, false, 0.8);
  if (state.top === "sweater" || state.top === "long") cone(0.6, 0.66, shoulder + 0.3, shoulder + 0.08, state.top === "sweater" ? dark : T, 0, 0, false, 0.85);
  if (state.top === "hoodie") {
    const hood = add(new THREE.TorusGeometry(0.78, 0.34, 16, 40), T, [0, shoulder + 0.18, -0.5], { rot: [Math.PI / 2 - 0.25, 0, 0] });
    hood.scale.set(1.15, 1, 1);
    add(new RoundedBoxGeometry(1.25, 0.55, 0.16, 3, 0.07), dark, [0, crotch + 0.62, chestZ - 0.01]);
    for (const sx of [-1, 1]) limb([0.22 * sx, shoulder + 0.05, chestZ - 0.08], [0.25 * sx, 2.55, chestZ + 0.02], 0.045, white);
  }
  if (state.top === "shirt" || state.top === "jacket") {
    const collarM = state.top === "shirt" ? T : white;
    for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.46, 0.12, 0.4), collarM, [0.3 * sx, shoulder + 0.14, 0.36], { rot: [0.5, 0, -0.5 * sx] });
  }
  if (state.top === "shirt") {
    for (let i = 0; i < 4; i++) add(sph(0.06, 10, 8), mat(shade(top, -0.3)), [0, shoulder - 0.2 - i * 0.36, chestZ + 0.005]);
    for (const sx of [-1, 1]) add(new RoundedBoxGeometry(0.38, 0.32, 0.06, 2, 0.03), dark, [0.48 * sx, 2.75, chestZ - 0.04]); // карманы
  }
  if (state.top === "jacket") {
    const tee = add(new THREE.CylinderGeometry(0.42, 0.6, 1.4, 24, 1, false, -0.65, 1.3), white, [0, 2.7, 0.02]);
    tee.scale.z = 1.12;
    for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.18, 1.0, 0.06), dark, [0.42 * sx, 2.75, chestZ - 0.05], { rot: [-0.15, 0, 0.16 * sx] });
  }

  /* --- голова (без шеи — садится прямо на плечи) --- */
  add(headGeo(1), S, [0, H.y, 0]);
  for (const sx of [-1, 1]) add(sph(1), S, [H.a * 0.97 * sx, H.y - 0.22, -0.05], { scale: [0.2, 0.36, 0.22] });
  buildFace(skin, hair);
  buildHair(HAIR, hair);
  buildAcc(acc, hair);
  if (state.pet !== "none") buildPet();
}

/* ---------- обувь: крупная, как у наших фигурок ---------- */
function buildShoe(x, m, kind) {
  const sole = mat("#f3f1ec"), z = 0.16;
  if (kind === "sneakers") {
    add(new RoundedBoxGeometry(0.86, 0.2, 1.3, 3, 0.09), sole, [x, 0.1, z]);
    add(new RoundedBoxGeometry(0.8, 0.46, 1.18, 4, 0.22), m, [x, 0.38, z - 0.02]);
    add(new RoundedBoxGeometry(0.5, 0.06, 0.5, 2, 0.03), mat(shade(col("cloth", state.shoesC).hex, -0.12)), [x, 0.6, z + 0.2], { rot: [-0.35, 0, 0] });
  } else if (kind === "boots") {
    add(new RoundedBoxGeometry(0.88, 0.18, 1.28, 3, 0.08), mat(shade(col("cloth", state.shoesC).hex, -0.25)), [x, 0.09, z]);
    add(new RoundedBoxGeometry(0.82, 0.5, 1.2, 4, 0.22), m, [x, 0.4, z]);
    cone(0.44, 0.44, 1.0, 0.45, m, x, 0.02);
  } else {
    add(new RoundedBoxGeometry(0.72, 0.32, 1.16, 4, 0.15), m, [x, 0.16, z]);
  }
}

/* ---------- лицо: круглые глаза-диски пониже, носик-треугольник, тонкие брови, без рта ---------- */
const EYE = { x: 0.82, y: H.y - 0.3, r: 0.4 };
function buildFace(skin, hair) {
  const eyeM = mat("#141113", { rough: 0.12, rawHex: "#e4e0da" });
  const hiM = mat("#ffffff", { rough: 0.2 });
  const disc = new THREE.CylinderGeometry(EYE.r, EYE.r, 0.12, 40).rotateX(Math.PI / 2);
  for (const sx of [-1, 1]) {
    const x = EYE.x * sx;
    onHead(disc, eyeM, x, EYE.y, 1, 0.0);
    if (!RAW) onHead(sph(0.08, 12, 10), hiM, x + 0.13, EYE.y + 0.15, 1, 0.08);
    // брови — тонкая дуга, к переносице чуть ниже
    const bm = mat(state.hair === "bald" ? shade(skin, -0.35) : shade(hair, -0.05), { rawHex: RAW_HEX });
    const br = onHead(new THREE.TorusGeometry(0.42, 0.035, 6, 20, 1.15), bm, 0.8 * sx, EYE.y + 0.32, 1, 0.0);
    br.rotateZ(Math.PI / 2 - 0.575 + 0.12 * sx);
  }
  // носик — маленькая трёхгранная пирамидка
  const nose = onHead(new THREE.ConeGeometry(0.11, 0.24, 3).rotateX(Math.PI / 2), mat(shade(skin, -0.03)), 0, EYE.y - 0.12, 1, 0.08);
  nose.rotateZ(Math.PI);

  const f = state.face;
  if (f.includes("blush") && !RAW)
    for (const sx of [-1, 1]) onHead(new THREE.CircleGeometry(0.26, 24), mat("#f19bb2", { opacity: 0.5 }), 1.0 * sx, EYE.y - 0.58, 1, 0.012);
  if (f.includes("freckles") && !RAW)
    for (const sx of [-1, 1]) for (const [dx, dy] of [[0, 0], [0.16, 0.08], [0.1, -0.12], [-0.12, -0.06], [0.24, -0.04]])
      onHead(sph(0.035, 8, 6), mat("#a0613f"), (0.78 + dx) * sx, EYE.y - 0.55 + dy, 1, 0.005);
  const beardHex = state.hair === "bald" ? "#3b2b22" : hair;
  const BM = mat(beardHex, { double: true, rough: 0.6 });
  if (f.includes("stubble") && !f.includes("beard"))
    shell(1.012, mat(shade(skin, -0.12), { double: true }), 0.1 * Math.PI, 0.8 * Math.PI, 0.64 * Math.PI, 0.36 * Math.PI);
  if (f.includes("beard")) {
    shell(1.045, BM, 0.04 * Math.PI, 0.92 * Math.PI, 0.66 * Math.PI, 0.34 * Math.PI);
    add(sph(1), BM, [0, CHIN + 0.12, H.c * 0.62], { scale: [0.75, 0.3, 0.45] });
  }
  if (f.includes("mous") || f.includes("beard"))
    for (const sx of [-1, 1]) {
      const m = onHead(new THREE.CapsuleGeometry(0.08, 0.3, 4, 10), BM, 0.2 * sx, EYE.y - 0.42, 1, 0.05);
      m.rotateZ(Math.PI / 2 - 0.3 * sx);
    }
}

/* ---------- причёски: объёмные, с крупными прядями ---------- */
function buildHair(M, hex) {
  const h = state.hair, PI = Math.PI;
  if (h === "bald") return;
  const cap = (k = 1.08, len = 0.5, tilt = -0.38) => shell(k, M, 0, 2 * PI, 0, len * PI, tilt);
  const sides = (to, k = 1.1) => { const gap = 0.7 * PI; return shell(k, M, 0.5 * PI + gap / 2, 2 * PI - gap, 0.16 * PI, to * PI); };
  const lock = (p, s, r) => add(sph(1, 24, 16), M, p, { scale: s, rot: r });
  /* пробор сбоку и большая волна надо лбом — как на наших моделях */
  const sidePart = (k = 1.1) => {
    const [x1, y1, z1] = surf(-0.45, 0.85, 0.55, k), [x2, y2, z2] = surf(0.55, 0.75, 0.6, k);
    lock([x1, y1, z1], [0.75, 0.42, 0.5], [0.55, 0, 0.55]);
    lock([x2, y2, z2], [1.15, 0.48, 0.55], [0.55, 0, -0.5]);
  };

  if (h === "buzz") { cap(1.03, 0.5, -0.32); return; }
  if (h === "short" || h === "quiff") {
    cap(1.08, 0.5, -0.42);
    shell(1.075, M, 0.5 * PI + 0.55 * PI, 0.9 * PI, 0.28 * PI, 0.3 * PI); // затылок
    for (const sx of [-1, 1]) shell(1.07, M, sx < 0 ? 0.03 * PI : 0.67 * PI, 0.3 * PI, 0.3 * PI, 0.18 * PI); // виски
    if (h === "quiff") { // зачёс вверх-назад
      lock(surf(0.1, 0.9, 0.45, 1.12), [1.25, 0.5, 0.7], [0.45, 0, 0.12]);
      lock(surf(-0.5, 0.85, 0.3, 1.1), [0.7, 0.4, 0.7], [0.3, 0, 0.4]);
    } else for (let i = -2; i <= 2; i++) lock(surf(i * 0.3, 0.72, 0.62, 1.08), [0.36, 0.26, 0.3], [0.5, 0, -i * 0.18]);
    return;
  }
  if (h === "bob" || h === "bobB" || h === "long" || h === "longB") {
    cap(1.11, 0.48, -0.12);
    sides(h.startsWith("bob") ? 0.6 : 0.66);
    if (h.endsWith("B")) shell(1.12, M, 0.5 * PI - 0.36 * PI, 0.72 * PI, 0.08 * PI, 0.27 * PI); // чёлка
    else sidePart(1.12);
    if (h.startsWith("long")) {
      // сзади — мягкая волна до лопаток, по бокам — волнистые пряди на плечи
      lock([0, H.y - 1.35, -0.62], [1.68, 1.85, 0.9], [0.08, 0, 0]);
      for (const sx of [-1, 1]) {
        limb([1.5 * sx, H.y - 0.6, 0.15], [1.42 * sx, CHIN - 0.25, 0.32], 0.36, M);
        limb([1.42 * sx, CHIN - 0.25, 0.32], [1.22 * sx, CHIN - 0.75, 0.38], 0.3, M);
      }
    }
    return;
  }
  if (h === "pony" || h === "bun") {
    cap(1.07, 0.56, -0.15);
    if (h === "pony") {
      add(sph(0.34), M, [0, H.y + 0.8, -1.5]);
      const t = limb([0, H.y + 0.7, -1.7], [0, H.y - 1.7, -1.9], 0.44, M);
      t.scale.set(1, 1, 0.8);
      add(new THREE.TorusGeometry(0.3, 0.08, 10, 24), mat(col("cloth", state.accC).hex), [0, H.y + 0.78, -1.58], { rot: [1.2, 0, 0] });
    } else {
      add(sph(0.78), M, [0, H.y + H.b + 0.4, -0.45]);
      add(new THREE.TorusGeometry(0.52, 0.11, 10, 28), M, [0, H.y + H.b + 0.1, -0.38], { rot: [PI / 2 - 0.3, 0, 0] });
    }
    sidePart(1.08);
    return;
  }
  if (h === "curly") {
    cap(1.06, 0.42, -0.3);
    const g = sph(1, 16, 12);
    for (let th = 0.05; th <= 0.68; th += 0.08) {
      const ring = Math.max(1, Math.round(28 * Math.sin(th * PI)));
      for (let i = 0; i < ring; i++) {
        const ph = (i / ring) * 2 * PI + th * 3;
        const fx = Math.cos(ph), fz = Math.sin(ph);
        if (fz > 0.35 && th > 0.34) continue; // лицо открыто
        const s = Math.sin(th * PI);
        add(g, M, surf(-fx * s, Math.cos(th * PI), fz * s, 1.12), { scale: [0.38, 0.38, 0.38], shadow: false });
      }
    }
  }
}

/* ---------- аксессуары ---------- */
function buildAcc(accHex) {
  const A = state.acc, PI = Math.PI;
  const AM = mat(accHex), dark = mat("#231f22", { rough: 0.35 });
  if (A.includes("glasses") || A.includes("sun")) {
    const sun = A.includes("sun");
    const frame = sun ? dark : mat(accHex === "#f7f5f0" ? "#231f22" : accHex, { rough: 0.35 });
    for (const sx of [-1, 1]) {
      onHead(new THREE.TorusGeometry(EYE.r + 0.1, 0.055, 10, 36), frame, EYE.x * sx, EYE.y, 1, 0.12);
      if (sun) onHead(new THREE.CircleGeometry(EYE.r + 0.1, 36), mat("#1d1a1c", { rough: 0.1, opacity: 0.92 }), EYE.x * sx, EYE.y, 1, 0.13);
      limb([(EYE.x + 0.48) * sx, EYE.y + 0.05, headZ(EYE.x + 0.48, EYE.y) + 0.06], [H.a * 1.0 * sx, EYE.y + 0.1, -0.3], 0.04, frame);
    }
    onHead(new THREE.CapsuleGeometry(0.04, 0.2, 4, 8), frame, 0, EYE.y + 0.12, 1, 0.14).rotateZ(PI / 2);
  }
  if (A.includes("cap")) {
    shell(1.12, mat(accHex, { double: true }), 0, 2 * PI, 0, 0.42 * PI, -0.14);
    const v = add(new THREE.CylinderGeometry(1.2, 1.2, 0.09, 40, 1, false, -0.55, 1.1), AM, surf(0, 0.55, 0.8, 1.0));
    v.rotation.x = 0.16; v.scale.set(1.25, 1, 1.25);
    add(sph(0.13, 12, 10), AM, [0, H.y + H.b * 1.12 + 0.02, -0.3]);
  }
  if (A.includes("beanie")) {
    shell(1.14, mat(accHex, { double: true }), 0, 2 * PI, 0, 0.42 * PI, -0.2);
    const band = add(new THREE.TorusGeometry(1, 0.18, 12, 48), mat(shade(accHex, -0.08)), [0, H.y + 0.72, -0.22], { rot: [PI / 2 - 0.2, 0, 0] });
    band.scale.set(H.a * 1.07, H.c * 1.07, 1);
    add(sph(0.38), mat(shade(accHex, 0.15)), [0, H.y + H.b * 1.14 + 0.2, -0.45]);
  }
  if (A.includes("phones")) {
    const band = add(new THREE.TorusGeometry(H.a * 1.14, 0.11, 10, 48, PI), AM, [0, H.y - 0.15, -0.1]);
    band.scale.set(1, (H.b * 1.06 + 0.15) / (H.a * 1.14), 1);
    for (const sx of [-1, 1]) add(new THREE.CylinderGeometry(0.46, 0.46, 0.32, 32), AM, [H.a * 1.08 * sx, H.y - 0.2, -0.1], { rot: [0, 0, PI / 2] });
  }
  if (A.includes("bow")) {
    const bm = mat(accHex), [x, y, z] = surf(0.55, 0.75, 0.45, 1.14);
    for (const sx of [-1, 1]) add(new THREE.ConeGeometry(0.32, 0.6, 20), bm, [x + 0.32 * sx, y, z], { rot: [0, 0, -sx * PI / 2] });
    add(sph(0.15), bm, [x, y, z + 0.02]);
  }
  if (A.includes("bag")) {
    const strap = add(new THREE.TorusGeometry(1.25, 0.045, 8, 48), AM, [0, 2.55, 0]);
    strap.rotation.set(0, 0, 0.75); strap.scale.set(0.9, 1, 0.76);
    add(new RoundedBoxGeometry(0.7, 0.55, 0.26, 3, 0.1), AM, [-1.12, 1.85, 0.3]);
  }
  if (A.includes("flowers")) {
    const hx = BODY.hipW + 0.25, hy = BODY.crotch + 0.05, hz = 0.75;
    add(new THREE.ConeGeometry(0.45, 1.0, 20, 1, true), mat("#f3e6d4", { double: true }), [hx, hy + 0.3, hz], { rot: [0.25, 0, PI] });
    const fl = ["#f28bab", "#ffffff", "#f7c84b", "#e8668f", "#c9b6ec"];
    [[0, 0.9, 0], [-0.22, 0.8, 0.12], [0.22, 0.8, 0.1], [0.05, 0.78, -0.2], [-0.13, 0.72, -0.13]].forEach(([dx, dy, dz], i) =>
      add(sph(0.18, 14, 10), mat(fl[i]), [hx + dx, hy + dy, hz + dz]));
    add(sph(0.12, 10, 8), mat("#6da15f"), [hx + 0.27, hy + 0.66, hz - 0.05]);
  }
  if (A.includes("keychain")) {
    const metal = mat("#c9c9cf", { rough: 0.25, metal: 0.9, keep: true });
    const top = H.y + H.b * (["cap", "beanie"].some(a => A.includes(a)) ? 1.14 : 1.0) + (state.hair === "bun" ? 0.95 : 0.05);
    add(new THREE.TorusGeometry(0.13, 0.035, 8, 20), metal, [0, top + 0.08, 0], { rot: [0, PI / 2, 0] });
    add(new THREE.TorusGeometry(0.44, 0.045, 8, 40), metal, [0, top + 0.6, 0], { rot: [0, PI / 2, 0] });
  }
}

/* ---------- питомец (в том же стиле: большая голова-«кубик», глаза-диски) ---------- */
function buildPet() {
  const c = col("pet", state.petC).hex, M = mat(c), D = mat(shade(c, -0.12));
  const eye = mat("#141113", { rough: 0.12, rawHex: "#e4e0da" });
  const g = new THREE.Group(); g.position.set(1.95, 0, 0.85); g.rotation.y = -0.4; G.add(g);
  const P = { parent: g };
  const head = new RoundedBoxGeometry(1.05, 0.88, 0.9, 5, 0.36);
  const disc = new THREE.CylinderGeometry(0.11, 0.11, 0.05, 20).rotateX(Math.PI / 2);
  if (state.pet === "cat") {
    add(sph(1), M, [0, 0.45, -0.05], { ...P, scale: [0.48, 0.5, 0.45] });
    add(head, M, [0, 1.25, 0.1], P);
    for (const sx of [-1, 1]) {
      add(new THREE.ConeGeometry(0.18, 0.34, 4), M, [0.32 * sx, 1.8, 0.08], { ...P, rot: [0, Math.PI / 4, -0.3 * sx] });
      add(disc, eye, [0.24 * sx, 1.22, 0.56], P);
      add(sph(0.13, 12, 10), M, [0.2 * sx, 0.12, 0.35], P);
    }
    add(new THREE.ConeGeometry(0.06, 0.1, 3).rotateX(-Math.PI / 2), mat("#e88a9e"), [0, 1.1, 0.58], { ...P, rot: [0, 0, Math.PI] });
    limb([0.25, 0.22, -0.4], [0.6, 0.85, -0.5], 0.09, M, g);
  } else {
    add(sph(1), M, [0, 0.45, -0.1], { ...P, scale: [0.46, 0.48, 0.58] });
    add(head, M, [0, 1.2, 0.12], P);
    add(new RoundedBoxGeometry(0.46, 0.32, 0.32, 3, 0.12), M, [0, 1.05, 0.62], P);
    add(sph(0.08, 10, 8), mat("#141113", { rawHex: "#e4e0da" }), [0, 1.17, 0.79], P);
    for (const sx of [-1, 1]) {
      add(sph(1), D, [0.56 * sx, 1.1, 0.05], { ...P, scale: [0.13, 0.38, 0.24], rot: [0, 0, 0.2 * sx] });
      add(disc, eye, [0.25 * sx, 1.32, 0.57], P);
      add(sph(0.13, 12, 10), M, [0.2 * sx, 0.12, 0.35], P);
    }
    limb([0, 0.5, -0.65], [0, 0.9, -0.95], 0.09, M, g);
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
