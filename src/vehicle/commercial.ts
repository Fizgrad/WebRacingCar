import type { CarSpec } from "./cars";
import {
  alloy, carbon, Coachwork, glass, grille, lens, mix, recess, reverse, running, tail,
  type Finish, type Point,
} from "./coachwork";

const sides = [-1, 1];
const blue: Finish = [.055, .34, .65, 1];
const teal: Finish = [.12, .71, .73, 1];
const silver: Finish = [.79, .815, .82, 1];
const rail: Finish = [.56, .59, .61, 3];
const tint: Finish = [.12, .211, .252, 2];
const shade: Finish = [.055, .086, .099, 2];
const inside: Finish = [.056, .079, .089, 0];
const seal: Finish = [.047, .051, .062, 0];
const chrome: Finish = [.72, .73, .728, 3];
const amber: Finish = [.95, .406, .048, 7];
const redTape: Finish = [.86, .075, .044, 7];
const whiteTape: Finish = [.85, .84, .76, 7];
type Face = (across: number, y: number, outward: number) => Point;
type Section = [y: number, halfWidth: number, back: number, front: number];

/** Sloping windscreens, their rubber seals and the wipers share a plane.
 * The same local coordinates also fit signs and reflectors to body panels. */
class Panels extends Coachwork {
  panel(mat: Finish, face: Face, x: number, y: number, w: number, h: number, depth: number, bevel = 0) {
    const cuts = [-w/2, -w/2 + bevel, w/2 - bevel, w/2];
    this.patch(mat, bevel ? 3 : 1, 1, (u, v) => {
      const dy = h/2 - (u === 0 || u === 1 ? bevel : 0);
      return face(x + cuts[Math.round(3*u)], y + (2*v-1)*dy, depth);
    });
  }

  box(mat: Finish, x: number, y: number, z: number, w: number, h: number, d: number) {
    this.fin(mat, x, w, [[y-h/2,z-d/2],[y+h/2,z-d/2],[y+h/2,z+d/2],[y-h/2,z+d/2]]);
  }

  /** Rolled perimeter between two inset levels. All relief follows the
   * mounting surface, including the convex portions of the glazing. */
  rim(mat: Finish, face: Face, x: number, y: number, w: number, h: number,
      radius: number, width: number, from: number, to: number) {
    this.patch(mat, 20, 1, (u,v) => {
      const i = Math.round(u*20)%20;
      const q = Math.floor(i/5);
      const angle = (q/2+(i%5)/8)*Math.PI;
      const r = radius-width*v;
      return face(x+(q === 0 || q === 3 ? 1 : -1)*(w/2-radius)+r*Math.cos(angle),
        y+(q < 2 ? 1 : -1)*(h/2-radius)+r*Math.sin(angle),mix(from,to,v));
    });
  }

  line(mat: Finish, face: Face, x: number, y: number, x1: number, y1: number, w: number, depth: number) {
    const k = w*.5/Math.hypot(x1-x,y1-y);
    this.patch(mat, 1, 1, (u,v) => face(mix(x,x1,u)+k*(y1-y)*(2*v-1),
      mix(y,y1,u)-k*(x1-x)*(2*v-1),depth));
  }

  // Round mirror stays, hinge knuckles and upright latch bars.
  rod(mat: Finish, a: Point, b: Point, r: number) {
    const [dx,dy,dz] = b.map((p,i) => p-a[i]);
    const len = Math.hypot(dx,dy,dz);
    const side = Math.hypot(dx,dy);
    const x = side ? dy/side : 1, y = side ? -dx/side : 0;
    this.patch(mat, 10, 1, (u,v) => {
      const c = r*Math.cos(u*2*Math.PI), s = r*Math.sin(u*2*Math.PI)/len;
      return [a[0]+dx*v+x*c-y*dz*s,a[1]+dy*v+y*c+x*dz*s,a[2]+dz*v+(dx*y-dy*x)*s];
    });
  }

  // The radiused corners run uninterrupted from the beltline to the roof.
  loft(mat: Finish, sections: Section[], r: number) {
    const contour = ([y, w, back, front]: Section, i: number): Point => {
      const corner = Math.floor((i%20)/5);
      const angle = (corner/2 + (i%5)/8)*Math.PI;
      return [
        (corner === 0 || corner === 3 ? 1 : -1)*(w-r) + r*Math.cos(angle),
        y,
        (corner < 2 ? front-r : back+r) + r*Math.sin(angle),
      ];
    };
    const n = sections.length-1;
    this.patch(mat, 20, n, (u,v) => contour(sections[Math.round(v*n)], Math.round(u*20)));
    for (const i of [0, n]) {
      const row = sections[i];
      this.patch(mat, 20, 1, (u,v) =>
        v ? contour(row, Math.round(u*20)) : [0, row[0], (row[2]+row[3])*.5]);
    }
  }
}

