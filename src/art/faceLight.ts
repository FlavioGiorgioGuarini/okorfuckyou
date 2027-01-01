import type { Vector4,WebGLProgramParametersWithUniforms } from 'three'

/** Occlude only actual facial surfaces. Project the seven flexing rods from
 * Contacts.grille. The key angle, fragment depth and curvature set the offset,
 * width and penumbra, independent of subsequent fog, grain or camera shake. */
export function intercept(shader:WebGLProgramParametersWithUniforms,rods:{value:Vector4}){
  shader.uniforms.uRods=rods
  shader.vertexShader='varying vec3 vLampRay;\n'+shader.vertexShader
    .replace('#include <project_vertex>',`#include <project_vertex>
      vLampRay=vec3(.5*gl_Position.xy*vec2(projectionMatrix[1][1]/projectionMatrix[0][0],1.),gl_Position.w);`)
  shader.fragmentShader='varying vec3 vLampRay; uniform vec4 uRods;\n'+shader.fragmentShader
    .replace('#include <opaque_fragment>',`
      #if NUM_DIR_LIGHTS > 0
      if(uRods.x>.001){
        vec2 spot=vLampRay.xy/max(.025,vLampRay.z);
        vec3 keyRay=directionalLights[0].direction;
        float contactZ=1.132-uRods.y*exp(-5.*spot.y*spot.y);
        float shellGap=clamp(.015+.036*(vLampRay.z-1.6)+.041*(1.-abs(normal.z)),.012,.21);
        vec2 ray=spot*contactZ+keyRay.xy*shellGap;
        float shaft=(ray.x+uRods.z-.038*sin(ray.y*2.)+.024*uRods.w)/.354-.21;
        float halfShade=abs(fract(shaft+.5)-.5)*.354;
        float spread=.006+.17*shellGap;
        float penumbra=1.-smoothstep(.024-spread,.025+spread,halfShade);
        float obscured=penumbra*uRods.x*step(abs(shaft),3.49)*step(abs(ray.y),.742);
        outgoingLight*=1.-obscured*(.57+.26*clamp(dot(normal,keyRay),0.,1.));
      }
      #endif
      #include <opaque_fragment>`)
}

/** Contact shadow from the actual mobile rim in local, post-skinning space.
 * Globe, iris, pupil and cornea all use the same opening, including in shadowless LOD. */
export function eyelight(shader:WebGLProgramParametersWithUniforms,left:{value:Vector4},right:{value:Vector4}){
  shader.uniforms.uLidL=left
  shader.uniforms.uLidR=right
  shader.vertexShader='varying vec3 vOrb;\n'+shader.vertexShader
    .replace('#include <project_vertex>', 'vOrb=transformed;\n#include <project_vertex>')
  shader.fragmentShader='varying vec3 vOrb; uniform vec4 uLidL,uLidR;\n'+shader.fragmentShader
    .replace('#include <opaque_fragment>',`
      vec4 lid=vOrb.x<0.?uLidL:uLidR;
      float along=clamp((abs(vOrb.x)-.327)/.19,-1.,1.);
      float apex=1.-sqrt(max(0.,1.-along*along));
      float canthus=mix(lid.z,lid.w,along*.5+.5);
      float roof=mix(lid.x+.022*along,canthus,apex)-vOrb.y;
      float floorGap=vOrb.y-mix(lid.y+.022*along,canthus,apex);
      float exposed=smoothstep(-.012,.056,roof)*smoothstep(-.014,.028,floorGap);
      outgoingLight*=.19+.81*exposed;
      #include <opaque_fragment>`)
}
