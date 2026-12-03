// Atlas anatomique 3D — visionneuse Three.js des modèles Z-Anatomy / BodyParts3D
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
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
  ['fascias', 'Fascias', 'Locomoteur', false],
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
const PAL = { peau: '#e0b89a', squelette: '#e9e1cd', articulations: '#d8cfb2', muscles: '#b04a40', fascias: '#ddd6c8', insertions: '#c23b2c',
  coeur: '#b2413a', arteres: '#cc2f2b', veines: '#3b5fb3', lymphatique: '#57a65a', snc: '#e3c7a6', nerfs: '#f0cf3c', sens: '#d6996b',
  digestif: '#c98170', respiratoire: '#dc8f9a', urinaire: '#b9865a', genital: '#c98aa2', endocrine: '#8e6bb8', cavites: '#cfc3b5' };
function colorFor(m) {
  const n = m.en.toLowerCase();
  let hex = PAL[m.layer] || '#bbbbbb';
  if (/tendon|aponeuros|retinacul/.test(n)) hex = '#e6dcc4';
  else if (/cartilag|meniscus|disc\b|disk/.test(n)) hex = '#a8c9d3';
  else if (/white matter/.test(n)) hex = '#f1ede4';
  else if (/vein|venous|sinus/.test(n) && m.layer !== 'arteres') hex = '#3b5fb3';
  else if (/lymph node|node\b/.test(n) && m.layer === 'lymphatique') hex = '#7cc47a';
  // légère variation par structure pour distinguer deux voisines de même couche
  const h = ((m.id * 2654435761) >>> 0) / 4294967296;
  return new THREE.Color(hex).offsetHSL(0, 0, (h - 0.5) * 0.09);
}
const meshById = new Map();
const hidden = new Set();
let isolated = null, selected = null;

// ---------- Scène ----------
const canvas = $('#c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.localClippingEnabled = true;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 50);
camera.position.set(0, 1.1, 3.4);
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 1.0, 0);
controls.enableDamping = true;
controls.minDistance = 0.05;
scene.add(new THREE.HemisphereLight(0xffffff, 0x404858, 1.6));
const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(1, 2, 3); camera.add(key); scene.add(camera);
const fill = new THREE.DirectionalLight(0xffffff, 0.5); fill.position.set(-2, -1, -1); camera.add(fill);
// Blender est en Z vers le haut, Three.js en Y vers le haut : on fait pivoter la racine de -90° autour de X.
const body = new THREE.Group(); body.rotation.x = -Math.PI / 2; scene.add(body);

// Plan de coupe
const clipPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1.0);
const clip = { axis: 'none', value: 0.5, flip: false };
const RANGES = { axial: [0, 1.85], coronal: [-0.2, 0.2], sagittal: [-0.35, 0.35] };
function updateClip() {
  const [a, b] = RANGES[clip.axis] || [0, 1];
  const d = a + (b - a) * clip.value;
  const n = { axial: [0, -1, 0], coronal: [0, 0, -1], sagittal: [-1, 0, 0] }[clip.axis] || [0, -1, 0];
  clipPlane.normal.set(...n).multiplyScalar(clip.flip ? -1 : 1);
  clipPlane.constant = clip.flip ? -d : d;
  const planes = clip.axis === 'none' ? [] : [clipPlane];
  for (const m of meshById.values()) m.material.clippingPlanes = planes;
}

// La zone vraiment libre de l'écran (entre le panneau des couches et la fiche) : on y recentre l'image
// avec setViewOffset, qui décale la projection sans déplacer la caméra.
const free = { w: 1, h: 1 };
function updateOffset() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  let left = 0, right = w;
  if (w > 760) {
    left = $('#side').getBoundingClientRect().right;
    const info = $('#info');
    if (!info.hidden) right = info.getBoundingClientRect().left;
  }
  free.w = Math.max(right - left, 200); free.h = h;
  const dx = (left + right) / 2 - w / 2;
  camera.setViewOffset(w, h, -dx, 0, w, h);
  camera.updateProjectionMatrix();
}
function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; updateOffset();
}
new ResizeObserver(resize).observe(canvas);