function digits(g: Panels, face: Face, text: string, y: number, height: number, ink: Finish, depth: number, cx = 0) {
  const w = height*.59;
  for (let i = 0; i < text.length; i++) {
    const x = cx+(i-(text.length-1)/2)*w*1.36;
    const digit = text[i];
    if (digit === "1") {
      g.line(ink,face,x-w*.41,y+.29*height,x+.04*w,y+height*.45,height*.145,depth);
      g.panel(ink,face,x,y,.27*w,height*.97,depth);
      g.panel(ink,face,x,y-.43*height,.79*w,.14*height,depth);
      continue;
    }
    if (digit === "8") g.panel(ink,face,x,y,w*.65,height*.14,depth);
    g.panel(ink, face, x, y+.43*height, w, height*.14, depth);
    if (digit === "7") {
      g.patch(ink,1,1,(u,v) => face(x+w*(.24+.26*u-.66*v),y+height*(.36-.86*v),depth));
      continue;
    }
    g.panel(ink,face,x,y-.43*height,w,height*.14,depth);
    for (const side of sides) g.panel(ink,face,x+side*w*.37,y,.26*w,.72*height,depth);
  }
}

function destination(g: Panels, face: Face, y: number, d: number) {
  const led: Finish = [1,.56,.129,5];
  g.panel(recess,face,0,y,1.13,.295,d,.037);
  g.rim(carbon,face,0,y,1.15,.315,.047,.016,d-.005,d+.005);
  digits(g,face,"101",y,.187,led,d+.008,-.282);
  g.panel(amber,face,-.017,y,.021,.125,d+.008);
  // 奉节 in the same stroke grid on the front and rear route displays.
  for (const [x0,y0,x1,y1] of [
    [1,8.5,9,8.5],[1.8,7,8.2,7],[0,5.5,10,5.5],[5.2,10,4.2,5.5],
    [4.2,5.5,.1,2.6],[6.1,5.5,10,2.6],[2.66,3.72,7.34,3.72],[1.53,1.99,8.47,1.99],[5,4.86,5,-.18],
    [12.2,8.1,22.2,8.1],[14.8,10,14.8,6.43],[19.6,10,19.6,6.43],[12.5,5.26,21.6,5.26],
    [16.22,5.26,16.22,-.18],[21.1,5.26,21.1,1.94],[21.1,1.94,19,2.3],
  ]) g.line(led,face,.068+x0*.019,y+(y0-5)*.019,.068+x1*.019,y+(y1-5)*.019,.0175,d+.008);
}

function plate(g: Panels, z: number, y: number) {
  const face: Face = (x,h,d) => [Math.sign(z)*x, h, z+Math.sign(z)*d];
  g.panel(recess,face,0,y,.494,.171,.008,.015);
  g.rim(alloy,face,0,y,.492,.17,.017,.009,0,.012);
  g.panel([.99,.73,.13,7],face,0,y,.459,.144,.013,.011);
  for (const s of sides) g.panel(alloy,face,s*.205,y+.042,.014,.014,.017);
  for (const [x,h,w,t] of [
    [-.163,0,.017,.099],[-.13,.041,.05,.017],[-.136,.003,.039,.016],
    [-.044,0,.017,.099],[-.077,-.041,.05,.017],[-.094,-.019,.016,.032],[.002,0,.018,.018],
  ]) g.panel(recess,face,x,y+h,w,t,.018);
  digits(g,face,"07",y,.099,recess,.018,.102);
}

function wheelArch(g: Panels, s: number, w: number, z: number, radius: number, mat: Finish) {
  const arc = (u: number, lift: number, inset: number): Point => {
    const a = Math.PI*u;
    return [s*(w-inset), radius-.46 + (radius+lift)*Math.sin(a), z+(radius+lift)*Math.cos(a)];
  };
  g.patch(mat,20,5,(u,v) => arc(u,.081+.055*v,-.009-.018*Math.sin(v*Math.PI)));
  g.patch(seal,20,1,(u,v) => arc(u,.136+.01*v,-.007));
  g.patch(recess, 20, 1, (u,v) => arc(u,.081,.40*v-.009));
  g.patch(recess, 20, 1, (u,v) => {
    const p = arc(u,.081,.391);
    p[1] = mix(-.19,p[1],v);
    return p;
  });
  g.fin(seal,s*(w-.16),.30,[[-.33,z-radius-.158],[-.09,z-radius-.082],
    [-.04,z-radius-.09],[-.324,z-radius-.182]]);
  g.box(alloy,s*(w-.16),-.103,z-radius-.119,.297,.036,.019);
  for (const i of [-1,0,1]) {
    g.ring(chrome,s*(w-.16+.109*i),-.103,z-radius-.13,0,.009);
    g.fin(carbon,s*(w-.16+.066*i),.012,[[-.308,z-radius-.20],[-.15,z-radius-.12],[-.15,z-radius-.143]]);
  }
}

/** The skirt runs down to the running board on either side of each
 * wheel. Its curved cuts use exactly the same stations as the liners. */
