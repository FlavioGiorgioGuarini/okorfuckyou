import {
  BufferAttribute, BufferGeometry, DataTexture, DoubleSide, DynamicDrawUsage,
  Mesh, NearestFilter, RedFormat, RepeatWrapping, ShaderMaterial,
} from 'three'

import { wardPaint } from './placeMaterial'

export type P = [number, number, number]
export const plus = (p: P, q: P, a = 1): P => [p[0] + q[0] * a, p[1] + q[1] * a, p[2] + q[2] * a]
export const sub = (p: P, q: P) => plus(p, q, -1)
export function unit(p: P): P {
  const d = Math.hypot(...p) || 1
  return [p[0] / d, p[1] / d, p[2] / d]
}
export const cross = (a: P, b: P): P => [
  a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0],
]
export const mix = (x: number, y: number, k: number) => x + (y - x) * k
export const lerp = (a: P, b: P, k: number): P =>
  [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)]
export const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(x, lo))
export const smooth = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x))

export function rng(seed: number) {
  return () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296
}

export function grainTexture() {
  const next = rng(6825)
  const data = Uint8Array.from({ length: 256 * 256 }, () => Math.floor(next() * 256))
  const texture = new DataTexture(data, 256, 256, RedFormat)
  texture.magFilter = texture.minFilter = NearestFilter
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.needsUpdate = true
  return texture
}

