import type { Scene, ShaderMaterial } from "../babylon";
import { Finish, SceneryMesh, type Tint, type Vertex } from "./sceneryMesh";

function generator(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

const bark: Tint = [.345, .247, .193];
const streetBark: Tint = [.345, .247, .193, Finish.wood];
const tau = 2*Math.PI;

/** Tapered, buried base and a crooked leader shared by both detail levels. */
function stem(g: SceneryMesh, conifer: boolean, sides: number, thickness = 1) {
  const trunk = conifer
    ? [[-.25,.138,0], [.55,.097,0], [2.55,.082,.043], [5.03,.026,.022]]
    : [[-.25,.346,0], [.39,.184,.024], [1.68,.16,.124], [3.91,.068,-.191]];
  g.surface(conifer || thickness < 1 ? bark : streetBark,sides,3,(i,k) => {
    const [y,w,bend] = trunk[k], a = tau*i/sides;
    const r = w*thickness*(k ? 1 : i%2 ? .73 : 1.25);
    return [r*Math.sin(a)+bend,y,r*Math.cos(a)+bend*.55];
  }, (i,k) => (.77+.17*Math.sin(i*2.26)) * (k===1 ? 1.21 : .95));
}

function treeMeshes(scene: Scene, mat: ShaderMaterial, name: string,
  near: SceneryMesh, far: SceneryMesh, distance: number) {
  const mesh = near.mesh(scene,name,mat);
  const small = far.mesh(scene,name+".far",mat);
  small.parent = mesh;
  small.isVisible = mesh.isVisible = false;
  mesh.addLODLevel(distance,small);
  return mesh;
}

/** The same folded, downward sweeping sprays at both distances. The close
 * mesh has fingers along the outside of each spray to catch the sun. */
export function pine(scene: Scene, mat: ShaderMaterial) {
  const near = new SceneryMesh(), far = new SceneryMesh(), rng = generator(416);
  stem(near,true,6);
  stem(far,true,3);
  const count = 74;
  for (let i = 0; i<count; i++) {
    const f = i/count, a = i*2.399 + rng()*.485;
    const s = Math.sin(a), c = Math.cos(a);
    const r = (1.17+.44*rng())*(1-.93*f)**.75;
    const y = .976+4.09*f;
    const rise = .241-r*(.356+.176*rng());
    const tone = f*.52+.474*rng();
    const color: Tint = [.137+.136*tone,.25+.179*tone,.186+.119*tone];
    const point = (t: number, w: number, h: number): Vertex =>
      [r*(c*t-s*w), y+rise*t+h*r, r*(s*t+c*w)];
    const tip = point(1,0,.029), start = point(0,0,.226);
    for (const sign of [-1,1]) {
      const outer = point(.56,.352*sign,-.122);
      far.triangle(color,start,point(.44,.474*sign,-.159),tip,.63,1.23);
      near.triangle(color,start,outer,tip,.68,1.24);
      near.triangle(color,start,point(.21,.327*sign,-.152),outer,.47,.84);
      for (let j=0; j<3; j++) {
        const u = .386+j*.185;
        near.triangle(color, point(u-.287,.09*sign,.072), point(u+.176,.016*sign,-.008),
          point(u+.224,sign*(.512-.361*u),-.187+.092*rng()), .824,1.18+.235*rng());
      }
    }
  }
  return treeMeshes(scene,mat,"pine.proto",near,far,76);
}

/** Overlapping rounded boughs. Share the same centres and palette at
 * both resolutions so the silhouette stays full when detail drops. */
export function broadleaf(scene: Scene, mat: ShaderMaterial, type: "tree" | "shrub" | "orchard" | "sapling" = "tree") {
  const shrub = type === "shrub", young = type === "sapling";
  const count = shrub || young ? 9 : 15;
  const near = new SceneryMesh(), far = new SceneryMesh();
  const rng = generator(shrub ? 133 : young ? 364 : 293);
  if (!shrub) {
    stem(near,false,young ? 5 : 8,young ? .68 : 1);
    stem(far,false,young ? 3 : 4,young ? .68 : 1);
  }
  const radii = [.004,.75,1,.81,.004], rise = [-.76,-.53,-.041,.5,.75];
  const distantRadii = [.004,1.04,.95,.004], distantRise = [-.75,-.26,.35,.75];
  for (let i = 0; i<count; i++) {
    const a = i*2.399+rng()*.48, f = i/(count-1);
    const spread = (shrub ? .77 : young ? .86 : 1.55)*(.81+.28*rng())*Math.sqrt(1-f*f);
    const x = Math.sin(a)*spread-f*(shrub ? .07 : .264), z = Math.cos(a)*spread;
    const y = shrub ? .134+.558*f+rng()*.195 : (young ? 1.94+2.51*f : 2.43+1.94*f)+.43*rng();
    const r = (shrub ? .49 : young ? .97 : 1.135)*(.84+.315*rng());
    if (!shrub && i < (young ? 6 : 10)) {
      const start: Vertex = [.11-.224*f,(young ? .84 : 1.42)+1.53*f,.05];
      const elbow: Vertex = [x*.68,y*.78,z*.68], tip: Vertex = [x,y,z];
      if (young) near.beam(bark,start,tip,.091);
      else {
        near.beam(bark,start,elbow,.133);
        near.beam(bark,elbow,tip,.082);
      }
      if (i<(young ? 2 : 3)) far.beam(bark,start,tip,young ? .087 : .125);
    }
    const tone = rng()*.395+.445*f+(young ? .19 : .06);
    const leaf: Tint = [.164+.205*tone, .302+.202*tone, .154+.115*tone];
    const point = (angle: number, t: number, h: number): Vertex => {
      const reach = r*t*(1+.051*Math.sin(angle*3+a));
      return [x+reach*Math.sin(angle), y+r*(h+t*.06*Math.sin(angle*2+a)), z+reach*Math.cos(angle)];
    };
    const n = young ? 6 : shrub ? 7 : 8;
    near.surface(leaf,n,4,(j,k) => point(tau*j/n+a+(k%2)*Math.PI/n,radii[k],rise[k]),
      (j,k) => .622+.143*k+.045*Math.sin(j*4.82+a));
    // Small secondary crowns grow out of the lower boughs. They are
    // tucked into the main mass before the distance switch. Finish.hide
    // identifies these close details in the shared instanced leaf shader.
    if (!shrub && !young && i < 6) {
      const tuft: Tint = [.27+.12*tone,.398+.14*tone,.175+.063*tone,Finish.hide];
      const [u,v,w] = point(a+.37,.81,.26);
      const edge = (j: number): Vertex =>
        [u+.48*r*Math.sin(a+j*Math.PI/2),v+.046*r*Math.cos(j*Math.PI),w+.48*r*Math.cos(a+j*Math.PI/2)];
      for (let j=0;j<4;j++) {
        near.triangle(tuft,edge(j),edge(j+1),[u,v+.29*r,w],.98,1.13);
        near.triangle(tuft,edge(j+1),edge(j),[u,v-.33*r,w],.98,.56);
      }
    }
    // Keep the outer shoulders and the top, simplifying the overlapping centre.
    if (type === "orchard" || (i%2 && (young || i>=3))) continue;
    const sides = shrub || young ? 4 : 6;
    far.surface(leaf,sides,3,(j,k) => point(tau*j/sides+a+(k%2)*.52*Math.PI/sides,
      distantRadii[k],distantRise[k]), (_,k) => .622+.19*k);
  }
  if (type === "orchard") return near.mesh(scene,"tree.proto",mat);
  const name = shrub ? "bush.proto" : young ? "sapling.proto" : "tree.proto";
  const mesh = treeMeshes(scene,mat,name,near,far,shrub ? 30 : young ? 37 : 52);
  mesh.addLODLevel(157,null);
  return mesh;
}

/** A whole verge strip is one instance. Vary clump spacing and use
 * slender tapered blades, pale seed heads and darker roots for backlighting. */
export function grassPatch(scene: Scene, mat: ShaderMaterial) {
  const g = new SceneryMesh();
  const rng = generator(7919);
  const colors: Tint[] = [
    [.354, .483, .226], [.625, .597, .317],
    [.287, .417, .235], [.45, .523, .243],
  ];
  const mobile = typeof navigator !== "undefined" && navigator.maxTouchPoints > 0;
  for (let i = 0; i < (mobile ? 105 : 178); i++) {
    const x = rng() ** 1.36 * 2.83;
    const z = 10.8 * (rng() - 0.5);
    const sway = .081 * Math.sin(z * 1.5 + x);
    const color = colors[Math.floor(rng() * colors.length)];
    const cluster = .773 + .194*Math.cos(2.18*z+x) + .187*Math.cos(3.18*x-z);
    const edge = Math.max(.22, Math.min(1.19,.64+x, 3.25-x, 5.8-Math.abs(z)));
    const h = (.167 + .317*rng()) * edge * cluster;
    for (let j = 0; j < 4; j++) {
      const a = rng() + j*1.57, c = Math.cos(a), s = Math.sin(a);
      const px = x + .11*c + .24*rng(), pz = z + .11*s + .26*rng();
      const w = Math.min(.034, .014 + .004 * x + rng()*.014);
      const dx = w*s, dz = -w*c, bend = (.19+.47*rng())*h;
      const tip: Vertex = [px+sway+c*bend, h*(.487+.756*rng()), pz+s*bend];
      g.triangle(color, [px-dx,-.038,pz-dz], [px+dx,-.038,pz+dz], tip, .49, 1.24);
      if (j===0 && h>.25) {
        const [u, y, v] = tip;
        g.triangle([.91,.794,.512], [u-.015,y-.031,v], [u+.015,y-.031,v],
          [u+.041,y+.098,v+.018], .91, 1.18);
      }
    }
  }
  const mesh = g.mesh(scene, "grass.proto", mat);
  mesh.isVisible = false;
  mesh.addLODLevel(83, null);
  return mesh;
}
