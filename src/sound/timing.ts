import score from './score.json'
import { music } from '../cues.json'

export { score }
export const markers = music.markers
export const LOOP_BEATS = markers[markers.length-1] + (markers[1]-markers[0])
export const secondsPerBeat = (track:number) => 60/music.bpm[track]

/** Compute after decoding. Give the audio thread at least 36 ms of lookahead. */
export function downbeat(now: number, start: number, beatDuration: number) {
  const bar = 4 * beatDuration
  return start + Math.max(1, Math.ceil((now + .036 - start) / bar)) * bar
}

export function markerPulse(track: number, beats: number) {
  const step = (beats % LOOP_BEATS) * 4
  const hits = score[track].kicks
  let k = hits.length - 1
  while (k > 0 && hits[k] > step) k--
  const age = Math.max(0, step - hits[k])
  const accent = markers.includes(hits[k]/4) ? 1 : .91
  return accent * Math.exp(-age * 260 / music.bpm[track])
}
