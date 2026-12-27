import { Mesh, ShaderMaterial, Vector3, VertexData } from "../babylon";
import { relativeGLSL, relativeUniforms } from "./relative";
import type { RenderContext } from "./scene";

const vertexSource = `
precision highp float;
attribute vec3 position;
attribute vec4 color;
attribute vec2 uv;
${relativeGLSL}
uniform mat4 world;
uniform vec3 sunDir, wind, climate, skyColor, sunColor;
uniform float flight, riverside;
varying vec3 light;
varying float opacity;
void main() {
  vec3 p = position;
  float t = wind.z+uv.y;
  // The wrist trails the shoulder on an upstroke. Rotate both bones so
  // the wing's reach shortens at the top of the stroke and during a bank.
  float phase = 15.2*t+.39*sin(.89*t);
  float glide = smoothstep(-.24,.57,sin(1.37*t));
  float shoulder = .104+.66*sin(phase)*glide;
  float wrist = shoulder-.082+.514*sin(phase-.89)*glide;
  float arm = min(.372,abs(uv.x));
  float tip = max(.0,abs(uv.x)-arm);
  float bank = .19*sin(.64*wind.z+uv.y*.58);
  shoulder += sign(uv.x)*bank;
  wrist += sign(uv.x)*bank;
  p.x += sign(uv.x)*(arm*cos(shoulder)+tip*cos(wrist)-abs(uv.x));
  p.y += arm*sin(shoulder)+tip*sin(wrist)+.47*sin(.83*t)-.042*glide*sin(phase);
  p.z -= tip*.123*glide*(1.-cos(phase));
  vec3 ray = relativePoint(world,p);
  float d = length(ray);
  float sun = max(0.,dot(normalize(ray),sunDir));
  float wing = smoothstep(.03,.68,arm+tip);
  float feather = mix(.84,.69+.24*cos(wrist),wing);
  vec3 coat = mix(vec3(.246,.239,.27),vec3(.981,.975,.926),riverside);
  vec3 diffuse = .114+skyColor*.48+sunColor*(.134+.56*sunDir.y)*feather;
  light = color.rgb*coat*diffuse*(1.-.86*pow(sun,4.));
  light += color.rgb*sunColor*pow(sun,11.)*(.046+.25*wing);
  opacity = flight*smoothstep(.37,.55,climate.x)*(1.-smoothstep(142.,294.,d));
  opacity *= smoothstep(1.,3.7,d)*(1.-.104*climate.y);
  gl_Position = projectRelative(ray);
}`;

type Point = readonly [number,number,number];
const feathers: Point = [.91,.94,.966];
const ink: Point = [.235,.218,.2];
const bill: Point = [.936,.59,.204];

/** A tucked neck, thin trailing legs and separate primary feathers give
 * the flock a silhouette from the river as well as from the bridge. */
