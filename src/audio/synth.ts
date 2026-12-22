import type { SfxName } from '../contracts';

const SILENCE = 0.0001;
const toHz = (note: number) => 440 * 2 ** ((note - 69) / 12);
const random = (amount: number) => (Math.random() * 2 - 1) * amount;

type Bus = 'sound' | 'music';
type Wave = OscillatorType | 'noise';

interface Voice {
  source: AudioScheduledSourceNode;
  start: number;
  end: number;
}

const chapters = [
  { tempo: 112, low: 320, high: 3050, transpose: 0, drift: 0.007 },
  { tempo: 116, low: 360, high: 2750, transpose: 2, drift: 0.009 },
  { tempo: 107, low: 410, high: 2500, transpose: -2, drift: 0.012 },
  { tempo: 110, low: 480, high: 2300, transpose: 1, drift: 0.017 },
  { tempo: 101, low: 520, high: 2090, transpose: -3, drift: 0.021 },
  { tempo: 105, low: 560, high: 1900, transpose: -1, drift: 0.027 },
  { tempo: 97, low: 590, high: 1730, transpose: -5, drift: 0.031 },
];

const chords = [
  [48, 64, 67, 71, 74], [45, 60, 64, 67, 71], [50, 60, 64, 65, 69], [43, 59, 65, 69, 74],
  [52, 62, 67, 71, 74], [45, 61, 67, 71, 76], [50, 60, 65, 69, 72], [43, 59, 65, 69, 73],
];
const tunes = [
  [[0.50, 2], [1.50, 3], [2.25, 4], [3.25, 3]],
  [[0.75, 4], [1.75, 3], [2.50, 2]],
  [[0.25, 1], [1.25, 2], [2.75, 3], [3.50, 2]],
  [[0.50, 3], [1.75, 1], [2.50, 2]],
];

