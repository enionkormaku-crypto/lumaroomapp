import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookmarkCheck,
  CheckCircle2,
  Download,
  Lock,
  Moon,
  RefreshCw,
  Sun,
  Sunrise,
  Sunset,
  Trash2,
} from 'lucide-react';
import {
  calculateRoomAudit,
  estimateMonthlyElectricityBill,
  getEffectiveRoomPreset,
  getLuxStatus,
  getPlantLightRecommendation,
  getRoomDailySchedule,
  kelvinToLabel,
  kelvinToRgbCss,
  SQFT_PER_SQM,
  TIME_OF_DAY_LIST,
  TIME_OF_DAY_PROFILES,
} from '../lib/photometry';
import { SolarSchedule } from '../lib/solar';
import {
  AreaUnit,
  CurrencySymbol,
  ElectricityTariffSettings,
  PaywallTrigger,
  SavedRoomAudit,
  TimeOfDay,
} from '../types/lighting';
import { EnergySavingsCalculator } from './EnergySavingsCalculator';
import { LuxHistoryChart } from './LuxHistoryChart';

const CURRENCY_OPTIONS: CurrencySymbol[] = ['$', '€', '£'];

const TARIFF_PRESETS: Array<{ label: string; rate: number; currency: CurrencySymbol }> = [
  { label: 'US Avg $0.16', rate: 0.16, currency: '$' },
  { label: 'High US $0.30', rate: 0.3, currency: '$' },
  { label: 'EU €0.32', rate: 0.32, currency: '€' },
  { label: 'UK £0.26', rate: 0.26, currency: '£' },
];

const TIME_ICONS: Record<TimeOfDay, React.FC<{ className?: string }>> = {
  day: Sunrise,
  noon: Sun,
  evening: Sunset,
  night: Moon,
};

interface AuditReportViewProps {
  room: SavedRoomAudit;
  isSaved: boolean;
  areaUnit: AreaUnit;
  proUnlocked: boolean;
  solarSchedule: SolarSchedule;
  tariff: ElectricityTariffSettings;
  onChangeTariff: (next: ElectricityTariffSettings) => void;
  liveLux: number;
  onBack: () => void;
  onSaveRoom: (room: SavedRoomAudit) => void;
  onExportPdf: (room: SavedRoomAudit) => void;
  onRescanRoom: (room: SavedRoomAudit) => void;
  onLogQuickLux: (room: SavedRoomAudit) => void;
  onDeleteRoom?: (id: string) => void;
  onTriggerPaywall: (trigger: PaywallTrigger) => void;
}

