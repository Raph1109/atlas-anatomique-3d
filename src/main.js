// Atlas anatomique 3D — visionneuse Three.js des modèles Z-Anatomy / BodyParts3D
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { computeBoundsTree, disposeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh';

// BVH = arbre de volumes englobants : rend le "picking" (raycast) rapide sur ~3,5 M triangles
THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;
THREE.Mesh.prototype.raycast = acceleratedRaycast;

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = (s) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// ---------- Couches (systèmes) ----------
const LAYERS = [
  ['peau', 'Peau et régions', 'Tégumentaire', false],
  ['squelette', 'Squelette', 'Locomoteur', true],
  ['articulations', 'Articulations et ligaments', 'Locomoteur', false],
  ['muscles', 'Muscles et tendons', 'Locomoteur', false],
  ['fascias', 'Fascias et gaines', 'Locomoteur', false],
  ['insertions', 'Insertions musculaires', 'Locomoteur', false],
  ['coeur', 'Cœur', 'Cardiovasculaire', true],
  ['arteres', 'Artères', 'Cardiovasculaire', true],
  ['veines', 'Veines', 'Cardiovasculaire', true],
  ['lymphatique', 'Système lymphatique', 'Lymphatique', false],
  ['snc', 'Encéphale et moelle', 'Nerveux', false],
  ['nerfs', 'Nerfs périphériques', 'Nerveux', true],
  ['sens', 'Organes des sens', 'Nerveux', false],
  ['digestif', 'Digestif', 'Viscères', true],
  ['respiratoire', 'Respiratoire', 'Viscères', true],
  ['urinaire', 'Urinaire', 'Viscères', true],
  ['genital', 'Génital', 'Viscères', true],
  ['endocrine', 'Endocrinien', 'Viscères', true],
  ['cavites', 'Cavités et séreuses', 'Viscères', false],
];
const PRESETS = {
  'Squelette': ['squelette', 'articulations'],
  'Muscles': ['squelette', 'muscles'],
  'Circulation': ['squelette', 'coeur', 'arteres', 'veines'],
  'Nerveux': ['squelette', 'snc', 'nerfs', 'sens'],
  'Viscères': ['squelette', 'digestif', 'respiratoire', 'urinaire', 'genital', 'endocrine', 'coeur', 'cavites'],
  'Lymphe': ['squelette', 'lymphatique', 'veines'],
  'Peau': ['peau'],
};
const L = {}; // état par couche
for (const [key, label, group, on] of LAYERS) L[key] = { key, label, group, visible: on, opacity: 1, loaded: false, loading: null, root: null, count: 0 };

let META = [], DEFS = null;
// Couleurs « d'atlas » par couche (conventions : artères rouges, veines bleues, nerfs jaunes, lymphe verte)
const PAL = { peau: '#e0b89a', squelette: '#ddcfae', articulations: '#d8cfb2', muscles: '#b04a40', fascias: '#ddd6c8', insertions: '#c23b2c',
  coeur: '#b2413a', arteres: '#cc2f2b', veines: '#3b5fb3', lymphatique: '#57a65a', snc: '#e3c7a6', nerfs: '#f0cf3c', sens: '#d6996b',
  digestif: '#c98170', respiratoire: '#dc8f9a', urinaire: '#b9865a', genital: '#c98aa2', endocrine: '#8e6bb8', cavites: '#cfc3b5' };
// Rendu « planche d'atlas » réaliste : couleur, transparence, rugosité et vernis (organes humides) par structure.
// [motif sur le nom anglais, couleur, options] ; le premier motif qui correspond l'emporte.
const LOOKS = [
  // Sinus paranasaux (cavités aériennes) et replis péritonéaux : translucides pour ne pas masquer ce qu'ils entourent
  [/sinus of (frontal|sphenoid) bone|maxillary sinus|ethmoidal cells/, '#efe6d2', { op: 0.45, rough: 0.5 }],
  [/greater omentum|lesser omentum|mesocolon|mesentery/, '#f1dcae', { op: 0.3, rough: 0.6 }],
  // Femme (Human Reference Atlas)
  [/^skin \(female\)/, '#e9bda4', { op: 0.12, rough: 0.6 }],
  [/cervix of uterus|external os|internal os/, '#d79a8f', { rough: 0.4, coat: 0.5 }],
  [/(wall|body|fundus|horn|isthmus) of uterus$/, '#c9837a', { rough: 0.4, coat: 0.5 }],
  [/uterine tube|uterine ostium/, '#d8958a', { rough: 0.4, coat: 0.5 }],
  [/^ovary/, '#e6cdb5', { rough: 0.5, coat: 0.4 }],
  [/adipose tissue of breast/, '#f0d6a0', { op: 0.3, rough: 0.6 }],
  [/suspensory ligaments of breast/, '#f2ead8', { op: 0.5 }],
  [/lobes of mammary gland/, '#e3a7a0', { coat: 0.4 }],
  [/lactiferous/, '#f3e2c0', { coat: 0.4 }],
  [/^areola/, '#b97761', { rough: 0.55 }],
  [/^nipple/, '#a8634f', { rough: 0.55 }],
  [/fibrous capsule of kidney/, '#c9a890', { op: 0.25, rough: 0.3, coat: 0.6 }],
  [/^renal cortex/, '#8c3a2e', { op: 0.35, rough: 0.4, coat: 0.5 }],
  [/renal pyramids/, '#a54a3c', { rough: 0.45 }],
  [/renal columns/, '#9a4436', { rough: 0.45 }],
  [/renal sinus/, '#efd9a8', { op: 0.45 }],
  [/calyces|renal papillae/, '#e8cfa6', { coat: 0.4 }],
  [/(apex and body|fundus|neck) of urinary bladder/, '#d9a68c', { op: 0.5, rough: 0.45, coat: 0.5 }],
  [/trigone of urinary bladder|ureteric orifice/, '#c98a76', { rough: 0.45 }],
  // Œil
  [/^cornea/, '#dfeaf0', { op: 0.16, rough: 0.04, coat: 1 }],
  [/anterior chamber|posterior chamber/, '#d6e6ee', { op: 0.05, rough: 0.05 }],
  [/(anterior|posterior) segment of eyeball/, '#e6eef0', { op: 0.04, rough: 0.1 }],
  [/^lens$/, '#eadba8', { op: 0.42, rough: 0.08, coat: 1 }],
  [/vitreous/, '#e4ece6', { op: 0.1, rough: 0.05 }],
  [/^iris/, '#6a4a2c', { rough: 0.75 }],
  [/^sclera/, '#f2ede4', { rough: 0.38, coat: 0.6 }],
  [/^retina/, '#b44a36', { rough: 0.6 }],
  [/zonular/, '#ece5d2', { op: 0.55 }],
  [/suspensory ligament of eyeball/, '#e6ddca', { op: 0.6 }],
  [/lacrimal gland/, '#d6a38c', { coat: 0.4 }],
  [/lacrimal|nasolacrimal/, '#e2bea7', { coat: 0.3 }],
  // Oreille
  [/tympanic membrane/, '#e8d3c2', { op: 0.6, rough: 0.2, coat: 0.6 }],
  [/^(malleus|incus|stapes)$/, '#eee5cf', { rough: 0.55 }],
  [/^cochlea$/, '#bfa6cb', { rough: 0.45 }],
  [/^vestibule$/, '#c9b1cf', { rough: 0.45 }],
  [/auditory tube/, '#d99d90', { coat: 0.4 }],
  [/auricle|helix|tragus|concha|cymba/, '#e9bda4', { rough: 0.55 }],
  // Cœur
  [/leaflet|cusp|chordae/, '#efe4cb', { rough: 0.45, coat: 0.3 }],
  [/papillary muscle/, '#a9443b', { coat: 0.3 }],
  [/^(left|right) (atrium|ventricle)/, '#9b3a32', { rough: 0.5, coat: 0.45 }],
  // Digestif
  [/liver/, '#7f3427', { rough: 0.45, coat: 0.6 }],
  [/gallbladder/, '#5c7a3c', { rough: 0.35, coat: 0.7 }],
  [/bile duct|cystic duct|hepatic duct/, '#8f9c4c', { coat: 0.5 }],
  [/pancreatic duct/, '#cda758', { coat: 0.4 }],
  [/pancrea/, '#e0b07a', { rough: 0.6, coat: 0.3 }],
  [/mucosa of stomach/, '#c46e60', { coat: 0.7 }],
  [/stomach/, '#c77d6a', { rough: 0.45, coat: 0.6 }],
  [/oesophagus|esophagus/, '#bd6e5f', { coat: 0.5 }],
  [/duodenum|jejunum|ileum/, '#c98473', { rough: 0.45, coat: 0.6 }],
  [/taenia/, '#ead9c0', { coat: 0.4 }],
  [/colon|caecum|cecum|rectum|appendix/, '#b97d64', { rough: 0.45, coat: 0.55 }],
  [/^tongue/, '#c45f58', { rough: 0.6, coat: 0.5 }],
  [/gingiva/, '#d98a85', { coat: 0.5 }],
  [/parotid duct|submandibular duct/, '#e9d1a2', { coat: 0.3 }],
  [/parotid|submandibular gland|sublingual gland/, '#dfb48d', { rough: 0.65 }],
  [/palate|uvula|pharynx/, '#d4857a', { coat: 0.5 }],
  // Urinaire et génital
  [/^kidney/, '#8c3a2e', { rough: 0.4, coat: 0.6 }],
  [/renal pelvis|calyx|calices/, '#e4c49a', { coat: 0.4 }],
  [/ureter/, '#dfc097', { coat: 0.4 }],
  [/urinary bladder/, '#d9a68c', { rough: 0.45, coat: 0.5 }],
  [/urethra/, '#d99b8b', { coat: 0.4 }],
  [/^testis/, '#ddd8d6', { rough: 0.35, coat: 0.6 }],
  [/epididymis/, '#c98c7c', { coat: 0.4 }],
  [/ductus deferens|ejaculatory duct/, '#e6d4b6', { coat: 0.3 }],
  [/seminal gland|seminal vesicle/, '#d8b38a', { coat: 0.4 }],
  [/prostate/, '#c78f70', { coat: 0.4 }],
  [/corpus cavernosum/, '#bf7774', { coat: 0.3 }],
  [/corpus spongiosum|glans/, '#d2908a', { coat: 0.4 }],
  // Respiratoire
  [/lobe of (left|right) lung|^(left|right) lung/, '#d98f94', { rough: 0.55, coat: 0.35 }],
  [/bronch|trachea/, '#e7dcc8', { rough: 0.5, coat: 0.3 }],
  [/epiglottis/, '#e8d7a2', { coat: 0.3 }],
  [/thyroid cartilage|cricoid|arytenoid|corniculate|cuneiform cartilage|septal cartilage|alar cartilage|nasal cartilage/, '#cddfe3', { rough: 0.4, coat: 0.3 }],
  [/mucosa of nasal/, '#d98f88', { coat: 0.5 }],
];
const WET = new Set(['coeur', 'digestif', 'respiratoire', 'urinaire', 'genital', 'endocrine', 'sens', 'cavites']);
function lookFor(m) {
  const n = m.en.toLowerCase();
  let hex = PAL[m.layer] || '#bbbbbb', o = {};
  const hit = LOOKS.find(([re]) => re.test(n));
  if (hit) { hex = hit[1]; o = hit[2]; }
  else if (/tendon|aponeuros|retinacul/.test(n)) hex = '#e6dcc4';
  else if (/cartilag|meniscus|disc\b|disk/.test(n)) hex = '#a8c9d3';
  else if (/white matter/.test(n)) hex = '#f1ede4';
  else if (/vein|venous|sinus/.test(n) && m.layer !== 'arteres') hex = '#3b5fb3';
  else if (/lymph node|node\b/.test(n) && m.layer === 'lymphatique') hex = '#7cc47a';
  // légère variation par structure pour distinguer deux voisines de même couleur
  const h = ((m.id * 2654435761) >>> 0) / 4294967296;
  const color = new THREE.Color(hex).offsetHSL(0, 0, (h - 0.5) * (hit ? 0.05 : 0.09));
  const wet = WET.has(m.layer) || ['arteres', 'veines'].includes(m.layer);
  return { color, op: o.op ?? 1, rough: o.rough ?? (m.layer === 'squelette' ? 0.68 : wet ? 0.5 : 0.62), coat: o.coat ?? (wet ? 0.3 : 0) };
}
const bodyMeshes = new Map();
let meshById = bodyMeshes; // structures actives : corps entier, ou onglet focus
const hidden = new Set();
let isolated = null, selected = null;

// ---------- Scène ----------
const canvas = $('#c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.localClippingEnabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
const scene = new THREE.Scene();
// Éclairage d'ambiance « studio » (reflets doux sur les surfaces humides) + lumières attachées à la caméra
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.3;
const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 50);
camera.position.set(0, 1.1, 3.4);
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 1.0, 0);
controls.enableDamping = true;
controls.minDistance = 0.05;
controls.zoomSpeed = 1.5; // molette / pavé tactile 1,5 × plus rapide (défaut 1)
scene.add(new THREE.HemisphereLight(0xffffff, 0x404858, 0.75));
const key = new THREE.DirectionalLight(0xfff6ec, 1.7); key.position.set(1, 2, 3); camera.add(key); scene.add(camera);
const fill = new THREE.DirectionalLight(0xffffff, 0.5); fill.position.set(-2, -1, -1); camera.add(fill);
// Blender est en Z vers le haut, Three.js en Y vers le haut : on fait pivoter la racine de -90° autour de X.
const body = new THREE.Group(); body.rotation.x = -Math.PI / 2; scene.add(body);