function lowerBody(g: Panels, car: CarSpec, paint: Finish, w: number, back: number, nose: number) {
  const bus = car.id === "minibus";
  const {rearZ, frontZ} = car.wheelLocalPos;
  const axles = [[-rearZ, car.wheelRadiusRear], [frontZ, car.wheelRadiusFront]];
  const corners = .135;
  const floor = -.18;
  const stations = [[back+corners, floor]];
  const sill = (to: number) => {
    const start = stations[stations.length-1][0];
    const count = Math.ceil((to-start)/.21);
    for (let i = 1; i <= count; i++) stations.push([mix(start,to,i/count),floor]);
  };
  for (const [z, radius] of axles) {
    const r = radius+.081;
    if (z < 0 && !bus) continue;
    sill(z-r);
    for (let i = 0; i <= 20; i++) {
      const a = i*Math.PI/20;
      stations.push([z-r*Math.cos(a), radius-.46+r*Math.sin(a)]);
    }
    stations.push([z+r, floor]);
  }
  sill(nose-corners);
  const n = stations.length-1;
  for (const s of sides) {
    g.patch(paint, n, 8, (u,v) => {
      const [z, y] = stations[Math.round(n*u)];
      const h = mix(y,.78,v);
      const roll = (1-v)**6*.024+.012*Math.exp(-((h-.398)**2)/.004);
      const transition = Math.min(1,(z-back-corners)*4,(nose-corners-z)*4);
      return [s*(w-roll*transition),h,z];
    });
    for (const [z, r] of axles) wheelArch(g, s, z < 0 && !bus ? 1.05 : w, z, r, bus ? blue : carbon);
    for (const end of sides) {
      const z = end === 1 ? nose : back;
      g.patch(paint, 4, 1, (u,v) => [
        s*(w-corners+corners*Math.cos(u*Math.PI/2)), mix(floor,.78,v),
        z-end*corners*(1-Math.sin(u*Math.PI/2)),
      ]);
    }
  }
  for (const z of [nose,back]) g.patch(paint, 14, 10, (u,v) => {
    const k = 2*u-1;
    const crease = (.023*Math.sin(2*Math.PI*v)**4+.006*Math.sin(5*Math.PI*v)**2)*(1-k*k);
    return [k*(w-corners),mix(floor,.78,v),z+(z === nose ? -crease : crease)];
  });
  g.box(recess, 0,.046,0,1.24,.42,bus ? 6.13 : 5.48);
}

function mirrors(g: Panels, s: number, w: number, nose: number, paint: Finish) {
  const z = nose-.389;
  const x = w+.216;
  const face: Face = (a,y,d) => [s*(x+a),y,z-d];
  g.box(seal,s*(w-.019),1.26,z,.041,.182,.119);
  g.rod(carbon,[s*(w-.03),1.31,z],[s*(x+.026),1.324,z-.01],.022);
  g.rod(carbon,[s*(w-.03),1.214,z],[s*(x+.026),1.324,z-.01],.015);
  g.rod(carbon,[s*(x+.026),1.324,z-.01],[s*x,1.231,z],.024);
  g.patch(paint,20,10,(u,v) => {
    const a = u*2*Math.PI;
    const radial = Math.pow(Math.sin(v*Math.PI),.37);
    const p = (t: number) => Math.sign(t)*Math.abs(t)**.52;
    return [s*(x+.107*radial*p(Math.cos(a))),1.081+.201*p(Math.cos(v*Math.PI)),
      z+.079*radial*p(Math.sin(a))];
  });
  g.panel(recess,face,0,1.081,.193,.377,.079,.032);
  g.rim(carbon,face,0,1.081,.21,.398,.049,.019,.048,.086);
  g.panel(tint,face,0,1.126,.166,.244,.084,.02);
  g.panel(rail,face,0,.982,.166,.072,.084,.016);
  g.patch(seal,9,1,(u,v) => face(.089*(2*u-1),1.137+.05*v,-.083+.014*(2*u-1)**4));
  g.patch(amber,9,1,(u,v) => face(.078*(2*u-1),1.148+.02*v,-.085+.009*(2*u-1)**4));
}