export function pigment(noise: DataTexture, mode: 'SKIN' | 'INK' | 'GLOVE' | 'TUNNEL' | 'ENAMEL') {
  if(mode==='TUNNEL')return wardPaint(noise)
  return new ShaderMaterial({
    side: DoubleSide,
    uniforms: {
      grain: { value: noise }, echo: { value: 0 }, gore: { value: 0 }, time: { value: 0 },
      kick: { value: 0 }, bass: { value: 0 }, stage: { value: 0 }, moisture:{value:.5}, haze:{value:.5}, bank:{value:1},
    },
    defines: { [mode]: 1 },
    vertexShader: `
      #include <morphtarget_pars_vertex>
      attribute vec2 paint;
      #ifdef GLOVE
        attribute vec2 restUV;
        attribute vec4 tailor;
        uniform vec2 palmSides;
        varying vec3 panel;
        varying vec2 cloth;
        varying vec3 sleeve;
      #endif
      varying vec2 mark;
      varying vec3 local, eye;
      void main(){
        vec3 transformed = position;
        #include <morphtarget_vertex>
        local = transformed;
        vec4 p = vec4(transformed,1.);
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
        #endif
        eye = (modelViewMatrix * p).xyz;
        mark = paint;
        #ifdef GLOVE
          cloth = restUV;
          sleeve = normalMatrix * normal;
          panel=vec3(tailor.xy,tailor.z*mix(palmSides.x,palmSides.y,tailor.w));
        #endif
        gl_Position = projectionMatrix * vec4(eye,1.);
      }
    `,
    fragmentShader: `
      varying vec2 mark;
      varying vec3 local, eye;
      #ifdef GLOVE
        varying vec2 cloth;
        varying vec3 sleeve;
        varying vec3 panel;
      #endif
      uniform sampler2D grain;
      uniform float moisture,haze,bank;
      uniform float gore, time, kick, bass, stage, echo;
      float n(vec2 p){return texture2D(grain,(floor(p)+.5)/256.).r;}
      #ifdef GLOVE
      float soak(vec2 p){
        vec2 axis=fract(p);
        axis=axis*axis*(3.-2.*axis);
        return mix(mix(n(p),n(p+vec2(1.,0.)),axis.x),
                   mix(n(p+vec2(0.,1.)),n(p+vec2(1.)),axis.x),axis.y);
      }
      #endif
      vec3 blood(float l) {return vec3(l,l*.026,l*.046);}
      void main(){
        vec3 N = normalize(cross(dFdx(eye),dFdy(eye)));
        #ifdef GLOVE
          vec3 soft=normalize(sleeve);
          N=normalize(mix(N,soft*sign(soft.z),.91));
        #endif
        float key = max(0.,dot(N,normalize(vec3(-.65,.85,.39))));
        float rim = pow(1.-abs(N.z),2.);
        float spec = pow(max(0.,dot(N,normalize(vec3(-.32,.42,.89)))),11.);
        float tone = abs(mark.x);
        vec3 color;
        #ifdef SKIN
          vec2 uv = floor(local.xy*95.);
          float grain1 = n(uv);
          float stains = n(uv*.12)*.35 + n(uv*.31)*.40 + grain1*.25;
          float y = local.y, x = abs(local.x);
          float socket = length((vec2(x,y)-vec2(.344,.215))/vec2(.331,.248));
          float hollow = length((vec2(x,y)-vec2(.586,-.272))/vec2(.213,.225));
          float v = .235 + .65*key + .28*spec + rim*.53;
          v *= .66 + .51*stains;
          v *= .18+.82*smoothstep(.57,1.31,socket);
          v *= .33+.67*smoothstep(.31,1.08,hollow);
          v *= .53+.47*smoothstep(-.97,-.11,y);
          v -= .07 * step(grain1,.18);
          v -= .32 * step(stains,.117);
          v += .067 * sin(y*9.+time) * bass;
          color = vec3(v);
        #elif defined(ENAMEL)
          // Local space keeps pitting and the chipped edge of the enamel
          // glued to the carrier, even as the side galleries close in.
          vec2 uv=vec2(local.x+.73*local.z,local.y+.31*local.z);
          float grit=n(uv*67.);
          float corrosion=.53*n(uv*6.)+.23*n(uv*17.)+.24*grit;
          float seam=n(uv*vec2(91.,8.));
          float hollow=smoothstep(.03,.46,corrosion);
          float roll=smoothstep(.57,.98,seam)*smoothstep(.38,.95,grit);
          float v=tone*(.52+.42*key+.18*rim+.38*spec);
          v*=(.71+.37*corrosion)*(.47+.57*hollow);
          v+=roll*(.12+.14*key)*smoothstep(.09,.45,tone);
          // Local filament lamps and polished letters are self luminous.
          if(tone>1.)v=(tone-1.)*(.92+.08*grit);
          color=mark.x<0.?blood(v):vec3(v);
        #elif defined(GLOVE)
          vec2 uv=cloth*270.;
          float lint=n(uv*4.2);
          float pooled=n(uv*.11);
          float fibres=.32*n(uv*.48)+.45*n(uv*vec2(.31,.094))+.23*n(uv*1.23);
          float wet=.1*n(uv)+.255*fibres+.275*pooled+.37*(1.-mark.y);
          float weave=.008*sin(uv.x*9.+sin(uv.y*.63))+.036*(lint-.5);
          // Curved compression creases in palm coordinates, independent
          // of the camera and of the bend at the base of each finger.
          float lateral=panel.x;
          float height=panel.y;
          float creaseA=height-1.026-.103*lateral-.069*lateral*lateral;
          float creaseB=height-.825-.19*lateral+.097*lateral*lateral;
          float creaseC=lateral-.253-1.22*(height-.48)*(height-.48);
          float press=max(0.,panel.z)*smoothstep(.03,.31,height)*(1.-smoothstep(1.14,1.35,height));
          vec3 folds=vec3(creaseA,creaseB,creaseC)*vec3(39.,47.,34.);
          vec3 falloff=vec3(1.-smoothstep(.09,.65,lateral),smoothstep(-.9,-.15,lateral),1.-smoothstep(.73,1.13,height));
          float dip=dot(exp(-folds*folds),falloff);
          vec3 raised=folds-1.32;
          float ridge=dot(exp(-raised*raised),falloff);
          float rolled=sin(uv.y*1.73+.38*uv.x+.98*sin(uv.x*.62));
          float gathered=(1.-smoothstep(.052,.15,mark.y))*smoothstep(-1.32,-.35,height)*(.36+.64*lint);
          float seam=pow(max(0.,rolled),6.)*gathered;
          float v=tone*(.365+key*.445+spec*.112+rim*.252+weave-.089*seam);
          v+=press*(.057*ridge-.134*dip)*(.69+.43*lint);
          v+=.056*gathered*pow(max(0.,-rolled),4.);
          wet-=.035*dip*press;
          float film=gore>=1.?1.:gore<=0.?0.:smoothstep(wet-.022,wet+.022,gore);
          float edge=smoothstep(.15,.83,film)*(1.-smoothstep(.83,1.,film));
          float fresh=smoothstep(.16,.76,pooled+.33*lint)*(1.-.52*smoothstep(.08,.47,gore-wet));
          // Matte, nearly black remnants collect in the fabric. The newer
          // wet layer breaks into narrow streaks along the weave and folds.
          vec2 drip=vec2(uv.x+.82*sin(uv.y*.19)+.23*sin(uv.y*.76),uv.y);
          float runoff=soak(drip*vec2(.74,.12));
          float skin=soak(drip*vec2(.16,.18));
          float run=runoff*.57+.25*skin+.12*fibres+.06*lint;
          float rivulet=smoothstep(.34,.81,run+.081*ridge);
          float clots=.29+.15*fibres+.28*skin+.18*fresh-.22*edge;
          float oxidized=(.063+v*.73*clots)*(.76+.31*rivulet);
          float gleam=pow(spec,3.)*(.061+.53*fresh)*(.17+.83*rivulet);
          gleam+=.098*edge*rim+.055*press*ridge*fresh;
          vec3 ink=blood(min(.71,oxidized))+vec3(gleam*.69);
          color=mix(vec3(v),ink,film)*(1.-echo*.77);
        #else
          float v = tone>1. ? tone-1. : tone*(.68+key*.39+spec*.27);
          color = mark.x<0. ? blood(v) : vec3(v);
        #endif
        gl_FragColor = vec4(pow(max(color,vec3(0.)),vec3(2.2)),1.);
      }
    `,
  })
}

