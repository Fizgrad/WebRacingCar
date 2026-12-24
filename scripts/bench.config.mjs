import { mergeConfig } from "vite";
import game from "../vite.config.ts";

// Only this separate build drives the car. Avoid a public debug object,
// test-only query switches or a dependency on a browser automation package.
export default mergeConfig(game, {
  build: { outDir: ".vite/drive", sourcemap: false },
  preview: { host: "127.0.0.1" },
  plugins: [{
    name: "fengjie-browser-benchmark",
    apply: "build",
    enforce: "pre",
    transform(code, id) {
      if (!id.endsWith("/src/main.ts")) return;
      return code + `
        import { runCircuit } from "/scripts/browserDrive.mjs";
        menu.dispose();
        menuEl.classList.remove("visible");
        startDrive(APEX_RS);
        runCircuit({
          ctx, world, phys, monitor, input, car: vehicle, onRoad, relocate,
          followCam, drivingResolution, memoryAtmosphere,
          time: () => driveElapsed,
          paused: () => atlas.visible || settings.visible || photo.active,
        });
      `;
    },
  }],
});
