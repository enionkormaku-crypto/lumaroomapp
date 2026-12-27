import { useCallback, useEffect, useRef, useState } from 'react';
import { CalibrationSettings, SensorSource } from '../types/lighting';

interface AmbientLightSensorInstance {
  illuminance: number | null;
  start: () => void;
  stop: () => void;
  addEventListener: (event: string, cb: () => void) => void;
  removeEventListener: (event: string, cb: () => void) => void;
}

declare global {
  interface Window {
    AmbientLightSensor?: new (options?: { frequency?: number }) => AmbientLightSensorInstance;
  }
}

export interface LightSensorState {
  rawLux: number;
  lux: number;
  minLux: number;
  maxLux: number;
  avgLux: number;
  isSteady: boolean;
  history: number[];
  source: SensorSource;
  alsAvailable: boolean;
  cameraActive: boolean;
  cameraError: string | null;
  simulatedBaseLux: number;
  setSimulatedBaseLux: (val: number) => void;
  setSource: (source: SensorSource) => void;
  resetStats: () => void;
}

const SMOOTHING_ALPHA = 0.24;
const MAX_HISTORY = 44;

export function useLightSensor(calibration: CalibrationSettings): LightSensorState {
  const alsSupported = typeof window !== 'undefined' && typeof window.AmbientLightSensor === 'function';

  const [source, setSourceState] = useState<SensorSource>(alsSupported ? 'als' : 'simulator');
  const [simulatedBaseLux, setSimulatedBaseLux] = useState<number>(185);
  const [rawLux, setRawLux] = useState<number>(185);
  const [history, setHistory] = useState<number[]>(() =>
    Array.from({ length: 24 }, (_, i) => Math.round(185 + Math.sin(i * 0.45) * 4))
  );
  const [minLux, setMinLux] = useState<number>(185);
  const [maxLux, setMaxLux] = useState<number>(185);
  const [avgLux, setAvgLux] = useState<number>(185);
  const [isSteady, setIsSteady] = useState<boolean>(true);
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const smoothedRef = useRef<number>(185);
  const statsRef = useRef({ min: Infinity, max: -Infinity, sum: 0, count: 0 });
  const recentWindowRef = useRef<number[]>([]);
  const baseLuxRef = useRef<number>(simulatedBaseLux);
  const multiplierRef = useRef<number>(calibration.luxMultiplier);

  useEffect(() => {
    baseLuxRef.current = simulatedBaseLux;
  }, [simulatedBaseLux]);

  useEffect(() => {
    multiplierRef.current = calibration.luxMultiplier;
  }, [calibration.luxMultiplier]);

  const pushSample = useCallback((incomingRaw: number) => {
    const safeRaw = Math.max(0, Math.min(10000, incomingRaw));
    const prev = smoothedRef.current;
    const nextSmoothed = prev + SMOOTHING_ALPHA * (safeRaw - prev);
    smoothedRef.current = nextSmoothed;

    const calibrated = Math.round(nextSmoothed * multiplierRef.current);
    setRawLux(Math.round(nextSmoothed));

    const stats = statsRef.current;
    stats.min = Math.min(stats.min, calibrated);
    stats.max = Math.max(stats.max, calibrated);
    stats.sum += calibrated;
    stats.count += 1;

    setMinLux(stats.min === Infinity ? calibrated : stats.min);
    setMaxLux(stats.max === -Infinity ? calibrated : stats.max);
    setAvgLux(Math.round(stats.sum / stats.count));

    const win = recentWindowRef.current;
    win.push(calibrated);
    if (win.length > 6) win.shift();
    if (win.length >= 4) {
      const wMin = Math.min(...win);
      const wMax = Math.max(...win);
      const tolerance = Math.max(12, calibrated * 0.08);
      setIsSteady(wMax - wMin <= tolerance);
    }

    setHistory((prevHist) => {
      const next = [...prevHist, calibrated];
      return next.length > MAX_HISTORY ? next.slice(next.length - MAX_HISTORY) : next;
    });
  }, []);

  const resetStats = useCallback(() => {
    const currentCalibrated = Math.round(smoothedRef.current * multiplierRef.current);
    statsRef.current = {
      min: currentCalibrated,
      max: currentCalibrated,
      sum: currentCalibrated,
      count: 1,
    };
    setMinLux(currentCalibrated);
    setMaxLux(currentCalibrated);
    setAvgLux(currentCalibrated);
    setHistory([currentCalibrated]);
  }, []);

  // Re-initialize stats cleanly when multiplier changes significantly
  useEffect(() => {
    const currentCalibrated = Math.round(smoothedRef.current * calibration.luxMultiplier);
    setHistory((prev) => (prev.length ? [...prev.slice(0, -1), currentCalibrated] : [currentCalibrated]));
  }, [calibration.luxMultiplier]);

  // 1. Hardware AmbientLightSensor mode
  useEffect(() => {
    if (source !== 'als') return;
    if (!window.AmbientLightSensor) {
      setSourceState('simulator');
      return;
    }

    let sensor: AmbientLightSensorInstance | null = null;
    try {
      sensor = new window.AmbientLightSensor({ frequency: 5 });
      const handleReading = () => {
        if (sensor && typeof sensor.illuminance === 'number') {
          pushSample(sensor.illuminance);
        }
      };
      const handleError = () => {
        setSourceState('simulator');
      };
      sensor.addEventListener('reading', handleReading);
      sensor.addEventListener('error', handleError);
      sensor.start();

      return () => {
        if (sensor) {
          sensor.removeEventListener('reading', handleReading);
          sensor.removeEventListener('error', handleError);
          try {
            sensor.stop();
          } catch {
            // Ignore stop error
          }
        }
      };
    } catch {
      setSourceState('simulator');
    }
  }, [source, pushSample]);

  // 2. Camera Photometer mode (estimates illuminance from center ROI luma)
  useEffect(() => {
    if (source !== 'camera') {
      setCameraActive(false);
      return;
    }

    let cancelled = false;
    let stream: MediaStream | null = null;
    let timerId: number | null = null;

    const startCameraMeter = async () => {
      setCameraError(null);
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Camera API is unavailable in this browser. Switched to Demo Sensor.');
        setSourceState('simulator');
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 320 }, height: { ideal: 240 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        const video = document.createElement('video');
        video.srcObject = stream;
        video.muted = true;
        video.playsInline = true;
        await video.play();

        const canvas = document.createElement('canvas');
        canvas.width = 64;
        canvas.height = 48;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) throw new Error('Canvas context unavailable');

        setCameraActive(true);

        timerId = window.setInterval(() => {
          if (video.readyState < 2) return;
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const frame = ctx.getImageData(16, 12, 32, 24).data;
          let sumLuma = 0;
          const pixels = frame.length / 4;
          for (let i = 0; i < frame.length; i += 4) {
            sumLuma += 0.2126 * frame[i] + 0.7152 * frame[i + 1] + 0.0722 * frame[i + 2];
          }
          const avgLuma = sumLuma / pixels; // 0..255
          // Approximate indoor lux mapping (non-linear response curve)
          const estLux = Math.round(Math.pow(avgLuma / 255, 2.05) * 1250);
          pushSample(estLux);
        }, 250);
      } catch {
        if (!cancelled) {
          setCameraError('Camera permission denied or no camera found. Using Demo Sensor.');
          setSourceState('simulator');
        }
      }
    };

    startCameraMeter();

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearInterval(timerId);
      if (stream) stream.getTracks().forEach((t) => t.stop());
      setCameraActive(false);
    };
  }, [source, pushSample]);

  // 3. Interactive Demo Sensor mode (organic subtle ambient drift)
  useEffect(() => {
    if (source !== 'simulator') return;
    let tick = 0;
    const interval = window.setInterval(() => {
      tick += 1;
      const base = baseLuxRef.current;
      const organicWave = Math.sin(tick * 0.55) * Math.max(1.5, base * 0.018);
      const jitter = (Math.random() - 0.5) * Math.max(2, base * 0.02);
      pushSample(Math.max(1, base + organicWave + jitter));
    }, 260);

    return () => window.clearInterval(interval);
  }, [source, pushSample]);

  const setSource = useCallback((next: SensorSource) => {
    setCameraError(null);
    setSourceState(next);
  }, []);

  const lux = Math.round(rawLux * calibration.luxMultiplier);

  return {
    rawLux,
    lux,
    minLux,
    maxLux,
    avgLux,
    isSteady,
    history,
    source,
    alsAvailable: alsSupported,
    cameraActive,
    cameraError,
    simulatedBaseLux,
    setSimulatedBaseLux,
    setSource,
    resetStats,
  };
}
