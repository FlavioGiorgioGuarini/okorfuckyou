export interface Limits { side:number; pixels:number }
/** Target colour + depth, output, compositor and spare swap buffers.
 * Never enlarge the native display. Account for 90° rotations and ultrawide. */
export function raster(width:number,height:number,dpr:number,scale:number,cinema:boolean,cap:Limits){
  const maxLong=cinema?3840:1664, maxShort=cinema?2160:900
  const ratio=Math.min(cinema?dpr:Math.min(1.5,dpr),
    Math.min(cap.side,maxLong)/Math.max(width,height),
    Math.min(cap.side,maxShort)/Math.min(width,height),
    Math.sqrt(cap.pixels/(width*height)))*scale
  return [Math.max(2,Math.floor(width*ratio+1e-6)),Math.max(2,Math.floor(height*ratio+1e-6))] as const
}