/** Dynamic low-poly triangles. Negative pigment is reserved for blood. */
export class Ink extends Mesh<BufferGeometry, ShaderMaterial> {
  private xyz: BufferAttribute
  private colors: BufferAttribute
  private cursor = 0
  protected layerZ = 0
  stain = 0
  constructor(mat: ShaderMaterial, capacity = 32768) {
    super(new BufferGeometry(), mat)
    this.xyz = new BufferAttribute(new Float32Array(capacity * 3), 3).setUsage(DynamicDrawUsage)
    this.colors = new BufferAttribute(new Float32Array(capacity * 2), 2).setUsage(DynamicDrawUsage)
    this.geometry.setAttribute('position', this.xyz)
    this.geometry.setAttribute('paint', this.colors)
    this.frustumCulled = false
  }
  clearInk() { this.cursor = 0; this.stain = 0; this.layerZ = 0 }
  finish() {
    if (this.cursor > this.xyz.count) throw new RangeError('Limite dei vertici superato')
    for (const attr of [this.xyz, this.colors]) {
      attr.clearUpdateRanges()
      attr.addUpdateRange(0, this.cursor * attr.itemSize)
      attr.needsUpdate = true
    }
    this.geometry.setDrawRange(0, this.cursor)
  }
  private v(p: P, col: number) {
    this.xyz.setXYZ(this.cursor, p[0], p[1], p[2]+this.layerZ)
    this.colors.setXY(this.cursor++, col, this.stain)
  }
  tri(a: P, b: P, c: P, col: number) {
    this.v(a,col); this.v(b,col); this.v(c,col)
  }
  quad(a: P, b: P, c: P, d: P, col: number) {
    this.tri(a,b,c,col); this.tri(a,c,d,col)
  }
  // A continuous surface chart for a strip following a deforming edge.
  // The integer paint code selects the layer, its fraction is depth.
  fold(a:P,b:P,c:P,d:P,u:number,v:number) {
    const tag=this.stain
    this.v(a,u); this.v(b,v)
    this.stain=tag+.875; this.v(c,v)
    this.stain=tag; this.v(a,u)
    this.stain=tag+.875; this.v(c,v); this.v(d,u)
    this.stain=tag
  }
  disc(p: P, w: number, h: number, col: number, segments = 12) {
    let a: P = [p[0]+w,p[1],p[2]]
    for (let i=1; i<=segments; i++) {
      const t = i*Math.PI*2/segments
      const b: P = [p[0]+Math.cos(t)*w,p[1]+Math.sin(t)*h,p[2]]
      this.tri(p,a,b,col)
      a = b
    }
  }
  tube(a: P, b: P, r: number, col: number, s = r, sides = 6) {
    const dir = unit(sub(b,a))
    const u = unit(cross(dir,Math.abs(dir[2])>.89?[0,1,0]:[0,0,1]))
    const v = cross(dir,u)
    let p = plus(a,u,r), q = plus(b,u,s)
    for (let i=1;i<=sides;i++) {
      const t = i*2*Math.PI/sides
      const w: P = [
        u[0]*Math.cos(t)+v[0]*Math.sin(t),
        u[1]*Math.cos(t)+v[1]*Math.sin(t),
        u[2]*Math.cos(t)+v[2]*Math.sin(t),
      ]
      const e = plus(a,w,r), f = plus(b,w,s)
      this.quad(p,q,f,e,col)
      p = e; q = f
    }
  }
  line(a: P, b: P, w: number, col: number, h = w) {
    const normal = unit(cross(sub(b,a),[0,0,1]))
    this.quad(plus(a,normal,w),plus(a,normal,-w),plus(b,normal,-h),plus(b,normal,h),col)
  }
}
