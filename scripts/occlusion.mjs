// Exercise the production candidate filter with a known terrain profile.
// No WebGL query or frame-late result should be needed to reveal an object.
import assert from "node:assert/strict";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine.js";
import { createServer } from "vite";

const vite = await createServer({ configFile:false, appType:"custom",
  server:{ middlewareMode:true, hmr:false, ws:false, watch:null } });
const [{ Scene, FreeCamera, MeshBuilder, Vector3 }, { Wall }, {
  cullStaticScenery, registerWall, terrainCover, visibilityStats,
}] = await Promise.all(["babylon","render/occlusion","render/visibility"].map(name =>
  vite.ssrLoadModule("/src/"+name+".ts"))).finally(()=>vite.close());

const engine = new NullEngine();
const scene = new Scene(engine);
scene.useRightHandedSystem = true;
cullStaticScenery(scene);
const camera = new FreeCamera("chase",new Vector3(0,10,0),scene);
camera.minZ=.2;
camera.maxZ=4618;
camera.fov=1.1;
const subject = MeshBuilder.CreateBox("subject",{size:1},scene);
const land = MeshBuilder.CreateBox("land",{},scene);
const count = 161*161;
const heights = new Float32Array(count*3);
const cuts = new Float32Array(count*2);
const rise = new Float32Array(count*2);
const cover = terrainCover(land,240,3,heights,cuts);
function ridge(high, gap = false) {
  for (let j=-80; j<=80; j++) for (let i=-80; i<=80; i++) {
    const edge = Math.max(Math.abs(i),Math.abs(j))<=13 && (Math.abs(i)===11 || Math.abs(j)===11);
    heights[3*((j+80)*161+i+80)+1] = edge && !(gap && i===0) ? high : 5;
  }
  cover.update(0,0,heights,rise,cuts);
}
function see(x,y,z,freeze=true) {
  subject.unfreezeWorldMatrix();
  subject.position.set(x,y,z);
  subject.computeWorldMatrix(true);
  if (freeze) subject.freezeWorldMatrix();
  camera.setTarget(subject.position);
  scene.setTransformMatrix(camera.getViewMatrix(true),camera.getProjectionMatrix(true));
  scene.onBeforeRenderObservable.notifyObservers(scene);
  assert.ok(subject.isInFrustum(scene.frustumPlanes));
  const { data,length } = scene.getActiveMeshCandidates();
  return data.slice(0,length).includes(subject);
}

try {
  ridge(16);
  for (const [x,z] of [[0,66],[66,0],[0,-66],[-66,0],[66,-66]]) {
    assert.equal(see(x,10,z),false,"ridge should hide the entire box at "+x+","+z);
    assert.ok(visibilityStats(scene).occluded>0);
    assert.ok(see(x,22,z),"partly visible above crest");
  }
  assert.ok(see(0,10,12),"in front of the ridge");
  assert.ok(see(0,10,66,false),"moving props must remain eligible");
  scene.skipFrustumClipping=true;
  assert.ok(see(0,10,66));
  scene.skipFrustumClipping=false;
  assert.equal(see(0,10,66),false);
  assert.ok(visibilityStats(scene).dry,"enclosed valley");
  heights[3*(81*161+80)+1]=-1;
  cover.update(0,0,heights,rise,cuts);
  see(0,10,66);
  assert.ok(!visibilityStats(scene).dry,"near inlet before the ridge");
  ridge(16,true);
  assert.ok(see(0,10,66),"gap across the footprint");
  ridge(16);
  rise[2*(91*161+80)+1]=-9;
  cover.update(0,0,heights,rise,cuts);
  assert.ok(see(0,10,66),"coarse terrain opens a gap");
  rise.fill(0);
  cuts[2*(91*161+80)]=9;
  cover.update(0,0,heights,rise,cuts);
  assert.ok(see(0,10,66),"road cutting");
  cuts.fill(0);
  ridge(16);
  camera.position.y=4;
  assert.ok(see(0,10,66),"underground camera");
  camera.position.y=10;
  ridge(5);
  const block=MeshBuilder.CreateBox("shop",{width:10,height:12,depth:3},scene);
  block.position.set(0,10,12);
  block.freezeWorldMatrix();
  registerWall(new Wall(block,0,12,0,9,2,5,15));
  assert.equal(see(0,10,40),false,"behind a wall");
  assert.ok(see(15,10,40),"visible beyond side of shop");
  assert.ok(see(0,27,40),"visible above roof");
  block.setEnabled(false);
  assert.ok(see(0,10,40),"disabled cached shop");
  block.setEnabled(true);
  assert.equal(see(0,10,40),false);
  block.dispose();
  assert.ok(see(0,10,40),"unloaded shop");
  console.log("Terrain cuts, LOD, near water, wall edges, camera changes and streamed occluders passed");
} finally {
  scene.dispose();
  engine.dispose();
}