function cab(g: Panels, bus: boolean, paint: Finish, w: number, back: number, nose: number) {
  const top = bus ? 2 : 1.64;
  const rake = bus ? .212 : .33;
  const front: Face = (x,y,d) => [x, y, nose+d];
  const screen: Face = (x,y,d) => [x,y,nose-rake*(y-.78)+d];
  const z = screen(0,top,0)[2];
  g.loft(paint, [
    [.78,w,back,nose],[top,w-.05,back+.05,z],[top+.083,w-.105,back+.10,z-.07],
    [top+.14,w-.26,back+.26,z-.20],
  ],.135);
  g.closeShell();
  const h = top-.78;
  const cy = .78+h/2;
  g.panel(recess,screen,0,cy,1.78,h-.029,.007,.068);
  g.rim(seal,screen,0,cy,1.823,h-.006,.113,.034,-.019,.015);
  g.rim(carbon,screen,0,cy,1.755,h-.074,.079,.021,.015,.013);
  g.patch(glass,20,9,(u,v) => {
    const x = u*2-1, y = 2*v-1;
    return screen(x*.857,cy+y*(h*.5-.066-.041*x**26),.011+.021*(1-x*x)*(1-y*y));
  });
  if (bus) destination(g,screen,1.761,.028);
  // Dark lower dashboard, sun strip and the steering rim under the glazing.
  g.panel(inside,screen,0,.894,1.572,.066,.025,.027);
  g.patch(inside,24,1,(u,v) => {
    const a = Math.PI*u;
    return screen(.415+(.161+.024*v)*Math.cos(a),.93+(.147+.022*v)*Math.sin(a),.031);
  });
  g.panel(tint,screen,0,top-.131,1.61,.102,.021,.032);
  for (const s of sides) {
    // Both arms park towards the same side.
    const x = s*.401;
    g.rod(carbon,screen(x+.23,.76,.009),screen(x,.936,.039),.011);
    g.line(recess,screen,x-.343,.988,x+.313,.894,.024,.044);
    g.line(alloy,screen,x-.331,.993,x+.293,.904,.005,.046);
    g.panel(carbon,screen,x+.23,.779,.065,.037,.026,.007);
    mirrors(g,s,w,nose,paint);
  }

  // Slatted grille, chrome moustache, corner indicators and fog lamps.
  const bumper = bus ? blue : carbon;
  g.loft(bumper,[[-.206,w-.065,nose-.24,nose+.028],[-.145,w,nose-.24,nose+.052],
    [.046,w,nose-.24,nose+.049],[.075,w-.016,nose-.24,nose+.022]],.125);
  if (bus) {
    g.panel(grille,front,0,.267,.992,.296,.008,.038);
    g.rim(rail,front,0,.267,1.036,.328,.069,.022,-.003,.022);
    g.panel(blue,front,0,.604,1.838,.186,.008);
    g.panel(teal,front,0,.464,1.838,.049,.008);
    g.ring(rail,0,.603,nose+.021,.072,.089);
    g.ring(blue,0,.603,nose+.02,0,.072);
    for (const s of sides) g.quad(rail,[-.068,.596+s*.02,nose+.025],
      [0,.593+s*.038,nose+.025],[.065,.596+s*.024,nose+.025],[0,.616+s*.038,nose+.025]);
  } else {
    g.panel(grille,front,0,.344,1.012,.436,.008,.058);
    g.rim(seal,front,0,.344,1.053,.468,.077,.022,-.005,.022);
    for (const s of sides) {
      g.line(rail,front,s*.037,.569,s*.786,.644,.049,.019);
      g.line(chrome,front,s*.07,.594,s*.786,.667,.013,.021);
      g.line(carbon,front,s*.629,.579,s*.849,.558,.011,.009);
    }
    g.ring(rail,0,.579,nose+.021,.055,.077,.011);
    g.ring(blue,0,.579,nose+.024,0,.055);
    g.line(chrome,front,-.035,.557,.001,.609,.016,.03);
    g.line(chrome,front,.001,.609,.035,.557,.016,.03);
  }
  for (let i = 0; i < (bus ? 3 : 5); i++) {
    const y = .154+i*(bus ? .09 : .084);
    g.box(carbon,0,y,nose+.014,.938,.034,.035);
    g.panel(i%2 ? alloy : rail,front,0,y+.012,.914,.011,.033);
  }
  g.panel(recess,front,0,.752,1.456,.014,.015,.005);
  g.box(seal,0,-.173,nose+.042,1.723,.032,.026);
  for (const s of sides) {
    const x = s*.70;
    g.panel(recess,front,x,.297,.348,.279,.014,.028);
    g.rim(bus ? chrome : seal,front,x,.297,.364,.294,.043,.014,-.004,.026);
    g.panel(rail,front,x,.294,.309,.231,.02,.023);
    if (bus) {
      for (const a of sides) {
        g.ring(chrome,x+a*.068,.317,nose+.021,.065,.055,.021);
        g.ring(glass,x+a*.068,.317,nose+.042,.055,.039,-.006);
        g.ring(running,x+a*.068,.317,nose+.036,0,.04);
      }
    } else {
      g.panel(glass,front,x,.323,.276,.133,.026,.015);
      g.panel(running,front,x,.323,.229,.083,.03,.011);
    }
    g.panel(amber,front,x,.213,.261,.048,.028,.009);
    g.panel(recess,front,x,-.071,.243,.09,.056,.018);
    g.rim(alloy,front,x,-.071,.25,.105,.023,.012,.047,.063);
    g.panel(running,front,x,-.071,.18,.058,.062,.015);
    g.panel(amber,front,s*.76,top+.031,.112,.034,-rake*h-.009,.005);
  }
  plate(g,nose+.052,-.053);
}

