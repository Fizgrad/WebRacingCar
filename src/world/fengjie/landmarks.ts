import { TransformNode, type ShaderMaterial } from "../../babylon";
import { SceneryBodies } from "../../physics/scenery";
import type { PhysicsWorld } from "../../physics/world";
import type { RenderContext } from "../../render/scene";
import type { Vec2 } from "../../track/spline";
import { coachStation, school } from "./entrances";
import { van } from "../county/remains";
import { Building } from "../county/signs";
import type { TownAssets } from "../county/town";
import { amber, cream, jade, pane, red, slate, step, tile } from "../county/palette";
import { move } from "../county/street";
import { Props, steel } from "../props";
import { pagoda, promenade, yidouGate } from "./riverTowers";
import { hospital, museum } from "./institutions";
import { primarySchool, experimentalSchool } from "./campuses";
import { fengjieHotel, yangyang } from "./downtown";
import { countyHall } from "./countyHall";
import { laiweiGate } from "./laiwei";
import { runningTrack } from "./west";
import { tollBooth } from "./tollBooth";
import type { Fengjie } from "./land";

function ferry() {
  const g = new Props();
  g.box(red, 0, .48, 0, 24, 1.65, 6.36);
  g.box(tile, 0, 1.39, 0, 24.6, .23, 6.67);
  g.box(cream, -1, 2.69, 0, 16, 2.58, 5.7);
  g.box(pane, -1, 3.04, 0, 16.12, 1.26, 5.8);
  for (let i = -8; i < 8; i += 2) g.box(tile, i, 3.14, 0, .17, 1.73, 5.85);
  g.box(red, -1, 4.02, 0, 16.64, .26, 6.22);
  g.box(cream, 3, 5.04, 0, 5.18, 1.78, 4.94);
  g.box(pane, 3, 5.46, 0, 5.24, .76, 5.02);
  g.box(red, 3, 5.94, 0, 5.76, .21, 5.32);
  g.box(steel, -1, 6.28, 0, .12, 4.6, .12);
  return g;
}

