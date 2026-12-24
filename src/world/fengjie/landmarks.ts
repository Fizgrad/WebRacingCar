import { TransformNode, type ShaderMaterial } from "../../babylon";
import { SceneryBodies } from "../../physics/scenery";
import type { PhysicsWorld } from "../../physics/world";
import type { RenderContext } from "../../render/scene";
import type { Vec2 } from "../../track/spline";
import { civic } from "../county/places";
import { van } from "../county/remains";
import { Building } from "../county/signs";
import type { TownAssets } from "../county/town";
import { cream, jade, pane, red, slate, step, tile } from "../county/palette";
import { move } from "../county/street";
import { brass, ivory, Props, steel, tau } from "../props";
import type { Vertex } from "../sceneryMesh";
import { laiweiGate } from "./laiwei";
import { runningTrack } from "./west";
import type { Fengjie } from "./land";

// Yaokui Pagoda at Baotaping. The white hexagonal storeys narrow toward
// the bronze finial. Reuse the existing colour palette and solid primitives.
function pagoda() {
  const g = new Props();
  g.disc(step, [0, -1.42, 0], 5.62, 3.54, "y", 6);
  for (let j = 0; j < 7; ++j) {
    const y = .34 + 3.48 * j, radius = 4.1 - .365 * j;
    const at = (i: number, h: number): Vertex => [radius * Math.cos(tau * i / 6), y + h, radius * Math.sin(tau * i / 6)];
    for (let i = 0; i < 6; ++i) {
      g.quad(ivory, at(i, 0), at(i + 1, 0), at(i + 1, 3.23), at(i, 3.23));
      if (i % 2 === j % 2) continue;
      const a = (i + .5) * tau / 6;
      const opening = (u: number, v: number): Vertex => {
        const r = radius * .866 + .04;
        return [r * Math.cos(a) - u * Math.sin(a), y + v, r * Math.sin(a) + u * Math.cos(a)];
      };
      g.quad(pane, opening(-.43, .31), opening(.43, .31), opening(.43, 2.22), opening(-.43, 2.22));
    }
    g.turn(slate, [0, y + 3.15, 0], [[0, radius], [.08, radius + .63], [.38, radius + .1], [.4, 0]], "y", 6);
    g.disc(red, [0, y + 3, 0], radius + .12, .17, "y", 6);
  }
  g.turn(slate, [0, 24.63, 0], [[0, 2.63], [1.1, .15]], "y", 6);
  g.soft(brass, 0, 26, 0, .87, .87, .87, 1, 10, 6);
  return g;
}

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
    const put = (g: Props, material = river, p = site, base = y, scale = 1) => {
      const mesh = g.mesh(ctx.scene, "fengjie." + kind, material);
      mesh.parent = root;
      mesh.position.set(p.x, base, p.z);
      mesh.rotation.y = p.yaw;
      mesh.scaling.setAll(scale);
      mesh.addLODLevel(material === town ? 193 : 578, null);
      mesh.freezeWorldMatrix();
      return mesh;
    };
    if (kind === "field") {
      put(runningTrack());
    } else if (kind === "station" || kind === "school") {
      const station = kind === "station";
      const center = move(site, 0, 5.4);
      put(civic(station ? 1 : 4, true), town, site, y, 1.2);
      bodies.box(center.x, y + 4, center.z, 14.52, 10, 10.94, yaw);
      for (const side of [-1, 1]) {
        const pillar = move(site, side * 6.49, -2.19);
        bodies.box(pillar.x, y + 2, pillar.z, .44, 4.3, .48, yaw);
      }
      if (station) {
        const p = { ...site, ...move(site, 8.9, -6.4) };
        const ground = map.elevation(p.x, p.z);
        put(van(true), town, p, ground);
        bodies.box(p.x, ground + 1.45, p.z, 7.4, 2.9, 2.29, yaw);
      }
    } else if (kind === "tower") {
      put(pagoda());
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
      paving.disc(step, [0, 0, 0], 20.8, .044, "y", 48);
      paving.disc(tile, [0, .021, 0], 19.3, .033, "y", 48);
      paving.disc(jade, [0, .037, 0], 5, .03, "y", 32);
      for (const side of [-1, 1]) {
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
          paving.disc(ivory, [side * 51, 7.92, along], 1.13, .36);
          bodies.trunk(p.x, y, p.z, .2, 8);
        }
      }
      put(paving);
      const monument = new Building();
      monument.box(step, 0, 1.72, 27, 16.5, 3.48, 1.42);
      monument.sign(50, 0, 1.74, 26.24, 15.3, 2.77);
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
