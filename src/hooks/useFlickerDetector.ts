import { useCallback, useEffect, useRef, useState } from 'react';
import { ReadingConfidence } from '../types/lighting';

export type FlickerShutterSpeed = '1/1000s' | '1/2000s' | '1/4000s';

export type FlickerSeverity =
  | 'Flicker-Free'
  | 'Low Risk'
  | 'Moderate Flicker'
  | 'Severe PWM Flicker';

export type FlickerSimProfileId = 'dc-clean' | 'ac-120' | 'dimmer-240' | 'pwm-severe';

export interface FlickerSimProfile {
  id: FlickerSimProfileId;
  label: string;
  frequencyHz: number;
  amplitude: number; // 0..0.92 modulation amplitude
  dutyCycle: number; // 1.0 = sine ripple, <1.0 = PWM square pulse
  summary: string;
}

export const FLICKER_SIM_PROFILES: FlickerSimProfile[] = [
  {
    id: 'dc-clean',
    label: 'Flicker-Free DC',
    frequencyHz: 0,
    amplitude: 0.015,
    dutyCycle: 1.0,
    summary: 'Constant-current filtered LED driver',
  },
  {
    id: 'ac-120',
    label: '120Hz Ripple',
    frequencyHz: 120,
    amplitude: 0.14,
    dutyCycle: 1.0,
    summary: 'Mild rectified AC mains ripple',
  },
  {
    id: 'dimmer-240',
    label: '240Hz Dimmed',
    frequencyHz: 240,
    amplitude: 0.30,
    dutyCycle: 0.65,
    summary: 'TRIAC dimmer causing moderate flicker',
  },
  {
    id: 'pwm-severe',
    label: 'Cheap PWM LED',
    frequencyHz: 400,
    amplitude: 0.72,
    dutyCycle: 0.42,
    summary: 'Aggressive low-cost PWM pulsing',
  },
];

export interface FlickerReading {
  modulationPercent: number;
  luminanceVariance: number;
  luminanceStdDev: number;
  flickerIndex: number;
  temporalVariance: number;
  estimatedFrequencyHz: number;
  severity: FlickerSeverity;
  guidance: string;
  confidence: ReadingConfidence;
  manualExposureSupported: boolean;
  waveform: Array<{ idx: number; amp: number }>;
}

const DEFAULT_WAVEFORM = Array.from({ length: 48 }, (_, idx) => ({ idx, amp: 0 }));

function classifyFlicker(modulationPercent: number): {
  severity: FlickerSeverity;
  guidance: string;
} {
  if (modulationPercent < 5) {
    return {
      severity: 'Flicker-Free',
      guidance:
        'Constant-current LED output (<5% modulation). Comfortable for sustained reading, desk work, and sensitive eyes.',
    };
  }
  if (modulationPercent < 15) {
    return {
      severity: 'Low Risk',
      guidance:
        'Mild AC ripple (5–15% modulation). Within low-risk IEEE 1789 bounds for general ambient rooms.',
    };
  }
  if (modulationPercent < 35) {
    return {
      severity: 'Moderate Flicker',
      guidance:
        'Invisible modulation (15–35%) associated with eye fatigue and headaches during prolonged work. Consider a flicker-free bulb.',
    };
  }
  return {
    severity: 'Severe PWM Flicker',
    guidance:
      'Deep invisible pulsing (>35% modulation) from a budget rectifier or PWM dimmer. Swap for a constant-current IEEE 1789 compliant LED.',
  };
}