// Plan de coupe
const clipPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1.0);
const clip = { axis: 'none', value: 0.5, flip: false };
// Les bornes du curseur suivent ce qui est affiché (corps entier ou partie isolée), pas le corps complet.
function clipRange(axis) {
  const box = new THREE.Box3();
  for (const o of meshById.values()) {
    if (!o.parent || !o.parent.visible) continue;
    if (!o.userData.box) o.userData.box = new THREE.Box3().setFromObject(o);
    box.union(o.userData.box);
  }
  if (box.isEmpty()) return [0, 1];
  const k = { axial: 'y', coronal: 'z', sagittal: 'x' }[axis] || 'y';
  const pad = (box.max[k] - box.min[k]) * 0.01;
  return [box.min[k] - pad, box.max[k] + pad];
}
function updateClip() {
  const [a, b] = clip.axis === 'none' ? [0, 1] : clipRange(clip.axis);
  const d = a + (b - a) * clip.value;
  const n = { axial: [0, -1, 0], coronal: [0, 0, -1], sagittal: [-1, 0, 0] }[clip.axis] || [0, -1, 0];
  clipPlane.normal.set(...n).multiplyScalar(clip.flip ? -1 : 1);
  clipPlane.constant = clip.flip ? -d : d;
  const planes = clip.axis === 'none' ? [] : [clipPlane];
  const cut = clip.axis !== 'none';
  for (const m of meshById.values()) {
    m.material.clippingPlanes = planes;
    if (cut !== ('CUT' in (m.material.defines || {}))) { m.material.defines = cut ? { CUT: '' } : {}; m.material.needsUpdate = true; }
  }
}

