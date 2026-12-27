/**
 * Offline Web Audio API tone synthesizer for LumaRoom Live Meter deviation alerts.
 * Generates calibrated, non-jarring acoustic chimes without external audio files.
 */

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {
      // Autoplay policies may keep context suspended until user interacts
    });
  }
  return sharedAudioCtx;
}

export function unlockAlertAudio(): void {
  getAudioContext();
}

export function playDeviationTone(
  kind: 'low' | 'high' | 'optimal',
  volume = 0.65
): boolean {
  const ctx = getAudioContext();
  if (!ctx) return false;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }

  const now = ctx.currentTime;
  const clampedVol = Math.max(0.05, Math.min(1, volume)) * 0.22;

  const scheduleNote = (
    freq: number,
    startOffset: number,
    duration: number,
    type: OscillatorType,
    gainScale = 1
  ) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now + startOffset);

    const peak = Math.max(0.001, clampedVol * gainScale);
    gain.gain.setValueAtTime(0.0001, now + startOffset);
    gain.gain.exponentialRampToValueAtTime(peak, now + startOffset + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now + startOffset);
    osc.stop(now + startOffset + duration + 0.02);
  };

  if (kind === 'low') {
    // Calm descending minor-third double chime (C5 -> G4) indicating insufficient illuminance
    scheduleNote(523.25, 0, 0.16, 'sine', 1.0);
    scheduleNote(392.0, 0.14, 0.22, 'triangle', 0.9);
  } else if (kind === 'high') {
    // Crisp ascending alert pair (G5 -> B5) indicating excessive brightness / glare
    scheduleNote(783.99, 0, 0.13, 'sine', 0.95);
    scheduleNote(987.77, 0.12, 0.18, 'sine', 1.0);
  } else {
    // Gentle single harmonic confirmation when returning to target range
    scheduleNote(659.25, 0, 0.18, 'sine', 0.6);
  }

  return true;
}