function analyzeRowProfile(
  rowMeans: number[],
  temporalMeans: number[],
  readoutMs: number
): Omit<FlickerReading, 'manualExposureSupported'> {
  const n = rowMeans.length;
  const globalMean = rowMeans.reduce((a, b) => a + b, 0) / Math.max(1, n);

  const confidence: ReadingConfidence =
    globalMean < 18 ? 'TOO_DARK' : globalMean > 246 ? 'OVEREXPOSED' : 'GOOD';

  // Moving-average linear detrending to remove gradual wall brightness gradients
  const halfWin = Math.max(6, Math.min(36, Math.floor(n / 8)));
  const prefix = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) prefix[i + 1] = prefix[i] + rowMeans[i];

  const detrended: number[] = new Array(n);
  const reconstructed: number[] = new Array(n);
  let varSum = 0;

  for (let i = 0; i < n; i++) {
    const start = Math.max(0, i - halfWin);
    const end = Math.min(n - 1, i + halfWin);
    const localMean = (prefix[end + 1] - prefix[start]) / (end - start + 1);
    const delta = rowMeans[i] - localMean;
    detrended[i] = delta;
    reconstructed[i] = Math.max(0, Math.min(255, globalMean + delta));
    varSum += delta * delta;
  }

  const luminanceVariance = varSum / Math.max(1, n);
  const luminanceStdDev = Math.sqrt(luminanceVariance);

  // Robust 5th/95th percentile Percent Flicker (Modulation Depth)
  const sorted = [...reconstructed].sort((a, b) => a - b);
  const p05 = sorted[Math.floor(n * 0.05)] ?? globalMean;
  const p95 = sorted[Math.floor(n * 0.95)] ?? globalMean;
  const spatialMod = p95 + p05 > 1 ? ((p95 - p05) / (p95 + p05)) * 100 : 0;

  // Temporal frame-to-frame variance
  let temporalVariance = 0;
  if (temporalMeans.length >= 2) {
    const tMean = temporalMeans.reduce((a, b) => a + b, 0) / temporalMeans.length;
    temporalVariance =
      temporalMeans.reduce((acc, v) => acc + (v - tMean) * (v - tMean), 0) /
      temporalMeans.length;
  }
  const temporalMod =
    globalMean > 1 ? ((Math.sqrt(temporalVariance) * 1.4142) / globalMean) * 100 : 0;

  const modulationPercent = Math.max(0, Math.min(100, Math.max(spatialMod, temporalMod)));

  // IEEE 1789 Flicker Index (area above mean / total area)
  let areaAbove = 0;
  let totalArea = 0;
  for (let i = 0; i < n; i++) {
    totalArea += reconstructed[i];
    if (reconstructed[i] > globalMean) areaAbove += reconstructed[i] - globalMean;
  }
  const flickerIndex = totalArea > 1 ? Math.max(0, Math.min(1, areaAbove / totalArea)) : 0;

  // Dominant frequency via upward zero crossings
  const noiseFloor = Math.max(1.8, luminanceStdDev * 0.35);
  let crossings = 0;
  let armed = detrended[0] < -noiseFloor;
  for (let i = 1; i < n - 1; i++) {
    const s = (detrended[i - 1] + detrended[i] + detrended[i + 1]) / 3;
    if (s < -noiseFloor) {
      armed = true;
    } else if (armed && s > noiseFloor) {
      crossings++;
      armed = false;
    }
  }
  const estimatedFrequencyHz =
    crossings > 0 ? Math.max(50, Math.min(2400, Math.round(crossings / (readoutMs / 1000)))) : 0;

  const normScale = Math.max(20, globalMean * 0.38);
  const waveform = Array.from({ length: 48 }, (_, idx) => {
    const start = Math.floor((idx / 48) * n);
    const end = Math.max(start + 1, Math.floor(((idx + 1) / 48) * n));
    let sum = 0;
    for (let j = start; j < end; j++) sum += detrended[j] ?? 0;
    const avg = sum / (end - start);
    return {
      idx,
      amp: Number(Math.max(-1, Math.min(1, avg / normScale)).toFixed(3)),
    };
  });

  const verdict = classifyFlicker(confidence === 'TOO_DARK' ? 0 : modulationPercent);

  return {
    modulationPercent: Number(modulationPercent.toFixed(1)),
    luminanceVariance: Number(luminanceVariance.toFixed(1)),
    luminanceStdDev: Number(luminanceStdDev.toFixed(1)),
    flickerIndex: Number(flickerIndex.toFixed(3)),
    temporalVariance: Number(temporalVariance.toFixed(1)),
    estimatedFrequencyHz,
    severity: verdict.severity,
    guidance: verdict.guidance,
    confidence,
    waveform,
  };
}