// La zone vraiment libre de l'écran (entre le panneau des couches et la fiche) : on y recentre l'image
// avec setViewOffset, qui décale la projection sans déplacer la caméra.
const free = { w: 1, h: 1 };
function updateOffset() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  let left = 0, right = w, top = 0, bottom = h;
  if (w > 760) {
    left = $('#side').getBoundingClientRect().right;
    const info = $('#info');
    if (!info.hidden) right = info.getBoundingClientRect().left;
  }
  // ni sous la barre de recherche, ni sous la barre d'onglets (en haut ou en bas selon la largeur)
  for (const el of [$('#searchbox'), $('#tabs')]) {
    const r = el.getBoundingClientRect(); if (!r.height) continue;
    if (r.top + r.height / 2 < h / 2) top = Math.max(top, r.bottom + 6); else bottom = Math.min(bottom, r.top - 6);
  }
  free.w = Math.max(right - left, 200); free.h = Math.max(bottom - top, 200); free.H = h;
  const dx = (left + right) / 2 - w / 2, dy = (top + bottom) / 2 - h / 2;
  camera.setViewOffset(w, h, -dx, -dy, w, h);
  camera.updateProjectionMatrix();
}
function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; updateOffset();
}
new ResizeObserver(resize).observe(canvas);
// les polices Web changent la hauteur des barres : on recalcule la zone libre une fois chargées
document.fonts?.ready.then(() => { updateOffset(); scheduleFrame(); });

