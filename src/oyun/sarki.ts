import { mix } from "./kit";
import { RATE, Sheet } from "./sesler";

/** Ritim oyununun şarkısı da kodla üretilir: davul, bas ve küçük bir ezgi. Her ton ve hız başka bir şarkı gibi duyulur. */
export interface Song {
  bpm: number;
  /** La'ya göre yarım ses */
  key: number;
  bars: number;
}
export const SONGS: Song[] = [{ bpm: 96, key: 0, bars: 25 }, { bpm: 104, key: 3, bars: 27 }, { bpm: 112, key: -2, bars: 29 }];
/** Bir vuruşun süresi (saniye) */
export const beatOf = (song: Song): number => 60 / song.bpm;
export const lengthOf = (song: Song): number => song.bars * 4 * beatOf(song);

/** Akorların kökü ve üçlüsü (yarım ses): la minör, fa, do, sol */
const CHORDS = [[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-2, 2, 5]];
const TUNE = [0, 2, 1, 2, 0, 1, 2, 1];
const hertz = (key: number, note: number) => 220 * 2 ** ((key + note) / 12);

/** Bütün şarkı tek seferde hesaplanır. Her ses bir kez üretilir, sonra yalnızca yerine eklenir. */
export function songPcm(song: Song): Float32Array {
  const beat = beatOf(song);
  const out = new Float32Array(Math.ceil((lengthOf(song) + 1) * RATE));
  const made = new Map<string, Float32Array>();
  const put = (key: string, make: () => Sheet, at: number, gain: number) => {
    let pcm = made.get(key);
    if (!pcm) made.set(key, (pcm = make().pcm));
    const from = Math.round(at * RATE);
    for (let i = 0; i < pcm.length && from + i < out.length; i++) out[from + i]! += pcm[i]! * gain;
  };
  const kick = () => new Sheet(0.24).tone(0, 0.24, 140, 44, 1, 3.5);
  const snare = () => new Sheet(0.18).hiss(0, 0.17, 0.8, 0.3, 0.001).tone(0, 0.1, 210, 150, 0.5);
  const hat = () => new Sheet(0.05).hiss(0, 0.045, 0.6, 0.05, 0.001);
  for (let bar = 0; bar < song.bars; bar++) {
    const chord = CHORDS[bar % 4]!;
    const last = bar === song.bars - 1;
    for (let half = 0; half < 8; half++) {
      const at = (bar * 4 + half / 2) * beat;
      // İlk ölçü yalnızca sayar; son ölçü tek vuruşla biter.
      if (last && half) break;
      if (half % 2 === 0) put("hat", hat, at, bar ? 0.3 : 0.7);
      else if (bar > 4) put("hat", hat, at, 0.18);
      if (!bar) continue;
      if (half === 0 || half === 4 || (half === 3 && bar % 2)) put("kick", kick, at, 0.62);
      if (half === 2 || half === 6) put("snare", snare, at, 0.34);
      if (half % 2 === 0 || half === 7) put(`bas${chord[0]}`, () => new Sheet(beat * 0.9).tone(0, beat * 0.9, hertz(song.key, chord[0]! - 12), hertz(song.key, chord[0]! - 12), 0.8, 2.2), at, 0.34);
      if (bar > 2) {
        const note = chord[TUNE[(half + (bar % 2) * 3) % 8]!]! + (bar % 8 > 4 ? 12 : 0);
        put(`ezgi${note}`, () => new Sheet(0.4).tone(0, 0.38, hertz(song.key, note + 12), hertz(song.key, note + 12), 0.6, 5), at, mix(0.16, 0.24, half % 2 ? 0 : 1));
      }
    }
  }
  return out;
}
