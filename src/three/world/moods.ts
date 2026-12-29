/** Climas de iluminação: cada um define céu, sol, neblina e se os refletores estão acesos. */
export type MoodId = 'manha' | 'tarde' | 'noite';

export interface Mood {
  id: MoodId;
  label: string;
  skyTop: string;
  skyLow: string;
  fog: string;
  sun: string;
  sunIntensity: number;
  sunDir: [number, number, number];
  hemiSky: string;
  hemiGround: string;
  hemi: number;
  ambient: number;
  cloud: string;
  lamps: boolean;
}

export const MOODS: Record<MoodId, Mood> = {
  manha: {
    id: 'manha', label: 'Manhã',
    skyTop: '#3f8fd6', skyLow: '#bfe3f2', fog: '#bfe0ee',
    sun: '#fff2d6', sunIntensity: 2.7, sunDir: [38, 62, 30],
    hemiSky: '#d8efff', hemiGround: '#5c8a4c', hemi: 1.35, ambient: 0.35,
    cloud: '#ffffff', lamps: false,
  },
  tarde: {
    id: 'tarde', label: 'Fim de tarde',
    skyTop: '#3a6fb8', skyLow: '#ffc98a', fog: '#f2c79a',
    sun: '#ffd08a', sunIntensity: 3.1, sunDir: [58, 40, 26],
    hemiSky: '#cfe0f5', hemiGround: '#7a7c48', hemi: 1.15, ambient: 0.38,
    cloud: '#ffe4c4', lamps: false,
  },
  noite: {
    id: 'noite', label: 'Noite',
    skyTop: '#0b1633', skyLow: '#27457a', fog: '#1d3560',
    sun: '#eaf2ff', sunIntensity: 2.6, sunDir: [26, 70, 34],
    hemiSky: '#a9c3ee', hemiGround: '#3c6a44', hemi: 1.0, ambient: 0.42,
    cloud: '#4a659a', lamps: true,
  },
};
