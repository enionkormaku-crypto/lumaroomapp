import React, { useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Lock,
  Pin,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Thermometer,
  VideoOff,
  Zap,
} from 'lucide-react';
import { useKelvinCamera } from '../hooks/useKelvinCamera';
import {
  evaluateColorClash,
  kelvinToRgbCss,
} from '../lib/photometry';
import { PaywallTrigger, PinnedFixture } from '../types/lighting';
import { LedFlickerPanel } from './LedFlickerPanel';

interface ColorClashViewProps {
  kelvinOffset: number;
  proUnlocked: boolean;
  onTriggerPaywall: (trigger: PaywallTrigger) => void;
}

const LAMP_PRESETS = [
  { label: '2700K Warm Lamp', kelvin: 2700 },
  { label: '3000K Soft White', kelvin: 3000 },
  { label: '4000K Neutral LED', kelvin: 4000 },
  { label: '5000K Daylight', kelvin: 5000 },
  { label: '6500K Shop Light', kelvin: 6500 },
];

export const ColorClashView: React.FC<ColorClashViewProps> = ({
  kelvinOffset,
  proUnlocked,
  onTriggerPaywall,
}) => {
  const [toolMode, setToolMode] = useState<'color' | 'flicker'>('color');
  const cam = useKelvinCamera(kelvinOffset);
  const [fixtureA, setFixtureA] = useState<PinnedFixture | null>(null);
  const [fixtureB, setFixtureB] = useState<PinnedFixture | null>(null);

  const normalizedPos = Math.max(
    0,
    Math.min(100, ((cam.reading.kelvin - 2000) / (6500 - 2000)) * 100)
  );

  const clashResult =
    fixtureA && fixtureB ? evaluateColorClash(fixtureA.kelvin, fixtureB.kelvin) : null;

  const handlePinA = () => {
    setFixtureA({
      label: 'Fixture A',
      kelvin: cam.reading.kelvin,
      colorLabel: cam.reading.label,
      pinnedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    });
  };

  const handlePinB = () => {
    if (!proUnlocked) {
      onTriggerPaywall('color_clash');
      return;
    }
    setFixtureB({
      label: 'Fixture B',
      kelvin: cam.reading.kelvin,
      colorLabel: cam.reading.label,
      pinnedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    });
  };

  const handleClearPins = () => {
    setFixtureA(null);
    setFixtureB(null);
  };

  const handleSwitchMode = (next: 'color' | 'flicker') => {
    if (next === toolMode) return;
    if (next === 'flicker' && cam.mode !== 'idle') {
      cam.stop();
    }
    setToolMode(next);
  };

  return (
    <div className="space-y-5">
      {/* Optical Instrument Mode Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-grid grid-cols-2 gap-1 p-1 bg-white border border-[#E2E6EB] rounded-xl w-full sm:w-auto">
          <button
            type="button"
            onClick={() => handleSwitchMode('color')}
            className={`min-h-[40px] px-4 py-1.5 text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
              toolMode === 'color'
                ? 'bg-[#11161D] text-white'
                : 'text-slate-600 hover:text-[#11161D]'
            }`}
          >
            <Thermometer className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Color Temp (K)</span>
          </button>
          <button
            type="button"
            onClick={() => handleSwitchMode('flicker')}
            className={`min-h-[40px] px-4 py-1.5 text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
              toolMode === 'flicker'
                ? 'bg-[#11161D] text-white'
                : 'text-slate-600 hover:text-[#11161D]'
            }`}
          >
            <Zap className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>LED Flicker</span>
          </button>
        </div>

        <p className="text-xs text-slate-500">
          {toolMode === 'color'
            ? 'McCamy chromaticity Kelvin estimator · Center 10% ROI'
            : 'Fast-shutter rolling-shutter scan · Detrended luminance variance'}
        </p>
      </div>

      {toolMode === 'flicker' ? (
        <LedFlickerPanel proUnlocked={proUnlocked} onTriggerPaywall={onTriggerPaywall} />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
      {/* Left: Camera Viewfinder / Surface Photometer */}
      <section className="lg:col-span-7 bg-white border border-[#E2E6EB] rounded-2xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-[#EEF1F4] flex items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold text-[#11161D]">Color-Clash Detector</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Compare two fixtures in the same room to spot mismatched warm and cool bulbs
            </p>
          </div>
          {cam.mode !== 'idle' && (
            <button
              type="button"
              onClick={cam.stop}
              className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#E2E6EB] text-xs font-medium text-slate-600 hover:text-[#11161D] hover:bg-slate-50 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <VideoOff className="w-3.5 h-3.5" />
              <span>Stop</span>
            </button>
          )}
        </div>

        {/* Viewfinder Container */}
        {cam.mode === 'idle' ? (
          <div className="p-6 sm:p-10 text-center flex flex-col items-center justify-center min-h-[340px] bg-[#FAFBFD]">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-[#11161D] flex items-center justify-center mb-4">
              <Camera className="w-6 h-6" />
            </div>
            <h2 className="text-base font-semibold text-[#11161D]">
              On-Device Color Temperature Meter
            </h2>
            <p className="mt-2 text-sm text-slate-600 max-w-md leading-relaxed">
              Camera is used strictly on-device to estimate Kelvin using McCamy&apos;s chromaticity formula over the center 10% frame. Zero photos are saved or uploaded.
            </p>

            <div className="mt-3 flex items-center gap-1.5 text-xs text-emerald-700 font-medium">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>100% offline · No cloud processing</span>
            </div>

            {cam.cameraError && (
              <p className="mt-4 text-xs text-amber-700 max-w-md">{cam.cameraError}</p>
            )}

            <div className="mt-6 flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
              <button
                type="button"
                onClick={cam.startCamera}
                className="w-full sm:w-auto min-h-[46px] px-6 py-2.5 bg-[#11161D] hover:bg-[#1E2733] text-white text-sm font-semibold rounded-xl flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Camera className="w-4 h-4 shrink-0" />
                <span>Enable Camera</span>
              </button>

              <button
                type="button"
                onClick={cam.startSimulator}
                className="w-full sm:w-auto min-h-[46px] px-5 py-2.5 bg-white border border-[#D4DBE3] hover:bg-slate-50 text-[#11161D] text-sm font-semibold rounded-xl flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Sliders className="w-4 h-4 shrink-0" />
                <span>Use Lamp Simulator</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="relative bg-[#0E1319] aspect-[4/3] w-full overflow-hidden flex items-center justify-center">
            {cam.mode === 'camera' ? (
              <video
                ref={cam.videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover"
              />
            ) : (
              /* Simulated lit white wall swatch canvas */
              <div
                className="w-full h-full transition-colors duration-200 relative"
                style={{
                  background: `radial-gradient(circle at 50% 45%, ${kelvinToRgbCss(cam.reading.kelvin)} 0%, rgba(17,22,29,0.55) 100%)`,
                }}
              >
                <div className="absolute inset-0 bg-gradient-to-b from-black/25 via-transparent to-black/50" />
              </div>
            )}

            {/* Centered 10% ROI Crosshair Reticle */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="w-24 h-24 sm:w-28 sm:h-28 relative border border-white/85 rounded-xl shadow-[0_0_0_9999px_rgba(0,0,0,0.22)]">
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-white" />
                <div className="absolute -top-1 -left-1 w-3 h-3 border-t-2 border-l-2 border-amber-400 rounded-tl-sm" />
                <div className="absolute -top-1 -right-1 w-3 h-3 border-t-2 border-r-2 border-amber-400 rounded-tr-sm" />
                <div className="absolute -bottom-1 -left-1 w-3 h-3 border-b-2 border-l-2 border-amber-400 rounded-bl-sm" />
                <div className="absolute -bottom-1 -right-1 w-3 h-3 border-b-2 border-r-2 border-amber-400 rounded-br-sm" />
              </div>
            </div>

            {/* Bottom Scrim Tip & Confidence */}
            <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-black/80 via-black/45 to-transparent flex items-end justify-between gap-3">
              <p className="text-xs text-white/90">
                {cam.mode === 'camera'
                  ? 'Point at a plain white wall or sheet of paper lit by the fixture.'
                  : 'Simulating white surface illuminated by the selected bulb.'}
              </p>
              <span
                className={`text-xs font-mono font-medium whitespace-nowrap shrink-0 ${
                  cam.reading.confidence === 'GOOD' ? 'text-emerald-300' : 'text-amber-300'
                }`}
              >
                {cam.reading.confidence === 'GOOD'
                  ? 'Good exposure'
                  : cam.reading.confidence === 'TOO_DARK'
                    ? 'Too dark'
                    : 'Overexposed'}
              </span>
            </div>
          </div>
        )}

        {/* Simulator Lamp Controls when in Simulator Mode */}
        {cam.mode === 'simulator' && (
          <div className="p-5 bg-white border-t border-[#EEF1F4] space-y-3">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="sim-kelvin-slider" className="font-medium text-slate-700">
                Test fixture color temperature
              </label>
              <span className="font-mono font-semibold text-[#11161D] tabular-nums">
                {cam.simulatedKelvin.toLocaleString()} K
              </span>
            </div>
            <input
              id="sim-kelvin-slider"
              type="range"
              min={2000}
              max={6500}
              step={50}
              value={cam.simulatedKelvin}
              onChange={(e) => cam.setSimulatedKelvin(Number(e.target.value))}
              className="luma-slider w-full"
            />
            <div className="flex flex-wrap gap-1.5">
              {LAMP_PRESETS.map((lp) => (
                <button
                  key={lp.kelvin}
                  type="button"
                  onClick={() => cam.setSimulatedKelvin(lp.kelvin)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                    Math.abs(cam.simulatedKelvin - lp.kelvin) <= 75
                      ? 'border-[#11161D] bg-[#11161D] text-white'
                      : 'border-[#E2E6EB] bg-white text-slate-600 hover:border-slate-300'
                  }`}
                >
                  {lp.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Right: Live Kelvin Readout + Fixture A / B Comparison */}
      <aside className="lg:col-span-5 space-y-5">
        {/* Live Kelvin Meter Card */}
        <section className="bg-white border border-[#E2E6EB] rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Live Color Temperature</span>
            <span>{cam.mode === 'idle' ? 'Preview ready' : cam.mode === 'camera' ? 'Live camera' : 'Lamp simulator'}</span>
          </div>

          <div className="mt-3 flex items-baseline justify-between gap-3">
            <div className="flex items-baseline gap-1.5">
              <span className="font-mono text-4xl sm:text-5xl font-semibold text-[#11161D] tabular-nums">
                {cam.reading.kelvin.toLocaleString()}
              </span>
              <span className="font-mono text-base text-slate-500">K</span>
            </div>

            <div className="flex items-center gap-2 text-right">
              <span
                className="w-4 h-4 rounded-full border border-black/15 shrink-0"
                style={{ backgroundColor: kelvinToRgbCss(cam.reading.kelvin) }}
                aria-hidden="true"
              />
              <span className="text-sm font-semibold text-[#11161D]">{cam.reading.label}</span>
            </div>
          </div>

          {/* 2000K -> 6500K Blackbody Spectrum Bar */}
          <div className="mt-5">
            <div
              className="h-3 w-full rounded-full relative border border-black/10"
              style={{
                background:
                  'linear-gradient(90deg, #FF9329 0%, #FFB969 22%, #FFE1B8 45%, #FFF8EE 66%, #E3F0FF 86%, #C5E0FF 100%)',
              }}
            >
              <div
                className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-5 rounded-md bg-[#11161D] border-2 border-white shadow-sm transition-all duration-150"
                style={{ left: `${normalizedPos}%` }}
                aria-hidden="true"
              />
            </div>
            <div className="mt-1.5 flex justify-between font-mono text-[11px] text-slate-400 tabular-nums">
              <span>2000K</span>
              <span>3000K</span>
              <span>4000K</span>
              <span>5000K</span>
              <span>6500K</span>
            </div>
          </div>

          {/* Pin Actions */}
          <div className="mt-6 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={handlePinA}
              disabled={cam.mode === 'idle'}
              className="min-h-[46px] px-3.5 py-2.5 bg-[#11161D] hover:bg-[#1E2733] disabled:opacity-45 text-white text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Pin className="w-3.5 h-3.5 shrink-0" />
              <span>Pin Fixture A</span>
            </button>

            <button
              type="button"
              onClick={handlePinB}
              disabled={cam.mode === 'idle'}
              className="min-h-[46px] px-3.5 py-2.5 bg-white border border-[#D4DBE3] hover:bg-slate-50 disabled:opacity-45 text-[#11161D] text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              {proUnlocked ? (
                <Pin className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              )}
              <span>Pin Fixture B</span>
            </button>
          </div>
          {cam.mode === 'idle' && (
            <p className="mt-2.5 text-xs text-slate-500 text-center">
              Start Camera or Lamp Simulator first to pin readings.
            </p>
          )}
        </section>

        {/* Fixture Comparison Result Card */}
        <section className="bg-white border border-[#E2E6EB] rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-[#11161D]">Fixture Comparison</h2>
            {(fixtureA || fixtureB) && (
              <button
                type="button"
                onClick={handleClearPins}
                className="text-xs font-medium text-slate-500 hover:text-[#11161D] flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Clear</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#EEF1F4]">
              <div className="text-[11px] text-slate-500">Fixture A (e.g. Lamp)</div>
              {fixtureA ? (
                <div className="mt-1.5">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-3 h-3 rounded-full border border-black/15 shrink-0"
                      style={{ backgroundColor: kelvinToRgbCss(fixtureA.kelvin) }}
                    />
                    <span className="font-mono text-lg font-semibold text-[#11161D] tabular-nums">
                      {fixtureA.kelvin.toLocaleString()} K
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5">{fixtureA.colorLabel}</div>
                </div>
              ) : (
                <div className="mt-2 text-xs text-slate-400">Not pinned yet</div>
              )}
            </div>

            <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#EEF1F4]">
              <div className="text-[11px] text-slate-500">Fixture B (e.g. Ceiling)</div>
              {fixtureB ? (
                <div className="mt-1.5">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-3 h-3 rounded-full border border-black/15 shrink-0"
                      style={{ backgroundColor: kelvinToRgbCss(fixtureB.kelvin) }}
                    />
                    <span className="font-mono text-lg font-semibold text-[#11161D] tabular-nums">
                      {fixtureB.kelvin.toLocaleString()} K
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5">{fixtureB.colorLabel}</div>
                </div>
              ) : (
                <div className="mt-2 text-xs text-slate-400">
                  {proUnlocked ? 'Not pinned yet' : 'Pro comparison slot'}
                </div>
              )}
            </div>
          </div>

          {/* Comparison Verdict */}
          {clashResult ? (
            <div
              className={`mt-4 p-4 rounded-xl border ${
                clashResult.severity === 'Harmonious'
                  ? 'bg-emerald-50/75 border-emerald-200'
                  : clashResult.severity === 'Noticeable Shift'
                    ? 'bg-amber-50/75 border-amber-200'
                    : 'bg-rose-50/80 border-rose-200'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {clashResult.severity === 'Harmonious' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
                ) : (
                  <AlertTriangle
                    className={`w-4 h-4 mt-0.5 shrink-0 ${
                      clashResult.severity === 'Color Clash' ? 'text-rose-700' : 'text-amber-700'
                    }`}
                  />
                )}
                <div>
                  <div
                    className={`text-sm font-semibold ${
                      clashResult.severity === 'Harmonious'
                        ? 'text-emerald-900'
                        : clashResult.severity === 'Color Clash'
                          ? 'text-rose-900'
                          : 'text-amber-900'
                    }`}
                  >
                    {clashResult.headline}
                  </div>
                  <p className="mt-1 text-xs text-slate-700 leading-relaxed">
                    {clashResult.advice}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <p className="mt-4 text-xs text-slate-500 leading-relaxed">
              Pin two light sources in the same room—such as a desk lamp and an overhead ceiling fixture—to check whether their Kelvin ratings clash.
            </p>
          )}
        </section>
      </aside>
        </div>
      )}
    </div>
  );
};