// Gathered curtains and seat backs seen behind the tinted windows.
function cabinBay(g: Panels, face: Face, x: number, width: number, rear = false) {
  const fold: Finish = [.286,.333,.365,2];
  const hem: Finish = [.167,.215,.251,2];
  const y = rear ? 1.24 : 1.28;
  for (const s of sides) {
    const seat = x+s*width*.185;
    const h = rear ? .249 : .29;
    g.panel(rear ? inside : shade,face,seat,y-.127-h/2,.298,h,.036,.038);
    g.panel(rear ? inside : shade,face,seat,y-.122,.207,.137,.038,.027);
    g.panel(rear ? carbon : hem,face,seat,y-.082,.198,.038,.04,.012);
    for (let i = 0; i < 4; i++) {
      g.patch(i%2 ? hem : fold,2,6,(u,v) => {
        const gather = .039+.191*(v-.32)**2;
        return face(x+s*(width*.5-.026-gather*(i+u)*.25),y-.314+v*(rear ? .804 : .632),
          .039+.005*(1-Math.abs(2*u-1)));
      });
    }
    g.panel(rail,face,x+s*(width*.5-.045),y-.089,.059,.018,.046);
  }
}

function minibus(g: Panels) {
  const back: Face = (x,y,d) => [-x,y,-3.15+Math.max(0,y-.78)*(.05/1.22)-d];
  g.panel(recess,back,0,1.369,1.77,1.115,.014,.086);
  g.rim(seal,back,0,1.369,1.826,1.168,.127,.03,-.012,.022);
  g.rim(rail,back,0,1.369,1.761,1.102,.098,.009,.021,.023);
  g.patch(glass,20,12,(u,v) => {
    const x = 2*u-1, y = 2*v-1;
    return back(.841*x,1.369+y*(.515-.056*x**22),.017+.017*(1-x*x)*(1-y*y));
  });
  cabinBay(g,back,0,1.626,true);
  destination(g,back,1.675,.034);
  g.rim(carbon,back,0,1.983,.59,.069,.027,.012,.002,.014);
  g.panel(lens,back,0,1.983,.57,.054,.011,.014);
  for (let i = -5; i <= 5; i++) g.panel(tail,back,i*.048,1.984,.041,.028,.016);
  g.rod(carbon,back(-.315,.864,.048),back(.104,1.078,.054),.014);
  g.panel(seal,back,-.315,.864,.089,.047,.053,.014);
  g.line(recess,back,-.365,1.057,.462,1.101,.033,.061);
  g.line(alloy,back,-.349,1.072,.447,1.116,.006,.064);
  g.panel(blue,back,0,.604,1.848,.186,.008);
  g.panel(teal,back,0,.464,1.606,.049,.008);
  g.rim(carbon,back,0,.442,1.193,.637,.052,.012,.012,.017);
  g.rim(rail,back,0,.283,1.113,.26,.05,.018,-.002,.024);
  g.panel(grille,back,0,.283,1.092,.238,.012,.034);
  g.panel(recess,back,0,.602,.256,.074,.017,.012);
  g.box(rail,0,.615,-3.176,.213,.022,.019);
  g.panel(chrome,back,0,.722,1.146,.017,.021,.006);
  for (let i = 0; i < 4; i++) {
    g.box(carbon,0,.203+.054*i,-3.17,1.02,.024,.028);
    g.panel(alloy,back,0,.209+.054*i,1,.008,.037);
  }
  g.loft(blue,[[-.203,.98,-3.186,-2.91],[-.127,1.05,-3.20,-2.91],
    [.072,1.05,-3.194,-2.91],[.10,1.025,-3.175,-2.91]],.117);
  g.box(seal,0,-.137,-3.188,1.802,.037,.042);
  g.box(alloy,0,.075,-3.196,.498,.019,.033);
  g.ring(carbon,-.644,-.222,-3.097,.073,.073,.311);
  g.ring(rail,-.644,-.222,-3.097,.074,.058,-.003);
  g.ring(recess,-.644,-.222,-3.1,0,.058);
  plate(g,-3.20,-.019);
  // Roof air conditioner and two banks of fan vanes.
  g.loft(silver,[[2.104,.693,-1.83,.06],[2.226,.648,-1.788,-.042],[2.26,.555,-1.71,-.147]],.10);
  for (const s of sides) {
    for (let i = 0; i < 11; i++) g.box(carbon,s*.277,2.259,-1.498+.102*i,.428,.009,.048);
    g.rim(seal,back,.739*s,.43,.282,.632,.067,.017,.007,.031);
    g.rim(chrome,back,.739*s,.43,.248,.598,.05,.008,.031,.034);
    g.panel(lens,back,.739*s,.43,.239,.593,.032,.041);
    for (const [i,light] of [reverse,tail,tail,amber].entries()) {
      const y = .221+.14*i;
      g.rim(carbon,back,.739*s,y,.209,.129,.031,.01,.033,.041);
      g.panel(light,back,.739*s,y,.189,.113,.039,.019);
      for (const a of sides) g.panel(light === tail ? lens : rail,back,.739*s,y+a*.021,.172,.008,.042);
    }
    g.panel(carbon,back,.734*s,-.049,.247,.061,.048,.013);
    g.panel(redTape,back,.734*s,-.049,.205,.036,.051,.008);
    g.panel(whiteTape,back,.161*s,.064,.064,.015,.066);
    g.panel(redTape,back,.774*s,1.985,.126,.039,.02,.012);
    g.box(rail,s*.809,2.13,-.071,.022,.027,5.239);
    for (const end of sides) {
      const corner: Face = (u,y,d) => [s*(.915+(.135+d)*Math.cos(u*Math.PI/2)),
        y, (end > 0 ? 3.005 : -3.015) + end*(.135+d)*Math.sin(u*Math.PI/2)];
      g.patch(blue,4,1,(u,v) => corner(u,.511+.186*v,.008));
      if (end > 0) g.patch(teal,4,1,(u,v) => corner(u,.4395+.049*v,.008));
      else g.patch(blue,4,1,(u,v) => corner(u,mix(-.162,.511,v),.008));
    }
    g.panel(blue,back,s*.881,.1745,.068,.673,.008);

    // The blue belt climbs at the rear. A two-leaf folding door occupies
    // the first full window bay behind the front wheel, kerb side only.
    const side: Face = (z,y,d) => [s*(1.05-Math.max(0,y-.78)*.05/1.22+d),y,z];
    g.panel(blue,side,-.005,.604,6.02,.186,.008);
    g.panel(teal,side,-.005,.464,6.02,.049,.005);
    g.box(rail,s*1.052,.751,-.004,.019,.019,5.98);
    g.box(seal,s*.993,1.97,-.112,.037,.032,5.581);
    g.patch(blue,16,1,(u,v) => side(-3.015+1.62*u,mix(-.162+.673*(1-(1-u)**2),.511,v),.008));
    for (const z of [-2.685,-.694,.52,2.68]) g.panel(amber,side,z,.084,.108,.044,.018,.008);
    for (let i = 0; i < 4; i++) {
      const z = -2.409 + i*1.088;
      if (i === 3 && s === -1) {
        // Split at the beltline where the upper glazing starts tilting in.
        g.panel(recess,side,z,.32,.984,.92,.023);
        g.panel(recess,side,z,1.30,.984,1.04,.023);
        for (const leaf of sides) {
          const x = z+leaf*.239;
          g.panel(tint,side,x,1.355,.409,.825,.033,.018);
          g.panel(tint,side,x,.336,.409,.919,.033,.018);
          g.panel(alloy,side,x,.885,.412,.042,.036);
          for (const y of [.24,1.46]) g.panel(rail,side,x+leaf*.205,y,.034,.086,.041);
        }
        g.box(rail,-1.073,-.164,z,.127,.049,1.009);
        continue;
      }
      g.panel(recess,side,z,1.36,1.088,1.131,.009,.034);
      g.panel(tint,side,z,1.36,1.017,1.021,.015,.033);
      g.rim(carbon,side,z,1.36,1.06,1.076,.073,.022,.012,.026);
      cabinBay(g,side,z,1.016);
      g.panel(carbon,side,z,1.601,1.026,.032,.021);
      g.panel(carbon,side,z,1.74,.026,.248,.022);
      g.panel(alloy,side,z,1.615,1.005,.01,.026);
      g.panel(rail,side,z+.024,1.667,.027,.068,.028);
    }
    const door: Face = (a,y,d) => side(1.409 + a*(1.557-.213*(y-.78)),y,d);
    g.panel(recess,door,.5,1.355,1,1.124,.009,.037);
    g.panel(tint,door,.5,1.354,.93,1.017,.016,.033);
    g.rim(seal,door,.5,1.354,.964,1.077,.059,.019,.011,.026);
    g.panel(carbon,door,.258,1.354,.025,1.031,.02);
    for (const z of [1.36,2.63]) g.panel(carbon,side,z,.305,.014,.944,.022);
    g.panel(recess,side,1.528,.603,.198,.073,.022,.016);
    g.panel(rail,side,1.528,.609,.157,.024,.026);
    g.panel(rail,side,-.06,-.11,2.57,.023,.012);
    g.rim(alloy,side,-.465,.166,1.478,.455,.037,.009,.003,.014);
    g.panel(carbon,side,-.465,.319,.137,.048,.016,.01);
    g.panel(rail,side,-.465,.33,.104,.015,.019);
    for (let i = 0; i < 5; i++) g.panel(seal,side,-2.7,.151+i*.061,.395,.026,.021,.009);
  }
}

