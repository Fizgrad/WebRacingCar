import type { StreamJobs } from "../streamQueue";
import type { PhysicsWorld } from "../../physics/world";
import type { RenderContext } from "../../render/scene";
import { random, tint } from "../county/palette";
import { SceneryMesh, type Tint } from "../sceneryMesh";
import { leafSurface } from "../terrain";
import type { Fengjie } from "./land";
import type { Crown, canopyShade } from "./canopy";
import { planted, fieldEdge } from "./west";
import { NearbyContacts, streamTiles, tileSeed } from "./stream";

const SIZE = 144;
const bark: Tint = [.24, .169, .115];
const leaves: Tint[] = [[.197, .354, .231], [.299, .414, .17], [.131, .288, .216], [.166, .317, .236],
  [.166, .337, .154]];

/** One opaque draw per hillside tile. The roadside uses the original
 * detailed trees. Beyond those, staggered crowns follow the actual grade
 * of each trunk instead of sitting on a flat patch rotated into the hill. */
function tree(g: SceneryMesh, x: number, y: number, z: number, h: number, type: number, turn: number, lod: number) {
  const orchard = type === 4, evergreen = type === 2 || type === 3;
  const w = h * (evergreen ? .278 : orchard ? .56 : .468);
  const leaf = tint(leaves[type], .96 + .19 * Math.cos(turn * 3));
  if (lod) {
    // At a distance merge each crown into a small, closed volume.
    // Retain the same silhouette, tint and wind origin as the close mesh.
    const sides = lod === 1 ? 5 : 4;
    g.surface(leaf, sides, 2, (i, j) => {
      const a = turn + i * 2 * Math.PI / sides;
      const r = w * (j === 1 ? 1.14 : .055);
      return [x + r * Math.sin(a), y + h * (j === 2 ? 1 : j === 1 ? evergreen ? .29 : .59 : -.08),
        z + r * Math.cos(a)];
    }, (_, j) => .49 + .31 * j);
    g.groupUV(y, h);
    return;
  }
  g.surface(bark, 3, 1, (i, j) => {
    const angle = turn + i * Math.PI * 2 / 3;
    const r = h * (j ? .016 : .033);
    return [x + Math.sin(angle) * r, y + (j ? h * .57 : -1.55), z + Math.cos(angle) * r];
  });
  const crown = (base: number, tip: number, radius: number, shift = 0) => {
    const small = !!shift || orchard;
    const sides = small ? 5 : 6, steps = evergreen ? 1 : small ? 2 : 3;
    const dx = Math.sin(turn)*w, dz = Math.cos(turn)*w;
    g.surface(shift ? tint(leaf, 1.13) : leaf, sides, steps, (i, j) => {
      const angle = turn + i * 2*Math.PI/sides + .17 * j;
      const factor = j === steps ? .018 : evergreen || j === 1 ? 1 : j ? .78 : .19;
      const r = radius * factor * (.936 + .121 * Math.sin(i * 3.5 + turn));
      const rise = j / steps;
      const top = base + (tip-base)*rise + .043*Math.cos(i+turn)*factor;
      const bias = shift - .178*rise;
      return [x + r*Math.sin(angle) + dx*bias, y + top*h, z + r*Math.cos(angle) + dz*bias];
    }, (_, j) => .52 + .79*j/steps);
  };
  if (evergreen) {
    crown(.14, .82, w);
    crown(.41, 1, w * .73);
  } else {
    crown(.16, 1, w);
    if (!orchard) crown(.21, .71 + .12*Math.cos(turn*5), w*.64, .61);
  }
  g.groupUV(y, h);
}

/** Small terraces above rural roads. Rows run across the local fall
 * line. The crowns follow the relief without flattening the terrain. */
function orchards(map: Fengjie, u: number, v: number,
  plant: (x: number, y: number, z: number, h: number, type: number, angle: number) => void) {
  for (let i=0; i<3; i++) for (let j=0; j<3; j++) {
    const rng = random(tileSeed(u*3+i, v*3+j, 7124));
    if (rng() < .44) continue;
    const cx = (u*3+i)*48+19+rng()*10, cz = (v*3+j)*48+19+rng()*10;
    const road = map.nearest(cx,cz,157);
    if (!road || road.road.zone !== "hill" || road.distance < 46 || map.shore(cx,cz) < 25 ||
      map.reserved(cx,cz,24)) continue;
    const y = map.ground(cx,cz,road);
    if (y > 556) continue;
    const a = (map.ground(cx+7,cz,undefined) - y)/7;
    const b = (map.ground(cx,cz+7,undefined) - y)/7;
    const grade = Math.hypot(a,b);
    if (grade < .09 || grade > .92) continue;
    const nx = a/grade, nz = b/grade;
    for (let row = -2; row<=2; row++) {
      const depth = row*5.4;
      for (let k=-3; k<=3; k++) {
        const side = (k + .2*rng() - .1)*4.85;
        const x = cx + nx*depth - nz*side, z = cz + nz*depth + nx*side;
        if (map.nearest(x,z,37)) continue;
        const h = 2.88 + rng()*1.38;
        plant(x,map.ground(x,z,undefined),z,h,4,rng()*6.28);
      }
    }
  }
}

