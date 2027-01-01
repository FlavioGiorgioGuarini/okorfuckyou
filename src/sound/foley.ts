export type Cue = 'stitch' | 'save' | 'death' | 'confirm' | 'echo' | 'breath' | 'whisper' | 'jaw' | 'thread' | 'rescue'

// Each lost person leaves a different pitch, timbre and call rhythm, in order of appearance.
const voices = [185, 294, 123, 370, 220, 311, 139, 247, 415, 165, 330, 208, 277, 156]
const tau = Math.PI * 2

const ring = (t: number, hz: number) => Math.sin(tau*hz*t)
const strike = (t: number, at: number, damping: number) => t<at ? 0 : Math.exp((at-t)*damping)
const burst = (t: number, at: number, tight: number) => Math.exp(-Math.abs(t-at)*tight)

export function foley(name: Cue, index: number, rate: number) {
  const f = voices[index % 14]
  const duration = {stitch:.29, save:1.08, death:1.08, confirm:.19, echo:1.3, breath:1.8, whisper:1.24, jaw:.46, thread:.68,rescue:1.72}[name]
  const pcm = new Float32Array(Math.round(duration * rate))
  let seed = 1931 + index * 941, lp = 0, prev = 0, phase = 0
  for (let i=0; i<pcm.length; ++i) {
    const t = i/rate
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const noise = seed / 2147483648 - 1
    lp += .12 * (noise - lp)
    const scrape = noise - prev
    prev = noise
    let x = 0
    switch (name) {
      case 'confirm':
        x = Math.sin(tau*(f*2 + 830*t)*t) * Math.exp(-t*24)
        break
      case 'stitch': {
        const bite = Math.exp(-t*150) + .64*Math.exp(-Math.abs(t-.106)*171)
        const wire = Math.sin(tau*(1710 + f*2.7 + 580*t)*t)
        x = wire * Math.exp(-t*24)*.53 + scrape*(.52*bite + .12*Math.sin(t*82)*Math.exp(-t*8))
        break
      }
      case 'save': {
        const rise = f*(t + .05*Math.exp(-13*t))
        x = (.52*Math.sin(tau*rise) + .28*Math.sin(tau*1.498*rise) + .24*lp) * Math.exp(-t*3)
        break
      }
      case 'death': {
        // A low thud with an irregular string of wet transients and a snapping wire.
        const tear = .8 * Math.max(0, Math.sin(61*t + Math.sin(96*t)*2))**4
        const thud = Math.sin(tau*(46*t - .82*Math.exp(-t*46)))
        const resonance=.41*ring(t,f*.785)*Math.exp(-5*t)
        const pull=ring(t,837+f*3.71-t*442)*Math.exp(-t*(23+index))
        x = Math.tanh(3*lp*(.46 + tear) + thud*1.5*Math.exp(-t*11) + (scrape+.65*pull)*Math.exp(-t*43)+resonance) * Math.exp(-3.9*t)
        break
      }
      case 'rescue': {
        // The damaged prop answers a saved person in the same room, before
        // the clean signature used in the epilogue. Never play their death echo.
        switch(index){
          case 0: // crank reverses, keys answer as the mouth closes
            x=(lp+ring(t,160))*(strike(t,.046,29)+.75*strike(t,.16,39))+
              (.7*ring(t,1893)+.48*ring(t,3661)+.14*scrape)*(strike(t,.55,13)+.51*strike(t,.628,12))
            break
          case 1: // water runs back down the pipe
            x=(lp*2+ring(t,116-21*t)*.28)*burst(t,.36,3.8)+ring(t,503-285*t)*.26*burst(t,.87,9)
            break
          case 2: // brake, then squeaking wheel
            x=(noise*.39+ring(t,173-58*t)*.59)*burst(t,.21,6)+
              ring(t,601+78*t+3*ring(t,5))*(burst(t,.85,19)+.65*burst(t,1.14,16))
            break
          case 3: // intake in two lengths
            x=(lp*1.7+.12*scrape+.16*ring(t,326))*(burst(t,.14,9)+burst(t,.77,4.7))
            break
          case 4: // steam escapes above a closing valve
            x=(lp+.39*noise+.22*ring(t,1680+67*t))*Math.exp(-t*3)+
              (lp+.55*ring(t,321))*strike(t,.71,21)
            break
          case 5: // folds of paper inside the ice
            x=(scrape*.29+lp*1.45)*(burst(t,.31,12)+.6*burst(t,.48,18)+burst(t,.87,13))+
              ring(t,2705)*.24*strike(t,.75,12)
            break
          case 6: // stamp misses the paper
            x=(.54*ring(t,241-43*t)+lp)*burst(t,.26,11)+(.55*scrape+ring(t,577))*strike(t,.74,59)
            break
          case 7: // organ reeds shut successively
            x=.29*ring(t,246)*burst(t,.75,2.4)+.27*ring(t,368)*burst(t,.48,3)+.24*ring(t,498)*burst(t,.16,6)
            break
          case 8: // needle resting on the tray
            x=(.54*ring(t,3511)+.33*ring(t,988))*(strike(t,.12,18)+.6*strike(t,.156,9))+
              (.46*noise+.37*ring(t,2158-850*t))*burst(t,.64,13)
            break
          case 9: // relay stays open, dry flare of a match
            x=(ring(t,671)+scrape*.53)*strike(t,.13,57)+(lp*1.8+.28*noise)*burst(t,.79,7)+
              .27*scrape*strike(t,.76,51)
            break
          case 10: // impeller winds down
            phase+=tau*(196-78*t)/rate
            x=(lp*1.67+.4*Math.sin(phase))*(.4+.6*Math.sin(phase/12)**2)*Math.exp(-1.65*t)+
              .54*ring(t,343+343*t)*burst(t,.76,26)
            break
          case 11: // drawer rolls to its stop
            x=(.29*ring(t,218+37*t)+lp*1.71)*burst(t,.42,3.8)*(.74+.26*ring(t,19))+
              (ring(t,147)+.44*noise)*strike(t,.88,19)
            break
          case 12: // tension goes out of a bar
            x=(.53*ring(t,798-144*t)+.21*ring(t,1963-113*t)+lp)*burst(t,.21,6.1)+
              (.36*noise+.81*ring(t,151))*strike(t,.87,31)
            break
          case 13: // first human breath replaces the note
            x=(.3*ring(t,193)+.17*ring(t,667))*burst(t,.4,7)+
              (lp*1.74+.071*noise+.17*ring(t,203+22*t))*burst(t,.98,4)
            break
        }
        x=Math.tanh(1.33*x)
        break
      }
      case 'breath': {
        const inhale=burst(t,.27+.009*index,6)
        const sigh=burst(t,1.08+.012*index,4.2)
        const chest=ring(t,f*.48+1.4*Math.sin(t*5))
        x = Math.tanh((1.38*lp+.084*scrape)*(inhale+.71*sigh)+.16*chest*sigh)
        break
      }
      case 'whisper': {
        const word=burst(t,.17,12)+.61*burst(t,.41,18)+.78*burst(t,.74,8)
        x = word*(1.16*lp+.12*scrape+.23*noise*ring(t,731+f+167*Math.sin(t*7)))
        break
      }
      case 'jaw': {
        const joint=ring(t,112+f*.42)+.45*ring(t,433+index*11)
        x = Math.tanh((joint+.73*scrape)*(strike(t,.004,53)+.67*strike(t,.089,72))+
          1.26*lp*(.5+.45*Math.sin(119*t))*burst(t,.153,12))
        break
      }
      case 'thread': {
        const scrapeTone = Math.sin(tau*((645+f)*t+790*t*t))
        x = .46*scrapeTone*burst(t,.19,11)+.24*scrape*burst(t,.13,17)+
          (ring(t,1540+index*55)+.24*noise)*strike(t,.26,21)
        break
      }
      case 'echo': {
        // Props from the story, recorded here only as mathematical envelopes.
        phase += tau*f*(.94 + .1*Math.exp(-t*7) + .022*Math.sin((16+index)*t))/rate
        switch (index) {
          case 0: // Lea, keys
            x = (ring(t,1923)+.48*ring(t,3890)+scrape*.23)*(strike(t,.02,17)+strike(t,.135,11)+strike(t,.204,23))
            break
          case 1: { // Dario, bubbles
            const u = (t + .02*Math.sin(27*t))%.168
            x = (Math.sin(tau*(184+1540*u)*u)*.69 + lp*.95) * Math.exp(-12*u-1.6*t)
            break
          }
          case 2: // Nora, steel cable
            x = (Math.sin(phase)+.44*Math.sin(phase*3.13)+.18*Math.sin(phase*7.7))*Math.exp(-2.6*t)
            break
          case 3: // Ivo, respirator
            x = (1.7*lp+.14*ring(t,282))*(burst(t,.29,7)+.5*burst(t,.82,6)) + .66*noise*strike(t,.61,70)
            break
          case 4: // Ada, pressure valve
            x = (.57*Math.sin(tau*(1810+t*260)*t)+lp+.29*scrape)*burst(t,.34,5)
            break
          case 5: // Rami, teeth
            x = (.72*ring(t,906)+.51*scrape)*(strike(t,.02,94)+strike(t,.125,130)+strike(t,.22,90)+strike(t,.393,120)+strike(t,.48,110))
            break
          case 6: // Elia, dry stamp
            x = (noise*.56+ring(t,141))*(strike(t,.06,38)+.47*strike(t,.245,57)) + lp*burst(t,.14,21)
            break
          case 7: // Mina, broken organ note
            x = (Math.sin(phase)+.34*Math.sin(phase*2.997))*(burst(t,.13,11)+.69*burst(t,.61,7))
            break
          case 8: // Vera, needle on metal
            x = (.85*ring(t,2897)+.43*ring(t,4371)+.12*scrape)*(strike(t,.06,12)+.43*strike(t,.23,25)+.27*strike(t,.31,29))
            break
          case 9: // Teo, relay
            x = (ring(t,510)+noise)*(strike(t,.08,76)+.73*strike(t,.147,101)+.57*strike(t,.51,107)) + .15*ring(t,99)*burst(t,.295,5)
            break
          case 10: // Lia, slap of water
            x = (.78*ring(t,97)+1.85*lp)*strike(t,.08,10)+.91*lp*burst(t,.32,8)
            break
          case 11: // Bruno, fingernails
            x = (.48*Math.sin(tau*(1010+t*310)*t)+.56*noise)*Math.sin(86*t)**2*burst(t,.49,3)
            break
          case 12: // Siro, teeth on a bar
            x = (ring(t,757)+.58*ring(t,2880))*strike(t,.095,6)+scrape*(strike(t,.036,63)+strike(t,.157,41))
            break
          case 13: // Alma, reversed formant
            x = (Math.sin(phase)+.53*Math.sin(phase*3.88)+.38*Math.sin(phase*7.9)+.25*lp)*Math.exp(-Math.abs(.84-t)*(t>.84?23:3))
            break
        }
        x = Math.tanh(x*1.6)
        break
      }
    }
    pcm[i] = Math.min(1, t*900, (duration-t)*42)*x
  }
  if (name==='echo'||name==='jaw'||name==='breath'||name==='whisper'||name==='thread') {
    // Two short, unequal reflections imply the tunnel without loading a reverb IR.
    const a = Math.round(.119*rate), b = Math.round(.207*rate)
    for (let k=b; k<pcm.length; k++) {
      pcm[k] += (.25*pcm[k-a]-.19*pcm[k-b])*Math.min(1,(pcm.length-1-k)/(.04*rate))
    }
  }
  return pcm
}
