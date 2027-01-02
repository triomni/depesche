const STORAGE_KEY = "depesche:websplainer-sound";

export const readOrderSound = () => localStorage.getItem(STORAGE_KEY) !== "off";
export const writeOrderSound = (on: boolean) =>
  localStorage.setItem(STORAGE_KEY, on ? "on" : "off");

export interface OrderSound {
  readonly sweep: () => void;
  readonly fold: () => void;
  readonly stamp: () => void;
  readonly chime: () => void;
  readonly close: () => void;
}

const SILENCE: OrderSound = {
  sweep: () => {},
  fold: () => {},
  stamp: () => {},
  chime: () => {},
  close: () => {},
};

/** Paper, cardboard and a stamp, made from noise and two sine waves. */
export function createOrderSound(on: boolean): OrderSound {
  if (!on || typeof AudioContext === "undefined") return SILENCE;
  const context = new AudioContext();
  const out = context.createGain();
  out.gain.value = 0.32;
  out.connect(context.destination);
  const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let index = 0; index < samples.length; index += 1) samples[index] = Math.random() * 2 - 1;

  const noise = (length: number, from: number, to: number, volume: number, attack = 0.004) => {
    const now = context.currentTime;
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = 0.8;
    filter.frequency.setValueAtTime(from, now);
    filter.frequency.exponentialRampToValueAtTime(to, now + length);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + length);
    source.connect(filter).connect(gain).connect(out);
    source.start(now, Math.random() * 0.4, length);
  };
  const tone = (from: number, to: number, length: number, volume: number, delay = 0) => {
    const start = context.currentTime + delay;
    const source = context.createOscillator();
    source.frequency.setValueAtTime(from, start);
    source.frequency.exponentialRampToValueAtTime(to, start + length * 0.6);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    source.connect(gain).connect(out);
    source.start(start);
    source.stop(start + length);
  };
  return {
    sweep: () => noise(0.6, 300, 1_800, 0.3, 0.2),
    fold: () => noise(0.09, 900, 420, 0.5),
    stamp: () => {
      tone(150, 46, 0.34, 1);
      noise(0.07, 2_400, 600, 0.7);
    },
    chime: () => {
      tone(659, 659, 0.9, 0.16);
      tone(988, 988, 1.3, 0.14, 0.11);
    },
    close: () => void context.close(),
  };
}