function setBg() {
  const dark = document.documentElement.dataset.theme === 'dark' || (document.documentElement.dataset.theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  scene.background = new THREE.Color(dark ? 0x101418 : 0xe9e6df);
}
setBg(); matchMedia('(prefers-color-scheme: dark)').addEventListener('change', setBg);
new MutationObserver(setBg).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

// ---------- Chargement ----------
const BLOB = {"arteres": "379fe9dde4cb3e71c1ff6396d8a618ba", "articulations": "ee6400fa3cbaced00717f94d4de9c893", "cavites": "037e0b2b65f132385142c6ffa526582f", "coeur": "3515b56479ed8b190eb5216e2a81289b", "digestif": "2311c7e828580ceb36b00e5475450915", "endocrine": "aa68fc9fc7dd103408d15d5071c69251", "fascias": "07837b3be1056fd083a2fd23e65282aa", "genital": "525fcafaf77cfe1bdc90280daba5b36b", "insertions": "741c13ed695469e7e46b772695955752", "lymphatique": "17b9f82546e1679d274a58c15bf75b7b", "muscles": "4652a174f506b8c476f09e45fc2ef577", "nerfs": "5552203dc7288e2f93fd17cc4043ba61", "peau": "5c4448b7d99f8922eece82cfb4fc35b3", "respiratoire": "be2fcdafc438c0794d4d47e859337f74", "sens": "a00cb0cbed2e9f4f1031429428e81a89", "snc": "728f825aa532e6bd15bfb522fc456434", "squelette": "1c58f8f9c2b1173cc44a4e2e94a54641", "urinaire": "9ff609d9f21761e64d6d0cc579bb9fdd", "veines": "1b585caa0a84129e3f873b6062735f0e", "hd_coeur": "a985d73cb06e78f2878c13c47d803e1c", "hd_encephale": "83bdf395805c151ef968f8c9122d4ec6", "hd_oeil": "e060e8c232653ebeac7cf46f604fca97", "hd_oreille": "b0b4372955e515e983f3f49116c024e7", "hd_respiratoire": "92b714d6f0f7830b7d57dab56f76686a", "hd_digestif": "1672f0220f63163bd02dc552338f308a", "hd_urogenital": "08855895cd975b433f0324d201bcfd48", "hd_main": "ba88f654a873338d9b09149630c33069", "hd_pied": "30475fe5333c89c4f0dc564593fb0728", "hd_femme": "18ccc6ff1c7da1e8e9a49ae5e3fbdf5b"};
// GitHub Pages / serveur local : models/ ; page claude.ai : /_blob/.
const onClaude = location.protocol === 'https:' && !/github\.io$|^localhost$|^127\./.test(location.hostname);
const modelUrl = (k) => (onClaude && BLOB[k] ? `/_blob/${BLOB[k]}` : `models/${k}.glb`);
const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
const status = $('#status');
function prepMesh(o) {
  const id = +o.name.slice(1); const m = META[id];
  // Orientation des triangles : l'extérieur doit être la face avant (indispensable aux coupes). Les objets « miroir » de
  // Z-Anatomy (et quelques autres) ont leurs triangles à l'envers : on le détecte par le volume signé autour du centre
  // (négatif = normales vers l'intérieur) et on remet à l'endroit.
  if (!o.geometry.userData.oriented) {
    const P = o.geometry.attributes.position.array, ix = o.geometry.index.array; let cx = 0, cy = 0, cz = 0; const n = P.length / 3;
    for (let k = 0; k < P.length; k += 3) { cx += P[k]; cy += P[k + 1]; cz += P[k + 2]; } cx /= n; cy /= n; cz /= n;
    let vol = 0;
    for (let k = 0; k < ix.length; k += 3) {
      const a = ix[k] * 3, b = ix[k + 1] * 3, c = ix[k + 2] * 3;
      const ax = P[a] - cx, ay = P[a + 1] - cy, az = P[a + 2] - cz, bx = P[b] - cx, by = P[b + 1] - cy, bz = P[b + 2] - cz, qx = P[c] - cx, qy = P[c + 1] - cy, qz = P[c + 2] - cz;
      vol += ax * (by * qz - bz * qy) - ay * (bx * qz - bz * qx) + az * (bx * qy - by * qx);
    }
    if (vol < 0) { for (let k = 0; k < ix.length; k += 3) { const t = ix[k + 1]; ix[k + 1] = ix[k + 2]; ix[k + 2] = t; } o.geometry.index.needsUpdate = true; }
    o.geometry.userData.oriented = true;
  }
  o.geometry.computeVertexNormals();
  o.geometry.computeBoundsTree();
  const lk = lookFor(m);
  o.material = new THREE.MeshPhysicalMaterial({ color: lk.color, roughness: lk.rough, metalness: 0.0, clearcoat: lk.coat, clearcoatRoughness: 0.35,
    side: THREE.DoubleSide, clippingPlanes: clip.axis === 'none' ? [] : [clipPlane] });
  // Surfaces superposées (z-fighting) : une structure posée sur une autre (insertion sur os, ténia sur côlon, vaisseau coronaire
  // sur ventricule…) a un niveau z (calculé hors ligne, build/overlays.py, plafonné à 3). On avance ses sommets de z × 0,5 mm vers la
  // caméra, le long du rayon de vue : même position à l'écran, distance réelle constante → stable à tous les zooms.
  // Peau : enveloppe la plus externe → toujours devant les fascias (3) et le reste (base 5, + ses propres régions/cheveux).
  const z = m.layer === 'peau' ? 5 + (m.z || 0) : Math.max(m.z || 0, m.layer === 'insertions' ? 1 : m.layer === 'fascias' ? 3 : 0);
  if (z) Object.assign(o.material, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 * Math.min(z, 4) });
  if (clip.axis !== 'none') o.material.defines = { CUT: '' };
  o.material.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying vec3 vCutPos;\n' + sh.vertexShader.replace('#include <project_vertex>',
      `#include <project_vertex>\n  mvPosition.xyz -= normalize(mvPosition.xyz) * ${(0.0005 * z).toFixed(4)};\n  gl_Position = projectionMatrix * mvPosition;\n  vCutPos = mvPosition.xyz;`);
    // Coupe : l'intérieur des structures (faces arrière) est repoussé de 1,5 mm : dans la tranche, chaque surface extérieure
    // gagne sur les intérieurs voisins au lieu de clignoter (sans assombrir, pour garder l'intérieur des cavités lisible).
    sh.fragmentShader = 'varying vec3 vCutPos;\nuniform mat4 projectionMatrix;\n' + sh.fragmentShader.replace('#include <dithering_fragment>',
      `#include <dithering_fragment>
  #ifdef CUT
  if (!gl_FrontFacing) { vec3 q = vCutPos * (1.0 + 0.0015 / length(vCutPos)); vec4 c = projectionMatrix * vec4(q, 1.0);
    gl_FragDepth = 0.5 * c.z / c.w + 0.5; } else gl_FragDepth = gl_FragCoord.z;
  #endif`);
  };
  o.material.customProgramCacheKey = () => 'z' + z;
  o.userData.id = id; o.userData.base = lk.color.clone(); o.userData.op = lk.op;
  return id;
}
// Charge un .glb (en ligne ou intégré dans la version hors ligne)
function fetchGLB(k, label, onLoad, onErr) {
  if (window.__MODELS) {
    setStatus(`Décompression : ${label}…`);
    setTimeout(() => {
      const bin = Uint8Array.from(atob(window.__MODELS[k]), (c) => c.charCodeAt(0));
      loader.parse(bin.buffer, '', onLoad, onErr);
    }, 30);
    return;
  }
  loader.load(modelUrl(k), onLoad, (e) => { if (e.total) setStatus(`${label} : ${(e.loaded / 1e6).toFixed(1)} / ${(e.total / 1e6).toFixed(1)} Mo`); }, onErr);
}
function loadLayer(k) {
  const ly = L[k];
  if (ly.loaded) return Promise.resolve();
  if (ly.loading) return ly.loading;
  renderLayers();
  ly.loading = new Promise((res, rej) => {
    const onLoad = (g) => {
      const root = g.scene;
      root.traverse((o) => {
        if (!o.isMesh) return;
        bodyMeshes.set(prepMesh(o), o); ly.count++;
      });
      body.add(root); ly.root = root; ly.loaded = true; ly.loading = null;
      applyLayer(k); renderLayers(); setStatus(''); scheduleFrame(); res();
    };
    fetchGLB(k, ly.label, onLoad, (err) => { ly.loading = null; setStatus(`Échec du chargement : ${ly.label}`); rej(err); });
  });
  return ly.loading;
}
function setStatus(t) { status.textContent = t; status.hidden = !t; }