export const AuditReportView: React.FC<AuditReportViewProps> = ({
  room,
  isSaved,
  areaUnit,
  proUnlocked,
  solarSchedule,
  tariff,
  onChangeTariff,
  liveLux,
  onBack,
  onSaveRoom,
  onExportPdf,
  onRescanRoom,
  onLogQuickLux,
  onDeleteRoom,
  onTriggerPaywall,
}) => {
  const [evalTimeOfDay, setEvalTimeOfDay] = useState<TimeOfDay>(room.timeOfDay ?? 'day');
  const [tariffInputText, setTariffInputText] = useState<string>(tariff.ratePerKwh.toFixed(2));

  useEffect(() => {
    const currentParsed = parseFloat(tariffInputText);
    if (Number.isNaN(currentParsed) || Math.abs(currentParsed - tariff.ratePerKwh) > 0.001) {
      setTariffInputText(tariff.ratePerKwh.toFixed(2));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tariff.ratePerKwh]);
  const preset = getEffectiveRoomPreset(room.presetId, evalTimeOfDay, solarSchedule);
  const timeProfile = TIME_OF_DAY_PROFILES[evalTimeOfDay];
  const activeWindowLabel = solarSchedule.windows[evalTimeOfDay].label;
  const dailySchedule = getRoomDailySchedule(room.presetId, solarSchedule);
  const analysis = calculateRoomAudit(
    room.spots,
    room.areaSqMeters,
    preset,
    room.measuredKelvin,
    tariff
  );
  const [selectedBulbId, setSelectedBulbId] = useState<string>('led-800');
  const [justSaved, setJustSaved] = useState<boolean>(false);

  const selectedBulb =
    analysis.bulbOptions.find((b) => b.id === selectedBulbId) ?? analysis.bulbOptions[1];

  const sym = tariff.currencySymbol;

  // Estimate existing room LED wattage (~90 lm/W) + added bulb wattage for full-room monthly bill
  const existingLedWatts = Number((Math.max(400, analysis.estimatedUsefulLumens) / 90).toFixed(1));
  const addedLedWatts = analysis.lumenGap > 0 ? selectedBulb.totalWatts : 0;
  const fullRoomLedWatts = Number((existingLedWatts + addedLedWatts).toFixed(1));
  const addedMonthlyBill = estimateMonthlyElectricityBill(
    addedLedWatts,
    tariff.hoursPerDay,
    tariff.ratePerKwh
  );
  const fullRoomMonthlyBill = estimateMonthlyElectricityBill(
    fullRoomLedWatts,
    tariff.hoursPerDay,
    tariff.ratePerKwh
  );

  const handleTariffRateInput = (raw: string) => {
    setTariffInputText(raw);
    const parsed = parseFloat(raw);
    if (!Number.isNaN(parsed) && parsed > 0 && parsed <= 2) {
      onChangeTariff({ ...tariff, ratePerKwh: Number(parsed.toFixed(3)) });
    }
  };

  const handleTariffRateBlur = () => {
    const parsed = parseFloat(tariffInputText);
    const clamped = Number.isNaN(parsed)
      ? tariff.ratePerKwh
      : Math.max(0.01, Math.min(2.0, Number(parsed.toFixed(3))));
    setTariffInputText(clamped.toFixed(2));
    onChangeTariff({ ...tariff, ratePerKwh: clamped });
  };

  const handleSelectTariffPreset = (rate: number, currency: CurrencySymbol) => {
    setTariffInputText(rate.toFixed(2));
    onChangeTariff({ ...tariff, ratePerKwh: rate, currencySymbol: currency });
  };

  const plantBand =
    room.presetId === 'plants' ? getPlantLightRecommendation(analysis.averageLux) : null;

  const areaLabel =
    areaUnit === 'sqft'
      ? `${Math.round(room.areaSqMeters * SQFT_PER_SQM)} sq ft`
      : `${room.areaSqMeters.toFixed(1)} m²`;

  const uniformityTone =
    analysis.uniformityGrade === 'Even Distribution'
      ? 'text-emerald-700'
      : analysis.uniformityGrade === 'Moderate Contrast'
        ? 'text-amber-700'
        : 'text-rose-700';

  const statusTone =
    analysis.status === 'Optimal'
      ? {
          bg: 'bg-emerald-50/70 border-emerald-200',
          text: 'text-emerald-800',
          icon: <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />,
        }
      : analysis.status === 'Too Dim'
        ? {
            bg: 'bg-amber-50/80 border-amber-200',
            text: 'text-amber-900',
            icon: <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0" />,
          }
        : {
            bg: 'bg-rose-50/80 border-rose-200',
            text: 'text-rose-900',
            icon: <Sun className="w-5 h-5 text-rose-700 shrink-0" />,
          };

  const handleSaveClick = () => {
    onSaveRoom({ ...room, timeOfDay: evalTimeOfDay });
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 2400);
  };

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb & Report Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[42px] min-w-[42px] mt-0.5 flex items-center justify-center rounded-xl border border-[#E2E6EB] bg-white text-slate-600 hover:text-[#11161D] hover:bg-slate-50 transition-colors shrink-0 cursor-pointer"
            aria-label="Back"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#11161D]">{room.name}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>{preset.label}</span>
              <span aria-hidden="true">·</span>
              <span>{timeProfile.label} ({activeWindowLabel})</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{areaLabel}</span>
              <span aria-hidden="true">·</span>
              <span>
                Audited{' '}
                {new Date(room.updatedAt).toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => onRescanRoom(room)}
            className="min-h-[42px] px-3.5 py-2 bg-white border border-[#E2E6EB] hover:bg-slate-50 text-xs font-semibold text-[#11161D] rounded-xl flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Re-Scan</span>
          </button>

          <button
            type="button"
            onClick={() => onExportPdf({ ...room, timeOfDay: evalTimeOfDay })}
            className="min-h-[42px] px-3.5 py-2 bg-white border border-[#E2E6EB] hover:bg-slate-50 text-xs font-semibold text-[#11161D] rounded-xl flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export PDF</span>
            {!proUnlocked && <Lock className="w-3 h-3 text-amber-600 ml-0.5" />}
          </button>

          {!isSaved ? (
            <button
              type="button"
              onClick={handleSaveClick}
              className="min-h-[42px] px-4 py-2 bg-[#11161D] hover:bg-[#1E2733] text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              <BookmarkCheck className="w-3.5 h-3.5" />
              <span>{justSaved ? 'Saved' : 'Save Room'}</span>
            </button>
          ) : (
            onDeleteRoom && (
              <button
                type="button"
                onClick={() => onDeleteRoom(room.id)}
                className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl border border-[#E2E6EB] bg-white text-slate-500 hover:text-rose-600 hover:border-rose-200 transition-colors cursor-pointer"
                aria-label="Delete saved room"
                title="Delete saved room"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )
          )}
        </div>
      </div>

      {/* Circadian Time-of-Day Standard Switcher & 24-Hour Check */}
      <section className="bg-white border border-[#E2E6EB] rounded-2xl p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-[#11161D]">
              Evaluate Against Time-of-Day Standard
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              See how your {analysis.averageLux} lx scan performs at Day, Noon, Evening, and Night
            </div>
          </div>
          <div className="grid grid-cols-4 gap-1 p-1 bg-[#F2F4F7] rounded-xl shrink-0">
            {TIME_OF_DAY_LIST.map((slot) => {
              const active = slot.id === evalTimeOfDay;
              const Icon = TIME_ICONS[slot.id];
              return (
                <button
                  key={slot.id}
                  type="button"
                  onClick={() => setEvalTimeOfDay(slot.id)}
                  className={`min-h-[36px] px-2.5 py-1.5 text-xs font-medium rounded-lg flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                    active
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

        <div className="mt-4 pt-3.5 border-t border-[#EEF1F4] grid grid-cols-2 lg:grid-cols-4 gap-3">
          {dailySchedule.map(({ profile, preset: slotPreset }) => {
            const slotStatus = getLuxStatus(analysis.averageLux, slotPreset);
            const active = profile.id === evalTimeOfDay;
            const statusTextColor =
              slotStatus === 'Optimal'
                ? 'text-emerald-700'
                : slotStatus === 'Too Dim'
                  ? 'text-amber-700'
                  : 'text-rose-700';
            return (
              <button
                key={profile.id}
                type="button"
                onClick={() => setEvalTimeOfDay(profile.id)}
                className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                  active
                    ? 'border-[#11161D] bg-[#F8FAFC]'
                    : 'border-[#EEF1F4] hover:border-slate-300 bg-white'
                }`}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#11161D]">{profile.label}</span>
                  <span className={`font-semibold ${statusTextColor}`}>{slotStatus}</span>
                </div>
                <div className="mt-0.5 font-mono text-[10px] text-slate-400 tabular-nums">
                  {profile.windowLabel}
                </div>
                <div className="mt-1 font-mono text-[11px] font-medium text-slate-700 tabular-nums">
                  {slotPreset.targetFcMin}–{slotPreset.targetFcMax} fc · {slotPreset.recommendedKelvin}K
                </div>
                <div className="mt-0.5 font-mono text-[10px] text-slate-400 tabular-nums">
                  {slotPreset.targetLuxMin}–{slotPreset.targetLuxMax} lx · {slotPreset.recommendedCri}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Verdict Banner */}
      <section className={`rounded-2xl border p-5 sm:p-6 ${statusTone.bg}`}>
        <div className="flex items-start gap-3.5">
          <div className="mt-0.5">{statusTone.icon}</div>
          <div className="min-w-0 flex-1">
            <div className={`text-base sm:text-lg font-bold ${statusTone.text}`}>
              {analysis.status}
              {analysis.percentDelta !== 0 && (
                <span className="ml-2 font-mono text-sm font-semibold tabular-nums">
                  ({analysis.percentDelta > 0 ? `+${analysis.percentDelta}%` : `${analysis.percentDelta}%`} vs target)
                </span>
              )}
            </div>
            <p className="mt-1.5 text-sm text-slate-800 leading-relaxed max-w-3xl">
              {analysis.plainEnglishVerdict}
            </p>
          </div>
        </div>

        {/* 4 Key Audit Metrics */}
        <div className="mt-5 pt-5 border-t border-black/8 grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <div className="text-xs text-slate-600">Average Illuminance</div>
            <div className="mt-1 font-mono text-2xl font-semibold text-[#11161D] tabular-nums">
              {analysis.averageLux} <span className="text-xs font-normal text-slate-500">lx</span>
            </div>
            <div className="text-[11px] font-mono text-slate-500 tabular-nums mt-0.5">
              Target {preset.targetLuxMin}–{preset.targetLuxMax} lx
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-600">Useful Lumens in Room</div>
            <div className="mt-1 font-mono text-2xl font-semibold text-[#11161D] tabular-nums">
              {analysis.estimatedUsefulLumens.toLocaleString()}{' '}
              <span className="text-xs font-normal text-slate-500">lm</span>
            </div>
            <div className="text-[11px] font-mono text-slate-500 tabular-nums mt-0.5">
              {analysis.lumenGap > 0
                ? `Gap: +${analysis.lumenGap.toLocaleString()} lm`
                : 'Target flux achieved'}
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-600">Measured Light Tone</div>
            <div className="mt-1 flex items-center gap-2">
              <span
                className="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0"
                style={{ backgroundColor: kelvinToRgbCss(room.measuredKelvin) }}
                aria-hidden="true"
              />
              <span className="font-mono text-2xl font-semibold text-[#11161D] tabular-nums">
                {room.measuredKelvin.toLocaleString()}
              </span>
              <span className="font-mono text-xs text-slate-500">K</span>
            </div>
            <div className="text-[11px] text-slate-600 mt-0.5">
              {kelvinToLabel(room.measuredKelvin)} · {analysis.kelvinMatchStatus}
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-600">Room Uniformity (U₀)</div>
            <div className="mt-1 flex items-baseline gap-1.5 font-mono tabular-nums">
              <span className="text-2xl font-semibold text-[#11161D]">
                {analysis.uniformityRatio.toFixed(2)}
              </span>
              <span className="text-xs font-normal text-slate-500">
                ({Math.round(analysis.uniformityRatio * 100)}%)
              </span>
            </div>
            <div className={`text-[11px] font-medium mt-0.5 ${uniformityTone}`}>
              {analysis.uniformityGrade}
            </div>
          </div>
        </div>
      </section>

      {/* Historical Lux Readings Chart (Recharts) */}
      <LuxHistoryChart
        room={room}
        preset={preset}
        currentAverageLux={analysis.averageLux}
        currentMinLux={analysis.minLux}
        currentMaxLux={analysis.maxLux}
        liveLux={liveLux}
        onLogQuickLux={() => onLogQuickLux({ ...room, timeOfDay: evalTimeOfDay })}
        onRescanRoom={() => onRescanRoom(room)}
      />

      {/* Main 2-Column Report Breakdown: Heatmap + Bulb Calculator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: 5-Point Spatial Heatmap */}
        <section className="lg:col-span-5 bg-white border border-[#E2E6EB] rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#11161D]">5-Point Spatial Heatmap</h2>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {room.lengthM.toFixed(1)} × {room.widthM.toFixed(1)} m
            </span>
          </div>

          <div className="mt-4 bg-[#11161D] rounded-xl p-5 relative overflow-hidden">
            <svg
              viewBox="0 0 320 220"
              className="w-full h-auto"
              role="img"
              aria-label="5-point room luminance heatmap"
            >
              <defs>
                {room.spots.map((spot) => {
                  const ratio = Math.min(1, spot.lux / Math.max(1, preset.targetLuxMax));
                  const stopColor =
                    spot.lux < preset.targetLuxMin
                      ? `rgba(245, 158, 11, ${(0.22 + ratio * 0.45).toFixed(2)})`
                      : spot.lux > preset.targetLuxMax
                        ? 'rgba(248, 113, 113, 0.65)'
                        : `rgba(52, 211, 153, ${(0.35 + ratio * 0.4).toFixed(2)})`;
                  return (
                    <radialGradient key={spot.id} id={`heat-${spot.id}`} cx="50%" cy="50%" r="50%">
                      <stop offset="0%" stopColor={stopColor} />
                      <stop offset="100%" stopColor="rgba(17, 22, 29, 0)" />
                    </radialGradient>
                  );
                })}
              </defs>

              {/* Floor boundary */}
              <rect
                x="10"
                y="10"
                width="300"
                height="200"
                rx="8"
                fill="#171E28"
                stroke="#334155"
                strokeWidth="1.5"
              />

              {/* Soft heat plumes */}
              {room.spots.map((spot) => {
                const cx = 10 + (spot.xPercent / 100) * 300;
                const cy = 10 + (spot.yPercent / 100) * 200;
                return (
                  <circle key={`plume-${spot.id}`} cx={cx} cy={cy} r={88} fill={`url(#heat-${spot.id})`} />
                );
              })}

              {/* Spot pins & exact readings */}
              {room.spots.map((spot) => {
                const cx = 10 + (spot.xPercent / 100) * 300;
                const cy = 10 + (spot.yPercent / 100) * 200;
                const fill =
                  spot.lux < preset.targetLuxMin
                    ? '#F59E0B'
                    : spot.lux > preset.targetLuxMax
                      ? '#EF4444'
                      : '#10B981';
                const isDarkestCorner = spot.id === analysis.darkestCorner.cornerId;

                return (
                  <g key={`pin-${spot.id}`}>
                    {isDarkestCorner && (
                      <circle
                        cx={cx}
                        cy={cy}
                        r={20}
                        fill="none"
                        stroke="#F59E0B"
                        strokeWidth="1.5"
                        strokeDasharray="3 3"
                      />
                    )}
                    <circle cx={cx} cy={cy} r={14} fill={fill} stroke="#11161D" strokeWidth="2.5" />
                    <text
                      x={cx}
                      y={cy + 1}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      className="fill-[#11161D] font-mono text-[11px] font-bold"
                    >
                      {spot.id}
                    </text>
                    <text
                      x={cx}
                      y={cy + 27}
                      textAnchor="middle"
                      className="fill-white font-mono text-[11px] font-medium tabular-nums"
                    >
                      {spot.lux} lx
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Darkest-Corner Recommendation Callout */}
          <div
            className={`mt-4 rounded-xl border p-3.5 ${
              analysis.darkestCorner.recommendedLampLumens > 0
                ? 'bg-amber-50/70 border-amber-200/80'
                : 'bg-[#F8FAFC] border-[#EEF1F4]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                Darkest-Corner Recommendation
              </span>
              <span className={`text-[11px] font-mono font-semibold tabular-nums ${uniformityTone}`}>
                U₀ {analysis.uniformityRatio.toFixed(2)}
              </span>
            </div>
            <div className="mt-1 text-xs font-semibold text-[#11161D]">
              {analysis.darkestCorner.headline}
            </div>
            <p className="mt-1 text-xs text-slate-700 leading-relaxed">
              {analysis.darkestCorner.recommendation}
            </p>
            <div className="mt-2 pt-2 border-t border-black/6 flex items-center justify-between text-[11px] font-mono text-slate-500 tabular-nums">
              <span>
                Min {analysis.minLux} / Max {analysis.maxLux} lx
              </span>
              <span>
                {analysis.darkestCorner.recommendedLampLumens > 0
                  ? `Corner lamp: ~${analysis.darkestCorner.recommendedLampLumens} lm`
                  : analysis.uniformityGrade}
              </span>
            </div>
          </div>

          {/* Compact Spot Table */}
          <div className="mt-4 pt-3.5 border-t border-[#EEF1F4] divide-y divide-[#F1F5F9]">
            {room.spots.map((spot) => {
              const spotStatus =
                spot.lux < preset.targetLuxMin
                  ? 'Dim'
                  : spot.lux > preset.targetLuxMax
                    ? 'Bright'
                    : 'Good';
              const isDarkestCorner = spot.id === analysis.darkestCorner.cornerId;
              return (
                <div key={spot.id} className="py-2 flex items-center justify-between text-xs">
                  <span className="text-slate-600">
                    {spot.id}. {spot.label}
                    {isDarkestCorner && (
                      <span className="ml-1.5 text-[11px] font-medium text-amber-700">
                        · Darkest corner
                      </span>
                    )}
                  </span>
                  <div className="flex items-center gap-3 font-mono tabular-nums">
                    <span className="font-semibold text-[#11161D]">{spot.lux} lx</span>
                    <span
                      className={
                        spotStatus === 'Good'
                          ? 'text-emerald-700 w-11 text-right'
                          : spotStatus === 'Dim'
                            ? 'text-amber-700 w-11 text-right'
                            : 'text-rose-700 w-11 text-right'
                      }
                    >
                      {spotStatus}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Right: Bulb Shopping Calculator */}
        <section className="lg:col-span-7 bg-white border border-[#E2E6EB] rounded-2xl p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#EEF1F4]">
            <div>
              <h2 className="text-base font-semibold text-[#11161D]">Bulb Shopping Calculator</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Formula: (Target {preset.targetLuxMid} lx − Actual {analysis.averageLux} lx) × {room.areaSqMeters.toFixed(1)} m²
              </p>
            </div>
            <div className="font-mono text-sm font-semibold text-[#11161D] tabular-nums">
              {analysis.lumenGap > 0
                ? `+${analysis.lumenGap.toLocaleString()} lm needed`
                : '0 lm gap'}
            </div>
          </div>

          {/* Headline Summary (Always visible for Free & Pro) */}
          <div className="mt-4 py-3.5 px-4 rounded-xl bg-[#F8FAFC] border border-[#EEF1F4] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="text-sm font-medium text-[#11161D]">
              {analysis.lumenGap > 0
                ? `Needs ~${analysis.lumenGap.toLocaleString()} more lumens`
                : 'Current brightness meets room target'}
            </div>
            <div className="text-xs text-slate-600 font-mono">
              Target tone: {preset.recommendedKelvinLabel} · {preset.recommendedCri}
            </div>
          </div>

          {/* Electricity Tariff Input & Monthly Lighting Bill Estimator */}
          <div className="mt-4 p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E6EB] space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-[#11161D]">
                  Electricity Tariff &amp; Monthly Bill Estimate
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Enter your utility rate per kWh and daily runtime to estimate monthly LED costs
                </div>
              </div>
              <div className="flex items-center gap-1 p-0.5 bg-[#EEF1F4] rounded-lg">
                {CURRENCY_OPTIONS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => onChangeTariff({ ...tariff, currencySymbol: c })}
                    className={`min-h-[28px] min-w-[28px] px-2 text-xs font-mono font-semibold rounded-md transition-colors cursor-pointer ${
                      tariff.currencySymbol === c
                        ? 'bg-white text-[#11161D] shadow-xs'
                        : 'text-slate-600 hover:text-[#11161D]'
                    }`}
                    aria-label={`Set currency to ${c}`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="bulb-tariff-rate" className="block text-[11px] font-medium text-slate-600 mb-1">
                  Electricity Tariff ({sym} / kWh)
                </label>
                <div className="relative flex items-center">
                  <span className="absolute left-3 font-mono text-xs text-slate-500 pointer-events-none">
                    {sym}
                  </span>
                  <input
                    id="bulb-tariff-rate"
                    type="number"
                    min={0.01}
                    max={2.0}
                    step={0.01}
                    value={tariffInputText}
                    onChange={(e) => handleTariffRateInput(e.target.value)}
                    onBlur={handleTariffRateBlur}
                    className="w-full min-h-[40px] pl-7 pr-14 py-1.5 font-mono text-sm bg-white border border-[#D4DBE3] rounded-lg text-[#11161D] tabular-nums focus:outline-none focus:border-[#11161D]"
                  />
                  <span className="absolute right-3 font-mono text-[11px] text-slate-400 pointer-events-none">
                    / kWh
                  </span>
                </div>
              </div>

              <div>
                <label htmlFor="bulb-tariff-hours" className="block text-[11px] font-medium text-slate-600 mb-1">
                  Daily Lighting Usage
                </label>
                <div className="relative flex items-center">
                  <input
                    id="bulb-tariff-hours"
                    type="number"
                    min={1}
                    max={24}
                    step={1}
                    value={tariff.hoursPerDay}
                    onChange={(e) => {
                      const val = Math.max(1, Math.min(24, Math.round(Number(e.target.value) || 1)));
                      onChangeTariff({ ...tariff, hoursPerDay: val });
                    }}
                    className="w-full min-h-[40px] pl-3 pr-20 py-1.5 font-mono text-sm bg-white border border-[#D4DBE3] rounded-lg text-[#11161D] tabular-nums focus:outline-none focus:border-[#11161D]"
                  />
                  <span className="absolute right-3 font-mono text-[11px] text-slate-400 pointer-events-none">
                    hrs / day
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {TARIFF_PRESETS.map((tp) => {
                const active =
                  tariff.currencySymbol === tp.currency &&
                  Math.abs(tariff.ratePerKwh - tp.rate) < 0.005;
                return (
                  <button
                    key={tp.label}
                    type="button"
                    onClick={() => handleSelectTariffPreset(tp.rate, tp.currency)}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'border-[#11161D] bg-[#11161D] text-white'
                        : 'border-[#E2E6EB] bg-white text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    {tp.label}
                  </button>
                );
              })}
            </div>

            {/* Live Monthly Bill Readout Strip */}
            <div className="pt-3 border-t border-[#E2E6EB] grid grid-cols-2 sm:grid-cols-3 gap-3">
              {analysis.lumenGap > 0 && (
                <div>
                  <div className="text-[11px] text-slate-500">Added LEDs / Month</div>
                  <div className="mt-0.5 font-mono text-lg font-bold text-[#11161D] tabular-nums">
                    {sym}
                    {addedMonthlyBill.monthlyCost.toFixed(2)}
                    <span className="text-xs font-normal text-slate-500">/mo</span>
                  </div>
                  <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                    {addedMonthlyBill.monthlyKwh} kWh · {addedLedWatts} W
                  </div>
                </div>
              )}

              <div>
                <div className="text-[11px] text-slate-500">
                  {analysis.lumenGap > 0 ? 'Est. Full Room / Month' : 'Est. Room Bill / Month'}
                </div>
                <div className="mt-0.5 font-mono text-lg font-bold text-emerald-700 tabular-nums">
                  {sym}
                  {fullRoomMonthlyBill.monthlyCost.toFixed(2)}
                  <span className="text-xs font-normal text-slate-500">/mo</span>
                </div>
                <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                  {fullRoomMonthlyBill.monthlyKwh} kWh · ~{fullRoomLedWatts} W LED
                </div>
              </div>

              <div className="col-span-2 sm:col-span-1">
                <div className="text-[11px] text-slate-500">Projected Annual Bill</div>
                <div className="mt-0.5 font-mono text-lg font-bold text-[#11161D] tabular-nums">
                  {sym}
                  {(analysis.lumenGap > 0
                    ? addedMonthlyBill.annualCost
                    : fullRoomMonthlyBill.annualCost
                  ).toFixed(2)}
                  <span className="text-xs font-normal text-slate-500">/yr</span>
                </div>
                <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                  at {sym}
                  {tariff.ratePerKwh.toFixed(2)}/kWh · {tariff.hoursPerDay}h/day
                </div>
              </div>
            </div>
          </div>

          {/* Pro-Gated Exact Bulb Plan Breakdown */}
          {!proUnlocked && analysis.lumenGap > 0 ? (
            <div className="mt-5 relative">
              {/* Blurred preview table */}
              <div className="select-none pointer-events-none blur-[5px] opacity-65 space-y-2.5" aria-hidden="true">
                {analysis.bulbOptions.slice(0, 4).map((opt) => (
                  <div
                    key={opt.id}
                    className="p-3.5 rounded-xl border border-[#E2E6EB] flex items-center justify-between"
                  >
                    <div>
                      <div className="text-sm font-semibold text-[#11161D]">{opt.name}</div>
                      <div className="text-xs text-slate-500 font-mono">
                        {opt.totalLumens} lm · {opt.totalWatts} W · {sym}
                        {opt.monthlyCost.toFixed(2)}/mo
                      </div>
                    </div>
                    <div className="font-mono text-base font-bold text-[#11161D]">
                      {opt.countNeeded} {opt.unitLabel}
                    </div>
                  </div>
                ))}
              </div>

              {/* Crisp Soft-Gate Overlay */}
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-5 bg-white/75 backdrop-blur-[2px] rounded-xl border border-[#E2E6EB]">
                <Lock className="w-5 h-5 text-amber-700 mb-2" />
                <h3 className="text-base font-semibold text-[#11161D]">
                  Unlock Exact LED Bulb Shopping List
                </h3>
                <p className="mt-1 text-xs text-slate-600 max-w-sm">
                  See exact bulb counts across 600–1,600 lm LEDs, ceiling panels, wattage draw, and monthly electricity bills.
                </p>
                <button
                  type="button"
                  onClick={() => onTriggerPaywall('bulb_calculator')}
                  className="mt-4 min-h-[44px] px-5 py-2.5 bg-[#11161D] hover:bg-[#1E2733] text-white text-xs font-semibold rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                >
                  Unlock Exact Bulb Plan
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-5 space-y-4">
              {analysis.lumenGap > 0 ? (
                <>
                  {/* Selectable Bulb Equivalent Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {analysis.bulbOptions.map((opt) => {
                      const active = opt.id === selectedBulb.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setSelectedBulbId(opt.id)}
                          className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                            active
                              ? 'border-[#11161D] bg-[#11161D] text-white'
                              : 'border-[#E2E6EB] bg-white hover:border-slate-300 text-[#11161D]'
                          }`}
                        >
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="text-xs font-semibold truncate">{opt.name}</span>
                            <span className="font-mono text-sm font-bold whitespace-nowrap shrink-0 tabular-nums">
                              {opt.countNeeded} {opt.unitLabel}
                            </span>
                          </div>
                          <div
                            className={`mt-1.5 flex items-center justify-between text-[11px] font-mono tabular-nums ${
                              active ? 'text-slate-300' : 'text-slate-500'
                            }`}
                          >
                            <span>
                              +{opt.totalLumens.toLocaleString()} lm · {opt.totalWatts} W
                            </span>
                            <span className={active ? 'text-amber-300 font-semibold' : 'text-[#11161D] font-semibold'}>
                              {sym}
                              {opt.monthlyCost.toFixed(2)}/mo
                            </span>
                          </div>
                          <div
                            className={`mt-0.5 flex items-center justify-between text-[10px] font-mono tabular-nums ${
                              active ? 'text-slate-400' : 'text-slate-400'
                            }`}
                          >
                            <span>{opt.monthlyKwh} kWh/mo</span>
                            <span>
                              {sym}
                              {opt.annualCostUsd.toFixed(2)}/yr
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Selected Shopping Spec Summary */}
                  <div className="pt-4 border-t border-[#EEF1F4] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div>
                      <span className="text-slate-500">Shopping spec: </span>
                      <strong className="font-semibold text-[#11161D]">
                        {selectedBulb.countNeeded} × {selectedBulb.name} at {preset.recommendedKelvin}K ({preset.recommendedCri})
                      </strong>
                    </div>
                    <span className="font-mono text-slate-600 tabular-nums whitespace-nowrap">
                      {sym}
                      {selectedBulb.monthlyCost.toFixed(2)}/mo · {selectedBulb.monthlyKwh} kWh/mo
                    </span>
                  </div>
                </>
              ) : (
                <p className="text-sm text-slate-600 leading-relaxed">
                  No additional bulbs are needed to hit the brightness target. Focus on color temperature consistency and fixture placement to keep shadows soft.
                </p>
              )}

              {/* Kelvin Alignment Advice */}
              <div className="pt-4 border-t border-[#EEF1F4]">
                <div className="text-xs font-semibold text-[#11161D]">Color Temperature Assessment</div>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">{analysis.kelvinAdvice}</p>
              </div>

              {/* Plant Matcher Bonus Section when applicable */}
              {plantBand && (
                <div className="pt-4 border-t border-[#EEF1F4]">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-emerald-700">
                      Houseplant Matcher · {plantBand.tier}
                    </span>
                    <span className="font-mono text-slate-500">{plantBand.rangeLabel}</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{plantBand.summary}</p>
                  <p className="mt-1.5 text-xs text-[#11161D]">
                    Recommended species: {plantBand.plants.join(' · ')}
                  </p>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* LED Energy Cost & Monthly/Annual Electricity Savings Calculator */}
      <EnergySavingsCalculator
        selectedBulb={selectedBulb}
        lumenGap={analysis.lumenGap}
        estimatedUsefulLumens={analysis.estimatedUsefulLumens}
        roomName={room.name}
        tariff={tariff}
        onChangeTariff={onChangeTariff}
        proUnlocked={proUnlocked}
        onUnlockPro={() => onTriggerPaywall('bulb_calculator')}
      />
    </div>
  );
};
