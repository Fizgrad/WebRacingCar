import { CHASSIS, ROAD, WHEEL_QUERY } from "../physics/scenery";
import { elevation, localSlope } from "../world/elevation";
import {
  TransformNode,
  Vector3,
  Quaternion,
  Mesh,
} from "../babylon";
import RAPIER from "@dimforge/rapier3d-compat";
import type { RenderContext } from "../render/scene";
import type { PhysicsWorld } from "../physics/world";
import type { InputState } from "../game/input";
import { createCarModel } from "./model";
import type { CarSpec } from "./cars";
import { DriverControls } from "./controlLogic";
import { Powertrain } from "./powertrain";
import { TyrePatch } from "./tyres";
import { Damage, type Impact } from "./damage";
import { cabinShape } from "./cabins";
import { Crumple } from "./crumple";

/**
 * Generic vehicle: chassis rigid body + 4 raycast wheels with a Pacejka-lite
 * tire model. Behaviour is fully driven by the `CarSpec` argument so adding
 * new cars is a data change.
 *
 * Right-handed: +Y up and +Z forward, which means the driver's right is -X.
 * Meters / kg / seconds / radians.
 */

interface WheelConfig {
  localPos: Vector3;
  steers: boolean;
  drives: boolean;
  radius: number;
}

interface Wheel {
  cfg: WheelConfig;
  mesh: Mesh;
  grounded: boolean;
  compression: number;
  lastSpringLen: number;
  lastSteerAngle: number;
  spinAngle: number;
}

export interface Vehicle {
  body: RAPIER.RigidBody;
  root: TransformNode;
  speedKmh(): number;
  /** Current forward/reverse engine command, used by procedural audio. */
  driveLoad(): number;
  readonly gear: number;
  readonly rpm: number;
  readonly damage: number;
  readonly wrecked: boolean;
  takeImpact(): Impact | undefined;
  /** Tyre scrub 0–1 for smoke, tracks and sound. */
  tireSlip: number;
  /** Filtered pedal pressure and suspension response for the camera. */
  brake: number;
  heave: number;
  /** Rider lean relative to the upright suspension frame, in radians. */
  readonly bank: number;
  /** Bit masks in wheel order (front left, front right, rear left, rear right). */
  groundedWheels: number;
  meadowWheels: number;
  reset(position: Vector3, yaw: number): void;
  update(dt: number, input: InputState): void;
  syncRender(): void;
  dispose(): void;
  debug: VehicleDebug;
}

export interface VehicleDebug {
  wheels: Array<{
    grounded: boolean;
    contactDist: number;
    springLen: number;
    compression: number;
    compressionRate: number;
    suspensionForce: number;
    attachY: number;
  }>;
}