function styleMesh(o, ly) {
  const id = o.userData.id;
  // Isoler : le reste n'est pas masqué mais passe en filigrane (12 %), non cliquable, dessiné après la structure isolée.
  const ghost = !!isolated && !isolated.has(id); o.userData.ghost = ghost;
  o.visible = !hidden.has(id) && !viewHidden(id) && (!focusTab || ly.visible);
  let op = ly.opacity * (o.userData.op ?? 1); if (ghost) op = Math.min(op, 0.12);
  o.material.transparent = op < 1; o.material.opacity = op; o.material.depthWrite = op >= 0.99;
  o.renderOrder = ghost ? 3 : op < 1 ? (o.userData.op < 1 ? 2 : 1) : 0;
}
function applyLayer(k) {
  const ly = L[k];
  if (focusTab) { for (const o of meshById.values()) if (META[o.userData.id].layer === k) styleMesh(o, ly); return; }
  if (!ly.root) return;
  ly.root.visible = ly.visible;
  ly.root.traverse((o) => { if (o.isMesh) styleMesh(o, ly); });
}
const applyAll = () => Object.keys(L).forEach(applyLayer);

// ---------- Panneau des couches ----------
function renderLayers() {
  const list = focusTab ? LAYERS.filter((l) => F[focusTab].layers.has(l[0])) : LAYERS;
  const groups = [...new Set(list.map((l) => l[2]))];
  $('#presets').hidden = !!focusTab;
  $('#layers').innerHTML = groups.map((g) => `<h3>${esc(g)}</h3>` + list.filter((l) => l[2] === g).map(([k]) => {
    const ly = L[k];
    const col = PAL[k];
    return `<div class="ly${ly.visible ? ' on' : ''}" data-k="${k}">
      <label><input type="checkbox" ${ly.visible ? 'checked' : ''} data-k="${k}"><span class="sw" style="background:${col}"></span>${esc(ly.label)}${ly.loading ? ' <em>…</em>' : ''}</label>
      <input type="range" min="0.05" max="1" step="0.05" value="${ly.opacity}" data-op="${k}" aria-label="Opacité ${esc(ly.label)}" title="Opacité">
    </div>`;
  }).join('')).join('');
}
$('#layers').addEventListener('change', (e) => {
  const k = e.target.dataset.k; if (!k) return;
  L[k].visible = e.target.checked;
  if (L[k].visible && !focusTab) loadLayer(k); applyLayer(k); renderLayers(); scheduleFrame();
});
$('#layers').addEventListener('input', (e) => {
  const k = e.target.dataset.op; if (!k) return;
  L[k].opacity = +e.target.value; applyLayer(k);
});
// ---------- Vues d'un onglet (sous-régions) et structures optionnelles ----------
const VIEW_LABELS = {
  respiratoire: [['sup', 'Voies aériennes supérieures'], ['inf', 'Voies aériennes inférieures']],
  digestif: [['oral', 'Cavité orale et pharynx'], ['tube', 'Tube digestif et glandes annexes']],
  encephale: [['intra', 'Contenu intracrânien'], ['face', 'Vaisseaux et nerfs de la face']],
};
const OPT_LABEL = { respiratoire: 'Afficher la plèvre' };
const DEFAULT_VIEW = { encephale: 'intra' };
let TV = { views: {}, opt: {} }, tview = '*', optOn = false, viewSet = null, optSet = null;
function viewHidden(id) { return !!focusTab && ((viewSet && !viewSet.has(id)) || (optSet && !optOn && optSet.has(id))); }
function renderViews() {
  const el = $('#tviews'); const v = VIEW_LABELS[focusTab]; const o = OPT_LABEL[focusTab];
  el.hidden = !v && !o; if (el.hidden) return;
  el.innerHTML = (v ? [...v, ['*', 'Tout']].map(([k, t]) => `<button data-v="${k}" class="${tview === k ? 'cur' : ''}">${t}</button>`).join('') : '') +
    (o ? `<label class="opt"><input type="checkbox" ${optOn ? 'checked' : ''}> ${o}</label>` : '');
}
function setView(k) {
  tview = k; const g = TV.views[focusTab]?.[k]; viewSet = k !== '*' && g ? new Set(g) : null;
  applyAll(); renderViews(); frameVisible();
}
function resetViews() {
  tview = DEFAULT_VIEW[focusTab] || '*'; optOn = false; const g = TV.views[focusTab]?.[tview]; viewSet = tview !== '*' && g ? new Set(g) : null;
  const o = TV.opt[focusTab]; optSet = o ? new Set(o) : null; renderViews();
}
$('#tviews').addEventListener('click', (e) => { const b = e.target.closest('button[data-v]'); if (b) setView(b.dataset.v); });
$('#tviews').addEventListener('change', (e) => { optOn = e.target.checked; applyAll(); });
$('#presets').innerHTML = Object.keys(PRESETS).map((p) => `<button data-p="${p}">${p}</button>`).join('') + '<button data-p="*">Tout</button><button data-p="0">Rien</button>';
$('#presets').addEventListener('click', (e) => {
  const p = e.target.dataset.p; if (!p) return;
  const on = p === '*' ? Object.keys(L).filter((k) => k !== 'insertions') : p === '0' ? [] : PRESETS[p];
  for (const k in L) { L[k].visible = on.includes(k); L[k].opacity = 1; if (L[k].visible) loadLayer(k); }
  applyAll(); renderLayers(); scheduleFrame();
});

