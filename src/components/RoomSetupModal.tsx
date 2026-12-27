import React, { useState } from 'react';
import { Moon, Sun, Sunrise, Sunset, X } from 'lucide-react';
import {
  EVERYDAY_ROOM_PRESETS,
  FEET_PER_METER,
  getEffectiveRoomPreset,
  kelvinToRgbCss,
  ROOM_PRESETS,
  SPECIALIZED_ROOM_PRESETS,
  SQFT_PER_SQM,
  TIME_OF_DAY_LIST,
} from '../lib/photometry';
import { SolarSchedule } from '../lib/solar';
import { AreaUnit, RoomPresetId, TimeOfDay } from '../types/lighting';

export interface RoomSetupDraft {
  existingRoomId?: string;
  name: string;
  presetId: RoomPresetId;
  timeOfDay: TimeOfDay;
  lengthM: number;
  widthM: number;
  measuredKelvin: number;
}

interface RoomSetupModalProps {
  initialPresetId: RoomPresetId;
  initialTimeOfDay: TimeOfDay;
  initialDraft?: RoomSetupDraft;
  areaUnit: AreaUnit;
  solarSchedule: SolarSchedule;
  onChangeAreaUnit: (unit: AreaUnit) => void;
  onClose: () => void;
  onBeginScan: (draft: RoomSetupDraft) => void;
}

const TIME_ICONS: Record<TimeOfDay, React.FC<{ className?: string }>> = {
  day: Sunrise,
  noon: Sun,
  evening: Sunset,
  night: Moon,
};

