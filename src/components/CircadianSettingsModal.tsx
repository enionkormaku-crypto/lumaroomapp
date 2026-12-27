import React, { useState } from 'react';
import {
  Compass,
  Loader2,
  MapPin,
  Moon,
  Sun,
  Sunrise,
  Sunset,
  X,
} from 'lucide-react';
import {
  formatMinutesAsTime,
  parseTimeInputToMinutes,
  SolarSchedule,
} from '../lib/solar';
import { TIME_OF_DAY_LIST } from '../lib/photometry';
import { CircadianSettings, TimeOfDay } from '../types/lighting';

interface CircadianSettingsModalProps {
  settings: CircadianSettings;
  solarSchedule: SolarSchedule;
  onChange: (next: CircadianSettings) => void;
  onClose: () => void;
}

const TIME_ICONS: Record<TimeOfDay, React.FC<{ className?: string }>> = {
  day: Sunrise,
  noon: Sun,
  evening: Sunset,
  night: Moon,
};

const SEASONAL_PRESETS = [
  { label: 'Winter', sunrise: 7 * 60 + 30, sunset: 16 * 60 + 45 },
  { label: 'Equinox', sunrise: 6 * 60 + 45, sunset: 18 * 60 + 45 },
  { label: 'Summer', sunrise: 5 * 60 + 45, sunset: 20 * 60 + 45 },
];

const WIND_DOWN_OPTIONS = [
  { label: 'Early (−60m)', value: -60 },
  { label: 'Solar (0m)', value: 0 },
  { label: 'Late (+60m)', value: 60 },
];

