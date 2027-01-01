// Grana a matrice 4x4. La differenza fra i canali conserva l'inchiostro rosso.
float threshold2(vec2 p){
  p=mod(floor(p),2.);
  return 2.*p.x+3.*p.y-4.*p.x*p.y;
}
vec3 printFrame(vec3 rgb, vec2 uv, float time){
  vec2 p=floor(uv*resolution);
  float dotScreen=(4.*threshold2(p)+threshold2(.5*p)+.5)/16.-.5;
  float noise=fract(52.982*fract(dot(p+floor(time*13.),vec2(.06711,.005837))))-.5;
  float ink=clamp((rgb.r-max(rgb.g,rgb.b))*1.12,0.,1.);
  float l=dot(rgb,vec3(.21,.72,.07));
  l=clamp((l-.28)*1.13+.28,0.,1.);
  if(cinema>.5){
    l+=grain*(.008+.015*l*(1.-l))*noise;
  }else{
    l=floor(l*30.+.5+dotScreen*1.1+noise*.69)/30.;
  }
  float edge=smoothstep(.22,.74,length(uv-.5));
  return clamp((vec3(l)+vec3(.89,-.29,-.29)*ink)*(1.-edge*.62),0.,1.);
}