export const RoomSetupModal: React.FC<RoomSetupModalProps> = ({
  initialPresetId,
  initialTimeOfDay,
  initialDraft,
  areaUnit,
  solarSchedule,
  onChangeAreaUnit,
  onClose,
  onBeginScan,
}) => {
  const startPreset = ROOM_PRESETS[initialDraft?.presetId ?? initialPresetId];
  const [presetId, setPresetId] = useState<RoomPresetId>(startPreset.id);
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>(
    initialDraft?.timeOfDay ?? initialTimeOfDay
  );
  const [name, setName] = useState<string>(initialDraft?.name ?? startPreset.label);
  const [nameTouched, setNameTouched] = useState<boolean>(Boolean(initialDraft?.name));

  const [lengthInput, setLengthInput] = useState<string>(() => {
    const m = initialDraft?.lengthM ?? startPreset.defaultLengthM;
    return areaUnit === 'sqft' ? (m * FEET_PER_METER).toFixed(1) : m.toFixed(1);
  });
  const [widthInput, setWidthInput] = useState<string>(() => {
    const m = initialDraft?.widthM ?? startPreset.defaultWidthM;
    return areaUnit === 'sqft' ? (m * FEET_PER_METER).toFixed(1) : m.toFixed(1);
  });
  const [measuredKelvin, setMeasuredKelvin] = useState<number>(
    initialDraft?.measuredKelvin ?? 3000
  );

  const handleSelectPreset = (nextId: RoomPresetId) => {
    const nextPreset = ROOM_PRESETS[nextId];
    setPresetId(nextId);
    if (!nameTouched) {
      setName(nextPreset.label);
    }
    if (!initialDraft) {
      setLengthInput(
        areaUnit === 'sqft'
          ? (nextPreset.defaultLengthM * FEET_PER_METER).toFixed(1)
          : nextPreset.defaultLengthM.toFixed(1)
      );
      setWidthInput(
        areaUnit === 'sqft'
          ? (nextPreset.defaultWidthM * FEET_PER_METER).toFixed(1)
          : nextPreset.defaultWidthM.toFixed(1)
      );
    }
  };

  const handleToggleUnit = (nextUnit: AreaUnit) => {
    if (nextUnit === areaUnit) return;
    const l = parseFloat(lengthInput) || 3.5;
    const w = parseFloat(widthInput) || 3.0;
    if (nextUnit === 'sqft') {
      setLengthInput((l * FEET_PER_METER).toFixed(1));
      setWidthInput((w * FEET_PER_METER).toFixed(1));
    } else {
      setLengthInput((l / FEET_PER_METER).toFixed(1));
      setWidthInput((w / FEET_PER_METER).toFixed(1));
    }
    onChangeAreaUnit(nextUnit);
  };

  const parsedL = Math.max(0.5, parseFloat(lengthInput) || 0);
  const parsedW = Math.max(0.5, parseFloat(widthInput) || 0);
  const lengthM = areaUnit === 'sqft' ? parsedL / FEET_PER_METER : parsedL;
  const widthM = areaUnit === 'sqft' ? parsedW / FEET_PER_METER : parsedW;
  const areaM2 = lengthM * widthM;
  const areaSqFt = areaM2 * SQFT_PER_SQM;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onBeginScan({
      existingRoomId: initialDraft?.existingRoomId,
      name: name.trim() || ROOM_PRESETS[presetId].label,
      presetId,
      timeOfDay,
      lengthM: Number(lengthM.toFixed(2)),
      widthM: Number(widthM.toFixed(2)),
      measuredKelvin,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#11161D]/50 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="room-setup-title"
    >
      <div className="w-full sm:max-w-xl bg-white rounded-t-3xl sm:rounded-2xl border border-[#E2E6EB] shadow-xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Mobile grab handle */}
        <div className="sm:hidden flex justify-center pt-3 pb-1">
          <div className="w-10 h-1 rounded-full bg-slate-300" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#EEF1F4]">
          <div>
            <h2 id="room-setup-title" className="text-lg font-semibold text-[#11161D]">
              {initialDraft?.existingRoomId ? 'Re-Scan Room Audit' : 'Set Up 5-Point Room Audit'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Used to compute your exact lumen gap and LED bulb count
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:text-[#11161D] hover:bg-slate-100 transition-colors cursor-pointer"
            aria-label="Close room setup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto px-6 py-5 space-y-5">
          {/* Room Name */}
          <div>
            <label htmlFor="room-name" className="block text-xs font-semibold text-[#11161D] mb-1.5">
              Room Name
            </label>
            <input
              id="room-name"
              type="text"
              value={name}
              onChange={(e) => {
                setNameTouched(true);
                setName(e.target.value);
              }}
              placeholder="e.g., Home Office, Primary Bedroom"
              className="w-full min-h-[44px] px-3.5 py-2.5 text-sm bg-white border border-[#D4DBE3] rounded-xl text-[#11161D] placeholder:text-slate-400 focus:outline-none focus:border-[#11161D]"
              required
            />
          </div>

          {/* Time of Day Circadian Standard */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-[#11161D]">
                Time of Day Standard
              </span>
              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                {solarSchedule.windows[timeOfDay].label}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5 p-1 bg-[#F2F4F7] rounded-xl">
              {TIME_OF_DAY_LIST.map((slot) => {
                const selected = slot.id === timeOfDay;
                const Icon = TIME_ICONS[slot.id];
                return (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => setTimeOfDay(slot.id)}
                    className={`min-h-[40px] px-2 py-1.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                      selected
                        ? 'bg-white text-[#11161D] shadow-xs'
                        : 'text-slate-600 hover:text-[#11161D]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{slot.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Room Type Grid — Categorized into Specialized & Everyday */}
          <div className="space-y-3.5">
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-[#11161D]">Specialized Spaces</span>
                <span className="text-[11px] text-slate-400">Task &amp; color-critical standards</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {SPECIALIZED_ROOM_PRESETS.map((item) => {
                  const selected = item.id === presetId;
                  const eff = getEffectiveRoomPreset(item.id, timeOfDay, solarSchedule);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectPreset(item.id)}
                      className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                        selected
                          ? 'border-[#11161D] bg-[#11161D] text-white'
                          : 'border-[#E2E6EB] bg-white text-[#11161D] hover:border-slate-300'
                      }`}
                    >
                      <div className="text-sm font-semibold leading-tight">{item.label}</div>
                      <div
                        className={`mt-1.5 font-mono text-[11px] font-medium tabular-nums ${
                          selected ? 'text-amber-300' : 'text-slate-700'
                        }`}
                      >
                        {eff.targetFcMin}–{eff.targetFcMax} fc · {eff.recommendedKelvin}K
                      </div>
                      <div
                        className={`mt-0.5 font-mono text-[10px] tabular-nums flex items-center gap-1.5 ${
                          selected ? 'text-slate-300' : 'text-slate-400'
                        }`}
                      >
                        <span
                          className="w-2 h-2 rounded-full border border-black/15 shrink-0"
                          style={{ backgroundColor: kelvinToRgbCss(eff.recommendedKelvin) }}
                          aria-hidden="true"
                        />
                        <span>
                          {eff.targetLuxMin}–{eff.targetLuxMax} lx · {item.recommendedCri}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-[#11161D]">Everyday Rooms</span>
                <span className="text-[11px] text-slate-400">General home comfort</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {EVERYDAY_ROOM_PRESETS.map((item) => {
                  const selected = item.id === presetId;
                  const eff = getEffectiveRoomPreset(item.id, timeOfDay, solarSchedule);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectPreset(item.id)}
                      className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                        selected
                          ? 'border-[#11161D] bg-[#11161D] text-white'
                          : 'border-[#E2E6EB] bg-white text-[#11161D] hover:border-slate-300'
                      }`}
                    >
                      <div className="text-sm font-semibold leading-tight">{item.label}</div>
                      <div
                        className={`mt-1.5 font-mono text-[11px] font-medium tabular-nums ${
                          selected ? 'text-amber-300' : 'text-slate-700'
                        }`}
                      >
                        {eff.targetFcMin}–{eff.targetFcMax} fc · {eff.recommendedKelvin}K
                      </div>
                      <div
                        className={`mt-0.5 font-mono text-[10px] tabular-nums flex items-center gap-1.5 ${
                          selected ? 'text-slate-300' : 'text-slate-400'
                        }`}
                      >
                        <span
                          className="w-2 h-2 rounded-full border border-black/15 shrink-0"
                          style={{ backgroundColor: kelvinToRgbCss(eff.recommendedKelvin) }}
                          aria-hidden="true"
                        />
                        <span>
                          {eff.targetLuxMin}–{eff.targetLuxMax} lx · {item.recommendedCri}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Room Dimensions & Unit Toggle */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-[#11161D]">Room Dimensions</span>
              <div className="flex items-center gap-1 p-0.5 bg-[#F2F4F7] rounded-lg">
                <button
                  type="button"
                  onClick={() => handleToggleUnit('m2')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    areaUnit === 'm2' ? 'bg-white text-[#11161D] shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Meters (m²)
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleUnit('sqft')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    areaUnit === 'sqft' ? 'bg-white text-[#11161D] shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Feet (sq ft)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="room-length" className="block text-[11px] text-slate-500 mb-1">
                  Length ({areaUnit === 'sqft' ? 'ft' : 'm'})
                </label>
                <input
                  id="room-length"
                  type="number"
                  step="0.1"
                  min="1"
                  max="100"
                  value={lengthInput}
                  onChange={(e) => setLengthInput(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 font-mono text-sm bg-white border border-[#D4DBE3] rounded-xl text-[#11161D] tabular-nums focus:outline-none focus:border-[#11161D]"
                  required
                />
              </div>
              <div>
                <label htmlFor="room-width" className="block text-[11px] text-slate-500 mb-1">
                  Width ({areaUnit === 'sqft' ? 'ft' : 'm'})
                </label>
                <input
                  id="room-width"
                  type="number"
                  step="0.1"
                  min="1"
                  max="100"
                  value={widthInput}
                  onChange={(e) => setWidthInput(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 font-mono text-sm bg-white border border-[#D4DBE3] rounded-xl text-[#11161D] tabular-nums focus:outline-none focus:border-[#11161D]"
                  required
                />
              </div>
            </div>

            <div className="mt-2.5 flex items-center justify-between text-xs text-slate-500">
              <span>Calculated floor area</span>
              <span className="font-mono font-semibold text-[#11161D] tabular-nums">
                {areaUnit === 'sqft'
                  ? `${Math.round(areaSqFt)} sq ft (${areaM2.toFixed(1)} m²)`
                  : `${areaM2.toFixed(1)} m² (${Math.round(areaSqFt)} sq ft)`}
              </span>
            </div>
          </div>

          {/* Current Fixture Color Temp Baseline */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="baseline-kelvin" className="text-xs font-semibold text-[#11161D]">
                Existing Light Tone (optional)
              </label>
              <span className="font-mono text-xs text-slate-600 tabular-nums">
                {measuredKelvin.toLocaleString()} K
              </span>
            </div>
            <input
              id="baseline-kelvin"
              type="range"
              min={2200}
              max={6500}
              step={100}
              value={measuredKelvin}
              onChange={(e) => setMeasuredKelvin(Number(e.target.value))}
              className="luma-slider w-full"
            />
            <div className="flex justify-between text-[11px] text-slate-400 font-mono mt-1">
              <span>2200K Warm</span>
              <span>4000K Neutral</span>
              <span>6500K Daylight</span>
            </div>
          </div>

          {/* Footer CTA */}
          <div className="pt-2 pb-safe">
            <button
              type="submit"
              className="w-full min-h-[48px] px-5 py-3 bg-[#11161D] hover:bg-[#1E2733] text-white text-sm font-semibold rounded-xl transition-colors whitespace-nowrap cursor-pointer"
            >
              Begin Scan (5 Spots)
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
