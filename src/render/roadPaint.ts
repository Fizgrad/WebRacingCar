/** Analytic paint in road metres. No coplanar decals or extra mesh draws.
 * UV3 gives distance from either end of the clear part of the street. */
export const roadPaintGLSL = `
varying vec2 control;

float strip(float x, float halfSize, float aa) {
  // Integrate the interval over the pixel. A subpixel line fades with its
  // coverage, even when its centre happens to hit an exact sample.
  float radius = max(0.,halfSize);
  return clamp((radius+aa-abs(x))/(2.*aa),0.,min(1.,radius/aa));
}

// Filter both sides of the wrapping interval. Once a pixel spans a
// complete dash cycle, it sees the painted fraction at every phase.
float dashes(float along, float period, float halfSize, float footprint) {
  float r = min(footprint,period*.5);
  float d = abs(mod(along,period)-period*.5);
  return strip(d,halfSize,r)+strip(period-d,halfSize,r);
}

float turnArrow(vec2 p, bool exclusive, vec2 aa, bool fork) {
  if (fork) {
    // An oblique branch reads differently from a 90-degree corner.
    vec2 q = p + vec2(0.,.63);
    float across = dot(q,vec2(.8,-.6));
    float along = dot(q,vec2(.6,.8));
    float head = exclusive ? 3.3 : 2.37;
    float stem = strip(across,.184,.8*aa.x+.6*aa.y)*strip(along-.31*head,head*.33,aa.y);
    float tip = strip(along-.8*head,.2*head,aa.y)*strip(across,(head-along)*.51,.8*aa.x+.6*aa.y);
    return max(stem,tip);
  }
  // A quarter circle keeps the stem and the head tangent. A turn-only
  // lane has room for a wider sweep than a branch off a through arrow.
  float radius = exclusive ? 1.04 : .68;
  float bend = exclusive ? .31 : -.5;
  vec2 q = p - vec2(radius,bend);
  float arc = strip(length(q)-radius,.184,dot(aa,abs(q))/max(.1,length(q))+.001) * step(-.08,q.y)*step(q.x,.08);
  float reach = exclusive ? .99 : .775;
  float tip = strip(q.x-.5*reach,.5*reach,aa.x)*strip(q.y-radius,(reach-q.x)*.864,aa.y+.42*aa.x);
  return max(arc,tip);
}

float laneArrow(vec2 p, float directions, vec2 aa, bool fork) {
  bool straight = mod(directions,2.) > .5;
  bool left = mod(floor(directions*.5),2.) > .5;
  bool right = directions > 3.5;
  bool exclusive = !straight && (left != right);
  if (exclusive) p.x += left ? -.71 : .71;
  float end = exclusive && !fork ? .33 : -.48;
  float alpha = strip(p.x,.184,aa.x)*strip(p.y+.5*(2.51-end),.5*(2.51+end),aa.y);
  if (straight) {
    float shaft = strip(p.x,.184,aa.x)*strip(p.y-.25,.87,aa.y);
    float head = strip(p.y-1.715,.79,aa.y)*strip(p.x,(2.505-p.y)*.403,aa.x+.403*aa.y);
    alpha = max(alpha,max(shaft,head));
  }
  if (left) alpha = max(alpha,turnArrow(vec2(-p.x,p.y),exclusive,aa,fork));
  if (right) alpha = max(alpha,turnArrow(p,exclusive,aa,fork));
  return alpha;
}

float junctionPaint(float code, float d, float side, float width, vec2 aa, bool fork, bool slip) {
  if (code < .5 || d < 0. || d > 14.65) return 0.;
  float mode = floor(code/8.);
  float directions = mod(code,8.);
  bool yieldLine = mode >= 2.;
  float stop = mode == 3. ? 1.1 : 4.83;
  float alpha = 0.;
  if (mode == 1. || mode == 2.) {
    // Zebra bars run along traffic. Leave clear asphalt at both kerbs.
    alpha = strip(d-2.17,1.63,aa.y)*strip(mod(abs(side),.91)-.455,.243,aa.x)
      *strip(side,width-.48,aa.x);
  }
  if (side < .14 || side > width-.24) return alpha;
  bool two = width > 6.75;
  bool inside = side < width*.5;
  float lateral = side - width*(two ? (inside ? .25 : .75) : .5);
  if (yieldLine) {
    // Fit four complete bars between the centre and edge lines on a
    // narrow, yield-only approach. A fixed pitch cuts off the last bar.
    bool narrow = !slip && code == 24. && width < 4.5;
    float pitch = narrow ? (width-.73)*.25 : 1.04;
    float across = narrow ? side-.3 : side;
    float bars = strip(abs(d-stop)-.245,.104,aa.y)
      *strip(mod(across,pitch)-.5*pitch,narrow ? .324*pitch : .337,aa.x);
    if (narrow) bars *= strip(across-2.*pitch,2.*pitch,aa.x);
    float h = d-stop-.93;
    float edge = abs(lateral)-(2.44-h)*.37;
    float tri = max(edge,max(-h,h-2.44));
    float filterWidth = edge > -h ? aa.x+.37*aa.y : aa.y;
    // A single merge has no opposing triangle competing for the same space.
    float yieldMark = control.x+control.y > (slip ? 14.8 : 17.9) ? strip(tri,.105,filterWidth) : 0.;
    alpha = max(alpha,max(bars,yieldMark));
  } else if (mode == 1.) {
    alpha = max(alpha,strip(d-stop,.205,aa.y));
  }
  if (directions < .5 || d < 8.9) return alpha;
  if (two) {
    bool left = mod(floor(directions*.5),2.) > .5;
    bool right = directions > 3.5;
    // A left-only inner lane at a four-way junction leaves the outside
    // lane for straight/right. A single possible turn uses both lanes.
    if (inside && left) directions = 2.;
    else if (!inside && right) directions = 4. + mod(directions,2.);
    else if (mod(directions,2.) > .5) directions = 1.;
  }
  return max(alpha,laneArrow(vec2(lateral,11.81-d),directions,aa,fork));
}
`;
