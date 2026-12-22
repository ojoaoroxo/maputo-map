// AR inside the page (WebXR, Chrome on Android). The monument is drawn straight away at a set distance; the ground height is corrected once the phone finds it.
import * as THREE from './three/three.module.min.js';
import { GLTFLoader } from './three/GLTFLoader.js';
const cache = new Map(), loadModel = src => { if (!cache.has(src)) { const p = new GLTFLoader().loadAsync(src).then(g => g.scene); p.catch(() => cache.delete(src)); cache.set(src, p); } return cache.get(src); };
export const preload = src => loadModel(src).catch(() => {});
export async function startXR({ src, root, start, onstate, onend }) {
  // The session must be requested first, while the tap still counts as the visitor's permission
  const session = await navigator.xr.requestSession('immersive-ar', { optionalFeatures: ['local-floor', 'hit-test', 'dom-overlay'], domOverlay: { root } });
  let renderer, over = false; const finish = () => { if (over) return; over = true; renderer?.setAnimationLoop(null); renderer?.dispose(); onend(); }; session.addEventListener('end', finish);
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true }); renderer.xr.enabled = true;
    let floor = 0; try { await session.requestReferenceSpace('local-floor'); renderer.xr.setReferenceSpaceType('local-floor'); } catch { renderer.xr.setReferenceSpaceType('local'); floor = -1.45; } // without a floor estimate, assume a phone held at chest height
    await renderer.xr.setSession(session);
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(60, 1, .05, 400), hold = new THREE.Group(); scene.add(hold, new THREE.HemisphereLight('#ffffff', '#9a8aa8', 2.6)); const sun = new THREE.DirectionalLight('#fff3dc', 2); sun.position.set(-4, 9, 5); scene.add(sun); hold.visible = false;
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 8, 64, 64, 62); gr.addColorStop(0, 'rgba(12,6,28,.6)'); gr.addColorStop(1, 'rgba(12,6,28,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    let dist = start, turn = 0, yaw = 0, want = true, model = null, ground = false, hits = null;
    loadModel(src).then(m => { model = m.clone(); const w = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3()).x, s = new THREE.Mesh(new THREE.PlaneGeometry(w, w).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); s.position.y = .01; hold.add(model, s); }).catch(() => onstate('nomodel'));
    if (session.enabledFeatures?.includes('hit-test') ?? session.requestHitTestSource) try { hits = await session.requestHitTestSource({ space: await session.requestReferenceSpace('viewer') }); } catch { hits = null; }
    const p = new THREE.Vector3(), f = new THREE.Vector3(), q = new THREE.Quaternion(), origin = new THREE.Vector3(); let n = 0;
    renderer.setAnimationLoop((t, frame) => { const ref = renderer.xr.getReferenceSpace(), pose = frame?.getViewerPose(ref);
      if (pose) { const a = pose.transform; p.copy(a.position); q.copy(a.orientation); n++;
        if (hits) { const r = frame.getHitTestResults(hits)[0]?.getPose(ref); if (r) { const y = r.transform.position.y, up = f.set(0, 1, 0).applyQuaternion(r.transform.orientation).y; if (up > .9 && y < p.y - .6 && y > p.y - 2.4) { floor = y; if (!ground) { ground = true; onstate('ground'); } if (hold.visible) hold.position.y += (floor - hold.position.y) * .2; } } }
        if (want && model && n > 12) { want = false; f.set(0, 0, -1).applyQuaternion(q); if (Math.hypot(f.x, f.z) > .15) yaw = Math.atan2(-f.x, -f.z); origin.copy(p); hold.visible = true; move(); onstate(ground ? 'placed' : 'shown'); } }
      renderer.render(scene, cam); });
    const move = () => { hold.position.set(origin.x - Math.sin(yaw) * dist, floor, origin.z - Math.cos(yaw) * dist); hold.rotation.y = yaw + turn; };
    onstate('started');
    return { place() { want = true; }, far(d) { dist = d; if (hold.visible) move(); }, turn(a) { turn = a; hold.rotation.y = yaw + turn; }, stop() { session.end().catch(finish); }, info: () => ({ visible: hold.visible, pos: hold.position.toArray(), eye: p.toArray(), ground }) };
  } catch (e) { session.end().catch(() => {}); throw e; }
}