function cargoDoors(g: Panels, rear: Face) {
  const gasket: Finish = [.281,.297,.317,0];
  g.panel(seal,rear,0,1.476,1.996,1.92,.008,.011);
  g.rim(rail,rear,0,1.476,2.076,1.998,.043,.04,-.016,.018);
  for (const s of sides) {
    // Pressed steel leaves with inset panels and a continuous weather seal.
    const cx = s*.492;
    g.panel(silver,rear,cx,1.477,.939,1.839,.014,.013);
    g.rim(gasket,rear,cx,1.477,.969,1.878,.029,.013,.01,.02);
    g.rim(rail,rear,cx,1.477,.943,1.852,.016,.016,.02,.026);
    for (const y of [.583,2.368]) {
      for (let i = 0; i < 5; i++) g.panel(i%2 ? whiteTape : redTape,rear,s*(.113+.188*i),y,.186,.041,.027);
    }
    for (const x of [.083,.431,.824]) {
      const w = x === .431 ? .435 : .094;
      g.rim([.638,.664,.694,1],rear,s*x,1.477,w,1.626,.041,.019,.021,.014);
      g.panel([.772,.799,.81,1],rear,s*x,1.477,w-.038,1.588,.017,.018);
    }
    // Forged strap hinges taper toward the inboard fasteners.
    for (const y of [.856,1.477,2.095]) {
      g.quad(alloy,rear(s*.966,y+.055,.037),rear(s*.773,y+.03,.037),
        rear(s*.773,y-.03,.037),rear(s*.966,y-.055,.037));
      g.box(gasket,s*.887,y,-2.924,.197,.061,.02);
      g.rod(rail,[s*.995,y-.072,-2.936],[s*.995,y+.072,-2.936],.036);
      for (const a of sides) g.box(seal,s*.995,y+a*.074,-2.928,.07,.022,.059);
      for (const x of [.813,.927]) g.ring(chrome,s*x,y,-2.94,0,.012);
    }
    for (const x of [.171,.692]) {
      g.panel(gasket,rear,s*(x+.015),1.478,.038,1.697,.023);
      g.rod(chrome,[s*x,.55,-2.951],[s*x,2.396,-2.951],.021);
      for (const y of [.552,.691,1.39,2.232,2.392]) {
        const end = y < .6 || y > 2.3;
        g.box(end ? seal : alloy,s*x,y,-2.94,end ? .116 : .087,end ? .086 : .048,.076);
        g.box(rail,s*x,y,-2.977,.044,.041,.008);
      }
      const dx = x < .6 ? .231 : -.206;
      g.box(gasket,s*(x+.65*dx),.974,-2.942,.114,.129,.041);
      g.rod(chrome,[s*x,.977,-2.98],[s*(x+dx),.952,-2.98],.022);
      g.box(alloy,s*x,.977,-2.959,.061,.074,.083);
      g.box(carbon,s*(x+.704*dx),.958,-2.986,.053,.091,.054);
      g.ring(rail,s*(x+.704*dx),.962,-3.015,0,.012);
    }
  }
  // Fleet marks on the two doors. Read from the chase camera (-Z).
  const x = .431, y = 1.931;
  g.ring(redTape,x,y,-2.925,.178,.147);
  g.ring(whiteTape,x,y,-2.925,0,.147);
  digits(g,(a,b,d) => rear(x-a,b,d),"80",y,.16,recess,.031);
  g.line(blue,rear,-x-.155,1.849,-x-.018,2.04,.052,.026);
  g.line(blue,rear,-x-.018,2.04,-x+.054,1.946,.049,.026);
  g.line(teal,rear,-x-.009,1.856,-x+.078,1.974,.046,.029);
  g.line(teal,rear,-x+.078,1.974,-x+.159,1.862,.048,.029);
  for (let j = 0; j < 2; j++) {
    const y = 1.793-j*.056;
    g.patch(j === 0 ? blue : teal,10,1,(u,v) => rear(-x-.178+u*.356,y+.029*v+.022*Math.sin(6*u),.03));
  }
}

