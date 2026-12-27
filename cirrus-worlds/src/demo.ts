import * as T from "three";
import { Octree } from "three/examples/jsm/math/Octree.js";

// View-dependent lagoon, hills and reflections. No textures or external requests.
const sky = `
varying vec3 v;
uniform float t;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
    mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float ridge(vec2 p){
  return noise(p)*.55+noise(p*2.1)*.25+noise(p*5.)*.12+noise(p*12.)*.05+noise(p*26.)*.03;
}
void main(){
  vec3 d=normalize(v-cameraPosition);
  bool sea=d.y<0.;
  float rip=0.;
  if(sea){
    vec2 x=cameraPosition.xz+d.xz*cameraPosition.y/max(-d.y,.002);
    rip=noise(x*vec2(1.2,13.)+t*.35)+.5*noise(x*vec2(5.,31.)-t*.5)-.75;
    d.y=abs(d.y)+rip*(.012+.28*abs(d.y));
    d.x+=rip*.04;
  }
  vec3 peach=vec3(1.,.62,.48);
  vec3 c=mix(peach,vec3(.49,.39,.70),smoothstep(0.,.31,d.y));
  c=mix(c,vec3(.055,.082,.25),smoothstep(.17,.72,d.y));
  float clouds=ridge(d.xz*vec2(1.5,4.)/max(d.y,.04)+t*.009);
  c+=vec3(.23,.11,.12)*smoothstep(.51,.78,clouds);
  vec2 grid=d.xy*380.+d.z*90.;
  float star=hash(floor(grid));
  c+=smoothstep(.24,.5,d.y)*step(.99,star)*(1.-smoothstep(.02,.37,length(fract(grid)-.5)));
  float r=length(d-normalize(vec3(.055,.157,-1.)));
  c+=vec3(.45,.31,.14)*exp(-7.*r);
  c=mix(c,vec3(1.,.97,.82),1.-smoothstep(.084,.086,r));
  float h=ridge(4.*d.xz);
  if(d.y<.17*h-.005)c=mix(vec3(.59,.43,.65),peach,.5-h*.25);
  if(d.y<.16*ridge(8.*d.xz+6.)-.053)c=mix(vec3(.22,.19,.44),vec3(.6,.42,.61),h);
  if(sea)c=c*vec3(.69,.71,.87)+vec3(.09,.08,.17)+.09*rip;
  gl_FragColor=vec4(c,1.);
}`;

export function lagoon() {
  const scene = new T.Scene();
  const time = { value: 0 };
  const dome = new T.Mesh(
    new T.SphereGeometry(180, 48, 24),
    new T.ShaderMaterial({
      uniforms: { t: time },
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 v;void main(){ v=position; gl_Position=projectionMatrix*viewMatrix*vec4(v,1.); }`,
      fragmentShader: sky,
    }),
  );
  dome.renderOrder = -1;
  scene.add(dome, new T.HemisphereLight(0xffebfd, 0x9572ff, 1.55));
  const sun = new T.DirectionalLight(0xffcea0, 3.3);
  sun.position.set(-5, 5, -8);
  scene.add(sun);
  const stone = new T.MeshStandardMaterial({ color: 0x9386a9 });
  const trim = new T.MeshBasicMaterial({ color: 0xffda95 });
  const dark = new T.MeshStandardMaterial({ color: 0x383459 });
  const walls = new T.Group();
  scene.add(walls);
  function block(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    l: number,
    mat: T.Material,
    solid = false,
  ) {
    const b = new T.Mesh(new T.BoxGeometry(w, h, l), mat);
    b.position.set(x, y, z);
    (solid ? walls : scene).add(b);
  }
  for (let i = 0; i < 30; i++) {
    const z = 12 - 1.32 * i;
    block(0, 0.09, z, 4, 0.25, 1.29, stone);
    for (const s of [-1, 1]) block(1.77 * s, 0.22, z, 0.025, 0.015, 1.29, trim);
  }
  for (const z of [2, -6, -14, -22]) {
    for (const s of [-1, 1]) {
      block(2.05 * s, 1.62, z, 0.39, 3.24, 0.46, dark, true);
      block(1.847 * s, 1.62, z, 0.012, 3.24, 0.47, trim);
      for (const y of [0.34, 3.14])
        block(2.05 * s, y, z, 0.55, 0.18, 0.62, stone);
      for (const y of [0.55, 2.94])
        block(2.05 * s, y, z, 0.402, 0.043, 0.48, trim);
    }
    for (const [radius, tube, material] of [
      [2.05, 0.205, dark],
      [1.846, 0.018, trim],
      [2.25, 0.019, trim],
    ] as const) {
      const arc = new T.Mesh(
        new T.TorusGeometry(radius, tube, 16, 80, Math.PI),
        material,
      );
      arc.position.set(0, 3.24, z);
      walls.add(arc);
    }
  }
  const glow = new T.SphereGeometry(0.095, 16, 16);
  for (let i = 0; i < 56; i++) {
    const x = (i % 2 ? 1 : -1) * (3.4 + Math.sin(67 * i) ** 2 * 17);
    const z = 12 - ((i * 17) % 57);
    const h = 0.32 + Math.sin(71 * i) ** 4 * 4.7;
    block(x, h / 2, z, 0.24, h, 0.24, dark, true);
    const light = new T.Mesh(glow, trim);
    light.position.set(x, h + 0.16, z);
    scene.add(light);
  }
  const motes = new T.BufferGeometry();
  const positions = Array.from(
    { length: 1500 },
    (_, i) => Math.sin(i * i + 33) * [14, 6, 25][i % 3],
  );
  motes.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  const points = new T.Points(
    motes,
    new T.PointsMaterial({ color: 0xffedb7, size: 0.029 }),
  );
  scene.add(points);
  const tree = new Octree();
  tree.maxLevel = 7;
  tree.fromGraphNode(walls);
  return {
    scene,
    tree,
    animate: (t: number) => {
      time.value = t;
      points.position.y = 0.28 * Math.sin(t * 0.35);
    },
  };
}