export function buildWoods(ctx: RenderContext, phys: PhysicsWorld, map: Fengjie, jobs: StreamJobs,
  shade: ReturnType<typeof canopyShade>) {
  const material = leafSurface(ctx.scene, ctx.daylight, true);
  const forest = streamTiles(phys, jobs, SIZE, ctx.daylight.quality, "forest", (u, v, lod) => {
    const rng = random(tileSeed(u, v, 930137));
    const contacts = new NearbyContacts();
    const crowns: Crown[] = [];
    let plantedAny = false;
    const g = new SceneryMesh();
    const x0 = u * SIZE, z0 = v * SIZE;
    function plant(x: number, y: number, z: number, h: number, type: number, angle: number) {
      if (lod) {
        const keep = ctx.daylight.quality.detail.foliage * (lod === 1 ? 1 : .8);
        // Thin by position, never by skipping draws in the layout RNG.
        if ((tileSeed(Math.round(x*2), Math.round(z*2), 291) & 1023) / 1024 >= keep) return;
      }
      tree(g, x - x0, y, z - z0, h, type, angle, lod);
      plantedAny = true;
      if (!lod) {
        contacts.add(x, z, bodies => bodies.trunk(x, y - .5, z, .024 * h, .57 * h + .5));
        crowns.push({ x,z,h,r: h*(type===2 || type===3 ? .3 : .49) });
      }
    }
    orchards(map, u, v, plant);
    for (let i = 0; i < 16; i++) {
      const cx = x0 + (i%4 + rng()) * SIZE/4, cz = z0 + (Math.floor(i/4) + rng()) * SIZE/4;
      const closest = map.nearTown(cx, cz) ? map.nearest(cx, cz, 232) : undefined;
      if (map.shore(cx, cz) < -18 || map.reserved(cx, cz, 16)) continue;
      // Keep the existing shopfronts, apartment terraces and rural props clear.
      const town = closest && closest.road.zone !== "hill";
      if (town && (closest.distance > 60 || closest.road.zone !== "bank")) continue;
      const type = Math.floor(rng() * (town ? 2 : 4));
      const count = 5 + Math.floor(rng() * 9);
      const size = (town ? 3.2 : 6.8) + rng() * (type >= 2 ? 6.9 : 4);
      for (let j = 0; j < count; j++) {
        const a = j * 2.4 + rng() * .68;
        const offset = Math.sqrt(j) * (4 + 2 * rng());
        const x = cx + Math.sin(a) * offset, z = cz + Math.cos(a) * offset;
        if (map.shore(x, z) < 6 || map.reserved(x, z, 6)) continue;
        const road = map.nearest(x, z, 61);
        if (town) {
          if (!road || road.road.zone !== "bank" || road.distance < 35 || road.distance > 51) continue;
        } else if (road && (road.road.zone !== "hill" || road.distance < 35)) continue;
        const y = map.ground(x, z, road), h = size * (.78 + .45 * rng());
        plant(x, y, z, h, type, rng() * 6.28);
      }
    }
    // A regular, jittered planting rhythm in the interchange. Stagger the
    // broader crowns on the wooded slope below the third bridge.
    if (x0 < -591 && x0 + SIZE > -1425 && z0 < -180 && z0 + SIZE > -680) {
      const rows = x0 < -1200 ? 24 : 16;
      const seed = random(tileSeed(u, v, 63475));
      for (let i = 0; i < rows; i++) for (let j = 0; j < rows; j++) {
        const x = x0 + (i + .15 + seed() * .7) * SIZE / rows;
        const z = z0 + (j + .15 + seed() * .7) * SIZE / rows;
        if (!planted(x, z) || fieldEdge(x, z) < 4) continue;
        const p = map.nearest(x, z, 38);
        if (p && p.distance < (p.road.zone === "bridge" ? 16 : p.road.half + 4.4)) continue;
        const y = map.ground(x,z,p), h = (x < -1200 ? 3.25 : 6.6) * (.72 + seed() * .75);
        plant(x, y, z, h, seed() < .68 ? 0 : 1, seed() * 6.28);
      }
    }
    if (!plantedAny) return;
    const mesh = g.mesh(ctx.scene, "fengjie.grove", material);
    mesh.position.set(x0, 0, z0);
    mesh.freezeWorldMatrix();
    if (crowns.length) shade.add(mesh, crowns);
    return { mesh, contacts };
  });
  return {
    get loaded() { return forest.loaded; },
    update: forest.update,
    dispose() {
      forest.dispose();
      material.dispose();
    },
  };
}
