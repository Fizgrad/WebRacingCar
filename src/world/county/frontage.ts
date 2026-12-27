import type { RoadClearance } from "../../track/clearance";
import { neighbourhood } from "./districts";
import { SHOP_DEPTH, SHOP_WIDTH } from "./facades";
import { brick, cream, pane, random, slate, soot, step, tile, tint, zinc } from "./palette";
import { homeId, parcelsIn } from "./residences";
import { available, move, type Frame, type Lot } from "./street";
import type { TownBlock } from "./town";
import { Building } from "./signs";
import { Finish, type Tint } from "../sceneryMesh";

interface Shop {
  side: number;
  bin: number;
  front: Frame;
  plot: Lot;
  id: number;
}

// One continuous stretch of shops per side, with unbuilt stretches for
// estate entrances and planting. Resolve the buildings before street props
// so the skyline, the facades and the colliders always use the same sites.
export function shopFronts(block: TownBlock, index: number, seed: number,
  owns: (block: TownBlock, plot: Lot) => boolean, clearance: RoadClearance) {
  const { center, road, span, half, riverside } = block;
  const bins = parcelsIn(span);
  const shops: Shop[] = [];
  if (bins < 2 || road.name.endsWith("匝道")) return shops;

  const oldTown = center.x >= -1650 && center.x < 3150 && !riverside;
  const main = oldTown && (half >= 6 || road.name === "永安路" || road.name === "人和街");
  const chance = block.lowRise ? (riverside ? .31 : .34) : main ? .85 : oldTown ? .72 : !riverside && half >= 6 ? .62 : .44;
  const { district, flip, offset } = neighbourhood(index,seed);
  const occupied: Lot[] = [];
  for (const side of [1,-1]) {
    if (side < 0 && riverside) continue;
    const rng = random(seed ^ Math.imul(index+1,0x6b43a7d) ^ Math.imul(side,0x93e71));
    if (rng() >= chance) continue;
    // Each 50–60 m block has at least one clear bay. Stagger the two
    // sides of a boulevard, switching the opening every other block.
    const count = block.lowRise ? (rng()<.6 ? 2 : 1) : rng() < (main ? .76 : .42) && bins > 3 ? 3 : 2;
    const minimum = block.lowRise ? 1 : 2;
    const forwardSide = (index+seed)%4 < 2 ? 1 : -1;
    const reverse = main ? side !== forwardSide : rng() < .5;
    const start = shops.length;
    for (let j=0; j<bins && shops.length-start<count; j++) {
      const bin = reverse ? bins-1-j : j;
      const p = road.at(block.origin+(bin+.5)*span/bins);
      const front = move(p,side*(half+6.3));
      front.yaw += side*Math.PI/2;
      const plot = { ...move(front,0,SHOP_DEPTH/2), w:SHOP_WIDTH+.18, d:SHOP_DEPTH+.22 };
      if (!owns(block,plot) || !available(plot,clearance,occupied)) {
        // Keep a lone roadside shop only in the low-rise villages.
        if (shops.length-start >= minimum) break;
        shops.length = occupied.length = start;
        continue;
      }
      const id = homeId(index,district*4+bin,side===flip,offset,block);
      shops.push({ side,bin,front,plot,id });
      occupied.push(plot);
    }
    if (shops.length-start < minimum) shops.length = occupied.length = start;
  }
  return shops;
}

// Two instanced entrance designs. The older compounds have tiled brick
// piers and iron railings, the newer ones have stone and bronze trim.
export function estateGate(modern: boolean, near: boolean) {
  const g = new Building();
  const lamp: Tint = [.99,.81,.5,Finish.lamp];
  const trim: Tint = modern ? [.68,.5,.29,Finish.metal] : tile;
  const wall = modern ? cream : tint(brick,.84);
  for (const sign of [-1,1]) {
    const x = sign*3.69, wing = sign*5.18;
    g.box(wall,x,1,0,.9,3.18,.96);
    g.box(slate,x,.09,0,.98,1.37,1.06);
    g.box(trim,x,2.49,0,1.01,.16,1.08);
    g.box(slate,x,2.67,0,1.09,.22,1.16);
    g.box(lamp,x,2.17,-.495,.59,.25,.045);
    g.box(step,wing,.05,0,2.25,1.31,.62);
    g.box(trim,wing,.76,0,2.32,.16,.68);
    g.box(wall,sign*6.18,.61,0,.43,2.38,.61);
    g.box(slate,sign*6.18,1.83,0,.52,.14,.74);
    g.box(soot,wing,1.67,0,2.1,.095,.1);
    if (!near) continue;
    for (let i=0; i<8; i++) g.box(soot,sign*(4.23+i*.23),1.26,0,.047,.92,.048);
    for (let i=0; i<3; i++) g.box(trim,x,.86+i*.33,-.49,.9,.036,.035);
    g.box(slate,x,1.3,-.51,.26,.45,.079);
    g.box(pane,x,1.37,-.557,.18,.18,.021);
    g.box(zinc,x,1.165,-.56,.13,.051,.017);
  }
  return g;
}
