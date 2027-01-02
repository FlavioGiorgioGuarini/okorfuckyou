import {
  CanvasTexture, InstancedMesh, LatheGeometry, Matrix4, Mesh, OrthographicCamera,
  Scene, ShaderMaterial, SphereGeometry, Vector2, WebGLRenderer,
} from 'three'

// Orthographic millimetre chart in the same coordinates as the syringe.
// The shell and its inner bore close separately at 730 and 721.
function glass(){
  const profile:Vector2[]=[]
  for(let i=0;i<=24;i++){
    const a=i*Math.PI/48
    profile.push(new Vector2(60*Math.sin(a),555-665-65*Math.cos(a)))
  }
  profile.push(new Vector2(60,175),new Vector2(54,175))
  for(let i=24;i>=0;i--){
    const a=i*Math.PI/48
    profile.push(new Vector2(54*Math.sin(a),555-665-56*Math.cos(a)))
  }
  return new LatheGeometry(profile,96)
}

// White enamel on the front of the tube. No image request or web font.
function enamel(){
  const sheet=document.createElement('canvas')
  sheet.width=256
  sheet.height=700
  const ink=sheet.getContext('2d')!
  ink.setTransform(2,0,0,2,-232,-760)
  ink.font='bold 11px monospace'
  ink.textAlign='right'
  ink.fillStyle='white'
  for(let i=0;i<=5;i++)ink.fillText(i===5?'ml':String(5-i),174,445+40*i)
  ink.globalAlpha=.83
  for(let i=0;i<=20;i++)ink.fillRect(180,440+10*i,[31,13,21,13][i%4],1.45)
  return new CanvasTexture(sheet)
}

const shellFragment=`
varying vec3 p;
varying vec3 n;
uniform sampler2D label;
float strip(float x,float centre,float width){
  float t=(x-centre)/width;
  return exp(-t*t);
}
void main(){
  float y=555.-p.y;
  float x=p.x;
  float rim=sqrt(max(0.,1.-x*x/3721.));
  if(y<381.+12.*rim)discard;
  float shade=smoothstep(380.,413.,y);
  if(p.z<0.){
    // Back wall, stopper shadow and the two traces inside the bore.
    float hang=23.+17.*strip(x,-15.,3.)+33.*strip(x,27.,4.)+9.*cos(.17*x);
    float drip=1.-smoothstep(392.+hang,395.+hang,y);
    float stream=strip(x,-1.+sin(.054*y)*.68,1.52);
    float trail=strip(x,36.+2.*sin(.06*y),.85)*(1.-smoothstep(488.,604.,y));
    float red=max(stream,trail*.72);
    vec3 glassBack=vec3(.23+.23*shade+.13*strip(x,-30.,16.));
    vec3 stain=mix(glassBack,vec3(.093,.025,.023),drip);
    gl_FragColor=vec4(mix(stain,vec3(.44,.008,.013),red),.37+.49*drip+.13*red);
    return;
  }
  vec3 N=normalize(n);
  float caustic=N.x/max(.07,length(N.xz));
  float side=abs(N.x);
  float fresnel=pow(1.-max(N.z,0.),3.);
  float base=smoothstep(664.,730.,y);
  float wall=strip(side,.948,.037);
  float edge=smoothstep(.957,1.,side);
  float broad=strip(caustic,-.64,.082)*.38+strip(caustic,.61,.077)*.26;
  float slit=strip(caustic,-.85,.024)*.85+strip(caustic,.81,.019)*.77;
  float hair=strip(caustic,-.523,.016)*.48+strip(caustic,.545,.012)*.51;
  float bands=(slit+hair+broad)*(.5+.5*shade)*(1.-smoothstep(.52,.96,base));
  float foot=strip(N.z,.362,.048)*smoothstep(.72,.925,base);
  float line=clamp(bands+wall*.74+foot+fresnel*.12,0.,.94);
  float ink=texture2D(label,vec2(.5+p.x/128.,.5+p.y/350.)).a;
  float density=.116+.24*side*side+.38*base+.53*edge;
  vec3 tint=mix(vec3(.58),vec3(.022),clamp(side*side+base,0.,1.));
  float film=max(line,ink);
  float alpha=film+density*(1.-film);
  vec3 colour=(tint*density*(1.-film)+vec3(.975)*film)/max(.001,alpha);
  gl_FragColor=vec4(colour,clamp(alpha,0.,1.));
}
`

// The last eight rings curl inwards to form the concave meniscus.
// At low volumes the bore narrows into a round foot.
function liquid(){
  const profile=Array.from({length:41},(_,i)=>new Vector2(i?1:0,(i/40)**2))
  for(let i=1;i<=8;i++)profile.push(new Vector2(1-i/8,1))
  return new LatheGeometry(profile,72)
}

