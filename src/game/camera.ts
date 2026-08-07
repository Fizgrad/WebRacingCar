import { FreeCamera, Scene, Vector3, Quaternion } from "../babylon";

/**
 * Simple chase camera: smoothly trails a target's position + yaw.
 * No mouse/keyboard control to avoid stealing input.
 */
export class FollowCamera {
  readonly camera: FreeCamera;
  private smoothedPos = new Vector3();
  private smoothedTarget = new Vector3();
  private initialized = false;

  // Tunables
  private distance = 7.5;
  private height = 3.0;
  private targetHeight = 1.2;
  private posLerp = 6; // higher = snappier
  private tgtLerp = 9;

  constructor(scene: Scene, canvas: HTMLCanvasElement) {
    this.camera = new FreeCamera("chase", new Vector3(0, 5, -10), scene);
    this.camera.fov = 0.9;
    this.camera.minZ = 0.1;
    this.camera.maxZ = 1500;
    // Don't capture input — driving uses keyboard directly.
    this.camera.detachControl();
    void canvas;
  }

  /** Snap on the next update, for respawns and switching tracks. */
  reset(): void {
    this.initialized = false;
    this.camera.fov = 0.9;
    this.camera.rotation.z = 0;
  }

  update(
    dt: number,
    targetPos: Vector3,
    targetQ: Quaternion,
    elapsedSeconds: number,
    dreamIntensity: number,
    fracture: number,
  ): void {
    const yaw = quaternionYaw(targetQ);
    const back = new Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const dream = Math.max(0, Math.min(1, dreamIntensity));
    const broken = Math.max(0, Math.min(1, fracture));
    const breath = Math.sin(elapsedSeconds * 0.23) * (0.05 + dream * 0.08);
    const sideDrift = Math.sin(elapsedSeconds * 0.17 + 1.4) * dream * 0.08;

    const desiredPos = new Vector3(
      targetPos.x + back.x * (this.distance + breath) + Math.cos(yaw) * sideDrift,
      targetPos.y + this.height + Math.sin(elapsedSeconds * 0.19) * dream * 0.045,
      targetPos.z + back.z * (this.distance + breath) - Math.sin(yaw) * sideDrift,
    );
    const desiredTarget = new Vector3(
      targetPos.x,
      targetPos.y + this.targetHeight,
      targetPos.z,
    );

    if (!this.initialized) {
      this.smoothedPos.copyFrom(desiredPos);
      this.smoothedTarget.copyFrom(desiredTarget);
      this.initialized = true;
    } else {
      const dreamLag = 1 - dream * 0.18;
      const tp = 1 - Math.exp(-this.posLerp * dreamLag * dt);
      const tt = 1 - Math.exp(-this.tgtLerp * dt);
      this.smoothedPos.x += (desiredPos.x - this.smoothedPos.x) * tp;
      this.smoothedPos.y += (desiredPos.y - this.smoothedPos.y) * tp;
      this.smoothedPos.z += (desiredPos.z - this.smoothedPos.z) * tp;
      this.smoothedTarget.x += (desiredTarget.x - this.smoothedTarget.x) * tt;
      this.smoothedTarget.y += (desiredTarget.y - this.smoothedTarget.y) * tt;
      this.smoothedTarget.z += (desiredTarget.z - this.smoothedTarget.z) * tt;
    }

    this.camera.position.copyFrom(this.smoothedPos);
    this.camera.setTarget(this.smoothedTarget);
    this.camera.fov =
      0.9 +
      Math.sin(elapsedSeconds * 0.31) * (0.003 + dream * 0.006) +
      Math.sin(elapsedSeconds * 1.37) * broken * 0.004;
    this.camera.rotation.z =
      Math.sin(elapsedSeconds * 0.21) * dream * 0.0035 +
      Math.sin(elapsedSeconds * 1.61) * broken * 0.002;
  }
}

function quaternionYaw(q: Quaternion): number {
  const siny = 2 * (q.w * q.y + q.x * q.z);
  const cosy = 1 - 2 * (q.y * q.y + q.x * q.x);
  return Math.atan2(siny, cosy);
}
