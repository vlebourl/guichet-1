import type { Audio1 } from '../contracts';
import { createSynth } from './synth';

const volume = (value: number) => Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;

export function createAudio(): Audio1 {
  let context: AudioContext | undefined;
  let synth: ReturnType<typeof createSynth> | undefined;
  let sound = 0.75;
  let music = 0.38;
  let chapter = 0;
  let hidden = document.hidden;
  let timer: number | undefined;
  let nextBar = 0;
  let barIndex = 0;
  let asleep = false;
  let bedtime: number | undefined;

  function schedule() {
    if (!context || !synth || context.state !== 'running' || hidden || music === 0) return;
    const now = context.currentTime;
    if (nextBar < now) nextBar = now + 0.045;
    if (nextBar < now + 0.18) nextBar += synth.bar(barIndex++, chapter, nextBar);
  }

  function update() {
    if (!context || !synth) return;
    const now = context.currentTime;
    synth.sound.gain.setTargetAtTime(hidden ? 0 : sound, now, 0.007);
    synth.music.gain.setTargetAtTime(hidden ? 0 : music, now, 0.007);
    if (hidden) synth.stop('sound', now);
    if (hidden || music === 0 || context.state !== 'running') {
      if (timer !== undefined) {
        window.clearInterval(timer);
        timer = undefined;
        synth.stop('music', now);
        nextBar = 0;
      }
      return;
    }
    if (timer === undefined) {
      schedule();
      timer = window.setInterval(schedule, 45);
    }
  }

  /** Whether anything could be heard. Otherwise the context sleeps and the device rests. */
  const wanted = () => !hidden && (sound > 0 || music > 0);

  function sleep() {
    if (!context || wanted() || asleep || context.state === 'closed') return;
    asleep = true;
    void context.suspend().then(sync, () => undefined);
  }

  function sync() {
    update();
    if (!context || context.state === 'closed') return;
    window.clearTimeout(bedtime);
    if (!wanted()) {
      // The volumes fade in a few milliseconds: let them finish, unless the page may freeze at any time.
      if (hidden) sleep(); else bedtime = window.setTimeout(sleep, 80);
      return;
    }
    if (!asleep && context.state === 'running') return;
    asleep = false;
    // Safari can leave Web Audio interrupted until the next trusted gesture.
    void context.resume().then(update, () => undefined);
  }

  function setHidden(value: boolean) {
    hidden = value;
    sync();
  }

  return {
    unlock() {
      if (!context) {
        const Audio = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Audio) return;
        try {
          context = new Audio();
        } catch {
          return;
        }
        synth = createSynth(context);
        synth.sound.gain.value = hidden ? 0 : sound;
        synth.music.gain.value = hidden ? 0 : music;
        context.addEventListener('statechange', update);
        window.addEventListener('focus', sync);
        document.addEventListener('pointerup', sync, true);
        document.addEventListener('touchend', sync, { capture: true, passive: true });
        document.addEventListener('keydown', sync, true);
        document.addEventListener('click', sync, true);
      }
      sync();
    },
    play(name, intensity) {
      if (!context || hidden || sound === 0 || context.state === 'closed') return;
      synth?.effect(name, context.currentTime + 0.006, intensity);
    },
    setVolumes(sfxVolume, musicVolume) {
      sound = volume(sfxVolume);
      music = volume(musicVolume);
      sync();
    },
    setChapter(value) {
      chapter = Number.isFinite(value) ? Math.min(6, Math.max(0, Math.trunc(value))) : 0;
    },
    setHidden,
  };
}