export function createSynth(context: BaseAudioContext) {
  const sound = context.createGain();
  const music = context.createGain();
  const output = context.createGain();
  output.gain.value = 0.82;
  const phoneLow = context.createBiquadFilter();
  phoneLow.type = 'highpass';
  phoneLow.frequency.value = chapters[0].low;
  phoneLow.Q.value = 0.6;
  const phoneHigh = context.createBiquadFilter();
  phoneHigh.type = 'lowpass';
  phoneHigh.frequency.value = chapters[0].high;
  phoneHigh.Q.value = 0.9;
  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -15;
  compressor.knee.value = 18;
  compressor.ratio.value = 5;
  compressor.attack.value = 0.003;
  compressor.release.value = 0.10;
  sound.connect(compressor);
  phoneLow.connect(phoneHigh).connect(music).connect(compressor);
  compressor.connect(output).connect(context.destination);

  const noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = random(1);
  const voices: Record<Bus, Set<Voice>> = { sound: new Set(), music: new Set() };

  function voice(bus: Bus, wave: Wave, time: number, duration: number, level: number, frequency: number,
                 endFrequency = frequency, attack = 0.004) {
    const active = voices[bus];
    const limit = bus === 'sound' ? 28 : 36;
    if (level <= SILENCE || active.size >= limit) return;
    const envelope = context.createGain();
    const end = time + duration;
    envelope.gain.setValueAtTime(0, time);
    envelope.gain.linearRampToValueAtTime(level, time + attack);
    envelope.gain.exponentialRampToValueAtTime(SILENCE, end - 0.004);
    envelope.gain.linearRampToValueAtTime(0, end);
    envelope.connect(bus === 'sound' ? sound : phoneLow);

    let source: AudioScheduledSourceNode;
    let filter: BiquadFilterNode | undefined;
    if (wave === 'noise') {
      const sample = context.createBufferSource();
      sample.buffer = noise;
      filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 0.65;
      filter.frequency.setValueAtTime(frequency, time);
      filter.frequency.exponentialRampToValueAtTime(endFrequency, end);
      sample.connect(filter).connect(envelope);
      source = sample;
    } else {
      const oscillator = context.createOscillator();
      oscillator.type = wave;
      oscillator.frequency.setValueAtTime(frequency, time);
      oscillator.frequency.exponentialRampToValueAtTime(endFrequency, end);
      oscillator.connect(envelope);
      source = oscillator;
    }

    const entry = { source, start: time, end };
    active.add(entry);
    source.onended = () => {
      source.disconnect();
      filter?.disconnect();
      envelope.disconnect();
      active.delete(entry);
    };
    if (wave === 'noise') (source as AudioBufferSourceNode).start(time, Math.random() * 0.5);
    else source.start(time);
    source.stop(end);
  }

  function effect(name: SfxName, time: number, strength = 1) {
    const intensity = Number.isFinite(strength) ? Math.min(1, Math.max(0, strength)) : 1;
    const force = (0.32 + intensity * 0.68) * (1 + random(0.10));
    const pitch = 1 + random(0.08);
    const tone = (wave: OscillatorType, at: number, duration: number, level: number, from: number, to = from) =>
      voice('sound', wave, time + at, duration, level * force, from * pitch, to * pitch);
    const paper = (at: number, duration: number, level: number, from: number, to = from) =>
      voice('sound', 'noise', time + at, duration, level * force, from * pitch, to * pitch, 0.002);
    const notes = (pitches: number[], interval: number, level = 0.20, wave: OscillatorType = 'triangle') => {
      pitches.forEach((note, i) => tone(wave, i * interval, 0.22, level, toHz(note)));
    };
    const stamp = () => {
      const weight = 1.10 - intensity * 0.27;
      tone('sine', 0, 0.13 + intensity * 0.06, 0.66, 122 * weight, 44);
      tone('triangle', 0.003, 0.064, 0.30, 230 * weight, 85);
      paper(0.002, 0.049, 0.54, 1050 + intensity * 1400, 420);
      paper(0.024 + random(0.007), 0.13, 0.17, 4300 + random(600), 870);
    };
    switch (name) {
      case 'stamp': stamp(); break;
      case 'cash': notes([79, 84], 0.052, 0.28); break;
      case 'crack': paper(0, 0.28, 0.51, 1850, 310); tone('sawtooth', 0.02, 0.17, 0.19, 315, 88); break;
      case 'place': tone('triangle', 0, 0.14, 0.38, 290, 130); paper(0.01, 0.08, 0.20, 1180); break;
      case 'remove': paper(0, 0.19, 0.30, 980, 290); tone('triangle', 0.02, 0.12, 0.18, 370, 175); break;
      case 'step': tone('sine', 0, 0.058, 0.31, 610, 415); paper(0, 0.043, 0.11, 3500); break;
      case 'undo': tone('sine', 0, 0.11, 0.30, 620, 280); break;
      case 'deny': tone('triangle', 0, 0.17, 0.29, 150, 128); tone('triangle', 0.075, 0.13, 0.23, 118, 100); break;
      case 'buy': stamp(); notes([67, 74, 79], 0.064); break;
      case 'bell': tone('sine', 0, 0.53, 0.32, 1130); tone('sine', 0, 0.38, 0.15, 1742); break;
      case 'zeal': notes([60, 67, 72, 76, 79], 0.049, 0.25); break;
      case 'inspector': notes([77, 72, 69, 73], 0.091, 0.22); paper(0, 0.20, 0.14, 2200); break;
      case 'reform': stamp(); notes([55, 62, 65, 70, 77], 0.115, 0.26); break;
      case 'promotion': stamp(); notes([60, 64, 67, 72, 79], 0.102, 0.30); break;
      case 'achievement': stamp(); notes([72, 76, 81, 84], 0.078, 0.25, 'sine'); break;
      case 'bigbang':
        tone('sine', 0, 0.46, 0.55, 92, 33);
        paper(0, 0.39, 0.46, 1400, 170);
        notes([48, 55, 64, 71, 74, 79, 84], 0.108, 0.29);
        break;
      case 'page': paper(0, 0.14, 0.32, 740, 3300); paper(0.05, 0.16, 0.24, 2400, 470); break;
    }
  }

  function bar(index: number, chapter: number, time: number) {
    const style = chapters[chapter];
    const beat = 60 / style.tempo;
    const chord = chords[index % chords.length];
    const phrase = Math.floor(index / chords.length);
    const drop = chapter >= 3 && (index + chapter) % (9 - chapter) === 0;
    const flutter = 2 ** (random(chapter * 3) / 1200);
    const hz = (note: number) => toHz(note + style.transpose) * flutter;
    phoneLow.frequency.setTargetAtTime(style.low, time, 0.045);
    phoneHigh.frequency.setTargetAtTime(style.high, time, 0.045);

    if (!drop || chapter < 6) {
      voice('music', 'triangle', time, 0.40, 0.20, hz(chord[0]));
      voice('music', 'triangle', time + beat * 2, 0.33, 0.17, hz(chord[0] + (index % 2 ? 7 : 12)));
    }
    for (const [i, offset] of [0.02, 0.76, 1.56, 2.53, 3.27].entries()) {
      const at = time + beat * offset + random(style.drift * 0.5);
      voice('music', 'noise', at, i % 2 ? 0.067 : 0.041, 0.025, 2700, 1350);
      if (i === 0 || (drop && i === 3)) continue;
      for (const [finger, note] of chord.slice(1, 4).entries()) {
        voice('music', 'triangle', at + finger * 0.013, 0.23, (i % 2 ? 0.077 : 0.059) + random(0.008), hz(note));
      }
    }
    const melody = tunes[(index + phrase % 3) % tunes.length];
    for (const [i, [offset, degree]] of melody.entries()) {
      if ((drop && i > 0) || (i === 2 && Math.random() < 0.23)) continue;
      const note = hz(chord[degree] + (phrase % 4 === 3 && i === 0 ? 0 : 12));
      const at = time + offset * beat + random(style.drift);
      const wave = chapter >= 4 ? 'triangle' : 'sine';
      voice('music', wave, at, i % 2 ? 0.24 : 0.32, 0.075 + random(0.009), note, note * (1 + random(chapter * 0.002)), 0.009);
    }
    if (drop) voice('music', 'noise', time + beat * 1.1, 0.095, 0.044, 1250, 690);
    return beat * 4;
  }

  function stop(bus: Bus, time: number) {
    for (const { source, start, end } of voices[bus]) {
      const stopAt = start > time ? time : time + 0.036;
      if (stopAt < end) source.stop(stopAt);
    }
  }

  return { sound, music, effect, bar, stop };
}