function truck(g: Panels, paint: Finish) {
  // The upper fairing curves up from the cab to meet the higher cargo box.
  g.loft(paint,[[1.75,.78,1.203,2.41],[1.953,.804,1.176,2.212],
    [2.209,.827,1.144,1.78],[2.307,.836,1.108,1.328]],.098);
  g.loft(silver,[[.45,1.036,-2.882,1.004],[.496,1.052,-2.9,1.02],
    [2.456,1.052,-2.9,1.02],[2.48,1.033,-2.88,1]],.048);
  const rear: Face = (x,y,d) => [x, y, -2.9-d];
  cargoDoors(g,rear);
  for (let i = -3; i <= 3; i++) g.box(silver,i*.252,2.48,-.977,.051,.019,3.50);
  for (const s of sides) {
    const side: Face = (z,y,d) => [s*(1-Math.max(0,y-.78)*.05/.86+d),y,z];
    const window: Face = (u,y,d) => side(1.287+u*(1.465-.33*(y-.78)),y,d);
    g.panel(carbon,window,.5,1.205,1,.841,.012,.042);
    g.panel(tint,window,.5,1.20,.916,.754,.022,.051);
    g.rim(seal,window,.5,1.198,.968,.807,.063,.021,.012,.032);
    g.panel(alloy,window,.499,.811,.916,.015,.035);
    g.panel(carbon,window,.716,1.20,.025,.766,.028);
    g.panel(carbon,side,1.271,.31,.016,.945,.007);
    g.panel(carbon,side,2.68,.31,.016,.945,.007);
    g.panel(recess,side,1.446,.638,.231,.09,.014,.019);
    g.box(rail,s*1.022,.655,1.446,.029,.025,.181);
    g.panel(carbon,side,1.446,.593,.045,.037,.025,.008);
    g.panel(rail,side,1.446,.593,.011,.023,.028);
    g.patch(alloy,12,1,(u,v) => side(1.24+u*1.478,.468+.016*v+.057*(1-u)**2,.01));
    g.panel(alloy,side,2.408,.614,.293,.048,.014,.008);
    for (let i = 0; i < 5; i++) g.panel(seal,side,2.29+i*.054,.615,.024,.024,.018);
    g.panel(amber,side,2.528,.347,.149,.059,.015,.01);
    g.box(alloy,s*.937,-.168,2.528,.195,.048,.351);

    // Underrun rails, fuel tank and its straps between the axles.
    g.box(alloy,s*.746,.057,-.022,.336,.338,1.381);
    for (const z of [-.536,.419]) g.box(carbon,s*.746,.055,z,.362,.35,.058);
    for (const y of [-.068,.189]) {
      g.box(rail,s*.976,y,.031,.052,.107,1.885);
      g.box(alloy,s*1.003,y,.031,.009,.044,1.833);
      for (const z of [-.789,.803]) g.box(amber,s*1.011,y,z,.01,.066,.093);
    }
    for (const z of [-.779,.79]) g.box(carbon,s*.923,.124,z,.064,.579,.078);

    // Long pressed channels on the box and a pair of rising river stripes.
    const wall: Face = (z,y,d) => [s*(1.052+d),y,z];
    for (let i = 0; i < 13; i++) {
      const z = -2.698+i*.29;
      g.patch(silver,6,1,(u,v) => wall(z+.088*(u-.5),.726+1.618*v,
        .001+.011*Math.sin(Math.PI*u)**2));
    }
    for (const y of [.506,2.415]) g.box(rail,s*1.033,y,-.94,.061,.073,3.90);
    for (const z of [-2.836,.957]) g.box(rail,s*1.032,1.465,z,.061,1.924,.073);
    for (let i = 0; i < 18; i++) g.panel(i%2 ? redTape : whiteTape,wall,-2.693+.206*i,.60,.205,.063,.012);
    for (const z of [-2.574,-.968,.671]) g.panel(amber,wall,z,.504,.118,.046,.019,.005);
    for (const stripe of [0,1]) g.patch(stripe ? teal : blue,16,1,(u,v) => {
      const y = .781+.173*stripe + (.111-.06*stripe)*v;
      return wall(-2.793+3.705*u,y+.567*u**4,.014);
    });

    g.box(carbon,s*.631,.195,-2.805,.092,.603,.102);
    g.box(recess,s*.747,.248,-2.849,.476,.181,.125);
    g.rim(rail,rear,s*.747,.248,.483,.183,.021,.01,.013,.021);
    g.panel(amber,rear,s*.892,.249,.104,.128,.019,.015);
    g.panel(tail,rear,s*.739,.249,.178,.128,.019,.015);
    g.panel(reverse,rear,s*.58,.249,.104,.128,.019,.015);
    for (const dy of [-.032,0,.032]) g.panel(lens,rear,s*.739,.249+dy,.163,.011,.024);
    g.panel(redTape,rear,s*.973,2.402,.095,.059,.017,.01);
  }
  g.box(carbon,0,.392,-2.79,2.075,.126,.184);
  g.box(alloy,0,.443,-2.894,2.057,.033,.042);
  g.box(alloy,0,-.055,-2.827,2.024,.15,.122);
  for (let i = -5; i <= 5; i++) g.panel(i%2 ? redTape : whiteTape, rear,i*.177,-.048,.173,.068,.003);
  g.box(recess,0,.23,-2.828,.516,.209,.148);
  plate(g,-2.902,.232);
}

export function buildCommercial(car: CarSpec): Coachwork {
  const g = new Panels();
  const bus = car.id === "minibus";
  const paint: Finish = [car.bodyColor.r, car.bodyColor.g, car.bodyColor.b, 1];
  const w = bus ? 1.05 : 1;
  const back = bus ? -3.15 : 1.08;
  const nose = bus ? 3.14 : 2.90;
  lowerBody(g,car,paint,w,back,nose);
  cab(g,bus,paint,w,back,nose);
  if (bus) minibus(g);
  else truck(g,paint);
  return g;
}