export function createVehicle(
  ctx: RenderContext,
  phys: PhysicsWorld,
  spawn: { position: Vector3; yaw: number },
  spec: CarSpec,
): Vehicle {
  const { scene, daylight, elevation: height = elevation } = ctx;
  const { world, rapier } = phys;
  const bike = spec.id === "motorcycle";

  const RAY_LENGTH =
    spec.suspensionRest +
    spec.suspensionTravel +
    Math.max(spec.wheelRadiusFront, spec.wheelRadiusRear) +
    0.10;

  // ── rigid body ──
  const bodyDesc = rapier.RigidBodyDesc.dynamic()
    .setTranslation(spawn.position.x, spawn.position.y, spawn.position.z)
    .setLinearDamping(spec.linearDamping)
    .setAngularDamping(spec.angularDamping)
    .setCcdEnabled(true)
    .setCanSleep(false);
  const body = world.createRigidBody(bodyDesc);
  function alignToGround(position: Vector3, yaw: number) {
    const [cross, rise] = localSlope(position.x, position.z, yaw, height, position.y);
    const attitude = Quaternion.RotationYawPitchRoll(yaw, -Math.atan(rise), Math.atan(cross));
    body.setRotation(attitude, true);
    return attitude;
  }
  const orientation = alignToGround(spawn.position, spawn.yaw);

  const half = spec.chassisHalf;
  const chassisVolume = half.x * 2 * half.y * 2 * half.z * 2;
  const chassisDensity = spec.mass / chassisVolume;
  const colDesc = rapier.ColliderDesc.cuboid(half.x, half.y, half.z)
    .setCollisionGroups(CHASSIS)
    .setDensity(chassisDensity)
    .setFriction(0.4)
    .setRestitution(0.03);
  world.createCollider(colDesc, body);
  // A low beam can clear the bonnet but hit the windshield. This second
  // shell belongs to the same rigid body and contributes no extra mass.
  const { roof, points } = cabinShape(spec);
  const cabin = rapier.ColliderDesc.convexHull(points);
  if (cabin) {
    world.createCollider(cabin.setCollisionGroups(CHASSIS).setDensity(0).setFriction(.32), body);
  }

  // On open asphalt the global CCD pass spends more time on the county's
  // static meshes than on the car. First bound both shells over one fixed
  // step. Keep full CCD whenever the sweep could touch anything, including
  // the road itself on a crest. Airborne, spinning and very fast cars always
  // take the full path. Loose scenery keeps its own CCD independently.
  const envelope = new rapier.Cuboid(1, 1, 1);
  const center = new Vector3();
  const lift = (roof - half.y) * .5;
  const radius = Math.hypot(half.x, roof, half.z);
  function needsSweep(dt: number, p: RAPIER.Vector, q: RAPIER.Rotation, velocity: RAPIER.Vector,
    omega: RAPIER.Vector, speed: number) {
    if (v.groundedWheels !== 15 || speed < 5 || speed > 55 || Math.abs(velocity.y) > 9 || dt > .017) return true;
    const turn = Math.hypot(omega.x, omega.y, omega.z);
    if (turn > 2.5) return true;
    const x = 2*(q.x*q.y - q.w*q.z), y = 1 - 2*(q.x*q.x + q.z*q.z), z = 2*(q.y*q.z + q.w*q.x);
    if (y < .9) return true;
    center.set(p.x + lift*x, p.y + lift*y, p.z + lift*z);
    // Project velocity onto chassis up so grades do not inflate the
    // downward reach. Allow for rotation, acceleration and solver slop.
    const padding = .13 + radius * turn * dt;
    const reach = Math.hypot(speed, velocity.y) * dt + padding;
    envelope.halfExtents.x = half.x + reach;
    envelope.halfExtents.z = half.z + reach;
    envelope.halfExtents.y = lift + half.y + padding + dt*Math.abs(velocity.x*x + velocity.y*y + velocity.z*z);
    return !!world.intersectionWithShape(center, q, envelope, undefined, CHASSIS, undefined, body);
  }

  // ── visual ──
  const model = createCarModel(scene, daylight, spec, ctx.landscape?.shade);
  const { root, shadow } = model;
  const panels = new Crumple(model.shell, model.panelVertices, spec.profile ? half.z * .75 : 1.65);
  const glazing = model.glazing && new Crumple(model.glazing, model.glazing.getTotalVertices(), 1.65);
  const damage = new Damage(world, body, (hit, loss) => {
    panels.dent(hit, loss);
    glazing?.dent(hit, loss);
  });
  const unsubscribe = phys.listen(damage);

  // ── wheels ──
  const w = spec.wheelLocalPos;
  const wheelConfigs: WheelConfig[] = [
    { localPos: new Vector3(+w.frontX, w.y, +w.frontZ), steers: true,  drives: false, radius: spec.wheelRadiusFront },
    { localPos: new Vector3(-w.frontX, w.y, +w.frontZ), steers: true,  drives: false, radius: spec.wheelRadiusFront },
    { localPos: new Vector3(+w.rearX,  w.y, -w.rearZ),  steers: false, drives: true,  radius: spec.wheelRadiusRear },
    { localPos: new Vector3(-w.rearX,  w.y, -w.rearZ),  steers: false, drives: true,  radius: spec.wheelRadiusRear },
  ];

  const wheels: Wheel[] = wheelConfigs.map((cfg, i) => {
    // On a bike each pair of probes straddles a single tyre's contact patch.
    const mesh = model.wheels[bike ? i >> 1 : i];
    return {
      cfg, mesh,
      grounded: false, compression: 0,
      lastSpringLen: spec.suspensionRest, lastSteerAngle: 0, spinAngle: 0,
    };
  });

  // ── scratch ──
  const tmpQ = new Quaternion();
  const tmpV = new Vector3();
  const tmpWv = new Vector3();
  const tmpFwd = new Vector3();
  const tmpRight = new Vector3();
  const tmpSteerQ = new Quaternion();
  const tmpSpinQ = new Quaternion();
  const tmpWheelQ = new Quaternion();
  const bankQ = new Quaternion();
  const bankOffset = new Vector3();
  let bank = 0;

  let previousSpeed = 0;
  const controls = new DriverControls();
  const transmission = new Powertrain(spec);
  const tyre = new TyrePatch(spec);
  const tmpHeading = new Vector3();
  const nominalLoad = spec.mass * 9.81 / 4;
  const yawInertia = spec.mass * (half.x ** 2 + half.z ** 2) / 3;
  const ray = new rapier.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });

  function speedKmh(): number {
    const v = body.linvel();
    return Math.sqrt(v.x * v.x + v.z * v.z) * 3.6;
  }

  function reset(position: Vector3, yaw: number): void {
    body.enableCcd(true);
    body.setTranslation({ x: position.x, y: position.y, z: position.z }, true);
    body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    body.resetForces(true);
    body.resetTorques(true);
    alignToGround(position, yaw);
    damage.reset();
    panels.restore();
    glazing?.restore();
    controls.reset();
    transmission.reset();
    v.tireSlip = v.groundedWheels = v.meadowWheels = 0;
    v.brake = v.heave = previousSpeed = model.shell.rotation.x = 0;
    bank = model.shell.rotation.z = 0;
    model.shell.position.setAll(0);
    model.setLights(0, false);
    for (const wheel of wheels) {
      wheel.spinAngle = wheel.lastSteerAngle = 0;
      wheel.lastSpringLen = spec.suspensionRest;
    }
  }

  // ── per-frame force update ──
  function update(dt: number, input: InputState): void {
    if (dt <= 0) return;

    body.resetForces(false);
    body.resetTorques(false);

    const t = body.translation();
    const r = body.rotation();
    tmpQ.set(r.x, r.y, r.z, r.w);
    const forward = tmpHeading.set(2 * (r.x * r.z + r.w * r.y), 0, 1 - 2 * (r.x * r.x + r.y * r.y)).normalize();
    const linvel = body.linvel();
    damage.begin(linvel);
    const angvel = body.angvel();
    const speed = Math.hypot(linvel.x, linvel.z); // m/s, planar
    const signedForwardSpeed = linvel.x * forward.x + linvel.z * forward.z;

    const disabled = damage.wrecked;
    if (disabled) controls.reset();
    else controls.step(dt, input, speed, signedForwardSpeed, spec);
    const longitudinal = disabled
      ? { forwardDrive: 0, reverseDrive: 0, serviceBrake: .6 }
      : controls.longitudinal(signedForwardSpeed, bike);
    const drive = disabled ? 0 : transmission.step(
      dt, signedForwardSpeed, longitudinal.forwardDrive, longitudinal.reverseDrive,
    );
    v.brake = disabled ? 0 : Math.max(input.handbrake ? .82 : 0, longitudinal.serviceBrake);
    model.setLights(v.brake, !disabled && transmission.gear < 0);
    // A little extra sprung-body travel. Only the coachwork pitches.
    const accel = clamp((signedForwardSpeed-previousSpeed)/dt, -14, 10);
    previousSpeed = signedForwardSpeed;
    const pitch = v.groundedWheels && !disabled ? -.00125*accel : 0;
    model.shell.rotation.x += (pitch-model.shell.rotation.x) * (1-Math.exp(-9*dt));

    const coast = disabled ? 0 : transmission.overrun * (1 - longitudinal.serviceBrake);
    const axleForce = drive * (1 - .62 * damage.fraction ** 2) - Math.sign(signedForwardSpeed) * coast;
    const steerAngle = controls.angle;
    let grip = 0;
    let lateralForce = 0;
    let scrub = 0;
    v.groundedWheels = v.meadowWheels = 0;

    let heave = 0;
    for (let wheelIndex = 0; wheelIndex < wheels.length; wheelIndex++) {
      const wheel = wheels[wheelIndex];
      const cfg = wheel.cfg;

      // ── raycast suspension ──
      const attach = localToWorld(t, tmpQ, cfg.localPos, tmpV);
      ray.origin.x = attach.x;
      ray.origin.y = attach.y;
      ray.origin.z = attach.z;
      const hit = world.castRay(ray, RAY_LENGTH, true, undefined, WHEEL_QUERY, undefined, body);

      let suspensionForce = 0;
      let springLen = spec.suspensionRest;
      let compression = 0;
      let compressionRate = 0;
      let dx = 0, dz = 0;

      if (hit) {
        springLen = clamp(hit.timeOfImpact - cfg.radius, 0.02, spec.suspensionRest + spec.suspensionTravel);
        compression = clamp(spec.suspensionRest - springLen, 0, spec.suspensionTravel);
        wheel.compression = compression / spec.suspensionTravel;

        pointVelocityToRef(t, attach, linvel, angvel, tmpWv);
        // Differentiate the gap to the road, not altitude. Climbing at
        // constant ride height must not pull the suspension down.
        // Use the continuous slope across triangle seams, not the face
        // normal that jumps once per 1–5 metres at high speeds.
        if (hit.collider.collisionGroups() === ROAD) [dx, dz] = localSlope(attach.x, attach.z, 0, height, t.y);
        compressionRate = tmpWv.x * dx + tmpWv.z * dz - tmpWv.y;

        const springForce = spec.suspensionStiffness * compression;
        const nearRest = compression < 0.003 && Math.abs(compressionRate) < 0.08;
        const dampFactor = nearRest ? 0.2 : 1.0;
        const dampForce = compression > 0 ? spec.suspensionDamping * compressionRate * dampFactor : 0;
        suspensionForce = Math.max(0, springForce + dampForce);
        if (suspensionForce > 30000) suspensionForce = 30000;

        // At a braked standstill, static tyre friction balances the grade.
        // A cliff still wins. Never pin the body or rewrite its velocity.
        const normal = controls.holding && Math.hypot(dx, dz) <= .15 ? 0 : suspensionForce;
        applyForceAt(body, { x: -dx * normal, y: suspensionForce, z: -dz * normal }, attach);
      } else {
        wheel.compression = 0;
      }

      wheel.grounded = suspensionForce > 0;
      wheel.lastSpringLen = springLen;
      wheel.lastSteerAngle = steerAngle;

      const dbg = debug.wheels[wheelIndex];
      dbg.grounded = wheel.grounded;
      dbg.contactDist = hit ? hit.timeOfImpact : RAY_LENGTH;
      dbg.springLen = springLen;
      dbg.compression = wheel.compression;
      dbg.compressionRate = compressionRate;
      dbg.suspensionForce = suspensionForce;
      dbg.attachY = attach.y;

      if (!wheel.grounded || !hit) continue;
      heave += clamp(compressionRate, -.8, .8) * .25;
      v.groundedWheels |= 1 << wheelIndex;
      const meadow = hit.collider.parent()?.userData === "meadow";
      if (meadow) v.meadowWheels |= 1 << wheelIndex;

      // ── tire forces ──
      const wheelForward = cfg.steers ? rotateAroundYToRef(forward, steerAngle, tmpFwd) : forward;
      const wheelRight = tmpRight.set(-wheelForward.z, 0, wheelForward.x);
      const vFwd = dot(tmpWv, wheelForward);
      const vLat = dot(tmpWv, wheelRight);
      wheel.spinAngle = wrapAngle(wheel.spinAngle + (vFwd / cfg.radius) * dt * (cfg.drives ? 1 - controls.slide : 1));

      const measured = Math.min(suspensionForce / nominalLoad, 1.85);
      const contact = Math.min(1, measured * 2);
      const load = nominalLoad * contact * (.38 + .62 * measured);
      grip += contact * .25;
      tyre.solve(cfg.drives, load, vFwd, vLat, axleForce, longitudinal, controls.slide, meadow);
      if (bike) lateralForce += tyre.lateral * Math.cos(wheel.lastSteerAngle) - tyre.longitudinal * Math.sin(wheel.lastSteerAngle);
      scrub = Math.max(scrub, tyre.scrub * (cfg.drives ? 1 : .45));

      // Apply below the centre of mass: real pitch/roll load the outside
      // springs, but the lever is shorter than full ride height for stability.
      attach.y = t.y - .30;
      // Follow the grade under braking. A horizontal-only force pushes
      // into a downhill road, compressing the springs and inflating grip.
      const grade = clamp(dx * wheelForward.x + dz * wheelForward.z, -.15, .15);
      const rise = grade * Math.min(1, longitudinal.serviceBrake * 4);
      const along = tyre.longitudinal / Math.sqrt(1 + rise * rise);
      applyForceAt(body, {
        x: wheelForward.x * along + wheelRight.x * tyre.lateral,
        y: rise * along,
        z: wheelForward.z * along + wheelRight.z * tyre.lateral,
      }, attach);
    }

    const drag = -spec.drag * speed;
    body.addForce({ x: drag * linvel.x, y: 0, z: drag * linvel.z }, true);

    if (bike && grip > 0) {
      // The rider balances the contact patch by countering its roll moment.
      // Bank the wheels and rider about the tread using measured cornering
      // force, leaving the suspension rays vertical even in a tight turn.
      const roll = 2 * (r.w*r.z + r.x*r.y);
      const inertia = spec.mass * (half.x ** 2 + half.y ** 2) / 3;
      const correction = inertia * grip * (190 * roll + 25 * dot(forward, angvel));
      const moment = .30 * lateralForce - correction;
      body.addTorque({ x: forward.x * moment, y: 0, z: forward.z * moment }, true);
      const target = clamp(Math.atan2(lateralForce, spec.mass * 9.81), -.61, .61);
      bank += (target * Math.min(1, speed/5) - bank) * (1 - Math.exp(-8*dt));
    }

    // A bounded yaw moment, never a velocity or orientation rewrite. Allow
    // intentional slip under handbrake; progressively catch the tail on exit.
    const assist = grip * clamp((speed - 3) / 8, 0, 1);
    if (assist > 0 && !disabled) {
      const across = linvel.x * forward.z - linvel.z * forward.x;
      const beta = Math.atan2(across, Math.abs(signedForwardSpeed) + 1);
      // Staying on the gas and turning into an established slide floats the
      // rear; lifting, straightening or countersteering takes the slack out.
      const sustained = clamp((beta * controls.steer - .086) * 8, 0, 1) * longitudinal.forwardDrive;
      const allowance = .05 + controls.slide * .12 + sustained * (.105 - .085 * controls.slide);
      const correction = (beta - clamp(beta, -allowance, allowance)) * Math.sign(signedForwardSpeed);
      const target = controls.targetYaw + correction * (2.6 + controls.slide * 2);
      const acceleration = (target - angvel.y) * (9 - controls.slide * 3);
      body.addTorque({ x: 0, y: yawInertia * assist * clamp(acceleration, -7, 7), z: 0 }, true);
    }

    body.enableCcd(needsSweep(dt, t, r, linvel, angvel, speed));
    v.heave += (heave - v.heave) * (1 - Math.exp(-21*dt));
    v.tireSlip = scrub * clamp(speed / 10, 0, 1);
  }

  // ── post-step visual sync ──
  function syncRender(): void {
    const t = body.translation();
    const r = body.rotation();
    tmpQ.set(r.x, r.y, r.z, r.w);

    root.position.set(t.x, t.y, t.z);
    if (!root.rotationQuaternion) root.rotationQuaternion = new Quaternion();
    root.rotationQuaternion.copyFrom(tmpQ);

    shadow.position.set(t.x, height(t.x, t.z, t.y) + (v.meadowWheels === 15 ? .026 : .087), t.z);
    const gap = t.y - shadow.position.y;
    model.setMotion(Math.abs(previousSpeed), clamp(1 - (gap - .52) * 3.5, 0, 1));
    shadow.isVisible = gap < 5 && gap > 0;
    shadow.rotation.y = Math.atan2(2 * (r.w*r.y + r.x*r.z), 1 - 2 * (r.y*r.y + r.x*r.x));

    const [riseX, riseZ] = localSlope(t.x, t.z, shadow.rotation.y, height, t.y);
    shadow.rotation.z = Math.atan(riseX);
    shadow.rotation.x = -Math.atan(riseZ);

    if (bike) {
      model.shell.rotation.z = bank;
      model.shell.position.set(-.46*Math.sin(bank), .46*(Math.cos(bank)-1), 0);
      bankQ.set(0, 0, Math.sin(bank / 2), Math.cos(bank / 2));
      tmpQ.multiplyToRef(bankQ, bankQ);
    }
    for (let i = 0; i < wheels.length; i += bike ? 2 : 1) {
      const wheel = wheels[i];
      const { localPos, radius } = wheel.cfg;
      const offset = bike ? bankOffset.set(-radius*Math.sin(bank), localPos.y + radius*(Math.cos(bank)-1), localPos.z) : localPos;
      const attach = localToWorld(t, tmpQ, offset, tmpV);
      placeWheelMesh(
        wheel,
        attach,
        bike ? bankQ : tmpQ,
        bike ? (wheel.lastSpringLen + wheels[i+1].lastSpringLen) / 2 : wheel.lastSpringLen,
        wheel.lastSteerAngle,
        tmpSteerQ,
        tmpSpinQ,
        tmpWheelQ,
      );
      // The calliper follows steering and suspension, but stays fixed
      // on the knuckle while its parent hub spins around the local X axis.
      if (model.calipers[i]) model.calipers[i].rotation.x = -wheel.spinAngle;
    }
  }

  function dispose(): void {
    unsubscribe();
    model.dispose();
    world.removeRigidBody(body);
  }

  // initial sync
  root.position.copyFrom(spawn.position);
  root.rotationQuaternion = orientation;

  const debug: VehicleDebug = {
    wheels: wheels.map(() => ({
      grounded: false, contactDist: 0, springLen: 0,
      compression: 0, compressionRate: 0, suspensionForce: 0, attachY: 0,
    })),
  };

  const v: Vehicle = {
    body,
    root,
    speedKmh,
    driveLoad: () => damage.wrecked ? 0 : transmission.load,
    get bank() { return bank; },
    get gear() { return damage.wrecked ? 0 : transmission.gear; },
    get rpm() { return damage.wrecked ? 0 : transmission.rpm; },
    get damage() { return damage.fraction; },
    get wrecked() { return damage.wrecked; },
    takeImpact: () => damage.takeImpact(),
    reset,
    update,
    syncRender,
    dispose,
    debug,
    brake: 0,
    heave: 0,
    tireSlip: 0,
    groundedWheels: 0,
    meadowWheels: 0,
  };
  return v;
}