const bloodVertex=`
uniform float level;
varying vec3 q;
varying float top;
void main(){
  float y=mix(721.,level,position.y);
  float crossSection=sqrt(max(0.,1.-pow(max(0.,y-665.)/56.,2.)));
  vec2 xz=position.xz*53.8*crossSection;
  float r=length(position.xz);
  // A small oblique view into the liquid, with a raised contact line.
  y+=(.126*xz.y-1.6*pow(r,12.))*smoothstep(.8,1.,position.y)*smoothstep(0.,21.,721.-level);
  q=vec3(xz.x,y,xz.y);
  top=position.y>=1.?1.:0.;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(q.x,555.-q.y,q.z,1.);
}
`
const bloodFragment=`
uniform float level;
varying vec3 q;
varying float top;
void main(){
  float x=q.x/54.;
  float depth=clamp((q.y-level)/325.,0.,1.);
  float key=exp(-3.1*(x+.42)*(x+.42));
  float edge=pow(abs(x),10.);
  float red=.185+.446*key+.08*edge;
  red*=1.-.77*pow(depth,.86);
  red+=.23*exp(-depth*23.)+.079*max(0.,x);
  vec3 body=vec3(red,.003,.012);
  float radius=length(q.xz)/53.8;
  float rim=smoothstep(.934,.992,radius);
  vec3 meniscus=mix(vec3(.30,.003,.013),vec3(.69,.045,.055),rim);
  meniscus+=vec3(.38,.28,.21)*rim*smoothstep(0.,28.,q.z)*(1.-smoothstep(-32.,-3.,q.x));
  gl_FragColor=vec4(mix(body,meniscus,step(.99998,top)),1.);
}
`

export function createVial(host:HTMLElement){
  const canvas=document.createElement('canvas')
  canvas.className='vial3d'
  canvas.setAttribute('aria-hidden','true')
  Object.assign(canvas.style,{position:'absolute',pointerEvents:'none'})
  const renderer=new WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'})
  renderer.setClearColor(0,0)
  renderer.setSize(256,700,false)
  const camera=new OrthographicCamera(-64,64,175,-175,1,450)
  camera.position.z=220
  const scene=new Scene()
  const label=enamel()
  const level={value:719}
  const wall=new Mesh(glass(),new ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{label:{value:label}},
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
  const blood=new Mesh(liquid(),new ShaderMaterial({
    uniforms:{level},vertexShader:bloodVertex,fragmentShader:bloodFragment,
  }))
  const foam=new InstancedMesh(new SphereGeometry(1,12,8),new ShaderMaterial({
    vertexShader:`
      varying vec3 n;
      void main(){
        n=normal;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      varying vec3 n;
      void main(){
        vec3 N=normalize(n);
        float glint=pow(max(0.,dot(N,normalize(vec3(-.6,.6,.55)))),10.);
        vec3 rim=mix(vec3(.64,.089,.073),vec3(.23,.005,.009),smoothstep(.15,.83,N.z));
        gl_FragColor=vec4(rim+glint*vec3(.43,.29,.26),1.);
      }
    `,
  }),4)
  foam.frustumCulled=blood.frustumCulled=false
  scene.add(blood,foam,wall)
  const bubble=[[11,-8,2],[17,-16,3.55],[31,-16,1.52],[-19,1,2.26]]
  const matrix=new Matrix4()
  let previous=-1,disposed=false
  function set(value:number){
    if(disposed||!Number.isFinite(value))return
    const fill=Math.max(0,Math.min(1,value))
    if(previous===fill)return
    previous=fill
    level.value=719-321*fill
    blood.visible=fill>0
    foam.visible=fill>.065
    if(foam.visible){
      bubble.forEach(([x,z,r],i)=>{
        matrix.makeScale(r,r,r).setPosition(x,555-level.value-.126*z,z)
        foam.setMatrixAt(i,matrix)
      })
      foam.instanceMatrix.needsUpdate=true
    }
    renderer.render(scene,camera)
  }
  // Match SVG preserveAspectRatio="xMidYMid meet". Resize only the CSS
  // rectangle; never rebuild the drawing buffer during a window resize.
  function align(width:number,height:number){
    const scale=Math.min(width/360,height/820)
    Object.assign(canvas.style,{
      left:width/2-64*scale+'px',top:height/2-30*scale+'px',
      width:128*scale+'px',height:350*scale+'px',
    })
  }
  align(host.clientWidth,host.clientHeight)
  const observer=new ResizeObserver(([entry])=>{
    if(!disposed&&entry)align(entry.contentRect.width,entry.contentRect.height)
  })
  observer.observe(host)
  host.appendChild(canvas)
  set(0)
  return {set,dispose(){
    if(disposed)return
    disposed=true
    observer.disconnect()
    canvas.remove()
    for(const mesh of [wall,blood,foam]){
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
    foam.dispose()
    label.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
  }}
}
