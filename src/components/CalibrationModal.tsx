import React from 'react';
import { RotateCcw, X } from 'lucide-react';
import { DEFAULT_CALIBRATION } from '../lib/storage';
import { AreaUnit, CalibrationSettings } from '../types/lighting';

interface CalibrationModalProps {
  calibration: CalibrationSettings;
  rawLux: number;
  areaUnit: AreaUnit;
  onChangeCalibration: (next: CalibrationSettings) => void;
  onChangeAreaUnit: (unit: AreaUnit) => void;
  onClose: () => void;
}

export const CalibrationModal: React.FC<CalibrationModalProps> = ({
  calibration,
  rawLux,
  areaUnit,
  onChangeCalibration,
  onChangeAreaUnit,
  onClose,
}) => {
  const calibratedLux = Math.round(rawLux * calibration.luxMultiplier);
  const pct = Math.round(calibration.luxMultiplier * 100);
  const isDefault =
    calibration.luxMultiplier === DEFAULT_CALIBRATION.luxMultiplier &&
    calibration.kelvinOffset === DEFAULT_CALIBRATION.kelvinOffset;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#11161D]/50 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="calibration-title"
    >
      <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl border border-[#E2E6EB] shadow-xl overflow-hidden">
        <div className="sm:hidden flex justify-center pt-3 pb-1">
          <div className="w-10 h-1 rounded-full bg-slate-300" />
        </div>

        <div className="flex items-center justify-between px-6 py-4 border-b border-[#EEF1F4]">
          <div>
            <h2 id="calibration-title" className="text-lg font-semibold text-[#11161D]">
              Sensor Calibration
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tune lux and Kelvin offsets to match a reference meter
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:text-[#11161D] hover:bg-slate-100 transition-colors cursor-pointer"
            aria-label="Close calibration"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-6">
          {/* Lux Multiplier */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label htmlFor="lux-cal-slider" className="text-sm font-semibold text-[#11161D]">
                Lux Sensor Gain
              </label>
              <span className="font-mono text-sm font-semibold text-[#11161D] tabular-nums">
                {pct}% ({calibration.luxMultiplier.toFixed(2)}×)
              </span>
            </div>
            <input
              id="lux-cal-slider"
              type="range"
              min={50}
              max={150}
              step={1}
              value={pct}
              onChange={(e) =>
                onChangeCalibration({
                  ...calibration,
                  luxMultiplier: Number(e.target.value) / 100,
                })
              }
              className="luma-slider w-full"
            />
            <div className="mt-2 flex items-center justify-between text-xs text-slate-500 font-mono tabular-nums">
              <span>Raw: {rawLux} lx</span>
              <span>Calibrated: {calibratedLux} lx</span>
            </div>
          </div>

          {/* Kelvin Offset */}
          <div className="pt-4 border-t border-[#EEF1F4]">
            <div className="flex items-center justify-between mb-2">
              <label htmlFor="kelvin-cal-slider" className="text-sm font-semibold text-[#11161D]">
                Kelvin Camera Offset
              </label>
              <span className="font-mono text-sm font-semibold text-[#11161D] tabular-nums">
                {calibration.kelvinOffset >= 0
                  ? `+${calibration.kelvinOffset}`
                  : calibration.kelvinOffset}{' '}
                K
              </span>
            </div>
            <input
              id="kelvin-cal-slider"
              type="range"
              min={-600}
              max={600}
              step={25}
              value={calibration.kelvinOffset}
              onChange={(e) =>
                onChangeCalibration({
                  ...calibration,
                  kelvinOffset: Number(e.target.value),
                })
              }
              className="luma-slider w-full"
            />
            <div className="mt-2 flex items-center justify-between text-xs text-slate-500 font-mono tabular-nums">
              <span>-600 K (Warmer)</span>
              <span>0 K</span>
              <span>+600 K (Cooler)</span>
            </div>
          </div>

          {/* Preferred Units */}
          <div className="pt-4 border-t border-[#EEF1F4] flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-semibold text-[#11161D]">Room Area Units</div>
              <div className="text-xs text-slate-500">Applies to room setup and PDF reports</div>
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#F2F4F7] rounded-xl shrink-0">
              <button
                type="button"
                onClick={() => onChangeAreaUnit('m2')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  areaUnit === 'm2' ? 'bg-white text-[#11161D] shadow-xs' : 'text-slate-600'
                }`}
              >
                m²
              </button>
              <button
                type="button"
                onClick={() => onChangeAreaUnit('sqft')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  areaUnit === 'sqft' ? 'bg-white text-[#11161D] shadow-xs' : 'text-slate-600'
                }`}
              >
                sq ft
              </button>
            </div>
          </div>

          <p className="text-xs text-slate-500 leading-relaxed">
            Smartphone photodiodes and camera white balance vary slightly by hardware model. Offsets are stored strictly on this device.
          </p>

          <div className="pt-2 pb-safe flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => onChangeCalibration(DEFAULT_CALIBRATION)}
              disabled={isDefault}
              className="min-h-[44px] px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-[#11161D] disabled:opacity-40 flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Defaults</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-6 py-2.5 bg-[#11161D] hover:bg-[#1E2733] text-white text-sm font-semibold rounded-xl transition-colors whitespace-nowrap cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
