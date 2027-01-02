// The three fitted heads have different origins and units. The first
// three components locate the midpoint of the eyelids in bind space,
// the last one converts mesh units to metres.
export const sockets={
  V001:[0,.267,.465,.15],
  V007:[0,.132,.077,1],
  V092:[0,.152,.198,.366]
} as const

// Before skinning, after the blink, chin and slack morphs. The unstretched
// coordinates also carry the flecks so the spots never swim across skin.
export const lastWord=`
  skinAt=(position-socket.xyz)*socket.w;
  vec3 mm=skinAt*1000.;
  float maskFront=smoothstep(-43.,-4.,mm.z);
  float side=clamp(mm.x*.16,-1.,1.);
  vec2 lipAt=vec2((abs(mm.x)-18.)/12.,(mm.y+76.)/12.);
  vec2 archAt=(vec2(abs(mm.x),mm.y)-vec2(16.,15.))/vec2(18.,11.);
  float brow=exp(-dot(archAt,archAt))*maskFront;
  float corner=exp(-dot(lipAt,lipAt))*maskFront;
  float effort=reflex.z+.73*side*reflex.w;
  transformed.y+=(3.6*brow*reflex.y-3.1*corner*effort)*.001/socket.w;
  transformed.x-=side*(1.9*brow*reflex.y+2.2*corner*effort)*.001/socket.w;
  transformed.z-=1.7*corner*reflex.z*.001/socket.w;
`

export const splash=`
  if(reflex.x>.0 && skinAt.z>-.059 && skinAt.y<.027){
    // Leave the sockets clear. Light droplets travel up in a fan,
    // a darker second veil runs down from the side of the jaw.
    float throat=neckHit;
    vec2 p=skinAt.xy;
    float t=reflex.x;
    float side=mix(-1.,1.,throat);
    float h=p.y+.119;
    vec2 uv=vec2(p.x*side+.33*skinAt.z-.24*h,p.y+.09*p.x);
    vec2 chart=uv*vec2(115.,98.);
    vec2 key=floor(chart);
    float s=fract(sin(dot(key,vec2(17.16,63.84)))*732.7);
    float m=fract(sin(dot(key,vec2(11.43,17.29)))*583.18);
    float a=smoothstep(.04,.77,t);
    vec2 d=fract(chart)-.5+.34*vec2(m-.5,cos(14.*m)*.5);
    float rise=(.018+.056*(1.-throat)+.046*s)+.47*h;
    float flight=smoothstep(rise,rise+.034,t);
    float roll=a*smoothstep(.72,1.,s);
    d.y+=min(.237*roll,max(0.,-d.y))+.083*roll;
    d.x+=d.y*(.19+.41*m);
    float area=1.-smoothstep(.028,.102,abs(uv.x-.012));
    float speck=(1.-smoothstep(.028,.091+.21*s*s,length(d*vec2(1.17,.82))))*
      step(.885-.36*area-.14*throat,s);
    float jaw=p.y+.178*side*p.x+.003*sin(479.*uv.x)+.004*m;
    float edge=-.114+.012*throat+.007*sin(217.*uv.x+1.9)+.005*sin(723.*uv.x)-.006*a;
    float coat=(1.-smoothstep(edge-.008,edge+.014,jaw))*(.26+.26*throat+.29*s);
    float track=uv.x+.003*sin(133.*p.y)+.0016*sin(319.*p.y+.6);
    float vein=abs(track-.013*side-.015);
    float run=(1.-smoothstep(.0008,.0039,vein))*(1.-smoothstep(-.072,-.061,jaw))*
      smoothstep(-.084-.041*a,-.069-.041*a,jaw)*(.36+.46*throat);
    coat=max(coat,run);
    float clearEye=smoothstep(.005,.017,length(vec2(abs(p.x)-.032,p.y)*vec2(.72,1.)));
    float coverage=max(speck,coat)*flight*clearEye*smoothstep(-.059,-.017,skinAt.z)*
      (1.-smoothstep(-.03,.024,jaw));
    vec3 blood=vec3((.039+.207*lamp)*(.55+.45*smoothstep(.04,.31,outgoingLight.r)),.0016,.0048)*(.78+.46*m)+vec3(.097*gloss+.017*s*s);
    outgoingLight=mix(outgoingLight,blood,coverage);
  }
  #include <opaque_fragment>
`