function birds() {
  const positions: number[] = [], uvs: number[] = [], colors: number[] = [], indices: number[] = [];
  for (let i=0;i<7;i++) {
    const side = i%2 ? 1 : -1;
    const x = side*(i*1.574+.731*Math.sin(i*2.7)), y = .96*Math.sin(i*2.31), z = -i*2.21+Math.sin(i*1.238);
    const phase = .738*i+.223*Math.cos(2.1*i);
    const point = (u: number,v: number,w: number,tone = 1, pigment = feathers, span = 0) => {
      positions.push(x+u,y+v,z+w);
      uvs.push(span,phase);
      colors.push(pigment[0]*tone,pigment[1]*tone,pigment[2]*tone,1);
      return positions.length/3-1;
    };
    const strip = (a: number,b: number,c: number,d: number) => {
      indices.push(a,b,c,c,d,a);
    };
    let last = -1;
    for (const [along,rise,r] of [[-.357,.021,.018],[-.158,.004,.074],[.014,0,.091],[.146,.018,.074],
      [.182,.086,.048],[.146,.152,.034],[.218,.183,.055],[.27,.182,.019]]) {
      const ring = positions.length/3;
      for (let j=0;j<7;j++) {
        const a = j*2*Math.PI/7;
        point(Math.sin(a)*r,rise+Math.cos(a)*r,along,.877+.19*Math.cos(a));
        if (last>=0) strip(last+j,last+(j+1)%7,ring+(j+1)%7,ring+j);
      }
      last = ring;
    }
    for (const s of [-1,1]) {
      const tip = point(0,.176,.424,.48,bill);
      const root = point(s*.026,.181,.245,.91,bill);
      indices.push(point(0,.203,.232,1.15,bill),root,tip,root,point(0,.161,.238,.7,bill),tip);
      const eye = point(.056*s,.194,.227,.12,ink);
      for (let j=0;j<7;j++) {
        const a = j*Math.PI*2/7, b = (j+1)*Math.PI*2/7;
        indices.push(eye,point(s*.055,.194+.009*Math.cos(a),.227+.009*Math.sin(a),.55,ink),
          point(s*.055,.194+.009*Math.cos(b),.227+.009*Math.sin(b),.55,ink));
      }
      // Two narrow plumes sweep back from the crown.
      indices.push(point(s*.017,.223,.23,.92),point(s*.019,.205,.19,1.),point(s*.032,.159,.035,1.12));
      strip(point(0,.032,-.18),point(s*.121,.043,-.32),point(s*.065,.017,-.437),point(0,.018,-.425));
      strip(point(.021*s,-.016,-.14,1,ink),point(.047*s,-.016,-.14,1,ink),
        point(.069*s,-.046,-.669,1,ink),point(.056*s,-.046,-.645,1,ink));
      const feather = (u: number,v: number,w: number,tone: number) => point(s*u,v,w,tone,feathers,s*u);
      let fore = feather(.014,.055,.137,.97), aft = feather(.013,.05,-.18,.87);
      for (const [r,h,lead,tail] of [[.218,.055,.177,-.162],[.372,.07,.177,-.127],
        [.562,.059,.112,-.104],[.689,.05,.013,-.148]]) {
        const a = feather(r,h,lead,1.12), b = feather(r,h,tail,.827);
        strip(fore,a,b,aft);
        fore = a;
        aft = b;
      }
      for (let j=0;j<6;j++) {
        const t=j/5, base=.063-.177*t, end=.029-.284*t;
        const span = .749+.118*Math.sin(1.28+.49*j);
        const u = feather(span-.043,.046,end,.884), v = feather(span-.039,.041,end-.035,.73);
        strip(feather(.597,.054,base,.978),u,v,feather(.597,.049,base-.067,.854));
        indices.push(u,v,feather(span+.014,.06,end-.032,.83));
      }
      for (let j=0;j<12;j++) {
        const along = .089+j*.04;
        const z = -.19+.156*along;
        indices.push(feather(along,.041,z+.159,1.),feather(along+.064,.043,z+.158,.896),
          feather(along+.124,.021,z-.026,.73));
      }
    }
  }
  const data = new VertexData();
  data.positions=positions;
  data.uvs=uvs;
  data.colors=colors;
  data.indices=indices;
  return data;
}

export function createFlock({scene,daylight,elevation}: RenderContext) {
  const material = new ShaderMaterial("valley.birds",scene,{
    vertexSource,
    fragmentSource: `
      precision highp float;
      varying float opacity;
      varying vec3 light;
      void main() {
        if (opacity<.004) discard;
        gl_FragColor = vec4(light,opacity);
      }`,
  },{attributes:["position","uv","color"],uniforms:[...relativeUniforms],needAlphaBlending:true});
  material.backFaceCulling=false;
  daylight.bind(material);
  const mesh = new Mesh("valley.birds",scene);
  mesh.material = material;
  mesh.isPickable = mesh.isVisible = false;
  birds().applyToMesh(mesh);
  const origin = new Vector3();
  let last = -1;
  function update(seconds: number,velocity: Vector3,car?: Vector3,yaw = 0) {
    const flight = Math.floor(seconds/53), t = seconds%53-24;
    mesh.isVisible = !!car && daylight.climate.x>.37 && Math.abs(t)<14 && daylight.weather!=="rain";
    if (!mesh.isVisible || !car) return;
    // Lock the flight path on entry. Panning or braking leaves the birds
    // following the same curve. Start further ahead on a fast approach.
    if (last!==flight) {
      last=flight;
      const speed = velocity.x*Math.sin(yaw)+velocity.z*Math.cos(yaw);
      const lead = 114+Math.min(117,Math.max(0,speed*4.7));
      origin.set(car.x+lead*Math.sin(yaw),car.y+24,car.z+lead*Math.cos(yaw));
      mesh.rotation.y = yaw+(flight%2 ? -1.24 : 1.43);
      if (elevation) {
        for (let s=-144;s<=144;s+=24) {
          const y = elevation(origin.x+s*Math.sin(mesh.rotation.y),origin.z+s*Math.cos(mesh.rotation.y));
          origin.y=Math.max(origin.y,Math.min(car.y+68,y+12));
        }
      }
      material.setFloat("riverside",car.y<135 ? 1 : 0);
    }
    const heading = mesh.rotation.y;
    mesh.position.set(origin.x+Math.sin(heading)*12*t,origin.y+1.91*Math.sin(.324*t),
      origin.z+Math.cos(heading)*12*t);
    const f = Math.min(1,(14-Math.abs(t))/2.7);
    material.setFloat("flight",f*f*(3-2*f));
  }
  return { mesh, material, update };
}