function setBg() {
  const dark = document.documentElement.dataset.theme === 'dark' || (document.documentElement.dataset.theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  scene.background = new THREE.Color(dark ? 0x101418 : 0xe9e6df);
}
setBg(); matchMedia('(prefers-color-scheme: dark)').addEventListener('change', setBg);
new MutationObserver(setBg).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

// ---------- Chargement ----------
const BLOB = {"arteres": "379fe9dde4cb3e71c1ff6396d8a618ba", "articulations": "ee6400fa3cbaced00717f94d4de9c893", "cavites": "037e0b2b65f132385142c6ffa526582f", "coeur": "3515b56479ed8b190eb5216e2a81289b", "digestif": "d7034f1e99b7f7b78ab93f83144fbba1", "endocrine": "aa68fc9fc7dd103408d15d5071c69251", "fascias": "7ee8f36b5a32ba75cc1248ebf430a388", "genital": "525fcafaf77cfe1bdc90280daba5b36b", "insertions": "741c13ed695469e7e46b772695955752", "lymphatique": "17b9f82546e1679d274a58c15bf75b7b", "muscles": "3a537d85fb40c22c8ecc46e5a9de2c15", "nerfs": "5552203dc7288e2f93fd17cc4043ba61", "peau": "5c4448b7d99f8922eece82cfb4fc35b3", "respiratoire": "be2fcdafc438c0794d4d47e859337f74", "sens": "a00cb0cbed2e9f4f1031429428e81a89", "snc": "728f825aa532e6bd15bfb522fc456434", "squelette": "1c58f8f9c2b1173cc44a4e2e94a54641", "urinaire": "9ff609d9f21761e64d6d0cc579bb9fdd", "veines": "1b585caa0a84129e3f873b6062735f0e"};
// GitHub Pages / serveur local : models/ ; page claude.ai : /_blob/.
const onClaude = location.protocol === 'https:' && !/github\.io$|^localhost$|^127\./.test(location.hostname);
const modelUrl = (k) => (onClaude && BLOB[k] ? `/_blob/${BLOB[k]}` : `models/${k}.glb`);
const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
const status = $('#status');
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
        const id = +o.name.slice(1); const m = META[id];
        o.geometry.computeVertexNormals();
        o.geometry.computeBoundsTree();
        const c = colorFor(m);
        o.material = new THREE.MeshStandardMaterial({ color: c, roughness: 0.62, metalness: 0.0, side: THREE.DoubleSide, clippingPlanes: clip.axis === 'none' ? [] : [clipPlane] });
        o.userData.id = id; o.userData.base = c.clone();
        meshById.set(id, o); ly.count++;
      });
      body.add(root); ly.root = root; ly.loaded = true; ly.loading = null;
      applyLayer(k); renderLayers(); setStatus(''); scheduleFrame(); res();
    };
    if (window.__MODELS) { // version hors ligne : modèles intégrés en base64
      setStatus(`Décompression : ${ly.label}…`);
      setTimeout(() => {
        const bin = Uint8Array.from(atob(window.__MODELS[k]), (c) => c.charCodeAt(0));
        loader.parse(bin.buffer, '', onLoad, (err) => { ly.loading = null; setStatus(`Échec : ${ly.label}`); rej(err); });
      }, 30);
      return;
    }
    loader.load(modelUrl(k), onLoad, (e) => { if (e.total) setStatus(`${ly.label} : ${(e.loaded / 1e6).toFixed(1)} / ${(e.total / 1e6).toFixed(1)} Mo`); },
    (err) => { ly.loading = null; setStatus(`Échec du chargement : ${ly.label}`); rej(err); });
  });
  return ly.loading;
}
function setStatus(t) { status.textContent = t; status.hidden = !t; }

function applyLayer(k) {
  const ly = L[k]; if (!ly.root) return;
  ly.root.visible = ly.visible;
  ly.root.traverse((o) => {
    if (!o.isMesh) return;
    const id = o.userData.id;
    o.visible = !hidden.has(id) && (!isolated || isolated.has(id));
    const op = ly.opacity;
    o.material.transparent = op < 1; o.material.opacity = op; o.material.depthWrite = op >= 0.99;
    o.renderOrder = op < 1 ? 1 : 0;
  });
}
const applyAll = () => Object.keys(L).forEach(applyLayer);

