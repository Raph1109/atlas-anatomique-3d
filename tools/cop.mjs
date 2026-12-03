import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { computeBoundsTree } from 'three-mesh-bvh';
import fs from 'fs';
THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
const L = new GLTFLoader(); L.setMeshoptDecoder(MeshoptDecoder);
const load = (f) => new Promise((r, e) => { const b = fs.readFileSync(f); L.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), '', r, e); });
const [name, ...files] = process.argv.slice(2);
const meshes = [];
for (const f of files) { const g = await load('../web/models/' + f + '.glb'); g.scene.updateMatrixWorld(true);
  g.scene.traverse((o) => { if (!o.isMesh) return; const geo = o.geometry.clone().applyMatrix4(o.matrixWorld); geo.computeBoundingBox(); geo.computeBoundsTree();
    meshes.push({ id: +o.name.slice(1), geo, box: geo.boundingBox.clone().expandByScalar(0.001) }); }); }
const TOL = 0.0004, out = []; const v = new THREE.Vector3();
for (let i = 0; i < meshes.length; i++) { const A = meshes[i]; const p = A.geo.attributes.position; const step = Math.max(1, Math.floor(p.count / 250));
  for (let j = 0; j < meshes.length; j++) { const B = meshes[j]; if (i === j || A.id === B.id || !A.box.intersectsBox(B.box)) continue;
    let n = 0, hit = 0;
    for (let k = 0; k < p.count; k += step) { n++; v.fromBufferAttribute(p, k); if (!B.box.containsPoint(v)) continue;
      const r = B.geo.boundsTree.closestPointToPoint(v, {}, 0, TOL); if (r && r.distance < TOL) hit++; }
    if (hit / n > 0.1 && hit >= 6) out.push([A.id, B.id, +(hit / n).toFixed(2)]); } }
fs.writeFileSync('/tmp/cop_' + name + '.json', JSON.stringify(out));
console.log(name, meshes.length, 'pairs', out.length);
