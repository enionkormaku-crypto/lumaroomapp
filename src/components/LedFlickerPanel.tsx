import React from 'react';
import {
  Activity,
  AlertTriangle,
  Camera,
  CheckCircle2,
  Lock,
  ShieldCheck,
  Sliders,
  VideoOff,
  Zap,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  ReferenceLine,
  ResponsiveContainer,
  YAxis,
} from 'recharts';
import {
  FLICKER_SIM_PROFILES,
  FlickerShutterSpeed,
  useFlickerDetector,
} from '../hooks/useFlickerDetector';
import { PaywallTrigger } from '../types/lighting';

interface LedFlickerPanelProps {
  proUnlocked: boolean;
  onTriggerPaywall: (trigger: PaywallTrigger) => void;
}

const SHUTTER_SPEEDS: FlickerShutterSpeed[] = ['1/1000s', '1/2000s', '1/4000s'];

export const LedFlickerPanel: React.FC<LedFlickerPanelProps> = ({
  proUnlocked,
  onTriggerPaywall,
}) => {
  const flicker = useFlickerDetector();
  const { reading } = flicker;

  const severityTone =
    reading.severity === 'Flicker-Free'
      ? {
          stroke: '#059669',
          text: 'text-emerald-700',
          banner: 'bg-emerald-50/75 border-emerald-200',
        }
      : reading.severity === 'Low Risk'
        ? {
            stroke: '#D97706',
            text: 'text-amber-700',
            banner: 'bg-amber-50/75 border-amber-200',
          }
        : reading.severity === 'Moderate Flicker'
          ? {
              stroke: '#EA580C',
              text: 'text-orange-700',
              banner: 'bg-orange-50/75 border-orange-200',
            }
          : {
              stroke: '#DC2626',
              text: 'text-rose-700',
              banner: 'bg-rose-50/80 border-rose-200',
            };

  const activeSimProfile =
    FLICKER_SIM_PROFILES.find((p) => p.id === flicker.simProfileId) ?? FLICKER_SIM_PROFILES[1];

  // Visual rolling-shutter banding intensity for simulator preview
  const bandOpacity = Math.min(0.65, activeSimProfile.amplitude * 0.85);
  const bandSpacingPx =
    activeSimProfile.frequencyHz <= 0
      ? 999
      : Math.max(12, Math.round(4800 / activeSimProfile.frequencyHz));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
      {/* Left: Fast-Shutter Viewfinder & Rolling-Shutter Banding Preview */}
      <section className="lg:col-span-7 bg-white border border-[#E2E6EB] rounded-2xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-[#EEF1F4] flex items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold text-[#11161D]">Invisible LED Flicker Detector</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Fast-shutter rolling-shutter scan for 100Hz–2kHz LED driver ripple &amp; PWM modulation
            </p>
          </div>
          {flicker.mode !== 'idle' && (
            <button
              type="button"
              onClick={flicker.stop}
              className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#E2E6EB] text-xs font-medium text-slate-600 hover:text-[#11161D] hover:bg-slate-50 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <VideoOff className="w-3.5 h-3.5" />
              <span>Stop</span>
            </button>
          )}
        </div>

        {/* Viewfinder */}
        {flicker.mode === 'idle' ? (
          <div className="p-6 sm:p-10 text-center flex flex-col items-center justify-center min-h-[340px] bg-[#FAFBFD]">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-[#11161D] flex items-center justify-center mb-4">
              <Zap className="w-6 h-6" />
            </div>
            <h2 className="text-base font-semibold text-[#11161D]">
              Fast-Shutter Luminance Variance Analyzer
            </h2>
            <p className="mt-2 text-sm text-slate-600 max-w-md leading-relaxed">
              Point at an LED bulb or lit wall. Locking a fast shutter ({flicker.shutterSpeed}) resolves invisible PWM flicker into horizontal luminance bands measured strictly on-device.
            </p>

            <div className="mt-3 flex items-center gap-1.5 text-xs text-emerald-700 font-medium">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>100% offline · IEEE 1789 modulation analysis</span>
            </div>

            {flicker.cameraError && (
              <p className="mt-4 text-xs text-amber-700 max-w-md">{flicker.cameraError}</p>
            )}

            <div className="mt-6 flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
              <button
                type="button"
                onClick={flicker.startCamera}
                className="w-full sm:w-auto min-h-[46px] px-6 py-2.5 bg-[#11161D] hover:bg-[#1E2733] text-white text-sm font-semibold rounded-xl flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Camera className="w-4 h-4 shrink-0" />
                <span>Start Flicker Scan</span>
              </button>

              <button
                type="button"
                onClick={flicker.startSimulator}
                className="w-full sm:w-auto min-h-[46px] px-5 py-2.5 bg-white border border-[#D4DBE3] hover:bg-slate-50 text-[#11161D] text-sm font-semibold rounded-xl flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Sliders className="w-4 h-4 shrink-0" />
                <span>Test Bulb Drivers</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="relative bg-[#0E1319] aspect-[4/3] w-full overflow-hidden flex items-center justify-center">
            {flicker.mode === 'camera' ? (
              <video
                ref={flicker.videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover"
              />
            ) : (
              <div
                className="w-full h-full relative"
                style={{
                  background:
                    'radial-gradient(circle at 50% 42%, #FFF7E6 0%, #D9CFC0 48%, #222934 100%)',
                }}
              >
                {activeSimProfile.frequencyHz > 0 && (
                  <div
                    className="absolute inset-0 transition-opacity duration-200"
                    style={{
                      backgroundImage: `repeating-linear-gradient(180deg, rgba(14,19,25,${bandOpacity.toFixed(2)}) 0px, rgba(14,19,25,${bandOpacity.toFixed(2)}) ${Math.round(bandSpacingPx * (1 - activeSimProfile.dutyCycle * 0.55))}px, rgba(255,255,255,0) ${Math.round(bandSpacingPx * (1 - activeSimProfile.dutyCycle * 0.55))}px, rgba(255,255,255,0) ${bandSpacingPx}px)`,
                    }}
                    aria-hidden="true"
                  />
                )}
              </div>
            )}

            {/* Center 40% Vertical Scan Column Guide */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="w-[40%] h-[76%] border-x border-dashed border-amber-400/80 flex items-center justify-center">
                <div className="w-full border-t border-white/25" />
              </div>
            </div>

            {/* Bottom Overlay */}
            <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-black/85 via-black/45 to-transparent flex items-end justify-between gap-3">
              <p className="text-xs text-white/90">
                {flicker.mode === 'camera'
                  ? 'Point closely at the lit diffuser or white wall beneath the LED bulb.'
                  : `${activeSimProfile.label} · ${activeSimProfile.summary}`}
              </p>
              <span className="text-xs font-mono text-amber-300 whitespace-nowrap shrink-0 tabular-nums">
                {flicker.shutterSpeed}
              </span>
            </div>
          </div>
        )}

        {/* Shutter Speed Control Bar */}
        <div className="px-5 py-4 bg-white border-t border-[#EEF1F4] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-[#11161D]">Shutter Speed Lock</div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Faster shutter resolves higher PWM frequencies (200Hz–2kHz)
            </div>
          </div>
          <div className="grid grid-cols-3 gap-1 p-1 bg-[#F2F4F7] rounded-xl shrink-0">
            {SHUTTER_SPEEDS.map((speed) => {
              const active = flicker.shutterSpeed === speed;
              return (
                <button
                  key={speed}
                  type="button"
                  onClick={() => flicker.setShutterSpeed(speed)}
                  className={`min-h-[34px] px-3 py-1 font-mono text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-white text-[#11161D] shadow-xs'
                      : 'text-slate-600 hover:text-[#11161D]'
                  }`}
                >
                  {speed}
                </button>
              );
            })}
          </div>
        </div>

        {/* Bulb Driver Simulator Switcher */}
        {flicker.mode === 'simulator' && (
          <div className="px-5 pb-5 pt-1 bg-white space-y-2">
            <div className="text-xs font-medium text-slate-600">Simulated LED Driver Profile</div>
            <div className="flex flex-wrap gap-1.5">
              {FLICKER_SIM_PROFILES.map((prof) => {
                const selected = prof.id === flicker.simProfileId;
                return (
                  <button
                    key={prof.id}
                    type="button"
                    onClick={() => flicker.setSimProfileId(prof.id)}
                    className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                      selected
                        ? 'border-[#11161D] bg-[#11161D] text-white'
                        : 'border-[#E2E6EB] bg-white text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    {prof.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Right: Live Oscilloscope Waveform & IEEE 1789 Luminance Variance Diagnostics */}
      <aside className="lg:col-span-5 space-y-5">
        {/* Primary Verdict & Waveform Card */}
        <section className="bg-white border border-[#E2E6EB] rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="flex items-center gap-1.5 font-medium text-[#11161D]">
              <Activity className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
              <span>Luminance Banding Waveform</span>
            </span>
            <span className="font-mono tabular-nums">
              {flicker.mode === 'idle' ? 'Ready' : flicker.shutterSpeed}
            </span>
          </div>

          <div className="mt-3 flex items-baseline justify-between gap-3">
            <div className="flex items-baseline gap-1">
              <span className="font-mono text-4xl sm:text-5xl font-semibold text-[#11161D] tabular-nums">
                {flicker.mode === 'idle' ? '—' : reading.modulationPercent.toFixed(1)}
              </span>
              <span className="font-mono text-base text-slate-500">%</span>
            </div>
            <div className={`text-sm font-semibold flex items-center gap-1.5 ${severityTone.text}`}>
              {reading.severity === 'Flicker-Free' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              <span>{flicker.mode === 'idle' ? 'Standby' : reading.severity}</span>
            </div>
          </div>

          {/* Real-Time Recharts Detrended Row-Luminance Waveform */}
          <div className="mt-4 h-[110px] w-full rounded-xl bg-[#FAFBFD] border border-[#EEF1F4] px-2 py-2">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={reading.waveform} margin={{ top: 6, right: 4, left: 4, bottom: 6 }}>
                <defs>
                  <linearGradient id="flickerWaveFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={severityTone.stroke} stopOpacity={0.22} />
                    <stop offset="100%" stopColor={severityTone.stroke} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <YAxis hide domain={[-1, 1]} />
                <ReferenceLine y={0} stroke="#CBD5E1" strokeDasharray="3 3" />
                <Area
                  type="monotone"
                  dataKey="amp"
                  stroke={severityTone.stroke}
                  strokeWidth={2}
                  fill="url(#flickerWaveFill)"
                  dot={false}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className={`mt-4 p-3.5 rounded-xl border text-xs leading-relaxed text-slate-700 ${severityTone.banner}`}>
            {reading.guidance}
          </div>
        </section>

        {/* Detailed IEEE 1789 Luminance Variance Breakdown (Pro-Gated) */}
        <section className="bg-white border border-[#E2E6EB] rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-[#11161D]">
              IEEE 1789 Variance Diagnostics
            </h2>
            <span className="text-[11px] font-mono text-slate-500">
              {proUnlocked ? 'Pro Active' : 'Pro Feature'}
            </span>
          </div>

          {!proUnlocked ? (
            <div className="relative">
              <div
                className="grid grid-cols-2 gap-3 select-none pointer-events-none blur-[4px] opacity-65"
                aria-hidden="true"
              >
                <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#EEF1F4]">
                  <div className="text-[11px] text-slate-500">Spatial Variance (σ²)</div>
                  <div className="mt-1 font-mono text-lg font-semibold text-[#11161D]">312.4</div>
                </div>
                <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#EEF1F4]">
                  <div className="text-[11px] text-slate-500">IEEE Flicker Index</div>
                  <div className="mt-1 font-mono text-lg font-semibold text-[#11161D]">0.142</div>
                </div>
                <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#EEF1F4]">
                  <div className="text-[11px] text-slate-500">Est. Driver Freq</div>
                  <div className="mt-1 font-mono text-lg font-semibold text-[#11161D]">240 Hz</div>
                </div>
                <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#EEF1F4]">
                  <div className="text-[11px] text-slate-500">Luminance Std Dev</div>
                  <div className="mt-1 font-mono text-lg font-semibold text-[#11161D]">17.7</div>
                </div>
              </div>

              <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-4 bg-white/75 backdrop-blur-[2px] rounded-xl border border-[#E2E6EB]">
                <Lock className="w-4 h-4 text-amber-700 mb-1.5" />
                <p className="text-xs font-semibold text-[#11161D]">
                  Unlock Luminance Variance &amp; Flicker Index
                </p>
                <p className="mt-1 text-[11px] text-slate-600 max-w-xs">
                  Inspect exact spatial variance (σ²), IEEE 1789 Flicker Index, and estimated PWM driver frequency.
                </p>
                <button
                  type="button"
                  onClick={() => onTriggerPaywall('flicker_detector')}
                  className="mt-3 min-h-[40px] px-4 py-2 bg-[#11161D] hover:bg-[#1E2733] text-white text-xs font-semibold rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                >
                  Unlock Pro Diagnostics
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#EEF1F4]">
                  <div className="text-[11px] text-slate-500">Spatial Variance (σ²)</div>
                  <div className="mt-1 font-mono text-lg font-semibold text-[#11161D] tabular-nums">
                    {flicker.mode === 'idle' ? '—' : reading.luminanceVariance.toFixed(1)}
                  </div>
                  <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                    σ = {flicker.mode === 'idle' ? '—' : reading.luminanceStdDev.toFixed(1)} luma
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#EEF1F4]">
                  <div className="text-[11px] text-slate-500">IEEE Flicker Index</div>
                  <div className="mt-1 font-mono text-lg font-semibold text-[#11161D] tabular-nums">
                    {flicker.mode === 'idle' ? '—' : reading.flickerIndex.toFixed(3)}
                  </div>
                  <div className="text-[11px] text-slate-400">Target &lt; 0.050</div>
                </div>

                <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#EEF1F4]">
                  <div className="text-[11px] text-slate-500">Est. Frequency</div>
                  <div className="mt-1 font-mono text-lg font-semibold text-[#11161D] tabular-nums">
                    {flicker.mode === 'idle'
                      ? '—'
                      : reading.estimatedFrequencyHz > 0
                        ? `${reading.estimatedFrequencyHz} Hz`
                        : 'DC / Flat'}
                  </div>
                  <div className="text-[11px] text-slate-400">Rolling-shutter band fit</div>
                </div>

                <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#EEF1F4]">
                  <div className="text-[11px] text-slate-500">Temporal Variance</div>
                  <div className="mt-1 font-mono text-lg font-semibold text-[#11161D] tabular-nums">
                    {flicker.mode === 'idle' ? '—' : reading.temporalVariance.toFixed(1)}
                  </div>
                  <div className="text-[11px] text-slate-400">20-frame sliding window</div>
                </div>
              </div>

              <p className="text-[11px] text-slate-500 leading-relaxed">
                Uses vertical row luminance detrending across the center 40% frame so wall brightness falloff never triggers false flicker readings.
              </p>
            </div>
          )}
        </section>
      </aside>
    </div>
  );
};
