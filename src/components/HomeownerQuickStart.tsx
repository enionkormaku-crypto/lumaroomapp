import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Compass, Lightbulb, ScanLine, X } from 'lucide-react';
import { ROOM_PRESET_LIST } from '../lib/photometry';
import { AreaUnit, RoomPresetId, SensorSource } from '../types/lighting';

interface HomeownerQuickStartProps {
  activePresetId: RoomPresetId;
  areaUnit: AreaUnit;
  liveLux: number;
  sensorSource: SensorSource;
  onSelectPreset: (id: RoomPresetId) => void;
  onChangeAreaUnit: (unit: AreaUnit) => void;
  onStartFirstAudit: () => void;
  onDismiss: () => void;
}

export const HomeownerQuickStart: React.FC<HomeownerQuickStartProps> = ({
  activePresetId,
  areaUnit,
  liveLux,
  sensorSource,
  onSelectPreset,
  onChangeAreaUnit,
  onStartFirstAudit,
  onDismiss,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const selectedPreset =
    ROOM_PRESET_LIST.find((item) => item.id === activePresetId) ?? ROOM_PRESET_LIST[0];

  return (
    <section
      aria-label="Homeowner quick-start guide"
      className="bg-white border border-[#E2E6EB] rounded-2xl p-5 sm:p-6 mb-6"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="font-semibold text-amber-700">Quick Start</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">Step {step} of 3</span>
            <span aria-hidden="true">·</span>
            <span>Homeowner Bulb Audit Guide</span>
          </div>
          <h2 className="mt-1 text-base sm:text-lg font-semibold tracking-tight text-[#11161D]">
            {step === 1
              ? 'Which room are you upgrading first?'
              : step === 2
                ? 'Hold your device level at desk or counter height'
                : `Ready to size bulbs for your ${selectedPreset.label.toLowerCase()}`}
          </h2>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-[#11161D] hover:bg-slate-100 transition-colors shrink-0 cursor-pointer"
          aria-label="Dismiss quick start"
          title="Dismiss quick start"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Step Content */}
      {step === 1 && (
        <div className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {ROOM_PRESET_LIST.map((item) => {
              const active = item.id === activePresetId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectPreset(item.id)}
                  className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'border-[#11161D] bg-[#11161D] text-white'
                      : 'border-[#E2E6EB] bg-white text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <span>{item.label}</span>
                  <span
                    className={`ml-1.5 font-mono text-[11px] tabular-nums ${
                      active ? 'text-amber-300' : 'text-slate-400'
                    }`}
                  >
                    {item.targetFcMin}–{item.targetFcMax} fc · {item.recommendedKelvin}K
                  </span>
                </button>
              );
            })}
          </div>

          <div className="pt-3 border-t border-[#EEF1F4] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 text-xs">
              <span className="text-slate-500">Room area units:</span>
              <div className="inline-flex items-center gap-1 p-1 bg-[#F2F4F7] rounded-lg">
                <button
                  type="button"
                  onClick={() => onChangeAreaUnit('sqft')}
                  className={`min-h-[30px] px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    areaUnit === 'sqft'
                      ? 'bg-white text-[#11161D] shadow-xs'
                      : 'text-slate-600 hover:text-[#11161D]'
                  }`}
                >
                  sq ft (US)
                </button>
                <button
                  type="button"
                  onClick={() => onChangeAreaUnit('m2')}
                  className={`min-h-[30px] px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    areaUnit === 'm2'
                      ? 'bg-white text-[#11161D] shadow-xs'
                      : 'text-slate-600 hover:text-[#11161D]'
                  }`}
                >
                  m² (Metric)
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onDismiss}
                className="min-h-[40px] px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-[#11161D] transition-colors whitespace-nowrap cursor-pointer"
              >
                Skip Guide
              </button>
              <button
                type="button"
                onClick={() => setStep(2)}
                className="min-h-[40px] px-4 py-2 bg-[#11161D] hover:bg-[#1E2733] text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
              >
                <span>Next: Sensor Tip</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="mt-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#EEF1F4]">
              <div className="flex items-center gap-2 font-semibold text-[#11161D]">
                <Compass className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
                <span>Face the Ceiling</span>
              </div>
              <p className="mt-1 text-slate-600 leading-relaxed">
                Hold your phone flat at table, desk, or kitchen counter height without casting your own shadow over it.
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#EEF1F4]">
              <div className="flex items-center gap-2 font-semibold text-[#11161D]">
                <Lightbulb className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
                <span>Live Sensor Reading</span>
              </div>
              <p className="mt-1 text-slate-600 leading-relaxed">
                Reading{' '}
                <strong className="font-mono text-[#11161D] tabular-nums">{liveLux} lx</strong> via{' '}
                {sensorSource === 'als'
                  ? 'hardware light sensor'
                  : sensorSource === 'camera'
                    ? 'on-device camera photometer'
                    : 'interactive demo sensor'}
                .
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#EEF1F4]">
              <div className="flex items-center gap-2 font-semibold text-[#11161D]">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
                <span>100% Private &amp; Offline</span>
              </div>
              <p className="mt-1 text-slate-600 leading-relaxed">
                All measurements stay on your device with no account required and zero ads.
              </p>
            </div>
          </div>

          <div className="pt-3 border-t border-[#EEF1F4] flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="min-h-[40px] px-3 py-2 text-xs font-medium text-slate-600 hover:text-[#11161D] transition-colors cursor-pointer"
            >
              Back
            </button>
            <button
              type="button"
              onClick={() => setStep(3)}
              className="min-h-[40px] px-4 py-2 bg-[#11161D] hover:bg-[#1E2733] text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>Next: How Bulb Sizing Works</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="mt-4 space-y-4">
          <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#EEF1F4] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-slate-700 leading-relaxed max-w-2xl">
              Walk 4 corners plus the center of your{' '}
              <strong className="font-semibold text-[#11161D]">{selectedPreset.label.toLowerCase()}</strong>{' '}
              (takes ~45 seconds). LumaRoom calculates your room uniformity, highlights your darkest corner, and recommends the exact lumens and{' '}
              <strong className="font-mono text-[#11161D]">{selectedPreset.recommendedKelvin}K</strong> LED bulbs to buy. Your first room audit is completely free.
            </div>
            <div className="font-mono text-xs text-slate-500 tabular-nums shrink-0 text-right">
              <div className="font-semibold text-[#11161D]">
                {selectedPreset.targetFcMin}–{selectedPreset.targetFcMax} fc · {selectedPreset.recommendedKelvin}K
              </div>
              <div className="text-[11px] text-slate-400">
                {selectedPreset.targetLuxMin}–{selectedPreset.targetLuxMax} lx · {selectedPreset.recommendedCri}
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-[#EEF1F4] flex flex-wrap items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="min-h-[40px] px-3 py-2 text-xs font-medium text-slate-600 hover:text-[#11161D] transition-colors cursor-pointer"
            >
              Back
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onDismiss}
                className="min-h-[40px] px-3.5 py-2 border border-[#E2E6EB] bg-white hover:bg-slate-50 text-xs font-semibold text-[#11161D] rounded-xl transition-colors whitespace-nowrap cursor-pointer"
              >
                Explore Live Meter
              </button>
              <button
                type="button"
                onClick={() => {
                  onDismiss();
                  onStartFirstAudit();
                }}
                className="min-h-[40px] px-4 py-2 bg-[#11161D] hover:bg-[#1E2733] text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
              >
                <ScanLine className="w-3.5 h-3.5" />
                <span>Start {selectedPreset.shortLabel} Audit</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
