let sharedCtx = null;

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedCtx) {
    sharedCtx = new AudioCtx();
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

function playTone(ctx, freq, startOffset, duration, type = 'triangle', peakGain = 0.22, endFreq = null) {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== null) {
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
  }

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(peakGain, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playTileMoveSound({
  powerup = null,
  isSteal = false,
  shieldBroken = false,
  shieldOverload = false,
  isMuted = false
} = {}) {
  if (isMuted) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    if (shieldOverload || powerup === 'overload') {
      // Dramatic full-board shield overload shatter
      playTone(ctx, 880, 0.0, 0.14, 'sawtooth', 0.22, 320);
      playTone(ctx, 660, 0.1, 0.16, 'sawtooth', 0.22, 220);
      playTone(ctx, 440, 0.2, 0.2, 'triangle', 0.25, 110);
      playTone(ctx, 783.99, 0.34, 0.28, 'sine', 0.24);
      return;
    }

    if (shieldBroken) {
      // Crisp armor-crack descending two-tone
      playTone(ctx, 680, 0.0, 0.12, 'sawtooth', 0.2, 340);
      playTone(ctx, 460, 0.09, 0.18, 'triangle', 0.24, 240);
      return;
    }

    if (powerup === 'double') {
      playTone(ctx, 523.25, 0.0, 0.14, 'triangle', 0.24);
      playTone(ctx, 659.25, 0.09, 0.14, 'triangle', 0.24);
      playTone(ctx, 783.99, 0.18, 0.16, 'triangle', 0.26);
      playTone(ctx, 1046.5, 0.27, 0.28, 'sine', 0.28);
      return;
    }

    if (powerup === 'blast') {
      playTone(ctx, 320, 0.0, 0.22, 'sawtooth', 0.2, 85);
      playTone(ctx, 180, 0.05, 0.28, 'triangle', 0.26, 55);
      playTone(ctx, 587.33, 0.22, 0.14, 'triangle', 0.2);
      playTone(ctx, 880.0, 0.32, 0.24, 'sine', 0.22);
      return;
    }

    if (powerup === 'swap') {
      playTone(ctx, 440.0, 0.0, 0.14, 'sine', 0.22);
      playTone(ctx, 659.25, 0.1, 0.14, 'sine', 0.24);
      playTone(ctx, 523.25, 0.2, 0.14, 'sine', 0.22);
      playTone(ctx, 783.99, 0.3, 0.28, 'triangle', 0.26);
      return;
    }

    if (isSteal) {
      playTone(ctx, 587.33, 0.0, 0.12, 'triangle', 0.22);
      playTone(ctx, 739.99, 0.09, 0.12, 'triangle', 0.22);
      playTone(ctx, 880.0, 0.18, 0.22, 'triangle', 0.24);
      return;
    }

    playTone(ctx, 523.25, 0.0, 0.12, 'triangle', 0.2);
    playTone(ctx, 783.99, 0.09, 0.2, 'triangle', 0.22);
  } catch {
    // Ignore audio context errors on restricted devices
  }
}