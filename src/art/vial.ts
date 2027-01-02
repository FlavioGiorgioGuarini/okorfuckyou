import {
  CanvasTexture, DynamicDrawUsage, InstancedMesh, LatheGeometry, Matrix4,
  Mesh, type Scene, ShaderMaterial, SphereGeometry, Vector2,
} from 'three'

// Chart units in the same 360 × 820 orthographic field as the syringe.
// Closed 6-unit wall, rounded inner and outer feet. Render the far half
// before the liquid so reflections on the near half stay in front.
function glass(front:boolean){
  const profile:Vector2[]=[]
  for(let i=0;i<=24;i++){
    const a=i*Math.PI/48
    profile.push(new Vector2(60*Math.sin(a),410-665-65*Math.cos(a)))
  }
  profile.push(new Vector2(60,30),new Vector2(54,30))
  for(let i=24;i>=0;i--){
    const a=i*Math.PI/48
    profile.push(new Vector2(54*Math.sin(a),410-665-56*Math.cos(a)))
  }
  return new LatheGeometry(profile,64,(front?-1:1)*Math.PI/2,Math.PI)
}

function enamel(){
  const ink=new OffscreenCanvas(384,1050).getContext('2d')
  if(!ink)throw Error('Graduazione non disponibile')
  ink.setTransform(3,0,0,3,-348,-1140)
  ink.font='bold 11px monospace'
  ink.textAlign='right'
  ink.fillStyle='white'
  for(let i=0;i<=5;i++)ink.fillText(i===5?'ml':String(5-i),174,445+40*i)
  ink.globalAlpha=.83
  for(let i=0;i<=20;i++)ink.fillRect(180,440+10*i,[31,13,21,13][i%4],1.45)
  return new CanvasTexture(ink.canvas)
}

const shellFragment=`
varying vec3 p;
varying vec3 n;
uniform sampler2D label;
uniform float clock;
float strip(float x,float centre,float width){
  float t=(x-centre)/width;
  return exp(-t*t);
}
void main(){
  float y=410.-p.y;
  float x=p.x;
  float shade=smoothstep(386.,414.,y);
  if(p.z<0.){
    // A trace of red found behind the stopper, on the far side of the glass.
    float hang=8.+14.*strip(x,-15.,3.)+22.*strip(x,27.,4.)+4.*cos(.17*x);
    float drip=1.-smoothstep(392.+hang,394.+hang,y);
    float trail=strip(x,33.+1.7*sin(.06*y),.78)*(1.-smoothstep(424.,547.,y));
    vec3 inside=vec3(.21+.21*shade+.13*strip(x,-30.,16.));
    vec3 stain=mix(inside,vec3(.093,.025,.023),drip);
    gl_FragColor=vec4(mix(stain,vec3(.41,.008,.013),trail),.38+.49*drip+.13*trail);
    return;
  }
  vec3 N=normalize(n);
  float caustic=N.x/max(.07,length(N.xz));
  float side=abs(N.x);
  float fresnel=pow(1.-clamp(N.z,0.,1.),3.);
  float base=smoothstep(664.,730.,y);
  float wall=strip(side,.948,.034);
  float edge=smoothstep(.957,1.,side);
  // Long cold strips on the outside and a moving secondary reflection
  // inside the bore. The flanks bend around the polished foot.
  float sweep=sin(clock*1.6+.004*y);
  float broad=strip(caustic,-.64+.012*sweep,.072)*.36+strip(caustic,.61,.077)*.26;
  float slit=strip(caustic,-.85,.024)*.85+strip(caustic,.81,.019)*.77;
  float hair=strip(caustic,-.523,.016)*.48+strip(caustic,.545,.012)*.51;
  float bands=(slit+hair+broad)*(.5+.5*shade)*(1.-smoothstep(.52,.96,base));
  float foot=strip(N.z,.362,.048)*smoothstep(.72,.925,base);
  float glint=strip(caustic,-.62+.015*sweep,.038)*strip(y,537.+126.*sin(clock*.91),49.);
  float line=clamp(bands+wall*.74+foot+fresnel*.12+.62*glint,0.,.94);
  float ink=texture2D(label,vec2(.5+p.x/128.,(730.-y)/350.)).a;
  float density=.094+.24*side*side+.38*base+.53*edge;
  vec3 tint=mix(vec3(.58),vec3(.022),clamp(side*side+base,0.,1.));
  float film=max(line,ink);
  float alpha=film+density*(1.-film);
  vec3 colour=(tint*density*(1.-film)+vec3(.975)*film)/max(.001,alpha);
  gl_FragColor=vec4(colour,clamp(alpha,0.,1.));
}
`