// ── helpers ────────────────────────────────────────────────────────────────

function applyForceAt(
  body: RAPIER.RigidBody,
  force: { x: number; y: number; z: number },
  pointWorld: Vector3,
): void {
  body.addForceAtPoint(force, { x: pointWorld.x, y: pointWorld.y, z: pointWorld.z }, true);
}

function localToWorld(
  t: { x: number; y: number; z: number },
  q: Quaternion,
  local: Vector3,
  out: Vector3,
): Vector3 {
  const vx = local.x, vy = local.y, vz = local.z;
  const qx = q.x, qy = q.y, qz = q.z, qw = q.w;
  const ux = qy * vz - qz * vy;
  const uy = qz * vx - qx * vz;
  const uz = qx * vy - qy * vx;
  const uux = qy * uz - qz * uy;
  const uuy = qz * ux - qx * uz;
  const uuz = qx * uy - qy * ux;
  out.x = t.x + vx + 2 * (qw * ux + uux);
  out.y = t.y + vy + 2 * (qw * uy + uuy);
  out.z = t.z + vz + 2 * (qw * uz + uuz);
  return out;
}

function pointVelocityToRef(
  com: RAPIER.Vector,
  pointWorld: Vector3,
  linvel: { x: number; y: number; z: number },
  angvel: { x: number; y: number; z: number },
  out: Vector3,
): Vector3 {
  const rx = pointWorld.x - com.x;
  const ry = pointWorld.y - com.y;
  const rz = pointWorld.z - com.z;
  out.set(
    linvel.x + (angvel.y * rz - angvel.z * ry),
    linvel.y + (angvel.z * rx - angvel.x * rz),
    linvel.z + (angvel.x * ry - angvel.y * rx),
  );
  return out;
}