// ---------- Sélection ----------
const ray = new THREE.Raycaster(); ray.firstHitOnly = true;
const ptr = new THREE.Vector2();
function pick(ev) {
  const r = canvas.getBoundingClientRect();
  ptr.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ptr, camera);
  const objs = [...meshById.values()].filter((m) => m.visible && !m.userData.ghost && m.parent.visible && L[META[m.userData.id].layer].visible);
  ray.firstHitOnly = clip.axis === 'none';
  const hits = ray.intersectObjects(objs, false);
  // le raycaster ignore les plans de coupe : on retire les points coupés
  return hits.find((h) => clip.axis === 'none' || clipPlane.distanceToPoint(h.point) >= 0) || null;
}
let down = null;
canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
canvas.addEventListener('pointerup', (e) => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
  const h = pick(e); select(h ? h.object.userData.id : null);
});
canvas.addEventListener('dblclick', (e) => { const h = pick(e); if (h) { select(h.object.userData.id); focus(h.object.userData.id); } });
const tip = $('#tip'); let tipT = 0;
canvas.addEventListener('pointermove', (e) => {
  if (e.buttons || performance.now() - tipT < 60) return; tipT = performance.now();
  const h = pick(e);
  hovered = h ? h.object.userData.id : null;
  if (!h) { tip.hidden = true; return; }
  const m = META[h.object.userData.id];
  tip.textContent = title(m); tip.hidden = false;
  tip.style.left = e.clientX + 14 + 'px'; tip.style.top = e.clientY + 10 + 'px';
});
let hovered = null;
canvas.addEventListener('pointerleave', () => { tip.hidden = true; hovered = null; });

const SIDE = { l: 'côté gauche', r: 'côté droit' };
const title = (m) => (m.fr || m.en) + (m.side ? ` · ${SIDE[m.side]}` : '');
function highlight(id, on) {
  const o = meshById.get(id); if (!o) return;
  o.material.emissive.set(on ? 0xffa000 : 0x000000); o.material.emissiveIntensity = on ? 0.6 : 0;
}
async function select(id) {
  if (selected != null) highlight(selected, false);
  selected = id;
  const box = $('#info');
  if (id == null) { box.hidden = true; updateOffset(); return; }
  highlight(id, true);
  const m = META[id]; const ly = L[m.layer];
  box.hidden = false;
  requestAnimationFrame(updateOffset);
  box.innerHTML = `<button class="x" id="close" aria-label="Fermer">×</button>
    <p class="sys">${esc(ly.group)} · ${esc(ly.label)}</p>
    <h2>${esc(title(m))}</h2>
    ${m.la ? `<p class="la">${esc(m.la)}</p>` : ''}
    <p class="en">EN : ${esc(m.en)}</p>
    ${m.path.length ? `<p class="path">${m.path.map(esc).join(' › ')}</p>` : ''}
    <div class="acts"><button id="bHide">Masquer</button><button id="bIso">${isolated?.has(id) ? 'Désisoler' : 'Isoler'}</button><button id="bFocus">${centered === id ? 'Décentrer' : 'Centrer'}</button></div>
    <div class="langs" role="group" aria-label="Langue de la définition"><button data-lang="fr" class="${lang === 'fr' ? 'cur' : ''}">Français</button><button data-lang="en" class="${lang === 'en' ? 'cur' : ''}">English</button></div>
    <div class="def" id="def"></div>`;
  $('#close').onclick = () => select(null);
  $('#bHide').onclick = () => hide(id);
  $('#bIso').onclick = () => isolate(id);
  $('#bFocus').onclick = () => toggleFocus(id);
  box.querySelector('.langs').onclick = (e) => {
    const l = e.target.dataset.lang; if (!l) return;
    lang = l; try { localStorage.setItem('atlas-lang', l); } catch {}
    box.querySelectorAll('.langs button').forEach((b) => b.classList.toggle('cur', b.dataset.lang === l));
    renderDef(id);
  };
  renderDef(id);
}
// Définitions : FR = Wikipédia français (≈1 200 structures) + traductions de Claude (*) ; EN = Wikipédia anglais (≈3 100)
let lang = 'fr';
try { lang = localStorage.getItem('atlas-lang') || 'fr'; } catch {}
const getJSON = (name) => (window.__EMBED ? Promise.resolve(window.__EMBED[name]) : fetch(name).then((r) => r.json()).catch(() => ({})));
let DEFS_FR = null, DEFS_FRC = null;
function fmtDef(t, note) {
  const paras = t.split(/\n+/).filter((p) => p.trim()).slice(0, 10);
  const src = (t.match(/https?:\/\/\S+/) || [])[0];
  return paras.filter((p) => !p.startsWith('http')).map((p) => /^=+.*=+$/.test(p.trim()) ? `<h4>${esc(p.replace(/=/g, '').trim())}</h4>` : `<p>${esc(p.trim())}</p>`).join('') +
    `<p class="src">${note}${src && src.startsWith('https://') ? ` · <a href="${esc(src)}" target="_blank" rel="noopener">source</a>` : ''}</p>`;
}
async function renderDef(id) {
  const m = META[id]; const el = $('#def'); if (!el) return;
  el.textContent = 'Chargement de la définition…';
  if (lang === 'fr') {
    if (!DEFS_FR) DEFS_FR = await getJSON('defs_fr.json');
    if (selected !== id || lang !== 'fr') return;
    const t = m.fr_def && DEFS_FR[m.fr_def];
    if (t) { el.innerHTML = fmtDef(t, 'Définition tirée de Wikipédia (français), CC BY-SA'); return; }
    if (!DEFS_FRC) DEFS_FRC = await getJSON('defs_fr_claude.json');
    if (selected !== id || lang !== 'fr') return;
    const tc = m.def_ && DEFS_FRC[m.def_];
    if (tc) {
      el.innerHTML = fmtDef(tc + '*', '* Traduit par Claude (IA) à partir de l’introduction de l’article Wikipédia anglais, CC BY-SA. Vérifie avec ton manuel pour les détails.');
      return;
    }
    const q = encodeURIComponent(m.fr || m.en);
    el.innerHTML = `<p class="none">Pas encore de définition française pour cette structure.${m.def_ ? ' La version anglaise est disponible avec le bouton English.' : ''}</p>
      <p class="src"><a href="https://fr.wikipedia.org/w/index.php?search=${q}" target="_blank" rel="noopener">Chercher « ${esc(m.fr || m.en)} » sur Wikipédia</a></p>`;
    return;
  }
  if (!m.def_) { el.innerHTML = '<p class="none">No definition available for this structure.</p>'; return; }
  if (!DEFS) DEFS = await getJSON('defs.json');
  if (selected !== id || lang !== 'en') return;
  el.innerHTML = fmtDef(DEFS[m.def_] || '', 'Definition from Wikipedia (English), CC BY-SA');
}
function hide(id) { hidden.add(id); if (selected === id) select(null); applyAll(); renderHidden(); } // pas de recadrage : on garde le zoom courant
// Isoler est une bascule : un deuxième appui (bouton ou I) sur la même structure quitte l'isolement.
function isolate(id) {
  if (isolated?.has(id)) { isolated = null; applyAll(); renderHidden(); return; }
  const m = META[id];
  if (!L[m.layer].visible) { L[m.layer].visible = true; renderLayers(); }
  isolated = new Set([id]); applyAll(); renderHidden(); focus(id);
}
function renderHidden() {
  const n = hidden.size;
  $('#reset').hidden = !n && !isolated;
  const bi = $('#bIso'); if (bi) bi.textContent = isolated && isolated.has(selected) ? 'Désisoler' : 'Isoler';
  $('#reset').textContent = isolated ? 'Quitter l’isolement' : `Réafficher ${n} structure${n > 1 ? 's' : ''} masquée${n > 1 ? 's' : ''}`;
}
$('#reset').onclick = () => { if (isolated) isolated = null; else hidden.clear(); applyAll(); renderHidden(); scheduleFrame(); };

