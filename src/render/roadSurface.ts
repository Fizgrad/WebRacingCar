/** Two crossings and the stone gate. Soften the edges at the entrance,
 * preserving the daylight on the traffic carried by the upper deck. */
export const coverGLSL = `
uniform vec4 covers[6];
float coverAt(vec3 p) {
  float covered = 0.;
  for(int i=0; i<3; ++i) {
    vec4 origin = covers[2*i];
    vec4 area = covers[2*i+1];
    if (area.w <= 0. || p.y > origin.y - 1.9) continue;
    vec2 v = p.xz - origin.xz;
    vec2 local = abs(vec2(dot(v,area.xy),dot(v,vec2(area.y,-area.x))));
    float edge = max(local.x-area.z,local.y-area.w);
    covered = max(covered,1.-smoothstep(-2.,origin.w,edge));
  }
  return covered;
}
`;

export const roadSurfaceGLSL = `
// Road class (or the span in metres for decks), bend, lamp and joint phases.
varying vec4 detail;
vec3 roadWear(vec3 tar, vec2 roadUV, float halfRoad, vec4 rock, vec4 grit,
              float d, float marked) {
  float cls = detail.x;
  bool hill = cls > .5 && cls < 1.5;
  bool lane = cls > 1.5 && cls < 2.5;
  bool bridge = cls > 4.5;
  vec3 dye = hill ? vec3(1.14,1.078,.975) : lane ? vec3(1.083,1.039,1.01)
    : bridge ? vec3(.927,.971,1.023) : vec3(.972,.987,1.);
  float edge = halfRoad-abs(roadUV.x);
  float rim = 1.-smoothstep(.08,.88,edge + .21*(grit.g-.5) + .19*(rock.b-.5));
  vec3 dust = hill ? vec3(.373,.307,.238) : vec3(.32,.302,.283);
  float debris = rim * (hill ? .57 : .28) * (.57+.62*grit.r) * (1.-.69*climate.z);
  vec3 base = mix(tar*dye,dust*(.28+.75*skyColor),debris);
  // Dark, offset wheel tracks follow the apex, including at a tile seam.
  float bend = smoothstep(.096,.436,abs(detail.y));
  float laneWidth = halfRoad > 6.75 ? halfRoad*.5 : halfRoad;
  float apex = .49*laneWidth + clamp(detail.y,-.72,.72)*.73;
  float lateral = mod(abs(roadUV.x),laneWidth);
  float scrub = abs(abs(lateral-apex)-.814 + .038*(rock.r-.5));
  float rubber = (1.-smoothstep(.053,.203,scrub))*bend*(.62+.58*rock.g);
  base *= 1.-.32*rubber*(1.-smoothstep(23.,87.,d));
  return mix(tar,base,marked);
}

vec3 deckFinish(vec3 tar, float edge, float d, float aa, float grain) {
  // Twin strips of weathered steel and the dark flexible seal between
  // them. Keep the width in metres even on the long river crossing.
  float phase = abs(fract(detail.w+.5)-.5);
  float joint = phase*detail.x;
  float band = strip(joint,.1,aa+.01);
  float steel = strip(joint-.073,.027,aa+.009);
  vec3 metal = vec3(.053,.062,.079)+vec3(.28,.26,.237)*steel*(.82+.32*grain);
  tar = mix(tar,metal*(.28+.81*skyColor),band*(1.-smoothstep(17.,93.,d)));
  float night = 1.-smoothstep(.19,.71,climate.x);
  float along = abs(fract(detail.z+.5)-.5);
  float pool = exp(-(.071*(edge-2.1)*(edge-2.1)+along*along*24.));
  float reflection = exp(-.81*(edge-1.67)*(edge-1.67)) * (.26+.78*grain);
  tar += vec3(.99,.618,.286)*night*(pool*.187+climate.z*reflection*(.094+.127*pool));
  return tar;
}
`;