// A single flow phase ties the knots in the falling thread to the impact
// rings. Neither the clock nor their amplitude advances the fill level.
const flow=`
uniform float clock;
uniform float level;
float bore(float y){
  float h=clamp((y-665.)/56.,0.,1.);
  return 53.8*sqrt(max(0.,1.-h*h));
}
float pulse(float y){
  return 9.*sqrt(1.+max(0.,y-380.)/38.)-clock*7.9;
}
float surface(vec2 xz){
  float d=length(xz);
  float r=min(1.,d/max(.01,bore(level)));
  float strike=.64+.36*cos(pulse(level));
  float wave=sin(pulse(level)+.36*d)*exp(-.04*d)*smoothstep(1.,6.,d);
  float ripple=1.96*wave+1.61*strike*exp(-.086*d*d);
  float sway=.013*xz.x*sin(2.54*clock);
  return (.151*xz.y-1.46*pow(r,14.)+sway+ripple)*smoothstep(0.,32.,721.-level);
}
`

function liquid(){
  // Retain a smooth foot at both low and high volumes. Curl the last
  // 36 rings around the rim, then inwards to the impact crater.
  const profile=Array.from({length:41},(_,i)=>new Vector2(i?1:0,(i/40)**2))
  for(let i=1;i<=36;i++)profile.push(new Vector2(1-i/36,1))
  return new LatheGeometry(profile,72)
}

const bloodVertex=flow+`
varying vec3 q;
varying float top;
varying float radius;
void main(){
  float y=mix(721.,level,position.y);
  y+=surface(position.xz*bore(level))*smoothstep(.78,1.,position.y);
  vec2 xz=position.xz*bore(y);
  q=vec3(xz.x,y,xz.y);
  top=position.y>=1.?1.:0.;
  radius=length(position.xz);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(q.x,410.-q.y,q.z,1.);
}
`
const bloodFragment=`
uniform float level;
uniform float clock;
varying vec3 q;
varying float top;
varying float radius;
void main(){
  float x=q.x/54.;
  float depth=clamp((q.y-level)/325.,0.,1.);
  float key=exp(-3.1*(x+.42)*(x+.42));
  float edge=pow(abs(x),10.);
  float red=.185+.446*key+.08*edge;
  red*=1.-.77*pow(depth,.86);
  red+=.23*exp(-depth*23.)+.079*max(0.,x);
  float lace=sin(q.y*.094+clock*.75+3.*sin(x*6.+q.y*.036-clock*.47));
  vec3 body=vec3(red+.013*lace,.003,.012);
  float rim=smoothstep(.939,.994,radius);
  // The highlights respond to the changing surface normals, not a strip
  // moving past the tube. y increases downwards in chart coordinates.
  vec3 normal=normalize(cross(dFdx(q),dFdy(q)));
  float spec=pow(abs(dot(normal,normalize(vec3(-.14,1.,-.095)))),54.);
  float wet=pow(abs(dot(normal,normalize(vec3(.26,1.,-.088)))),24.);
  vec3 meniscus=mix(vec3(.242,.003,.013),vec3(.79,.07,.065),rim);
  meniscus+=vec3(.46,.19,.16)*spec+vec3(.165,.042,.034)*wet;
  meniscus+=vec3(.42,.28,.21)*rim*smoothstep(0.,28.,q.z)*(1.-smoothstep(-32.,-3.,q.x));
  float cap=step(.99998,top);
  gl_FragColor=vec4(mix(body,meniscus,cap),mix(.80+.15*depth,1.,cap));
}
`

const jetVertex=flow+`
varying vec3 bead;
void main(){
  float y=mix(380.,min(720.,level+3.5),position.y);
  float knot=smoothstep(.72,1.,cos(pulse(y)));
  float inlet=exp(-.10*(y-380.));
  float foot=exp(-.2*max(level-y,0.));
  float width=1.94-.61*position.y+.54*inlet+1.79*knot+2.35*foot;
  float deflect=sin(.029*y-clock*2.)*sin(position.y*3.14159);
  vec2 xz=position.xz*width+vec2(1.37,.37)*deflect;
  bead=vec3(position.x,knot,position.z);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(xz.x,410.-y,xz.y,1.);
}
`
const jetFragment=`
varying vec3 bead;
void main(){
  float spec=exp(-24.*(bead.x+.47)*(bead.x+.47));
  vec3 colour=mix(vec3(.116,.004,.006),vec3(.69,.009,.017),bead.z);
  gl_FragColor=vec4(colour+vec3(.37,.23,.19)*spec*(.34+.66*bead.y),1.);
}
`

