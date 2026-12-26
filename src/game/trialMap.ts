import type { Course, CoursePoint } from "./courses";
import type { Cartography } from "./minimap";

const seafoam = "#68f3cf";
const night = "#1b1a30";

export class CoursePath {
  private path = new Path2D();

  constructor(readonly course: Course) {
    for (const p of course.points) this.path.lineTo(p.x, p.z);
  }

  paint(c: CanvasRenderingContext2D, scale: number, target?: CoursePoint) {
    const w = 1 / scale;
    c.save();
    c.lineWidth = w*8;
    c.strokeStyle = night;
    c.stroke(this.path);
    c.lineWidth = w*4.6;
    c.strokeStyle = seafoam;
    c.stroke(this.path);
    if (target) {
      const finish = this.course.gates.at(-1)!;
      if (target !== finish) pin(c,finish,scale,"终","#ffaecc");
      c.beginPath();
      c.arc(target.x,target.z,w*6,0,Math.PI*2);
      c.fillStyle = target === this.course.gates.at(-1) ? "#ff8db6" : "#ffdb8b";
      c.fill();
      c.lineWidth = w*2.2;
      c.strokeStyle = night;
      c.stroke();
    }
    c.restore();
  }
}

/** The compass is only 87–192 CSS pixels across. Draw the race over a
 * subdued street grid. Reuse the atlas focus cache to skip the kilometres
 * of switchbacks outside the compass and keep nearby parallel legs apart. */
export class CompassCourse {
  private readonly visible: number[] = [];
  private split = -1;
  private ahead = new Path2D();
  private behind = new Path2D();
  progress = 0;

  constructor(private readonly course: Course) {}

  focus(x: number, z: number, extent: number) {
    const { points } = this.course;
    this.split = -1;
    this.visible.length = 0;
    for (let i=1; i<points.length; i++) {
      const p = points[i];
      if (Math.abs(p.x-x) <= extent+15 && Math.abs(p.z-z) <= extent+15) this.visible.push(i);
    }
  }

  private trace() {
    const { points } = this.course;
    // Only rebuild when crossing a 5 m sample, including in reverse.
    let split = Math.max(0,this.split);
    while (split+1 < points.length && points[split+1].s <= this.progress) split++;
    while (split > 0 && points[split].s > this.progress) split--;
    if (split === this.split) return;
    this.split = split;
    this.ahead = new Path2D();
    this.behind = new Path2D();
    let last = -1;
    for (const i of this.visible) {
      const path = i <= split ? this.behind : this.ahead;
      if (last !== i-1 || i === split+1) path.moveTo(points[i-1].x,points[i-1].z);
      path.lineTo(points[i].x,points[i].z);
      last = i;
    }
  }

  paint(c: CanvasRenderingContext2D, scale: number, target: CoursePoint) {
    this.trace();
    c.save();
    const w = 1/scale;
    c.lineWidth = 7*w;
    c.strokeStyle = "#9189b7";
    c.stroke(this.behind);
    c.lineWidth = 17*w;
    c.strokeStyle = "#101832";
    c.stroke(this.ahead);
    c.lineWidth = 11*w;
    c.strokeStyle = "#46ffca";
    c.stroke(this.ahead);

    // Fix the chevrons to the route so they travel past the car.
    const first = Math.ceil((this.progress+20*w)/90)*90;
    const end = Math.min(this.course.length,this.progress+135*w);
    for (let s = first; s < end; s += 90) {
      if (Math.abs(s-target.s) < 16*w) continue;
      const p = this.course.at(s);
      c.save();
      c.translate(p.x,p.z);
      c.rotate(-p.yaw);
      c.scale(w,w);
      c.beginPath();
      c.moveTo(-5,-3);
      c.lineTo(0,2);
      c.lineTo(5,-3);
      c.lineWidth = 3.6;
      c.strokeStyle = "#12233a";
      c.stroke();
      c.restore();
    }
    const finish = target === this.course.gates.at(-1);
    c.beginPath();
    c.arc(target.x,target.z,9*w,0,Math.PI*2);
    c.lineWidth = 4*w;
    c.strokeStyle = night;
    c.stroke();
    c.fillStyle = finish ? "#ff8db6" : "#ffd44e";
    c.fill();
    c.beginPath();
    c.arc(target.x,target.z,3.7*w,0,Math.PI*2);
    c.fillStyle = night;
    c.fill();
    c.restore();
  }
}

function pin(c: CanvasRenderingContext2D, p: CoursePoint, scale: number, text: string, color: string) {
  c.save();
  c.translate(p.x,p.z);
  c.scale(1/scale,1/scale);
  c.fillStyle = color;
  c.beginPath();
  c.arc(0,0,text.length > 1 ? 17 : 12,0,Math.PI*2);
  c.fill();
  c.strokeStyle = night;
  c.lineWidth = 2;
  c.stroke();
  c.fillStyle = night;
  c.font = "bold 12px sans-serif";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(text, 0, .5);
  c.restore();
}

/** Course previews reuse the road and contour paths from the main map.
 * Redraw only when the choice or dialog size changes. */
export function drawCourse(canvas: HTMLCanvasElement, chart: Cartography, course: Course) {
  const width = canvas.clientWidth, height = canvas.clientHeight;
  if (width < 66 || height < 66) return;
  const ratio = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(width*ratio);
  canvas.height = Math.round(height*ratio);
  const c = canvas.getContext("2d")!;
  c.scale(ratio,ratio);
  const { points, gates } = course;
  const xs = points.map(p => p.x), zs = points.map(p => p.z);
  const west = Math.min(...xs), north = Math.min(...zs);
  const span = Math.max(...xs) - west, depth = Math.max(...zs) - north;
  const padding = Math.min(66, height*.36);
  const scale = Math.min((width-padding)/span, (height-padding)/depth);
  c.fillStyle = "#282637";
  c.fillRect(0,0,width,height);
  c.save();
  c.translate(width/2,height/2);
  c.scale(scale,scale);
  c.translate(-west-span/2,-north-depth/2);
  c.globalAlpha = .58;
  chart.paint(c,scale,false,true);
  c.globalAlpha = 1;
  new CoursePath(course).paint(c,scale);
  // On a long mountain route the dots can obscure every corner in a
  // phone-sized preview. The run itself always shows the next gate.
  const spacing = course.length*scale/gates.length;
  if (spacing >= 12) for (const gate of gates) {
    c.beginPath();
    c.arc(gate.x,gate.z,3.2/scale,0,Math.PI*2);
    c.fillStyle = "#fff6dc";
    c.fill();
    c.lineWidth = 1.1/scale;
    c.strokeStyle = night;
    c.stroke();
  }
  for (let f = .125; f < 1; f += .25) {
    const p = course.at(course.length * f);
    c.save();
    c.translate(p.x,p.z);
    c.rotate(-p.yaw);
    c.scale(1/scale,1/scale);
    c.beginPath();
    c.moveTo(0,7); c.lineTo(-5,-5); c.lineTo(0,-2); c.lineTo(5,-5);
    c.closePath();
    c.strokeStyle = night;
    c.lineWidth = 2;
    c.stroke();
    c.fillStyle = seafoam;
    c.fill();
    c.restore();
  }
  if (course.info.circuit) pin(c, points[0],scale,"起终",seafoam);
  else {
    pin(c,points[0],scale,"起",seafoam);
    pin(c,gates.at(-1)!,scale,"终","#ffaecc");
  }
  c.restore();
  c.font = "bold 12px monospace";
  c.fillStyle = "#fff5e7";
  c.fillText("↑ N", 14, 23);
}
