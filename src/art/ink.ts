import {
  BufferAttribute, BufferGeometry, DataTexture, DoubleSide, DynamicDrawUsage,
  Mesh, NearestFilter, RedFormat, RepeatWrapping, ShaderMaterial,
} from 'three'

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

export function pigment(noise: DataTexture, mode: 'SKIN' | 'INK' | 'GLOVE' | 'TUNNEL') {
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
        varying vec2 cloth;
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
        #endif
        gl_Position = projectionMatrix * vec4(eye,1.);
      }
    `,
    fragmentShader: `
      varying vec2 mark;
      varying vec3 local, eye;
      #ifdef GLOVE
        varying vec2 cloth;
      #endif
      uniform sampler2D grain;
      uniform float moisture,haze,bank;
      uniform float gore, time, kick, bass, stage, echo;
      float n(vec2 p){return texture2D(grain,(floor(p)+.5)/256.).r;}
      vec3 blood(float l) {return vec3(l,l*.026,l*.046);}
      void main(){
        vec3 N = normalize(cross(dFdx(eye),dFdy(eye)));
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
        #elif defined(TUNNEL)
          vec2 uv = floor(vec2(local.x+local.y*.91,local.z)*17.);
          float grime = n(uv)*.29+n(uv*.16)*.39+n(uv*.49)*.32;
          float depth = -eye.z;
          float lit = .43+.48*max(N.y,0.)+.19*abs(N.x)+.20*key;
          float v = tone * (.46 + grime) * lit * (.80 + kick*.27);
          float strips = pow(max(0.,sin(local.z*1.570796)),5.);
          v *= .7+strips*.83;
          // From the two banks of service lamps, with a damp concrete normal and
          // a narrower GGX lobe on pipes and railings. Sample in module space.
          vec2 bumps=vec2(n(uv+vec2(1.,0.)),n(uv+vec2(0.,1.)))-n(uv);
          vec3 lacquer=normalize(N+vec3(bumps.x,bumps.y,-bumps.x)*.084);
          vec3 V=normalize(-eye);
          float metal=smoothstep(.57,.72,tone);
          float wet=moisture*smoothstep(.23,.72,grime);
          float rough=clamp(.82-.29*metal-.39*wet,.175,.94);
          float a2=rough*rough*rough*rough;
          float nv=max(.012,dot(lacquer,V));
          float k=(rough+1.)*(rough+1.)*.125;
          float glint=0.;
          for(int side=-1;side<=1;side+=2){
            vec3 L=vec3(float(side)*5.60-local.x,2.1-local.y,-2.-mod(local.z+4.,4.)+4.);
            float attenuation=1./(1.+.054*dot(L,L));
            L=normalize(L);
            vec3 H=normalize(V+L);
            float nl=max(0.,dot(lacquer,L)),nh=max(0.,dot(lacquer,H));
            float den=nh*nh*(a2-1.)+1.;
            float D=a2/(3.141593*den*den);
            float G=.25/((nv*(1.-k)+k)*(nl*(1.-k)+k));
            float F=mix(.035+.22*metal,1.,pow(1.-clamp(dot(V,H),0.,1.),5.));
            glint+=attenuation*nl*(D*G*F+.17*(1.-metal));
          }
          float recess=.63+.37*smoothstep(.13,.62,abs(sin(local.z*.7854)));
          v=bank*(v*recess*.88+min(.74,glint)*(.29+.71*wet));
          // Dark wet seam below the line of service lamps and shadow from ribs.
          v*=.78+.22*smoothstep(-3.3,1.9,local.y);
          v*=.82+.18*smoothstep(.03,.46,abs(sin(local.z*.7854)));
          if(mark.y==1.) { // water
            float ridges = n(uv*vec2(.061,2.)+floor(time*7.));
            float pools = sin(local.z*5.+time*2.+ridges*4.)*.5+.5;
            v = .046 + (.24*ridges+.37*pow(pools,8.))*smoothstep(1.,13.,depth);
            v += step(.78,ridges)*.32*max(0.,1.-abs(local.x)*.34);
          }
          if(tone>1.) v = (tone-1.)*(.92+kick*.08);
          color = mark.x<0. && gore>0. ? blood(v) : vec3(v);
          if(gore>0. && tone<1. && tone>.27 && grime<gore*.32)
            color = blood(.27+grime+spec*.48);
          float mist = haze*smoothstep(4.5,16.,depth);
          color = mix(color, vec3(.79),mist);
          color *= .37+.63*smoothstep(.1,2.4,depth);
        #elif defined(GLOVE)
          vec2 uv = floor(cloth*270.);
          float wet = n(uv)*.13+n(uv*.31)*.22+n(uv*.11)*.28 + .37*(1.-mark.y);
          float v = tone * (.53+key*.42+spec*.19+rim*.18-.05*n(uv));
          bool wetGlove = gore>=1. || (gore>0. && wet<gore);
          color = wetGlove ? blood(min(.96,v*.81+.18*spec+echo*.24)) : vec3(v*(1.-echo*.97));
        #else
          float v = tone>1. ? tone-1. : tone*(.68+key*.39+spec*.27);
          color = mark.x<0. ? blood(v) : vec3(v);
        #endif
        gl_FragColor = vec4(pow(max(color,vec3(0.)),vec3(2.2)),1.);
        #ifdef TUNNEL
          if(mark.y==1.)gl_FragColor.a=.25;
        #endif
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