export function useFlickerDetector() {
  const [mode, setMode] = useState<'idle' | 'camera' | 'simulator'>('idle');
  const [shutterSpeed, setShutterSpeed] = useState<FlickerShutterSpeed>('1/2000s');
  const [simProfileId, setSimProfileId] = useState<FlickerSimProfileId>('ac-120');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualExposureSupported, setManualExposureSupported] = useState<boolean>(false);
  const [reading, setReading] = useState<FlickerReading>({
    modulationPercent: 0,
    luminanceVariance: 0,
    luminanceStdDev: 0,
    flickerIndex: 0,
    temporalVariance: 0,
    estimatedFrequencyHz: 0,
    severity: 'Flicker-Free',
    guidance: 'Enable camera or run the LED driver simulator to inspect invisible bulb flicker.',
    confidence: 'GOOD',
    manualExposureSupported: false,
    waveform: DEFAULT_WAVEFORM,
  });

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const temporalRef = useRef<number[]>([]);
  const phaseRef = useRef<number>(0);

  const stop = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    temporalRef.current = [];
    setManualExposureSupported(false);
    setMode('idle');
  }, []);

  const applyCameraShutter = useCallback(async (track: MediaStreamTrack, speed: FlickerShutterSpeed) => {
    try {
      const caps = track.getCapabilities?.() as Record<string, unknown> | undefined;
      if (caps && 'exposureMode' in caps && 'exposureTime' in caps) {
        const exposureMs = speed === '1/4000s' ? 0.25 : speed === '1/2000s' ? 0.5 : 1.0;
        await track.applyConstraints({
          advanced: [
            {
              exposureMode: 'manual',
              exposureTime: exposureMs * 10, // WebRTC exposureTime units (100us steps)
            } as MediaTrackConstraintSet,
          ],
        });
        setManualExposureSupported(true);
        return;
      }
    } catch {
      // Browser/device does not expose manual exposureTime via WebRTC; rolling-shutter variance still runs
    }
    setManualExposureSupported(false);
  }, []);

  const startCamera = useCallback(async () => {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera access is unavailable in this browser. Try the LED Driver Simulator instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 60 },
        },
        audio: false,
      });
      streamRef.current = stream;
      temporalRef.current = [];
      const track = stream.getVideoTracks()[0];
      if (track) {
        void applyCameraShutter(track, shutterSpeed);
      }
      setMode('camera');
    } catch {
      setCameraError('Camera permission declined or unavailable. Use the LED Driver Simulator below.');
    }
  }, [applyCameraShutter, shutterSpeed]);

  const startSimulator = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    temporalRef.current = [];
    setCameraError(null);
    setManualExposureSupported(true);
    setMode('simulator');
  }, []);

  // Re-apply manual shutter speed if changed while camera is running
  useEffect(() => {
    if (mode !== 'camera' || !streamRef.current) return;
    const track = streamRef.current.getVideoTracks()[0];
    if (track) void applyCameraShutter(track, shutterSpeed);
  }, [mode, shutterSpeed, applyCameraShutter]);

  // Attach MediaStream to <video> when entering camera mode
  useEffect(() => {
    if (mode === 'camera' && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [mode]);

  // Real-time analysis loop (camera rolling-shutter rows OR simulated driver waveform)
  useEffect(() => {
    if (mode === 'idle') return;

    const timer = window.setInterval(() => {
      const readoutMs = 14.0;

      if (mode === 'camera') {
        const video = videoRef.current;
        if (!video || video.readyState < 2) return;

        if (!canvasRef.current) {
          canvasRef.current = document.createElement('canvas');
        }
        const canvas = canvasRef.current;
        const w = 120;
        const h = 120;
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;

        ctx.drawImage(video, 0, 0, w, h);
        const data = ctx.getImageData(0, 0, w, h).data;

        const startX = Math.floor(w * 0.3);
        const endX = Math.floor(w * 0.7);
        const rowMeans: number[] = new Array(h);
        let frameSum = 0;

        for (let y = 0; y < h; y++) {
          let rSum = 0;
          let cnt = 0;
          for (let x = startX; x < endX; x += 2) {
            const idx = (y * w + x) * 4;
            // BT.601 luminance Y
            const luma = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
            rSum += luma;
            cnt++;
          }
          const m = rSum / Math.max(1, cnt);
          rowMeans[y] = m;
          frameSum += m;
        }

        const frameMean = frameSum / h;
        temporalRef.current = [...temporalRef.current.slice(-19), frameMean];

        const analyzed = analyzeRowProfile(rowMeans, temporalRef.current, readoutMs);
        setReading({
          ...analyzed,
          manualExposureSupported,
        });
      } else {
        // Simulated CMOS rolling-shutter capture of selected LED driver profile
        const profile =
          FLICKER_SIM_PROFILES.find((p) => p.id === simProfileId) ?? FLICKER_SIM_PROFILES[1];
        phaseRef.current += 0.55;
        const shutterGain =
          shutterSpeed === '1/4000s' ? 1.05 : shutterSpeed === '1/2000s' ? 1.0 : 0.88;
        const rows = 96;
        const baseLuma = 152;
        const rowMeans: number[] = new Array(rows);

        for (let i = 0; i < rows; i++) {
          const tSec = (i / rows) * (readoutMs / 1000);
          const jitter = (Math.random() - 0.5) * 2.2;
          let wave = 0;
          if (profile.frequencyHz > 0) {
            const cycle = (tSec * profile.frequencyHz + phaseRef.current * 0.12) % 1;
            if (profile.dutyCycle >= 0.99) {
              wave = Math.sin(cycle * Math.PI * 2);
            } else {
              // Smoothed PWM pulse wave
              wave = cycle < profile.dutyCycle ? 0.85 : -1.0;
            }
          }
          const sample =
            baseLuma + wave * (baseLuma * profile.amplitude * shutterGain) + jitter;
          rowMeans[i] = Math.max(8, Math.min(248, sample));
        }

        const frameMean = rowMeans.reduce((a, b) => a + b, 0) / rows;
        temporalRef.current = [...temporalRef.current.slice(-19), frameMean];

        const analyzed = analyzeRowProfile(rowMeans, temporalRef.current, readoutMs);
        setReading({
          ...analyzed,
          manualExposureSupported: true,
        });
      }
    }, 140);

    return () => window.clearInterval(timer);
  }, [mode, simProfileId, shutterSpeed, manualExposureSupported]);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  return {
    mode,
    videoRef,
    shutterSpeed,
    setShutterSpeed,
    simProfileId,
    setSimProfileId,
    cameraError,
    reading,
    startCamera,
    startSimulator,
    stop,
  };
}
