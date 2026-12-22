// Camera view: draws the monument over the live camera using only the phone's motion sensors, so it works without ARCore or ARKit.
import * as THREE from './three/three.module.min.js';
import { GLTFLoader } from './three/GLTFLoader.js';
const EYE = 1.55, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export async function openCamera({ src, box, video, canvas, start, onstate }) {
  let stream, alive = true, model, dist = start, base = null, raw = null, turnBy = 0, size = 1;
  const q = new THREE.Quaternion(), e = new THREE.Euler(), back = new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2), z = new THREE.Vector3(0, 0, 1), roll = new THREE.Quaternion(), f = new THREE.Vector3();
  const heading = () => { f.set(0, 0, -1).applyQuaternion(q); return Math.atan2(-f.x, -f.z); };
  const sense = ev => { if (ev.beta == null || ev.gamma == null) return; const r = Math.PI / 180, a = (screen.orientation?.angle ?? self.orientation ?? 0) * r; e.set(ev.beta * r, (ev.alpha || 0) * r, -ev.gamma * r, 'YXZ'); q.setFromEuler(e).multiply(back).multiply(roll.setFromAxisAngle(z, -a)); raw = true; };
  addEventListener('deviceorientation', sense);
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false }); } catch (err) { removeEventListener('deviceorientation', sense); throw err; }
  const stop = () => { alive = false; removeEventListener('deviceorientation', sense); stream.getTracks().forEach(t => t.stop()); video.srcObject = null; ro.disconnect(); renderer?.setAnimationLoop(null); renderer?.dispose(); };
  let renderer; const ro = new ResizeObserver(() => fit());
  video.srcObject = stream; await video.play().catch(() => {});
  renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true }); renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, .05, 300), hold = new THREE.Group(); cam.position.y = EYE; scene.add(hold, new THREE.HemisphereLight('#ffffff', '#9a8aa8', 2.6)); const sun = new THREE.DirectionalLight('#fff3dc', 2); sun.position.set(-4, 9, 5); scene.add(sun);
  function fit() { const w = box.clientWidth, h = box.clientHeight; if (!w) return; renderer.setSize(w, h, false); cam.aspect = w / h; cam.fov = w > h ? 42 : 62; cam.updateProjectionMatrix(); } ro.observe(box); fit();
  model = (await new GLTFLoader().loadAsync(src)).scene; if (!alive) return null; size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3()).x;
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 8, 64, 64, 62); gr.addColorStop(0, 'rgba(12,6,28,.6)'); gr.addColorStop(1, 'rgba(12,6,28,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); shade.position.y = .01; hold.add(model, shade);
  const place = () => { base = raw ? heading() : 0; }, t0 = performance.now(); let told = false;
  renderer.setAnimationLoop(() => { if (raw) cam.quaternion.copy(q); else cam.rotation.set(.04, 0, 0); if (base == null && (raw || performance.now() - t0 > 900)) { place(); if (!raw && !told) { told = true; onstate('still'); } }
    const b = base ?? 0; hold.position.set(-Math.sin(b) * dist, 0, -Math.cos(b) * dist); hold.rotation.y = b + turnBy; renderer.render(scene, cam); });
  onstate('ready'); return { stop, place, far(d) { dist = clamp(d, 2, 40); }, turn(a) { turnBy = a; } };
}