// ---------- Panneau des couches ----------
function renderLayers() {
  const groups = [...new Set(LAYERS.map((l) => l[2]))];
  $('#layers').innerHTML = groups.map((g) => `<h3>${esc(g)}</h3>` + LAYERS.filter((l) => l[2] === g).map(([k]) => {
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
  if (L[k].visible) loadLayer(k); applyLayer(k); renderLayers(); scheduleFrame();
});
$('#layers').addEventListener('input', (e) => {
  const k = e.target.dataset.op; if (!k) return;
  L[k].opacity = +e.target.value; applyLayer(k);
});
$('#presets').innerHTML = Object.keys(PRESETS).map((p) => `<button data-p="${p}">${p}</button>`).join('') + '<button data-p="*">Tout</button>';
$('#presets').addEventListener('click', (e) => {
  const p = e.target.dataset.p; if (!p) return;
  const on = p === '*' ? Object.keys(L).filter((k) => k !== 'insertions') : PRESETS[p];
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
  const objs = [...meshById.values()].filter((m) => m.visible && m.parent.visible && L[META[m.userData.id].layer].visible);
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
  if (!h) { tip.hidden = true; return; }
  const m = META[h.object.userData.id];
  tip.textContent = title(m); tip.hidden = false;
  tip.style.left = e.clientX + 14 + 'px'; tip.style.top = e.clientY + 10 + 'px';
});
canvas.addEventListener('pointerleave', () => (tip.hidden = true));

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
    <div class="acts"><button id="bHide">Masquer</button><button id="bIso">Isoler</button><button id="bFocus">Centrer</button></div>
    <div class="langs" role="group" aria-label="Langue de la définition"><button data-lang="fr" class="${lang === 'fr' ? 'cur' : ''}">Français</button><button data-lang="en" class="${lang === 'en' ? 'cur' : ''}">English</button></div>
    <div class="def" id="def"></div>`;
  $('#close').onclick = () => select(null);
  $('#bHide').onclick = () => hide(id);
  $('#bIso').onclick = () => isolate(id);
  $('#bFocus').onclick = () => focus(id);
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
function hide(id) { hidden.add(id); if (selected === id) select(null); applyAll(); renderHidden(); scheduleFrame(); }
function isolate(id) {
  const m = META[id];
  if (!L[m.layer].visible) { L[m.layer].visible = true; renderLayers(); }
  isolated = new Set([id]); applyAll(); renderHidden(); focus(id);
}
function renderHidden() {
  const n = hidden.size;
  $('#reset').hidden = !n && !isolated;
  $('#reset').textContent = isolated ? 'Quitter l’isolement' : `Réafficher ${n} structure${n > 1 ? 's' : ''} masquée${n > 1 ? 's' : ''}`;
}
$('#reset').onclick = () => { if (isolated) isolated = null; else hidden.clear(); applyAll(); renderHidden(); scheduleFrame(); };

// Animation douce de la caméra vers une structure
let anim = null;
function fitBox(box, margin = 1.08) {
  if (box.isEmpty()) return;
  const c = box.getCenter(new THREE.Vector3());
  const r = Math.max(box.getSize(new THREE.Vector3()).length() * 0.5, 0.02);
  // on prend le plus petit des deux angles de vue (vertical, ou horizontal de la zone libre)
  const vf = (camera.fov * Math.PI) / 180;
  const hf = 2 * Math.atan(Math.tan(vf / 2) * (free.w / free.h));
  const dist = (r / Math.sin(Math.min(vf, hf) / 2)) * margin;
  const dir = camera.position.clone().sub(controls.target).normalize();
  anim = { t0: performance.now(), fromT: controls.target.clone(), toT: c, fromP: camera.position.clone(), toP: c.clone().add(dir.multiplyScalar(dist)) };
}
function focus(id) {
  const o = meshById.get(id); if (!o) return;
  fitBox(new THREE.Box3().setFromObject(o), 1.25);
}
// Recadre tout ce qui est visible ; le centre de la boîte devient aussi le pivot de rotation
function frameVisible() {
  const box = new THREE.Box3();
  for (const o of meshById.values()) {
    if (!o.visible || !o.parent.visible) continue;
    if (!o.userData.box) o.userData.box = new THREE.Box3().setFromObject(o);
    box.union(o.userData.box);
  }
  fitBox(box);
}
let autoFrame = true, frameT = 0;
try { autoFrame = localStorage.getItem('atlas-autoframe') !== '0'; } catch {}
function scheduleFrame() { if (!autoFrame) return; clearTimeout(frameT); frameT = setTimeout(frameVisible, 120); }
$('#autoFrame').checked = autoFrame;
$('#autoFrame').onchange = (e) => { autoFrame = e.target.checked; try { localStorage.setItem('atlas-autoframe', autoFrame ? '1' : '0'); } catch {} if (autoFrame) frameVisible(); };
$('#frameBtn').onclick = () => frameVisible();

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
  L[m.layer].visible = true; renderLayers();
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
  if (selected != null && e.key.toLowerCase() === 'h') hide(selected);
  if (selected != null && e.key.toLowerCase() === 'i') isolate(selected);
  if (selected != null && e.key.toLowerCase() === 'f') focus(selected);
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
  $('#count').textContent = META.length.toLocaleString('fr-CA');
  renderLayers(); resize(); requestAnimationFrame(loop);
  for (const k in L) if (L[k].visible) await loadLayer(k).catch(() => {});
})();