function formatCoordinateLabel(lat: number, lng: number): string {
  const latDir = lat >= 0 ? 'N' : 'S';
  const lngDir = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(2)}° ${latDir}, ${Math.abs(lng).toFixed(2)}° ${lngDir}`;
}

export const CircadianSettingsModal: React.FC<CircadianSettingsModalProps> = ({
  settings,
  solarSchedule,
  onChange,
  onClose,
}) => {
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);

  const daylightTotalMin = Math.max(
    0,
    solarSchedule.sunsetMinutes - solarSchedule.sunriseMinutes
  );
  const daylightHours = Math.floor(daylightTotalMin / 60);
  const daylightMins = daylightTotalMin % 60;
  const daylightHoursFloat = daylightTotalMin / 60;

  const seasonalNote = !settings.enabled
    ? 'Using fixed standard time-of-day windows.'
    : daylightHoursFloat < 10.5
      ? 'Short winter daylight detected (+6% daytime/noon lux boost applied).'
      : daylightHoursFloat > 13.5
        ? 'Extended summer daylight detected (−4% daytime/noon artificial target).'
        : 'Balanced seasonal daylight duration (standard IES/WELL v2 targets).';

  const handleDetectLocation = () => {
    setGeoError(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoError('Browser geolocation is unavailable here. Use Custom Sun Times below.');
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(4));
        const lng = Number(pos.coords.longitude.toFixed(4));
        onChange({
          ...settings,
          enabled: true,
          mode: 'solar',
          latitude: lat,
          longitude: lng,
          locationLabel: formatCoordinateLabel(lat, lng),
        });
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGeoError('Location access was denied. You can set your local sunrise & sunset times manually.');
        } else {
          setGeoError('Could not read GPS coordinates in this preview. Enter sunrise & sunset manually below.');
        }
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 600_000 }
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#11161D]/50 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="circadian-modal-title"
    >
      <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl border border-[#E2E6EB] shadow-xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="sm:hidden flex justify-center pt-3 pb-1">
          <div className="w-10 h-1 rounded-full bg-slate-300" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#EEF1F4]">
          <div>
            <h2 id="circadian-modal-title" className="text-lg font-semibold text-[#11161D]">
              Circadian Solar Schedule
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Adapt Day, Noon, Evening, and Night targets to local sunrise &amp; sunset
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:text-[#11161D] hover:bg-slate-100 transition-colors cursor-pointer"
            aria-label="Close circadian schedule settings"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto px-6 py-5 space-y-5">
          {/* Master Auto-Adaptation Toggle */}
          <div className="flex items-center justify-between gap-4 p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E6EB]">
            <div>
              <div className="text-sm font-semibold text-[#11161D]">
                Auto-Adapt to Sunrise &amp; Sunset
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                Automatically shift lux and Kelvin windows as solar daylight changes
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.enabled}
              onClick={() => onChange({ ...settings, enabled: !settings.enabled })}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                settings.enabled ? 'bg-[#11161D]' : 'bg-slate-300'
              }`}
              aria-label="Toggle automatic circadian sunrise and sunset adaptation"
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                  settings.enabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {settings.enabled && (
            <>
              {/* Source Switcher: Local GPS Sun vs Custom Sun Times */}
              <div>
                <span className="block text-xs font-semibold text-[#11161D] mb-2">
                  Sunrise &amp; Sunset Source
                </span>
                <div className="grid grid-cols-2 gap-1 p-1 bg-[#F2F4F7] rounded-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setGeoError(null);
                      onChange({ ...settings, mode: 'solar' });
                    }}
                    className={`min-h-[40px] px-3 py-1.5 text-xs font-medium rounded-lg flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                      settings.mode === 'solar'
                        ? 'bg-white text-[#11161D] shadow-xs'
                        : 'text-slate-600 hover:text-[#11161D]'
                    }`}
                  >
                    <Compass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Local GPS Sun</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setGeoError(null);
                      onChange({ ...settings, mode: 'manual' });
                    }}
                    className={`min-h-[40px] px-3 py-1.5 text-xs font-medium rounded-lg flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                      settings.mode === 'manual'
                        ? 'bg-white text-[#11161D] shadow-xs'
                        : 'text-slate-600 hover:text-[#11161D]'
                    }`}
                  >
                    <Sunrise className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Custom Sun Times</span>
                  </button>
                </div>
              </div>

              {/* Mode-Specific Controls */}
              {settings.mode === 'solar' ? (
                <div className="p-4 rounded-xl border border-[#E2E6EB] space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#11161D]">
                        On-Device NOAA Solar Calculator
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {settings.locationLabel
                          ? `Saved coordinates: ${settings.locationLabel}`
                          : 'Coordinates stay 100% offline on this device to calculate daily sunrise and sunset.'}
                      </div>
                    </div>
                    {settings.locationLabel && (
                      <MapPin className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleDetectLocation}
                    disabled={locating}
                    className="w-full min-h-[44px] px-4 py-2.5 bg-[#11161D] hover:bg-[#1E2733] disabled:opacity-60 text-white text-xs font-semibold rounded-xl flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {locating ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                        <span>Detecting Local Sun Schedule...</span>
                      </>
                    ) : (
                      <>
                        <MapPin className="w-4 h-4 shrink-0" />
                        <span>
                          {settings.locationLabel
                            ? 'Refresh Local Coordinates'
                            : 'Detect Local Sunrise & Sunset'}
                        </span>
                      </>
                    )}
                  </button>

                  {geoError && (
                    <div className="flex flex-col gap-1.5 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
                      <p>{geoError}</p>
                      <button
                        type="button"
                        onClick={() => {
                          setGeoError(null);
                          onChange({ ...settings, mode: 'manual' });
                        }}
                        className="self-start font-semibold text-[#11161D] underline cursor-pointer"
                      >
                        Switch to Custom Sun Times
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-4 rounded-xl border border-[#E2E6EB] space-y-3.5">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="circadian-sunrise"
                        className="block text-xs font-medium text-slate-600 mb-1"
                      >
                        Local Sunrise
                      </label>
                      <input
                        id="circadian-sunrise"
                        type="time"
                        value={formatMinutesAsTime(settings.manualSunriseMinutes)}
                        onChange={(e) =>
                          onChange({
                            ...settings,
                            manualSunriseMinutes: parseTimeInputToMinutes(
                              e.target.value,
                              settings.manualSunriseMinutes
                            ),
                          })
                        }
                        className="w-full min-h-[44px] px-3 py-2 font-mono text-sm bg-white border border-[#D4DBE3] rounded-xl text-[#11161D] tabular-nums focus:outline-none focus:border-[#11161D]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="circadian-sunset"
                        className="block text-xs font-medium text-slate-600 mb-1"
                      >
                        Local Sunset
                      </label>
                      <input
                        id="circadian-sunset"
                        type="time"
                        value={formatMinutesAsTime(settings.manualSunsetMinutes)}
                        onChange={(e) =>
                          onChange({
                            ...settings,
                            manualSunsetMinutes: parseTimeInputToMinutes(
                              e.target.value,
                              settings.manualSunsetMinutes
                            ),
                          })
                        }
                        className="w-full min-h-[44px] px-3 py-2 font-mono text-sm bg-white border border-[#D4DBE3] rounded-xl text-[#11161D] tabular-nums focus:outline-none focus:border-[#11161D]"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] text-slate-500">Quick season presets</span>
                    <div className="flex items-center gap-1.5">
                      {SEASONAL_PRESETS.map((sp) => {
                        const isMatch =
                          settings.manualSunriseMinutes === sp.sunrise &&
                          settings.manualSunsetMinutes === sp.sunset;
                        return (
                          <button
                            key={sp.label}
                            type="button"
                            onClick={() =>
                              onChange({
                                ...settings,
                                manualSunriseMinutes: sp.sunrise,
                                manualSunsetMinutes: sp.sunset,
                              })
                            }
                            className={`px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                              isMatch
                                ? 'border-[#11161D] bg-[#11161D] text-white'
                                : 'border-[#E2E6EB] bg-white text-slate-600 hover:border-slate-300'
                            }`}
                          >
                            {sp.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Evening Wind-Down Chronotype Offset */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-[#11161D]">
                    Evening Wind-Down Shift
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Adjusts Evening &amp; Night onset
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1 p-1 bg-[#F2F4F7] rounded-xl">
                  {WIND_DOWN_OPTIONS.map((opt) => {
                    const active = settings.windDownOffsetMinutes === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() =>
                          onChange({ ...settings, windDownOffsetMinutes: opt.value })
                        }
                        className={`min-h-[38px] px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                          active
                            ? 'bg-white text-[#11161D] shadow-xs'
                            : 'text-slate-600 hover:text-[#11161D]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* Live Computed Solar Windows Preview */}
          <div className="pt-4 border-t border-[#EEF1F4] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#11161D]">Computed Circadian Windows</span>
              <span className="font-mono text-slate-600 tabular-nums">
                Sunrise {formatMinutesAsTime(solarSchedule.sunriseMinutes)} · Noon{' '}
                {formatMinutesAsTime(solarSchedule.solarNoonMinutes)} · Sunset{' '}
                {formatMinutesAsTime(solarSchedule.sunsetMinutes)}
              </span>
            </div>

            <div className="divide-y divide-[#EEF1F4] rounded-xl border border-[#E2E6EB] px-3.5">
              {TIME_OF_DAY_LIST.map((slot) => {
                const Icon = TIME_ICONS[slot.id];
                const isNow = solarSchedule.activeTimeOfDay === slot.id;
                return (
                  <div
                    key={slot.id}
                    className="py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isNow ? 'text-amber-700' : 'text-slate-400'
                        }`}
                        aria-hidden="true"
                      />
                      <span className="font-semibold text-[#11161D]">{slot.label}</span>
                      {isNow && (
                        <span className="text-[11px] font-medium text-amber-700">
                          · Active now
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-slate-700 tabular-nums">
                      {solarSchedule.windows[slot.id].label}
                    </span>
                  </div>
                );
              })}
            </div>

            <p className="text-[11px] text-slate-500 leading-relaxed">
              Daylight span: {daylightHours}h {String(daylightMins).padStart(2, '0')}m · {seasonalNote}
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-[#EEF1F4] bg-[#FAFBFD] pb-safe">
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[46px] px-5 py-2.5 bg-[#11161D] hover:bg-[#1E2733] text-white text-sm font-semibold rounded-xl transition-colors whitespace-nowrap cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
