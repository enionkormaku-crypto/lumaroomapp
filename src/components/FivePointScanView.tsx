import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, Crosshair, RotateCcw, X } from 'lucide-react';
import { LightSensorState } from '../hooks/useLightSensor';
import {
  getEffectiveRoomPreset,
  SCAN_SPOT_TEMPLATES,
  TIME_OF_DAY_PROFILES,
} from '../lib/photometry';
import { SolarSchedule } from '../lib/solar';
import { SpotReading } from '../types/lighting';
import { RoomSetupDraft } from './RoomSetupModal';

interface FivePointScanViewProps {
  draft: RoomSetupDraft;
  sensor: LightSensorState;
  solarSchedule: SolarSchedule;
  onCancel: () => void;
  onComplete: (spots: SpotReading[]) => void;
}

// Realistic corner-dropoff profile multipliers for Demo Sensor mode so users see natural room variation
const SIM_SPOT_FACTORS = [0.76, 0.84, 1.18, 0.68, 0.81];
const CAPTURE_DURATION_MS = 1400;

export const FivePointScanView: React.FC<FivePointScanViewProps> = ({
  draft,
  sensor,
  solarSchedule,
  onCancel,
  onComplete,
}) => {
  const preset = getEffectiveRoomPreset(draft.presetId, draft.timeOfDay, solarSchedule);
  const timeProfile = TIME_OF_DAY_PROFILES[draft.timeOfDay];
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [captured, setCaptured] = useState<SpotReading[]>([]);
  const [isCapturing, setIsCapturing] = useState<boolean>(false);
  const [captureProgress, setCaptureProgress] = useState<number>(0);

  const samplesRef = useRef<number[]>([]);
  const liveLuxRef = useRef<number>(sensor.lux);
  const baseSimLuxRef = useRef<number>(sensor.simulatedBaseLux);

  // Apply gentle spot-specific variation when in simulator mode
  const effectiveLiveLux =
    sensor.source === 'simulator'
      ? Math.max(8, Math.round(sensor.lux * SIM_SPOT_FACTORS[activeIndex]))
      : sensor.lux;

  useEffect(() => {
    liveLuxRef.current = effectiveLiveLux;
  }, [effectiveLiveLux]);

  // Keep reference to starting simulator base lux
  useEffect(() => {
    baseSimLuxRef.current = sensor.simulatedBaseLux;
  }, [sensor.simulatedBaseLux]);

  const currentTemplate = SCAN_SPOT_TEMPLATES[activeIndex];

  const handleCaptureSpot = () => {
    if (isCapturing) return;
    setIsCapturing(true);
    setCaptureProgress(0);
    samplesRef.current = [liveLuxRef.current];

    const startTime = performance.now();
    const samplerId = window.setInterval(() => {
      samplesRef.current.push(liveLuxRef.current);
      const elapsed = performance.now() - startTime;
      setCaptureProgress(Math.min(100, Math.round((elapsed / CAPTURE_DURATION_MS) * 100)));
    }, 90);

    window.setTimeout(() => {
      window.clearInterval(samplerId);
      const samples = samplesRef.current;
      const avg = Math.round(samples.reduce((a, b) => a + b, 0) / Math.max(1, samples.length));

      const nextSpot: SpotReading = {
        ...currentTemplate,
        lux: avg,
        sampleCount: samples.length,
      };

      const updated = [...captured.slice(0, activeIndex), nextSpot];
      setCaptured(updated);
      setIsCapturing(false);
      setCaptureProgress(0);

      if (activeIndex < SCAN_SPOT_TEMPLATES.length - 1) {
        setActiveIndex(activeIndex + 1);
      } else {
        onComplete(updated);
      }
    }, CAPTURE_DURATION_MS);
  };

  const handleRetakePrevious = () => {
    if (isCapturing || activeIndex === 0) return;
    setActiveIndex(activeIndex - 1);
    setCaptured((prev) => prev.slice(0, activeIndex - 1));
  };

  // Floorplan aspect ratio clamped gracefully
  const aspect = Math.max(0.55, Math.min(1.85, draft.lengthM / Math.max(0.5, draft.widthM)));
  const svgW = 360;
  const svgH = Math.round(svgW / aspect);
  const clampedSvgH = Math.max(200, Math.min(310, svgH));

  return (
    <div className="fixed inset-0 z-50 bg-[#F6F7F9] flex flex-col overflow-y-auto">
      {/* Top Progress Bar */}
      <header className="sticky top-0 z-10 bg-white border-b border-[#E2E6EB] px-4 sm:px-6 py-3.5">
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-600 hover:text-[#11161D] hover:bg-slate-100 transition-colors cursor-pointer"
              aria-label="Cancel scan"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[#11161D] truncate">
                {draft.name} · {preset.label} · {timeProfile.label}
              </div>
              <div className="text-xs text-slate-500 font-mono tabular-nums">
                Spot {activeIndex + 1} of 5 · Target {preset.targetLuxMin}–{preset.targetLuxMax} lx
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0" aria-label={`Step ${activeIndex + 1} of 5`}>
            {SCAN_SPOT_TEMPLATES.map((spot, idx) => (
              <div
                key={spot.id}
                className={`h-2 rounded-full transition-all ${
                  idx < captured.length
                    ? 'w-6 bg-emerald-600'
                    : idx === activeIndex
                      ? 'w-8 bg-[#11161D]'
                      : 'w-4 bg-[#DCE2E9]'
                }`}
              />
            ))}
          </div>
        </div>
      </header>

      {/* Main Guided Scan Stage */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Top-Down Visual Floor Guide */}
        <section className="lg:col-span-7 bg-white border border-[#E2E6EB] rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-4">
            <span>Top-down room guide</span>
            <span className="font-mono tabular-nums">
              {draft.lengthM.toFixed(1)} m × {draft.widthM.toFixed(1)} m
            </span>
          </div>

          <div className="flex items-center justify-center bg-[#F8FAFC] border border-[#E2E6EB] rounded-xl p-5 sm:p-7">
            <svg
              viewBox={`0 0 ${svgW} ${clampedSvgH}`}
              className="w-full max-w-[400px] h-auto overflow-visible"
              role="img"
              aria-label={`Room floorplan guide, currently measuring ${currentTemplate.label}`}
            >
              {/* Room architectural outline */}
              <rect
                x="14"
                y="14"
                width={svgW - 28}
                height={clampedSvgH - 28}
                rx="8"
                fill="#FFFFFF"
                stroke="#94A3B8"
                strokeWidth="2"
              />

              {/* Subtle center crosshairs */}
              <line
                x1={svgW / 2}
                y1="14"
                x2={svgW / 2}
                y2={clampedSvgH - 14}
                stroke="#EEF1F4"
                strokeDasharray="4 4"
              />
              <line
                x1="14"
                y1={clampedSvgH / 2}
                x2={svgW - 14}
                y2={clampedSvgH / 2}
                stroke="#EEF1F4"
                strokeDasharray="4 4"
              />

              {/* 5 Measurement Points */}
              {SCAN_SPOT_TEMPLATES.map((spot, idx) => {
                const cx = 14 + (spot.xPercent / 100) * (svgW - 28);
                const cy = 14 + (spot.yPercent / 100) * (clampedSvgH - 28);
                const done = captured[idx];
                const isActive = idx === activeIndex;

                return (
                  <g key={spot.id}>
                    {isActive && (
                      <circle
                        cx={cx}
                        cy={cy}
                        r={24}
                        fill="rgba(217, 119, 6, 0.14)"
                        stroke="#D97706"
                        strokeWidth="1.5"
                      />
                    )}
                    <circle
                      cx={cx}
                      cy={cy}
                      r={16}
                      fill={done ? '#059669' : isActive ? '#11161D' : '#F1F5F9'}
                      stroke={done ? '#059669' : isActive ? '#11161D' : '#CBD5E1'}
                      strokeWidth="2"
                    />
                    <text
                      x={cx}
                      y={cy + 1}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      className={`font-mono text-xs font-semibold ${
                        done || isActive ? 'fill-white' : 'fill-slate-500'
                      }`}
                    >
                      {done ? '✓' : spot.id}
                    </text>

                    <text
                      x={cx}
                      y={cy + 29}
                      textAnchor="middle"
                      className={`font-mono text-[11px] font-medium tabular-nums ${
                        done ? 'fill-emerald-700' : isActive ? 'fill-[#11161D]' : 'fill-slate-400'
                      }`}
                    >
                      {done ? `${done.lux} lx` : spot.shortLabel}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Captured spots summary row */}
          <div className="mt-4 grid grid-cols-5 gap-2 text-center">
            {SCAN_SPOT_TEMPLATES.map((spot, idx) => {
              const rec = captured[idx];
              return (
                <div
                  key={spot.id}
                  className={`py-2 px-1 rounded-lg border text-xs ${
                    rec
                      ? 'border-emerald-200 bg-emerald-50/50 text-emerald-800'
                      : idx === activeIndex
                        ? 'border-[#11161D] bg-slate-50 text-[#11161D]'
                        : 'border-[#EEF1F4] text-slate-400'
                  }`}
                >
                  <div className="text-[10px] truncate">{spot.shortLabel}</div>
                  <div className="font-mono font-semibold tabular-nums mt-0.5">
                    {rec ? `${rec.lux}` : '—'}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Right Live Stabilizer & Capture Controls */}
        <section className="lg:col-span-5 bg-white border border-[#E2E6EB] rounded-2xl p-5 sm:p-6 flex flex-col">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-700">
            <Crosshair className="w-4 h-4 shrink-0" />
            <span>
              Spot {currentTemplate.id} of 5 · {currentTemplate.label}
            </span>
          </div>

          <p className="mt-2.5 text-sm text-slate-700 leading-relaxed">
            {currentTemplate.instruction}
          </p>

          {/* Live Stabilizer Readout */}
          <div className="mt-6 py-5 px-4 rounded-xl bg-[#F8FAFC] border border-[#E2E6EB] text-center">
            <div className="text-xs text-slate-500">
              {isCapturing ? 'Averaging 1.5s sample...' : sensor.isSteady ? 'Sensor steady' : 'Hold device steady'}
            </div>
            <div className="mt-1 flex items-baseline justify-center gap-1.5">
              <span className="font-mono text-4xl sm:text-5xl font-semibold text-[#11161D] tabular-nums">
                {effectiveLiveLux.toLocaleString()}
              </span>
              <span className="font-mono text-sm text-slate-500">lx</span>
            </div>

            {isCapturing && (
              <div className="mt-3.5 h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-amber-600 transition-all duration-100"
                  style={{ width: `${captureProgress}%` }}
                />
              </div>
            )}
          </div>

          {/* Simulator Quick Adjuster during Scan */}
          {sensor.source === 'simulator' && (
            <div className="mt-4 pt-3.5 border-t border-[#EEF1F4]">
              <div className="flex items-center justify-between text-xs mb-1.5">
                <label htmlFor="scan-sim-lux" className="text-slate-500">
                  Demo ambient level
                </label>
                <span className="font-mono text-slate-700 tabular-nums">{effectiveLiveLux} lx</span>
              </div>
              <input
                id="scan-sim-lux"
                type="range"
                min={20}
                max={1200}
                step={5}
                value={sensor.simulatedBaseLux}
                onChange={(e) => sensor.setSimulatedBaseLux(Number(e.target.value))}
                className="luma-slider w-full"
              />
            </div>
          )}

          {/* Action Buttons */}
          <div className="mt-6 space-y-3">
            <button
              type="button"
              onClick={handleCaptureSpot}
              disabled={isCapturing}
              className="w-full min-h-[50px] px-5 py-3 bg-[#11161D] hover:bg-[#1E2733] disabled:opacity-60 text-white text-sm font-semibold rounded-xl flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
            >
              {isCapturing ? (
                <span>Sampling ({captureProgress}%)...</span>
              ) : activeIndex === SCAN_SPOT_TEMPLATES.length - 1 ? (
                <>
                  <Check className="w-4 h-4 shrink-0" />
                  <span>Capture Final Spot &amp; Generate Report</span>
                </>
              ) : (
                <span>Capture {currentTemplate.shortLabel}</span>
              )}
            </button>

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={handleRetakePrevious}
                disabled={activeIndex === 0 || isCapturing}
                className="min-h-[40px] px-2 text-xs font-medium text-slate-600 hover:text-[#11161D] disabled:opacity-40 flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Retake Previous</span>
              </button>

              <button
                type="button"
                onClick={onCancel}
                className="min-h-[40px] px-2 text-xs font-medium text-slate-500 hover:text-[#11161D] flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Exit Scan</span>
              </button>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};