function rotateAroundYToRef(v: Vector3, angle: number, out: Vector3): Vector3 {
  const c = Math.cos(angle), s = Math.sin(angle);
  out.set(c * v.x + s * v.z, v.y, -s * v.x + c * v.z);
  return out;
}

function dot(a: Vector3, b: RAPIER.Vector): number { return a.x * b.x + a.y * b.y + a.z * b.z; }
function clamp(x: number, lo: number, hi: number): number { return x < lo ? lo : x > hi ? hi : x; }
function wrapAngle(angle: number): number {
  const tau = Math.PI * 2;
  return ((angle + Math.PI) % tau + tau) % tau - Math.PI;
}

function placeWheelMesh(
  wheel: Wheel,
  attachWorld: Vector3,
  chassisQ: Quaternion,
  springLen: number,
  steerAngle: number,
  steerQ: Quaternion,
  spinQ: Quaternion,
  wheelQ: Quaternion,
): void {
  wheel.mesh.position.set(attachWorld.x, attachWorld.y - springLen, attachWorld.z);
  if (!wheel.mesh.rotationQuaternion) wheel.mesh.rotationQuaternion = new Quaternion();
  Quaternion.RotationAxisToRef(Vector3.UpReadOnly, wheel.cfg.steers ? steerAngle : 0, steerQ);
  Quaternion.RotationAxisToRef(Vector3.RightReadOnly, wheel.spinAngle, spinQ);
  chassisQ.multiplyToRef(steerQ, wheelQ);
  wheelQ.multiplyToRef(spinQ, wheel.mesh.rotationQuaternion);
}
