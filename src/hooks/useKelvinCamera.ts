import { useCallback, useEffect, useRef, useState } from 'react';
import { kelvinToLabel, kelvinToRgb, srgbToKelvin } from '../lib/photometry';
import { KelvinReading, ReadingConfidence } from '../types/lighting';

export type KelvinMode = 'idle' | 'camera' | 'simulator';

export interface KelvinCameraState {
  mode: KelvinMode;
  reading: KelvinReading;
  cameraError: string | null;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  simulatedKelvin: number;
  setSimulatedKelvin: (k: number) => void;
  startCamera: () => Promise<void>;
  startSimulator: () => void;
  stop: () => void;
}

const SMOOTHING_ALPHA = 0.25;

export function useKelvinCamera(kelvinOffset: number): KelvinCameraState {
  const [mode, setMode] = useState<KelvinMode>('idle');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [simulatedKelvin, setSimulatedKelvin] = useState<number>(2850);
  const [reading, setReading] = useState<KelvinReading>(() => {
    const k = Math.max(1800, Math.min(10000, 2850 + kelvinOffset));
    return {
      kelvin: k,
      confidence: 'GOOD',
      label: kelvinToLabel(k),
      avgLuma: 148,
      rgb: kelvinToRgb(k),
    };
  });

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const smoothedKelvinRef = useRef<number>(-1);
  const offsetRef = useRef<number>(kelvinOffset);
  const simKelvinRef = useRef<number>(simulatedKelvin);

  useEffect(() => {
    offsetRef.current = kelvinOffset;
  }, [kelvinOffset]);

  useEffect(() => {
    simKelvinRef.current = simulatedKelvin;
  }, [simulatedKelvin]);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const stop = useCallback(() => {
    stopStream();
    smoothedKelvinRef.current = -1;
    setMode('idle');
  }, [stopStream]);

  const startCamera = useCallback(async () => {
    setCameraError(null);
    stopStream();

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera access is not supported in this browser. Try Lamp Simulator mode below.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
        audio: false,
      });
      streamRef.current = stream;
      smoothedKelvinRef.current = -1;
      setMode('camera');
    } catch {
      setCameraError('Camera access was blocked or no camera is connected. You can use Lamp Simulator mode instead.');
    }
  }, [stopStream]);

  const startSimulator = useCallback(() => {
    setCameraError(null);
    stopStream();
    smoothedKelvinRef.current = simKelvinRef.current;
    setMode('simulator');
  }, [stopStream]);

  // Attach MediaStream to <video> element and sample center 10% x 10% ROI at ~4Hz
  useEffect(() => {
    if (mode !== 'camera') return;
    const video = videoRef.current;
    const stream = streamRef.current;
    if (!video || !stream) return;

    video.srcObject = stream;
    video.muted = true;
    video.playsInline = true;
    video.play().catch(() => {});

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    const interval = window.setInterval(() => {
      if (!ctx || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) return;

      const w = Math.min(320, video.videoWidth);
      const h = Math.min(240, video.videoHeight);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }

      ctx.drawImage(video, 0, 0, w, h);

      // Center 10% x 10% Region of Interest
      const roiW = Math.max(8, Math.floor(w * 0.1));
      const roiH = Math.max(8, Math.floor(h * 0.1));
      const startX = Math.floor((w - roiW) / 2);
      const startY = Math.floor((h - roiH) / 2);

      const data = ctx.getImageData(startX, startY, roiW, roiH).data;
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let sumY = 0;
      let count = 0;

      for (let i = 0; i < data.length; i += 8) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        sumR += r;
        sumG += g;
        sumB += b;
        sumY += 0.299 * r + 0.587 * g + 0.114 * b;
        count += 1;
      }

      if (count === 0) return;

      const avgR = sumR / count;
      const avgG = sumG / count;
      const avgB = sumB / count;
      const avgY = sumY / count;

      const confidence: ReadingConfidence =
        avgY < 20 ? 'TOO_DARK' : avgY > 245 ? 'OVEREXPOSED' : 'GOOD';

      const rawK = srgbToKelvin(avgR, avgG, avgB) + offsetRef.current;
      const clampedK = Math.max(1800, Math.min(10000, rawK));

      smoothedKelvinRef.current =
        smoothedKelvinRef.current < 0
          ? clampedK
          : smoothedKelvinRef.current + SMOOTHING_ALPHA * (clampedK - smoothedKelvinRef.current);

      const finalK = Math.round(smoothedKelvinRef.current);
      setReading({
        kelvin: finalK,
        confidence,
        label: kelvinToLabel(finalK),
        avgLuma: Math.round(avgY),
        rgb: [Math.round(avgR), Math.round(avgG), Math.round(avgB)],
      });
    }, 250);

    return () => {
      window.clearInterval(interval);
    };
  }, [mode]);

  // Simulator mode updates smoothly with tiny organic drift
  useEffect(() => {
    if (mode !== 'simulator') return;
    let tick = 0;
    const interval = window.setInterval(() => {
      tick += 1;
      const drift = Math.sin(tick * 0.6) * 18 + (Math.random() - 0.5) * 16;
      const target = Math.max(1800, Math.min(10000, simKelvinRef.current + offsetRef.current + drift));
      smoothedKelvinRef.current =
        smoothedKelvinRef.current < 0
          ? target
          : smoothedKelvinRef.current + 0.35 * (target - smoothedKelvinRef.current);
      const finalK = Math.round(smoothedKelvinRef.current);
      setReading({
        kelvin: finalK,
        confidence: 'GOOD',
        label: kelvinToLabel(finalK),
        avgLuma: 158,
        rgb: kelvinToRgb(finalK),
      });
    }, 250);

    return () => window.clearInterval(interval);
  }, [mode]);

  useEffect(() => {
    return () => {
      stopStream();
    };
  }, [stopStream]);

  return {
    mode,
    reading,
    cameraError,
    videoRef,
    simulatedKelvin,
    setSimulatedKelvin,
    startCamera,
    startSimulator,
    stop,
  };
}