// Animation douce de la caméra vers une structure
let anim = null;
function fitBox(box, margin = 1.08, view = null) {
  if (box.isEmpty()) return;
  const c = box.getCenter(new THREE.Vector3());
  const t = Math.tan((camera.fov * Math.PI) / 360), H = free.H || free.h;
  const tv = t * (free.h / H), th = t * (free.w / H); // tangentes des demi-angles de la zone libre
  const dir = view ? new THREE.Vector3(...view).normalize() : camera.position.clone().sub(controls.target).normalize();
  // repère de la caméra (droite, haut) pour la direction de vue visée
  const up = Math.abs(dir.y) > 0.98 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(up, dir).normalize();
  const camUp = new THREE.Vector3().crossVectors(dir, right).normalize();
  // distance minimale pour que les 8 coins de la boîte tiennent dans la zone libre (cadrage serré, pas de sphère englobante)
  let dist = 0.05;
  for (let i = 0; i < 8; i++) {
    const p = new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(c);
    const depth = p.dot(dir); // vers la caméra : positif
    dist = Math.max(dist, depth + Math.abs(p.dot(right)) / th, depth + Math.abs(p.dot(camUp)) / tv);
  }
  dist *= margin;
  anim = { t0: performance.now(), fromT: controls.target.clone(), toT: c, fromP: camera.position.clone(), toP: c.clone().add(dir.multiplyScalar(dist)) };
}
function focus(id) {
  const o = meshById.get(id); if (!o) return;
  fitBox(new THREE.Box3().setFromObject(o), 1.25); userView = true; centered = id; focusLabel();
}
// Centrer est une bascule : un deuxième appui (bouton ou F) sur la même structure recadre l'ensemble.
let centered = null;
function focusLabel() { const b = $('#bFocus'); if (b) b.textContent = centered != null && centered === selected ? 'Décentrer' : 'Centrer'; }
function toggleFocus(id) { if (centered === id) frameVisible(); else focus(id); }
// Recadre tout ce qui est visible ; le centre de la boîte devient aussi le pivot de rotation
function frameVisible(view = null) {
  const box = new THREE.Box3();
  for (const o of meshById.values()) {
    if (!o.visible || o.userData.ghost || !o.parent.visible) continue;
    if (focusTab === 'femme' && META[o.userData.id].layer === 'peau' && meshById.size > 1) continue; // silhouette en filigrane : cadrer sur les organes
    if (!o.userData.box) o.userData.box = new THREE.Box3().setFromObject(o);
    box.union(o.userData.box);
  }
  fitBox(box, 1.08, view); userView = false; centered = null; focusLabel();
}
// Recadrage automatique seulement tant que l'utilisateur n'a pas pris la main : dès qu'on tourne, zoome ou centre
// une structure, cocher/décocher une couche ne bouge plus la caméra (R ou « Recadrer » pour revenir à la vue d'ensemble).
let autoFrame = true, frameT = 0, userView = false;
controls.addEventListener('start', () => { userView = true; clearTimeout(frameT); });
try { autoFrame = localStorage.getItem('atlas-autoframe') !== '0'; } catch {}
function scheduleFrame() { if (!autoFrame || userView) return; clearTimeout(frameT); frameT = setTimeout(frameVisible, 120); }
$('#autoFrame').checked = autoFrame;
$('#autoFrame').onchange = (e) => { autoFrame = e.target.checked; try { localStorage.setItem('atlas-autoframe', autoFrame ? '1' : '0'); } catch {} if (autoFrame) frameVisible(); };
$('#frameBtn').onclick = () => frameVisible();

// ---------- Onglets « focus » : un système seul, en haute résolution ----------
// Chaque onglet charge son propre modèle (lissage d'origine de Z-Anatomy, 3 à 6 fois plus de triangles).
const TABS = [['corps', 'Corps entier'], ['coeur', 'Cœur'], ['encephale', 'Encéphale'], ['oeil', 'Œil'], ['oreille', 'Oreille'],
  ['respiratoire', 'Respiratoire'], ['digestif', 'Digestif'], ['urogenital', 'Urinaire et génital'], ['main', 'Main'], ['pied', 'Pied'], ['femme', 'Femme']];
