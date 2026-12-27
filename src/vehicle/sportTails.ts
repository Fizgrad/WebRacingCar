import type { CarSpec } from "./cars";
import { alloy, carbon, Coachwork, composite, grille, lens, mix, recess, reverse, tail, type Finish, type Point } from "./coachwork";

const titanium: Finish = [.26, .28, .31, 3];
const bright: Finish = [.81, .82, .79, 3];
// Blue=4 marks a lightly smoked cover with a warmer return.
const cover: Finish = [0,0,4,2];
const smoked: Finish = [.106, .009, .016, 9];
const ruby: Finish = [.54, .012, .015, 4];
const enamel: Finish = [.92, .88, .765, 7];
const sides = [-1, 1];

/** A rolled nozzle with an inner wall, recessed bore and flared heat shield. */
function pipe(body: Coachwork, x: number, y: number, z: number, r: number) {
  body.ring(carbon, x, y, z + .044, r * 1.13, r * 1.23, .108);
  body.ring(titanium, x, y, z + .038, r, r * 1.13, .006);
  body.ring(alloy, x, y, z, r, r, .038);
  body.ring(bright, x, y, z, r, r * .91, -.005);
  body.ring(titanium, x, y, z - .005, r * .91, r * .83, .008);
  body.ring(carbon, x, y, z + .003, r * .83, r * .745, .044);
  body.ring(recess, x, y, z + .047, 0, r * .745);
  // A second rolled inner lip and crimped heat shield surround the bore.
  body.ring(titanium,x,y,z+.014,r*.797,r*.716,.004);
  body.ring(recess,x,y,z+.018,r*.716,r*.683,.028);
  for (let i=0;i<12;i++) {
    body.patch(alloy,3,1,(u,v)=>{
      const a = (i+.56*u)*Math.PI/6;
      const radius = r*(1.035+.074*v);
      return [x+radius*Math.cos(a),y+radius*Math.sin(a),z+.036+.006*v];
    });
  }
}

/** The plate is flat and reads left to right when looking down the +Z axis. */
function plate(body: Coachwork, y: number, z: number) {
  const bar = (mat: Finish, left: number, bottom: number, width: number,
    height: number, depth = .006, rake = 0) => {
    body.patch(mat, 1, 1, (u, v) => [-(left + u * width + v * rake), y + bottom + v * height, z - depth]);
  };
  for (const s of sides) {
    body.quad(carbon, [s*.26,y-.085,z+.079],[s*.26,y+.085,z+.079],
      [s*.241,y+.078,z],[s*.241,y-.078,z]);
    body.quad(carbon, [-.26,y+s*.085,z+.079],[.26,y+s*.085,z+.079],
      [.241,y+s*.078,z],[-.241,y+s*.078,z]);
  }
  bar(titanium, -.241, -.078, .482, .156, 0);
  bar(recess, -.235, -.073, .47, .146, .002);
  bar(enamel, -.227, -.066, .454, .132, .004);
  // Rolled plate surround, camera lens and two recessed lamp hoods.
  bar(alloy,-.225,-.07,.45,.003,.005);
  body.ring(carbon,0,y+.105,z+.037,0,.021);
  body.ring(titanium,0,y+.105,z+.037,.021,.014,-.006);
  body.ring([.058,.098,.127,2],0,y+.105,z+.03,0,.013);
  for (const s of sides) {
    body.ring(titanium, s*.201, y+.035, z-.007, 0, .01);
    body.ring(bright, s*.201, y+.035, z-.009, 0, .006);
    bar(carbon,s*.157-.038,.078,.076,.018,-.019);
    bar([.89,.824,.63,7], s*.157-.026, .081, .052, .009, -.015);
  }
  // FJ · 07 in enamel.
  bar(recess, -.164, -.042, .014, .084);
  bar(recess, -.15, .029, .048, .013);
  bar(recess, -.15, -.005, .037, .013);
  bar(recess, -.043, -.029, .014, .071);
  bar(recess, -.082, -.042, .052, .013);
  bar(recess, -.082, -.029, .014, .021);
  bar(recess, -.01, -.009, .018, .018);
  for (const x of [.031,.079]) bar(recess, x, -.042, .014, .084);
  for (const h of [-.042,.029]) bar(recess, .045, h, .034, .013);
  bar(recess, .11, .029, .062, .013);
  bar(recess, .122, -.042, .015, .071, .006, .035);
}