export function buildLandmarks(ctx: RenderContext, phys: PhysicsWorld, map: Fengjie,
  { surface: town, tree }: TownAssets, river: ShaderMaterial) {
  type Site = Fengjie["sites"][number];
  const visible = new Map<Site, () => void>();
  function create(site: Site) {
    const root = new TransformNode("fengjie.places", ctx.scene);
    const bodies = new SceneryBodies(phys);
    const { kind, x, z, yaw } = site;
    const historic = kind === "yangyang" || kind === "hotel" || kind === "countyHall" ||
      kind === "primary" || kind === "experimental";
    const y = map.elevation(x, z);
    const plant = (across: number, along: number) => {
      const p = move(site, across, along);
      const ground = map.elevation(p.x, p.z);
      const crown = tree.createInstance("fengjie.court.tree");
      crown.parent = root;
      crown.position.set(p.x, ground, p.z);
      crown.scaling.setAll(1.25 + .29 * Math.cos(along));
      crown.rotation.y = across + along;
      crown.freezeWorldMatrix();
      bodies.trunk(p.x, ground, p.z, .21, 4.3);
    };
    const put = (g: Props, material = river, p = site, base = y, scale = 1, outline?: Props) => {
      const mesh = g.mesh(ctx.scene, "fengjie." + kind, material);
      mesh.parent = root;
      mesh.position.set(p.x, base, p.z);
      mesh.rotation.y = p.yaw;
      mesh.scaling.setAll(scale);
      if (outline) {
        // Preserve the window grids and sign atlas on the five old town outlines.
        const far = outline.mesh(ctx.scene, "fengjie." + kind + ".far", historic ? town : river);
        far.parent = mesh;
        mesh.addLODLevel(121, far);
      }
      mesh.addLODLevel(material === town && !outline && kind !== "toll" ? 193 : 578, null);
      mesh.freezeWorldMatrix();
      return mesh;
    };
    if (kind === "toll") {
      const g = tollBooth();
      // Join the water barriers to the side walls and enclose the islands.
      // The approach remains wide enough to turn a coach before the gate.
      const base = y+.06;
      const barrier = move(site,0,-8.72);
      bodies.box(barrier.x,base+.48,barrier.z,43.5,.96,.56,yaw);
      bodies.box(x,base+2.4,z,43.5,4.8,16.9,yaw);
      for (const side of [-1,1]) {
        const u = side*22;
        const wall = move(site,u,-4);
        g.box(step,u,.42,-4,.55,.92,28);
        g.box(tile,u,.9,-4,.6,.14,28);
        for (let d=-17; d<10; d+=3) g.box(amber,u-side*.29,.7,d,.06,.16,.35);
        bodies.box(wall.x,base+.48,wall.z,.6,.97,28,yaw);
        for (const d of [-21,-13,-5,3,11]) plant(side*26,d);
        plant(side*21,-32);
        plant(side*14,-39);
      }
      // The advance warning sits clear of the sight line to the booths.
      const sign = move(site,-10.6,-46.85);
      g.box(slate,-10.6,2.18,-46.85,.14,4.36,.14);
      g.box(tile,-10.6,3.2,-47,4.1,2.46,.125);
      g.tablet("tollRoad",-10.6,3.79,-47.087,4,1.17);
      g.tablet("tollClosed",-10.6,2.6,-47.087,4,1.12);
      bodies.trunk(sign.x,base,sign.z,.12,4.36);
      const mesh = put(g,town,site,base);
      ctx.landscape.shade.add(mesh, { ...site, w:43,d:11,h:10 });
    } else if (kind === "field") {
      put(runningTrack());
    } else if (kind === "museum" || kind === "hospital" || kind === "yidou" || historic) {
      const make = { museum, hospital, yidou: yidouGate, primary: primarySchool,
        experimental: experimentalSchool, countyHall, hotel: fengjieHotel, yangyang }[kind];
      const { model, collision } = make(true);
      const mesh = put(model, town, site, kind === "yidou" ? y + 3.4 : y, 1, make(false).model);
      bodies.mesh(mesh, ...collision);
      if (historic) {
        const [w,d,h] = kind === "countyHall" ? [63,14,22] : kind === "hotel" ? [32,14,31] :
          kind === "yangyang" ? [29,13,32] : [40,12,19];
        ctx.landscape.shade.add(mesh, { ...move(site,0,d/2), w,d,h });
      }
      if (kind === "countyHall") {
        for (const side of [-1,1]) {
          for (const d of [-22,-14,-6]) plant(side*30,d);
        }
      }
    } else if (kind === "station" || kind === "school") {
      const make = kind === "station" ? coachStation : school;
      const { model, collision } = make(true);
      bodies.mesh(put(model, town, site, y, 1, make(false).model), ...collision);
      if (kind === "station") {
        const p = { ...site, ...move(site, 8.9, -6.4) };
        const ground = map.elevation(p.x, p.z);
        put(van(true), town, p, ground);
        bodies.box(p.x, ground + 1.45, p.z, 7.4, 2.9, 2.29, yaw);
      }
    } else if (kind === "tower") {
      put(pagoda(true), town, site, y, 1, pagoda(false));
      bodies.box(x, y + 10, z, 7.55, 23, 7.55, yaw);
    } else if (kind === "gate") {
      const gate = laiweiGate();
      bodies.mesh(put(gate.model, town), ...gate.collision);
      for (const side of [-1, 1]) {
        plant(side * 12.5, -3.3);
        plant(side * 16.7, 2.7);
        for (let i = 0; i < 6; ++i) plant(side * (i%3 === 0 ? 7.5 : 11), 9 + 13 * i);
      }
    } else if (kind === "quay") {
      put(ferry(), river, site, 0);
    } else if (kind === "square") {
      const paving = new Props();
      promenade(paving);
      const column = move(site, -42, 22);
      bodies.trunk(column.x, y, column.z, 2.53, 24);
      for (const side of [-1, 1]) {
        const wing = move(site, side * 11.7, 27);
        bodies.box(wing.x, y + 2.75, wing.z, 6.9, 5.5, 1.44, yaw);
        for (let i = 0; i < 5; ++i) {
          const along = i * 14 - 28;
          plant(side * 31, along);
          const p = move(site, side * 31, along);
          paving.box(step, side * 31, .23, along, 3.6, .46, 3.6);
          paving.box(jade, side * 31, .48, along, 3.16, .11, 3.16);
          bodies.box(p.x, y + .23, p.z, 3.6, .46, 3.6, yaw);
        }
        for (const along of [-25, 0, 25]) {
          const p = move(site, side * 51, along);
          paving.box(slate, side * 51, 3.91, along, .25, 7.82, .25);
          paving.disc(amber, [side * 51, 7.92, along], 1.13, .36, "y", 8);
          bodies.trunk(p.x, y, p.z, .2, 8);
        }
      }
      put(paving);
      const monument = new Building();
      monument.box(step, 0, 1.72, 27, 16.5, 3.48, 1.42);
      monument.sign(50, 0, 1.74, 26.24, 15.3, 2.77, true);
      put(monument, town);
      const p = move(site, 0, 27);
      bodies.box(p.x, y + 1.72, p.z, 16.5, 3.48, 1.42, yaw);
    }
    return () => {
      bodies.dispose();
      root.dispose(false, false);
    };
  }
  return {
    update({ x, z }: Vec2) {
      for (const site of map.sites) {
        const d = (x - site.x) ** 2 + (z - site.z) ** 2;
        const remove = visible.get(site);
        if (remove && d > 664 ** 2) {
          remove();
          visible.delete(site);
        } else if (!remove && d < 613 ** 2) visible.set(site, create(site));
      }
    },
    dispose() {
      for (const remove of visible.values()) remove();
      visible.clear();
    },
  };
}
