import { pressure, type Reaction } from '../reactions'

export const rescueRate = 16000
// The full stereo voice is normally decoded a scene ahead. During a network
// failure use a short local source-filter model on the identical syllable grid.
export function rescueVoice(r:Reaction) {
  const pcm = new Float32Array(Math.round(rescueRate*3.35))
  const p=r.performance, tau=Math.PI*2
  let seed=r.seed+837, phase=0, y=0, z=0, low=0
  for(const s of p.syllables) {
    const center=[305,374,524,647,412][s[4]]
    const pole=1.95*Math.cos(tau*center/rescueRate)
    const hz=p.hz*Math.pow(2,s[3]/12)
    const begin=Math.floor(s[0]*rescueRate),end=Math.ceil((s[0]+s[1])*rescueRate)
    for(let i=begin;i<end;i++) {
      const t=i/rescueRate, x=(t-s[0])/s[1]
      const a=pressure(s,t,r.dead)
      const contour=r.dead ? 1.21-.48*x : 1+.28*Math.sin(x*3.8)-.22*x
      phase+=hz*(contour+.046*Math.sin(p.flutter*tau*t))/rescueRate
      seed=(Math.imul(seed,1664525)+1013904223)>>>0
      const noise=seed/2147483648-1
      const flow=phase%1
      const pulse=flow<.59 ? Math.sin(tau*flow/.59) : 0
      const next=pole*y-.950625*z+.014*(pulse+noise*.57)
      z=y; y=next
      const chest=.19*Math.sin(tau*phase)+.064*p.rough*Math.sin(Math.PI*phase)
      low+=.35*(chest+2.6*y+.052*noise-low)
      pcm[i]=a*.6*Math.tanh(low*1.97)
    }
  }
  for(let i=1024;i<pcm.length-768;i++) pcm[i]+=.19*pcm[i-1024]+.11*pcm[i-706]
  return pcm
}