export function addTail(
  body: Coachwork, glazing: Coachwork, car: CarSpec, bend: number, width: number, top: (x: number, z: number) => Point,
): void {
  const apex = car.id === "apex-rs";
  const retro = car.id === "retro-wedge";
  const length = car.chassisHalf.z;
  const paint: Finish = [car.bodyColor.r, car.bodyColor.g, car.bodyColor.b, 1];
  const rear = (x: number) => -length + bend * (x / width) ** 4;
  const base = retro ? -.035 : 0;
  plate(body, base, -length - .067);

  for (const s of sides) {
    // Project a tapered ribbon around the same rolled corner as the shell.
    // Positive depth is aft. Tilt the outer edge to form a solid return.
    const strip = (mat: Finish, x0: number, x1: number, y0: number, y1: number,
      h: number, d: number, rake = 0, rise = 0, tilt = 0) => {
      const span = Math.max(1, Math.ceil(24 * Math.abs(x1 - x0)));
      const point = (u: number, v: number, inset = 0): Point => {
        const x = mix(x0,x1,u) + rake*v*(x0 ? 1 : u);
        return [s*x, mix(y0,y1,u) + v*(h+u*rise), rear(x) - d - tilt*v + inset];
      };
      body.patch(mat, span, 1, point);
      // Close the outer housings only. Fine inlaid light guides and vanes
      // sit within these volumes and share their backing.
      const trim = mat === carbon || mat === recess || mat === smoked;
      if (trim && (h >= .06 || (x0 === 0 && mat === recess))) {
        for (const edge of [0,1]) {
          body.patch(carbon, span, 1, (u,v) => point(u,edge,v*(d+.012)));
          if (x0 || edge) body.patch(carbon,1,1,(u,v) => point(edge,u,v*(d+.012)));
        }
      }
    };

    // A shut line below the rolled edge of the engine lid.
    body.patch(carbon, 20, 1, (u,v) => {
      const [x,y,z] = top(s*u*.95, -length);
      return [x,y-.023+.005*v,z-.004];
    });

    // Small die-cast ridge emblem, sitting between the lamps or below them.
    const crest = apex ? .162 : retro ? .228 : .196;
    const cast = apex ? .022 : .043;
    strip(recess, 0,.091,crest-.026,crest+.006,.037,cast,.018);
    strip(bright, 0,.072,crest-.016,crest+.014,.011,cast+.006,.012);
    strip(alloy, 0,.047,crest-.001,crest+.017,.012,cast+.008,.005);
    strip(titanium, 0,.081,crest+.015,crest+.026,.006,cast+.004,.015);

    if (apex) {
      // An unbroken light pipe divides into fluted, swept-back shoulder lamps.
      strip(carbon, 0,.813,.224,.248,.089,.021, .006,.015);
      strip(smoked, 0,.803,.23,.254,.076,.027,.004,.009);
      glazing.patch(cover,30,8,(u,v)=>{
        const x = (.8+.004*v)*u;
        return [s*x,.228+.025*u+(.078+.01*u)*v,rear(x)-.034-.018*(1-(2*v-1)**2)];
      });
      glazing.patch(cover,18,6,(u,v)=>{
        const x = .395+.38*u-.019*v;
        return [s*x,.165+.044*u+.064*v,rear(x)-.044-.005*Math.sin(v*Math.PI)];
      });
      strip(recess, .375,.782,.16,.204,.096,.026,-.026,.01);
      strip(smoked, .392,.774,.166,.212,.103,.029,-.015,-.01);
      strip(lens, .411,.77,.175,.218,.092,.032,-.011,-.016);
      for (let i=0; i<8; i++) {
        const x = .482+.033*i, y = .19+.0045*i;
        strip([.79,.022,.018,4],x,x+.021,y,y+.002,.043,.041,.023,-.001*i);
      }
      strip(reverse,.407,.465,.184,.193,.017,.04,.012);
      // Curved optical guide under the clear smoked outer trim. The
      // rounded profile keeps a glint as the viewing angle changes.
      body.patch(tail,24,8,(u,v)=>{
        const x = .791*u+.004*v*u;
        return [s*x,.256+.034*u+.021*v,rear(x)-.039-.006*Math.sin(Math.PI*v)];
      });
      strip([1.,.23,.105,4],0,.79,.266,.3,.004,.046,.002);
      strip([.254,.157,.156,3],0,.79,.308,.331,.005,.035);
      strip(ruby,0,.775,.245,.279,.006,.04);
      strip(titanium,0,.784,.294,.323,.007,.034);

      // Recessed outboard cooling apertures with pitched horizontal vanes.
      strip(carbon,.383,.711,-.153,-.113,.219,.027,.074,.023);
      strip(titanium,.451,.779,.061,.124,.007,.035,.006);
      // A pair of flush parking sensors in the curved bumper fascia.
      for (const x of [.319,.778]) {
        const y = x>.5 ? .024 : .064, z=rear(x)-.025;
        body.ring(carbon,s*x,y,z,.018,.014,-.002);
        body.ring(paint,s*x,y,z-.002,0,.014);
      }
      strip(grille,.406,.7,-.14,-.105,.196,.034,.071,.013);
      for (let i=0; i<4; i++) {
        const y=-.115+i*.047, x=.413+i*.017;
        strip(carbon,x,x+.281,y,y+.033,.021,.055,0,0,-.018);
        strip(titanium,x,x+.281,y,y+.033,.005,.058);
      }
      strip(smoked,.542,.733,-.179,-.149,.029,.035,.009);
      strip(lens,.553,.729,-.173,-.145,.013,.038,.004);
      pipe(body,s*.096,-.201,-length-.131,.083);
    } else if (retro) {
      // The moulding continues at the same height along the door and sill.
      strip(recess,0,width+.022,.029,.029,.032,.012);
      strip(titanium,0,width+.014,.052,.052,.006,.015);
      strip(carbon,0,.835,.077,.084,.304,.02,0,-.012);
      strip(grille,0,.818,.092,.101,.269,.025,0,-.014);
      strip(titanium,0,.82,.363,.359,.007,.029);
      for (const x of [.476,.701]) {
        const z=rear(x)-.062;
        const y=.228;
        body.ring(carbon,s*x,y,z,.11,.112,.078);
        body.ring(titanium,s*x,y,z,.11,.102,-.006);
        body.ring(smoked,s*x,y,z-.006,0,.102);
        glazing.patch(cover,48,8,(u,v)=>{
          const a = u*2*Math.PI;
          return [s*x+.102*v*Math.cos(a),y+.102*v*Math.sin(a),z-.007-.021*(1-v**4)];
        });
        body.ring(lens,s*x,y,z-.011,.062,.097,.005);
        body.ring(tail,s*x,y,z-.015,.075,.09,.003);
        body.ring(lens,s*x,y,z-.014,.092,.099,.003);
        body.ring(ruby,s*x,y,z-.017,.048,.062,.006);
        body.ring(titanium,s*x,y,z-.014,.034,.04);
        body.ring(x<.5 ? reverse : lens,s*x,y,z-.015,0,.034);
      }
      strip(carbon,.314,.755,-.212,-.185,.21,.032,.044);
      strip(grille,.335,.745,-.194,-.176,.187,.036,.038);
      strip(recess,.548,.748,-.115,-.104,.075,.04);
      strip(lens,.56,.736,-.105,-.096,.055,.045);
      strip(ruby,.568,.725,-.096,-.087,.012,.048);
      pipe(body,s*.158,-.21,-length-.14,.072);
    } else {
      // Chamfered engine screen and two nested arrow-shaped light guides.
      strip(carbon,0,.819,.12,.168,.112,.025,.016,.069);
      strip(grille,0,.778,.129,.167,.089,.029,.026,.084);
      strip(recess,.169,.772,.123,.189,.096,.031,.082,.049);
      strip(smoked,.198,.765,.135,.197,.079,.037,.074,.045);
      glazing.patch(cover,24,8,(u,v)=>{
        const x = .197+.572*u+.071*v;
        return [s*x,.133+.061*u+(.082+.055*u)*v,rear(x)-.052-.012*Math.sin(v*Math.PI)];
      });
      strip(lens,.228,.756,.15,.213,.042,.041,.064,.056);
      strip(tail,.217,.795,.16,.30,.021,.05,.025);
      for (const x of [.394,.587]) {
        const y=.158+.243*(x-.209);
        strip(tail,x,x+.106,y,y-.033,.019,.047,.028);
        strip(ruby,x+.106,x+.173,y-.033,y-.021,.019,.047,.022);
      }
      strip(reverse,.251,.346,.152,.163,.014,.054,.014);
      strip(carbon,.278,.69,-.131,-.073,.212,.028,.101,.026);
      strip(grille,.303,.683,-.116,-.068,.19,.035,.103,.026);
      strip(titanium,.321,.675,-.11,-.062,.007,.038);
      strip(paint,.538,.682,-.097,-.072,.017,.047,.025);
      strip(recess,.586,.767,-.164,-.128,.033,.026,.019);
      strip(lens,.602,.759,-.156,-.125,.02,.031,.013);
      pipe(body,s*.421,.001,rear(.421)-.143,.096);
    }

    // Diffuser pan with a folded rear edge, upturned corners and vertical fences.
    const lip = retro ? .067 : .094;
    const w = width - .019;
    const floor = (u: number) => -.326 + (retro ? .02 : apex ? .049 : .126) * u**4;
    body.patch(composite, 18, 2, (u,v) =>
      [s*w*u, floor(u)-.017*v, mix(rear(w*u)-lip, -length+.48,v)]);
    const apron = (u: number,v: number): Point => [
      s*w*u, mix(floor(u),-.256+(retro ? .081 : apex ? .104 : .15)*u**3,v), rear(w*u)-lip+.113*v,
    ];
    body.patch(composite, 18, 2, apron);
    body.patch(apex || retro ? titanium : paint,18,1,(u,v) => {
      const [x,y,z] = apron(u,.13*v);
      return [x,y,z-.003];
    });
    const [x,y,z] = apron(1,0);
    body.fin(carbon,x,.017,[[y,z],[y+.149,z+.041],[y+.095,z+.249],[y-.008,z+.385]]);
    strip(carbon,0,.757,-.29,-.249,.172,.023,-.042,retro ? -.105 : -.056);
    strip(grille,0,retro ? .285 : .61,-.27,-.243,.132,.031,-.047,-.064);
    const fins = retro ? [.295,.564,.766] : apex ? [.244,.423,.626,.787] : [.083,.228,.477,.733];
    for (const x of fins) {
      const z=rear(x)-lip, y=floor(x/w);
      // Bevel the exposed leading edge so a thin highlight separates
      // the fences from the dark radiator screen behind them.
      body.patch(titanium,4,1,(u,v)=>[
        s*x+.008*(2*u-1),mix(y-.042,-.193,v),
        mix(z-.028,z+.024,v)-.003*Math.sin(Math.PI*u),
      ]);
      body.fin(composite,s*x,.02,[
        [y-.042,z-.028],[-.193,z+.024],[-.139,z+.067],[y-.021,z+.405],
      ]);
    }
  }
  if (retro) pipe(body,0,-.206,-length-.118,.06);
}