const focusG = new THREE.Group(); scene.add(focusG);
// Orientation propre à chaque onglet (en plus du passage Z-haut → Y-haut) et direction de vue par défaut.
// Main : rotation de +90° autour de X → paume vers le bas, doigts vers l'avant, comme posée sur une table.
const TAB_ROT = { main: Math.PI / 2 };
// Transparence par couche dans certains onglets : pavillon de l'oreille translucide (on voit l'oreille moyenne et interne),
// bassin osseux en filigrane autour des organes urogénitaux.
const TAB_OP = { oreille: { peau: 0.4 }, urogenital: { squelette: 0.28, articulations: 0.35 }, femme: { squelette: 0.45 } };
const TAB_VIEW = { corps: [0, 0.08, 1], main: [0, 1, 0.3], pied: [0.35, 0.6, 0.7], oreille: [-1, 0.12, 0.2], encephale: [-0.55, 0.3, 0.8], coeur: [0, 0.08, 1], femme: [0.25, 0.08, 1] };
const F = {}; // onglet -> { root, map, layers, loading }
let focusTab = null, savedLayers = null;
function loadTab(k) {
  if (F[k]?.root) return Promise.resolve(F[k]);
  if (F[k]?.loading) return F[k].loading;
  const label = TABS.find((t) => t[0] === k)[1] + ' (haute résolution)';
  F[k] = { map: new Map(), layers: new Set(), root: null };
  F[k].loading = new Promise((res, rej) => fetchGLB('hd_' + k, label, (g) => {
    g.scene.traverse((o) => {
      if (!o.isMesh) return; const id = prepMesh(o); F[k].map.set(id, o); F[k].layers.add(META[id].layer);
      const op = TAB_OP[k]?.[META[id].layer]; if (op) o.userData.op = op;
    });
    const holder = new THREE.Group(); holder.rotation.x = -Math.PI / 2 + (TAB_ROT[k] || 0); holder.add(g.scene);
    focusG.add(holder); focusG.updateMatrixWorld(true); F[k].root = holder; F[k].loading = null; setStatus(''); res(F[k]);
  }, (err) => { F[k] = null; setStatus(`Échec du chargement : ${label}`); rej(err); }));
  return F[k].loading;
}
function renderTabs() {
  const cur = focusTab || 'corps';
  $('#tabs').innerHTML = TABS.map(([k, t]) => `<button role="tab" aria-selected="${k === cur}" data-tab="${k}"${k === cur ? ' class="cur"' : ''}>${t}</button>`).join('');
}
async function setTab(k) {
  if ((focusTab || 'corps') === k) return;
  select(null); hidden.clear(); isolated = null; renderHidden();
  if (k === 'corps') {
    focusTab = null; meshById = bodyMeshes;
    if (savedLayers) for (const key in L) Object.assign(L[key], savedLayers[key]);
    savedLayers = null;
    focusG.children.forEach((r) => (r.visible = false)); body.visible = true;
    for (const key in L) if (L[key].visible) loadLayer(key);
  } else {
    renderTabs(); $('#tabs').classList.add('busy');
    let t;
    try { t = await loadTab(k); } catch { $('#tabs').classList.remove('busy'); focusTab ? renderTabs() : (focusTab = null, renderTabs()); return; }
    $('#tabs').classList.remove('busy');
    if (!focusTab) savedLayers = Object.fromEntries(Object.entries(L).map(([key, v]) => [key, { visible: v.visible, opacity: v.opacity }]));
    focusTab = k; meshById = t.map;
    for (const key in L) { L[key].visible = t.layers.has(key) && key !== 'fascias'; L[key].opacity = 1; } // fascias masqués par défaut : ils recouvrent tout
    body.visible = false; focusG.children.forEach((r) => (r.visible = r === t.root));
  }
  try { history.replaceState(null, '', k === 'corps' ? location.pathname + location.search : '#' + k); } catch {}
  if (k === 'corps') { viewSet = optSet = null; tview = '*'; $('#tviews').hidden = true; } else resetViews();
  updateClip(); applyAll(); renderLayers(); renderTabs();
  frameVisible(TAB_VIEW[k] || [0, 0.08, 1]);
}
$('#tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) setTab(b.dataset.tab); });
renderTabs();

// ---------- Recherche ----------
const q = $('#q'), res = $('#res');
q.addEventListener('input', () => {
  const s = norm(q.value.trim());
  if (s.length < 2) { res.innerHTML = ''; return; }
  const words = s.split(/\s+/);
  const out = [];
  for (const m of META) {
    const hay = m._h || (m._h = norm(`${m.fr} ${m.la} ${m.en}`));
    if (words.every((w) => hay.includes(w))) { out.push(m); if (out.length > 60) break; }
  }
  res.innerHTML = out.length ? out.map((m) => `<li><button data-id="${m.id}">${esc(title(m))}<small>${esc(m.la || m.en)} · ${esc(L[m.layer].label)}</small></button></li>`).join('')
    : '<li class="none">Aucun résultat</li>';
});
res.addEventListener('click', async (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const id = +b.dataset.id; const m = META[id];
  if (m.tab && focusTab !== m.tab) await setTab(m.tab);
  else if (focusTab && !meshById.has(id)) await setTab('corps');
  L[m.layer].visible = true; renderLayers();
  if (focusTab) { applyAll(); select(id); focus(id); res.innerHTML = ''; q.value = ''; return; }
  await loadLayer(m.layer); hidden.delete(id); applyAll();
  select(id); focus(id); res.innerHTML = ''; q.value = '';
});

// ---------- Coupe ----------
$('#clipAxis').onchange = (e) => { clip.axis = e.target.value; $('#clipVal').disabled = clip.axis === 'none'; updateClip(); };
$('#clipVal').oninput = (e) => { clip.value = +e.target.value; updateClip(); };
$('#clipFlip').onchange = (e) => { clip.flip = e.target.checked; updateClip(); };

// ---------- Clavier ----------
addEventListener('keydown', (e) => {
  if (e.target.matches('input,select')) return;
  if (e.key === 'Escape') select(null);
  if (e.key.toLowerCase() === 'h') { // H : masque la structure sous la souris, sinon la structure choisie
    const id = hovered ?? selected;
    if (id != null) { hide(id); if (id === hovered) { hovered = null; tip.hidden = true; } }
  }
  if (e.key.toLowerCase() === 'i') { if (selected != null) isolate(selected); else if (isolated) { isolated = null; applyAll(); renderHidden(); } }
  if (selected != null && e.key.toLowerCase() === 'f') toggleFocus(selected);
  if (e.key.toLowerCase() === 'r') frameVisible();
});
$('#togglePanel').onclick = () => document.body.classList.toggle('panel-open');

// ---------- Boucle ----------
function loop(t) {
  if (anim) {
    const k = Math.min((t - anim.t0) / 600, 1), e = 1 - (1 - k) ** 3;
    controls.target.lerpVectors(anim.fromT, anim.toT, e); camera.position.lerpVectors(anim.fromP, anim.toP, e);
    if (k >= 1) anim = null;
  }
  controls.update(); renderer.render(scene, camera); requestAnimationFrame(loop);
}

// ---------- Démarrage ----------
(async () => {
  setStatus('Chargement de l’index des structures…');
  META = await getJSON('meta.json');
  try { TV = (await getJSON('tabviews.json')) || TV; TV.views ??= {}; TV.opt ??= {}; } catch {}
  $('#count').textContent = META.length.toLocaleString('fr-CA');
  renderLayers(); resize(); requestAnimationFrame(loop);
  const h = location.hash.slice(1);
  if (TABS.some((t) => t[0] === h && h !== 'corps')) { await setTab(h); return; }
  for (const k in L) if (L[k].visible) await loadLayer(k).catch(() => {});
})();