// Floating beads and air entrained under the surface. The film on top
// follows the same displaced mesh. Submerged bubbles rise inside the bore.
const bubbleVertex=flow+`
varying vec3 n;
void main(){
  vec3 centre=instanceMatrix[3].xyz;
  float y=level+centre.y;
  if(centre.y<=0.)y+=surface(centre.xz);
  vec3 point=vec3(centre.x,410.-y,centre.z)+mat3(instanceMatrix)*position;
  n=normal;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(point,1.);
}
`
const bubbleFragment=`
varying vec3 n;
void main(){
  vec3 N=normalize(n);
  float glint=pow(max(0.,dot(N,normalize(vec3(-.6,.6,.55)))),10.);
  float gleam=pow(max(0.,dot(N,normalize(vec3(.39,-.66,.35)))),18.);
  vec3 rim=mix(vec3(.71,.089,.073),vec3(.17,.005,.009),smoothstep(.15,.83,N.z));
  gl_FragColor=vec4(rim+(glint+.65*gleam)*vec3(.79,.63,.54),1.);
}
`

export function createVial(scene:Scene){
  const label=enamel()
  const uniforms={level:{value:721},clock:{value:0},label:{value:label}}
  function surface(front:boolean){
    const mesh=new Mesh(glass(front),new ShaderMaterial({
      uniforms,transparent:true,depthWrite:false,
      vertexShader:`
        varying vec3 p;
        varying vec3 n;
        void main(){
          p=position;
          n=normal;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        }
      `,
      fragmentShader:shellFragment,
    }))
    mesh.renderOrder=front?3:1
    return mesh
  }
  const front=surface(true),back=surface(false)
  const blood=new Mesh(liquid(),new ShaderMaterial({
    uniforms,transparent:true,vertexShader:bloodVertex,fragmentShader:bloodFragment,
  }))
  blood.renderOrder=2
  const stream=new Mesh(new LatheGeometry(Array.from({length:97},(_,i)=>new Vector2(1,1-i/96)),16),
    new ShaderMaterial({uniforms,vertexShader:jetVertex,fragmentShader:jetFragment}))
  const beads=[[11,-8,2],[17,-16,3.55],[31,-16,1.52],[-19,1,2.26],[-27,12,1.25],[-34,-6,2.8],[5,26,1.61]]
  const rising=15
  const foam=new InstancedMesh(new SphereGeometry(1,12,8),new ShaderMaterial({
    uniforms,vertexShader:bubbleVertex,fragmentShader:bubbleFragment,
  }),beads.length+rising)
  foam.instanceMatrix.setUsage(DynamicDrawUsage)
  foam.frustumCulled=blood.frustumCulled=stream.frustumCulled=false
  const parts=[front,back,blood,stream,foam]
  scene.add(...parts)
  const matrix=new Matrix4()
  let disposed=false
  function set(value:number,time:number){
    if(disposed||!Number.isFinite(value)||!Number.isFinite(time))return
    const fill=Math.max(0,Math.min(1,value))
    const depth=323*fill
    const level=721-depth
    uniforms.level.value=level
    uniforms.clock.value=time
    blood.visible=fill>0
    stream.visible=fill>0&&fill<1
    foam.visible=depth>13
    if(!foam.visible)return
    const grow=Math.min(1,(depth-13)/30)
    for(let i=0;i<beads.length;i++){
      const [x,z,r]=beads[i]
      const sway=2.7*Math.sin(time*(.74+.057*i)+i*1.52)
      const w=r*grow*(.93+.09*Math.sin(time*2.7-i))
      matrix.makeScale(w,w*.91,w).setPosition((x+sway)*grow,-.28*w,(z+.74*sway)*grow)
      foam.setMatrixAt(i,matrix)
    }
    for(let i=0;i<rising;i++){
      const u=(i*.618+time*(.106+.024*(i%6)))%1
      const x=Math.sin(6.7*i+.6*Math.sin(time*.95+i))*35
      const y=(1-u)*Math.min(210,Math.max(0,depth-31))+10
      const z=42*Math.sqrt(1-(x/51)**2)
      const w=(1.03+.49*(i%4))*Math.min(1,8*u,9*(1-u),Math.max(0,(depth-42)/50))
      matrix.makeScale(w,w*1.13,w).setPosition(x,y,z)
      foam.setMatrixAt(i+beads.length,matrix)
    }
    foam.instanceMatrix.needsUpdate=true
  }
  set(0,0)
  return {set,dispose(){
    if(disposed)return
    disposed=true
    scene.remove(...parts)
    for(const mesh of parts){
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
    foam.dispose()
    label.dispose()
  }}
}
