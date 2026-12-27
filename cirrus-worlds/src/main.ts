import * as T from "three";
import { Octree } from "three/examples/jsm/math/Octree.js";
import { PLYLoader } from "three/examples/jsm/loaders/PLYLoader.js";
import { lagoon } from "./demo";

const $ = (id: string) => document.getElementById(id)!;
const canvas = $("view") as HTMLCanvasElement;
const files = $("files") as HTMLInputElement;
const camera = new T.PerspectiveCamera(66, 1, 0.018, 400);
if (!canvas.getContext("webgl2", { antialias: true })) {
  $("message").hidden = false;
  $("message").textContent =
    "此设备没有启用 WebGL 2，请在支持硬件加速的浏览器中打开";
  throw new Error("WebGL 2 unavailable");
}
const renderer = new T.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(1.6, devicePixelRatio));
function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight, false);
}
resize();
window.addEventListener("resize", resize);

const demo = lagoon();
let scene = demo.scene;
let tree: Octree | undefined = demo.tree;
let release = () => {};
let yaw = 0,
  pitch = 0;
const keys = new Set<string>();
const stick = new T.Vector2();
function reset() {
  camera.position.set(0, 1.78, 7.4);
  if (scene !== demo.scene) camera.position.setScalar(0);
  yaw = pitch = 0;
  keys.clear();
}
reset();
$("reset").onclick = reset;
$("home").onclick = () => location.reload();
$("load").onclick = () => files.click();
let timer: number;
function notify(message: string, hold = false) {
  clearTimeout(timer);
  $("message").textContent = message;
  $("message").hidden = false;
  if (!hold)
    timer = window.setTimeout(() => ($("message").hidden = true), 4500);
}

function vector(data: unknown, fallback: T.Vector3) {
  return Array.isArray(data) && data.length === 3 && data.every(Number.isFinite)
    ? new T.Vector3().fromArray(data)
    : fallback;
}
async function loadScene(list: File[]) {
  const asset = list.find((f) => /\.spz$/i.test(f.name));
  if (!asset || !asset.size)
    throw Error("请选择非空 SPZ 文件，可同时选择 collision.ply、position.json");
  const meta = list.find((f) => f.name === "position.json");
  const info = meta ? JSON.parse(await meta.text()) : {};
  const root = new T.Group();
  const up = vector(info.up_direction, new T.Vector3(0, 1, 0)).normalize();
  const q = new T.Quaternion().setFromUnitVectors(up, new T.Vector3(0, 1, 0));
  const forward = vector(
    info.facing_direction,
    new T.Vector3(0, 0, -1),
  ).applyQuaternion(q);
  root.quaternion
    .setFromAxisAngle(new T.Vector3(0, 1, 0), Math.atan2(forward.x, -forward.z))
    .multiply(q);
  const scale = Number.isFinite(info.scale) && info.scale > 0 ? info.scale : 1;
  root.scale.setScalar(scale);
  root.position
    .copy(vector(info.center_point, new T.Vector3()))
    .applyQuaternion(root.quaternion)
    .multiplyScalar(-scale);
  const ply = list.find((f) =>
    /^(collision|mesh_simplified)\.ply$/i.test(f.name),
  );
  let collision: Octree | undefined;
  if (ply) {
    const geom = new PLYLoader().parse(await ply.arrayBuffer());
    if (!geom.index?.count)
      throw Error("碰撞文件需要包含三角面，请选择简化网格");
    const mesh = new T.Mesh(geom);
    root.add(mesh);
    collision = new Octree();
    collision.maxLevel = 7;
    collision.fromGraphNode(root);
    mesh.removeFromParent();
    geom.dispose();
  }
  const { SparkRenderer, SplatMesh } = await import("@sparkjsdev/spark");
  const splats = new SplatMesh({
    fileBytes: new Uint8Array(await asset.arrayBuffer()),
    fileName: asset.name,
  });
  try {
    await splats.initialized;
  } catch (err) {
    splats.dispose();
    throw err;
  }
  release();
  scene = new T.Scene();
  tree = collision;
  root.add(splats);
  const spark = new SparkRenderer({ renderer });
  scene.add(spark, root);
  release = () => {
    splats.dispose();
    spark.dispose();
  };
  reset();
  $("title").textContent = asset.name.slice(0, -4);
  $("tag").textContent = collision
    ? "SPZ　 /　 碰撞检测"
    : "SPZ　 /　 自由飞行";
  $("home").hidden = false;
  notify("已载入本地场景");
}

let busy = false;
async function openFiles(list: FileList) {
  if (busy) return;
  busy = true;
  notify("正在读取本地场景…", true);
  try {
    await loadScene(Array.from(list));
  } catch (err) {
    console.error(err);
    notify("导入失败，请检查 SPZ、碰撞网格和位置文件");
  } finally {
    busy = false;
    files.value = "";
  }
}
files.onchange = () => {
  if (files.files?.length) void openFiles(files.files);
};
window.ondragover = (e) => e.preventDefault();
window.ondrop = (e) => {
  e.preventDefault();
  if (e.dataTransfer) void openFiles(e.dataTransfer.files);
};
window.onkeydown = (e) => {
  keys.add(e.code);
  if (e.code === "KeyR") reset();
};
window.onkeyup = (e) => keys.delete(e.code);
window.onblur = () => {
  keys.clear();
  stick.setScalar(0);
};

function drag(
  target: HTMLElement,
  move: (x: number, y: number) => void,
  stop = () => {},
) {
  let x = 0,
    y = 0;
  target.onpointerdown = (e) => {
    target.setPointerCapture(e.pointerId);
    x = e.clientX;
    y = e.clientY;
  };
  target.onpointermove = (e) => {
    if (!target.hasPointerCapture(e.pointerId)) return;
    move(e.clientX - x, e.clientY - y);
    x = e.clientX;
    y = e.clientY;
  };
  target.onlostpointercapture = stop;
}
drag(canvas, (x, y) => {
  yaw -= x * 0.004;
  pitch = T.MathUtils.clamp(pitch - y * 0.004, -1.54, 1.54);
});
function movePad(x: number, y: number) {
  stick.add(new T.Vector2(x / 33, y / 33)).clampLength(0, 1);
  $("pad").firstElementChild!.setAttribute(
    "style",
    "transform:translate(" + stick.x * 33 + "px," + stick.y * 33 + "px)",
  );
}
drag($("pad"), movePad, () => {
  stick.setScalar(0);
  movePad(0, 0);
});
const pressed = (key: string) => Number(keys.has("Key" + key));
const body = new T.Sphere(new T.Vector3(), 0.17);
const motion = new T.Vector3();
let last = performance.now();
renderer.setAnimationLoop((now) => {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  camera.rotation.set(pitch, yaw, 0, "YXZ");
  motion
    .set(
      pressed("D") - pressed("A") + stick.x,
      pressed("E") - pressed("Q"),
      pressed("S") - pressed("W") + stick.y,
    )
    .clampLength(0, 1)
    .applyAxisAngle(camera.up, yaw)
    .multiplyScalar(dt * 2.9);
  if (motion.lengthSq()) {
    body.center.copy(camera.position).add(motion);
    const hit = tree?.sphereIntersect(body);
    if (!hit) camera.position.copy(body.center);
  }
  if (scene === demo.scene) {
    camera.position.clamp(
      new T.Vector3(-25, 0.5, -34),
      new T.Vector3(25, 14, 18),
    );
    demo.animate(now / 1000);
  }
  renderer.render(scene, camera);
});
