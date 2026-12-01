"use client";

// Short interface sounds synthesized with the Web Audio API (no audio files). People can
// turn them off on the Profile page; the choice is stored on this device.
//   success  - something important went through (request sent, accepted, approved, saved listing)
//   decline  - a request or review was declined/rejected
//   send     - you sent a chat message
//   receive  - a chat message arrived
//   save     - you saved a home

const STORAGE_KEY = "hf-sounds";
let context = null;

export function soundsEnabled() {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(STORAGE_KEY) !== "off";
}

export function setSoundsEnabled(enabled) {
  window.localStorage.setItem(STORAGE_KEY, enabled ? "on" : "off");
  if (enabled) playSound("success");
}

// Short vibration to go with the sound on phones that support it (Android; iOS ignores it).
const HAPTICS = { success: [12], decline: [18, 50, 18], send: [8], receive: [10], save: [8] };

function audioContext() {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return null;
  context ??= new AudioContext();
  if (context.state === "suspended") context.resume();
  return context;
}

// Browsers (especially iPhone home-screen apps) only allow audio after the person has
// tapped something. Unlock it on the first tap so later sounds, like an incoming chat
// message, can play. Called once from the root layout.
export function primeSounds() {
  if (typeof window === "undefined") return;
  const unlock = () => {
    const ctx = audioContext();
    if (ctx) {
      const silent = ctx.createBuffer(1, 1, 22050);
      const source = ctx.createBufferSource();
      source.buffer = silent; source.connect(ctx.destination); source.start(0);
    }
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
  };
  window.addEventListener("pointerdown", unlock, { once: true });
  window.addEventListener("keydown", unlock, { once: true });
}

// Each cue is a list of [frequency Hz, start s, length s, gain].
const CUES = {
  success: [[523.25, 0, 0.12, 0.16], [659.25, 0.09, 0.12, 0.16], [783.99, 0.18, 0.22, 0.18]],
  decline: [[440, 0, 0.13, 0.14], [349.23, 0.11, 0.2, 0.14]],
  send: [[660, 0, 0.07, 0.12], [880, 0.05, 0.09, 0.1]],
  receive: [[987.77, 0, 0.11, 0.12], [1318.51, 0.1, 0.18, 0.1]],
  save: [[740, 0, 0.08, 0.12], [1108.73, 0.06, 0.12, 0.1]],
};

export function playSound(name) {
  const cue = CUES[name];
  // Stay quiet while the app is in the background; a push notification covers that case.
  if (!cue || !soundsEnabled() || document.visibilityState !== "visible") return;
  try { navigator.vibrate?.(HAPTICS[name]); } catch { /* not supported */ }
  try {
    if (!audioContext()) return;
    const now = context.currentTime + 0.01;
    for (const [frequency, start, length, gain] of cue) {
      const oscillator = context.createOscillator();
      const volume = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      // Quick fade in and out so tones don't click.
      volume.gain.setValueAtTime(0, now + start);
      volume.gain.linearRampToValueAtTime(gain, now + start + 0.015);
      volume.gain.exponentialRampToValueAtTime(0.0001, now + start + length);
      oscillator.connect(volume).connect(context.destination);
      oscillator.start(now + start);
      oscillator.stop(now + start + length + 0.02);
    }
  } catch {
    // Sound is a nicety; never let it break an action.
  }
}
