// Input is linear HDR, except on the unsigned byte compatibility path.
uniform sampler2D tDepth;
uniform vec2 center;
uniform float glitch, focus, detailed, iris, faceWidth;
// Camera-space z, with the same near and far as the tunnel camera.
float metres(vec2 p){
  return 2.255/(41.-texture2D(tDepth,p).r*40.945);
}
float contact(vec2 p,float z){
  float dz=z-metres(p);
  return smoothstep(.024,.20,dz)*(1.-smoothstep(.34,1.35,dz));
}
vec3 glass(vec2 p){
  vec2 px=1./resolution;
  float aspect=resolution.x/resolution.y;
  vec2 d=(p-center)*vec2(aspect,1.);
  float z=metres(p);
  // Only surface pixels within the skull projection can tear. Never shift the UI or hands.
  if(glitch>0. && z>4. && z<15.9){
    float band=fract(sin(floor(p.y*109.)+floor(time*28.)*13.3)*4523.7);
    float gate=1.-smoothstep(.59,1.,length(d*vec2(1.,.75))/faceWidth);
    p.x+=(band-.5)*.064*gate*step(.54,band)*glitch;
  }
  vec4 surface=texture2D(tDiffuse,p);
  vec3 c=surface.rgb;
  float l=dot(c,vec3(.21,.72,.07));
  if(detailed>.5&&z>.25){
    vec2 k=px*clamp(72./z,2.,13.);
    float shade=contact(p+vec2(k.x,.24*k.y),z)+contact(p-vec2(k.x,.24*k.y),z)
      +contact(p+vec2(-.24*k.x,k.y),z)+contact(p-vec2(-.24*k.x,k.y),z);
    c*=1.-.085*shade;
    if(surface.a<.5){
      // The surface's alpha channel tags only the flooded strip. Reflect the incident
      // ray across the water, searching for an intersection in the actual depth buffer.
      float chop=.0038*sin(94.*p.y+time*2.)+.001*sin(173.*p.x-time);
      vec2 reflected=p+vec2(chop,.009);
      vec3 mirror=vec3(.06);
      float path=0.;
      for(int i=1;i<=8;i++){
        float f=float(i)*.125;
        vec2 q=reflected+vec2(chop*2.,max(0.,center.y-p.y)*f*1.9);
        float h=metres(q);
        if(h>z+.25){
          vec4 wall=texture2D(tDiffuse,q);
          mirror+=wall.rgb*smoothstep(.55,.99,wall.a)*.124;
          path+=.125;
        }
      }
      float fresnel=.14+.36*pow(clamp(1.-(center.y-p.y),0.,1.),5.);
      c=mix(c,mirror,fresnel*clamp(1.+chop*70.,.4,1.)*path);
    }
    // Light shafts use only the white gap behind the mask as a source.
    if(z>6.&&length(d)>.13){
      float scatter=0.;
      vec2 ray=(center-p)*.08;
      for(int i=1;i<=5;i++){
        vec2 q=p+ray*float(i);
        scatter+=smoothstep(15.,16.12,metres(q))*smoothstep(.3,1.,texture2D(tDiffuse,q).g);
      }
      c+=vec3(.017*scatter);
    }
    vec2 b=px*2.;
    vec3 wide=.25*(texture2D(tDiffuse,p+b).rgb+texture2D(tDiffuse,p-b).rgb
      +texture2D(tDiffuse,p+vec2(-b.x,b.y)).rgb+texture2D(tDiffuse,p+vec2(b.x,-b.y)).rgb);
    c+=max(vec3(0.),wide-.73)*.105;
    c=mix(c,wide,.66*focus*smoothstep(1.7,5.2,abs(z-10.)));
    c+=clamp(c-wide,vec3(-.085),vec3(.085))*.142;
  }
  // Diffuse film shoulder and an iris. Keep the low end legible on a phone.
  c=max(c,vec3(0.));
  c=c/(.99+.19*c);
  c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(vec3(.0031308),c));
  return c*(1.-iris*smoothstep(.015,.64,length(d)));
}
