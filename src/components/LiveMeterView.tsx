import React, { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  BookOpen,
  Camera,
  ChevronDown,
  ChevronRight,
  Compass,
  Cpu,
  Eye,
  FileText,
  Home,
  Lock,
  Monitor,
  Moon,
  Plus,
  RotateCcw,
  ScanLine,
  Scissors,
  SlidersHorizontal,
  Sun,
  Sunrise,
  Sunset,
  Target,
  Thermometer,
  Trash2,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { LightSensorState } from '../hooks/useLightSensor';
import { useLuxDeviationAlert } from '../hooks/useLuxDeviationAlert';
import { playDeviationTone, unlockAlertAudio } from '../lib/alertAudio';
import {
  customTargetToRoomPreset,
  EVERYDAY_ROOM_PRESETS,
  getEffectiveRoomPreset,
  getLuxStatus,
  getPercentDelta,
  getPlantLightRecommendation,
  getRoomDailySchedule,
  kelvinToRgbCss,
  QUICK_TASK_PRESETS,
  ROOM_PRESET_LIST,
  SPECIALIZED_ROOM_PRESETS,
  taskPresetToRoomPreset,
  TIME_OF_DAY_LIST,
  TIME_OF_DAY_PROFILES,
} from '../lib/photometry';
import { formatMinutesAsTime, SolarSchedule } from '../lib/solar';
import {
  AreaUnit,
  CalibrationSettings,
  CircadianSettings,
  CustomLuxTarget,
  LuxAlertSettings,
  PaywallTrigger,
  RoomPresetId,
  TaskPresetIconKey,
  TimeOfDay,
} from '../types/lighting';
import { HomeownerQuickStart } from './HomeownerQuickStart';
import { LuxArcGauge } from './LuxArcGauge';
import { LuxLiveSparkline } from './LuxHistoryChart';

interface LiveMeterViewProps {
  sensor: LightSensorState;
  activePresetId: RoomPresetId;
  onSelectPreset: (id: RoomPresetId) => void;
  activeTimeOfDay: TimeOfDay;
  onSelectTimeOfDay: (timeOfDay: TimeOfDay) => void;
  customTargets: CustomLuxTarget[];
  activeCustomTargetId: string | null;
  onSelectCustomTarget: (id: string | null) => void;
  onAddCustomTarget: (target: Omit<CustomLuxTarget, 'id'>) => void;
  onDeleteCustomTarget: (id: string) => void;
  solarSchedule: SolarSchedule;
  circadianSettings: CircadianSettings;
  isAutoTimeOfDay: boolean;
  onResetAutoTime: () => void;
  onOpenCircadianSettings: () => void;
  calibration: CalibrationSettings;
  alertSettings: LuxAlertSettings;
  onChangeAlertSettings: (next: LuxAlertSettings) => void;
  areaUnit: AreaUnit;
  onChangeAreaUnit: (unit: AreaUnit) => void;
  proUnlocked: boolean;
  onTriggerPaywall: (trigger: PaywallTrigger) => void;
  showOnboarding: boolean;
  onDismissOnboarding: () => void;
  onStartAudit: () => void;
  onOpenColorTab: () => void;
  onOpenCalibration: () => void;
}

const SIMULATOR_PRESETS = [
  { label: 'Night Lamp', lux: 45 },
  { label: 'Dim Office', lux: 185 },
  { label: 'Bright Desk', lux: 430 },
  { label: 'Midday Sun', lux: 680 },
  { label: 'Sunny Window', lux: 1180 },
];

const QUICK_KELVIN_CHOICES = [2700, 3000, 4000, 5000];
const ALERT_THRESHOLD_OPTIONS = [15, 25, 40, 60];
const ALERT_COOLDOWN_OPTIONS = [
  { value: 0, label: 'Once' },
  { value: 4, label: '4s' },
  { value: 8, label: '8s' },
  { value: 15, label: '15s' },
];

const TIME_ICONS: Record<TimeOfDay, React.FC<{ className?: string }>> = {
  day: Sunrise,
  noon: Sun,
  evening: Sunset,
  night: Moon,
};

const TASK_ICONS: Record<TaskPresetIconKey, React.FC<{ className?: string }>> = {
  reading: BookOpen,
  drafting: Compass,
  screen: Monitor,
  video: Video,
  craft: Scissors,
  winddown: Moon,
};

type ControlDrawer = 'schedule' | 'targets' | 'alerts' | null;

export const LiveMeterView: React.FC<LiveMeterViewProps> = ({
  sensor,
  activePresetId,
  onSelectPreset,
  activeTimeOfDay,
  onSelectTimeOfDay,
  customTargets,
  activeCustomTargetId,
  onSelectCustomTarget,
  onAddCustomTarget,
  onDeleteCustomTarget,
  solarSchedule,
  circadianSettings,
  isAutoTimeOfDay,
  onResetAutoTime,
  onOpenCircadianSettings,
  calibration,
  alertSettings,
  onChangeAlertSettings,
  areaUnit,
  onChangeAreaUnit,
  proUnlocked,
  onTriggerPaywall,
  showOnboarding,
  onDismissOnboarding,
  onStartAudit,
  onOpenColorTab,
  onOpenCalibration,
}) => {
  const [activeDrawer, setActiveDrawer] = useState<ControlDrawer>(null);
  const [showPresetCatalog, setShowPresetCatalog] = useState(false);
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftMinLux, setDraftMinLux] = useState('300');
  const [draftMaxLux, setDraftMaxLux] = useState('500');
  const [draftKelvin, setDraftKelvin] = useState(4000);

  const toggleDrawer = (drawer: Exclude<ControlDrawer, null>) => {
    setActiveDrawer((current) => (current === drawer ? null : drawer));
  };

  const quickBarPresetIds: RoomPresetId[] = ['office', 'workshop', 'studio', 'living'];
  const visibleQuickPresets = quickBarPresetIds.includes(activePresetId)
    ? quickBarPresetIds.map((id) => ROOM_PRESET_LIST.find((p) => p.id === id)!)
    : [
        ...quickBarPresetIds.slice(0, 3).map((id) => ROOM_PRESET_LIST.find((p) => p.id === id)!),
        ROOM_PRESET_LIST.find((p) => p.id === activePresetId)!,
      ];

  const roomPreset = getEffectiveRoomPreset(activePresetId, activeTimeOfDay, solarSchedule);
  const activeTaskPreset =
    activeCustomTargetId
      ? QUICK_TASK_PRESETS.find((t) => t.id === activeCustomTargetId) ?? null
      : null;
  const activeCustomTarget =
    activeCustomTargetId && !activeTaskPreset
      ? customTargets.find((t) => t.id === activeCustomTargetId) ?? null
      : null;
  const hasTargetOverride = Boolean(activeTaskPreset || activeCustomTarget);
  const preset = activeTaskPreset
    ? taskPresetToRoomPreset(activeTaskPreset)
    : activeCustomTarget
      ? customTargetToRoomPreset(activeCustomTarget)
      : roomPreset;
  const timeProfile = TIME_OF_DAY_PROFILES[activeTimeOfDay];
  const activeWindowLabel = solarSchedule.windows[activeTimeOfDay].label;
  const dailySchedule = getRoomDailySchedule(activePresetId, solarSchedule);
  const status = getLuxStatus(sensor.lux, preset);
  const delta = getPercentDelta(sensor.lux, preset);
  const plantBand =
    !hasTargetOverride && activePresetId === 'plants'
      ? getPlantLightRecommendation(sensor.lux)
      : null;

  const {
    deviation,
    visualAlertActive,
    audioAlertActive,
    silenceCurrentBreach,
  } = useLuxDeviationAlert(sensor.lux, preset, alertSettings);

  const toggleAudioAlert = () => {
    const nextAudio = !alertSettings.audioEnabled;
    if (nextAudio) {
      unlockAlertAudio();
      playDeviationTone('optimal', alertSettings.volume);
    }
    onChangeAlertSettings({ ...alertSettings, audioEnabled: nextAudio });
  };

  const toggleVisualAlert = () => {
    onChangeAlertSettings({ ...alertSettings, visualEnabled: !alertSettings.visualEnabled });
  };

  const estimatedQuickLumensGap =
    sensor.lux < preset.targetLuxMid
      ? Math.round((preset.targetLuxMid - sensor.lux) * (preset.defaultLengthM * preset.defaultWidthM))
      : 0;

  const handleSaveCustomTarget = (e: React.FormEvent) => {
    e.preventDefault();
    const minVal = Math.max(5, Math.min(2400, Math.round(Number(draftMinLux) || 200)));
    const maxVal = Math.max(minVal + 20, Math.min(3000, Math.round(Number(draftMaxLux) || minVal + 150)));
    const cleanName = draftName.trim() || `${minVal}–${maxVal} lx Target`;
    onAddCustomTarget({
      name: cleanName,
      targetLuxMin: minVal,
      targetLuxMax: maxVal,
      recommendedKelvin: draftKelvin,
    });
    setDraftName('');
    setShowCustomForm(false);
  };

  const handleCaptureLiveRange = () => {
    const base = Math.max(20, sensor.lux);
    const minVal = Math.max(10, Math.round((base * 0.8) / 5) * 5);
    const maxVal = Math.max(minVal + 30, Math.round((base * 1.2) / 5) * 5);
    setDraftMinLux(String(minVal));
    setDraftMaxLux(String(maxVal));
  };

  const ActiveTimeIcon = TIME_ICONS[activeTimeOfDay];

  return (
    <div>
      {showOnboarding && (
        <HomeownerQuickStart
          activePresetId={activePresetId}
          areaUnit={areaUnit}
          liveLux={sensor.lux}
          sensorSource={sensor.source}
          onSelectPreset={onSelectPreset}
          onChangeAreaUnit={onChangeAreaUnit}
          onStartFirstAudit={onStartAudit}
          onDismiss={onDismissOnboarding}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Left Main Photometric Stage — Calm, Gauge-First Instrument Layout */}
        <section className="lg:col-span-7 bg-white border border-[#E2E6EB] rounded-2xl p-5 sm:p-7">
          {/* Single Clean Header Row: Title + Quick Room Presets & Full Catalog Toggle */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#EEF1F4]">
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-[#11161D]">
                Live Illuminance Meter
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                {activeTaskPreset
                  ? `Task preset · ${activeTaskPreset.label} (${activeTaskPreset.targetFcMin}–${activeTaskPreset.targetFcMax} fc)`
                  : activeCustomTarget
                    ? `Custom target · ${activeCustomTarget.name}`
                    : `${roomPreset.label} · ${timeProfile.label} (${activeWindowLabel})`}
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#F2F4F7] rounded-xl overflow-x-auto">
              {visibleQuickPresets.map((item) => {
                const active = !hasTargetOverride && item.id === activePresetId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectPreset(item.id);
                      setShowPresetCatalog(false);
                    }}
                    className={`px-2.5 py-1.5 min-h-[36px] text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-white text-[#11161D] shadow-xs'
                        : 'text-slate-600 hover:text-[#11161D]'
                    }`}
                  >
                    {item.shortLabel}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setShowPresetCatalog((prev) => !prev)}
                aria-expanded={showPresetCatalog}
                className={`px-2.5 py-1.5 min-h-[36px] text-xs font-medium rounded-lg inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  showPresetCatalog
                    ? 'bg-[#11161D] text-white'
                    : 'text-slate-600 hover:text-[#11161D]'
                }`}
              >
                <span>All ({ROOM_PRESET_LIST.length})</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${showPresetCatalog ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>
            </div>
          </div>

          {/* Expandable Categorized Room Preset Catalog (Specialized Workspaces + Everyday Rooms) */}
          {showPresetCatalog && (
            <div className="mt-4 p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E6EB] space-y-4">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-[#11161D]">Specialized Spaces</span>
                  <span className="text-[11px] text-slate-400">Custom foot-candle &amp; Kelvin standards</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {SPECIALIZED_ROOM_PRESETS.map((item) => {
                    const selected = !hasTargetOverride && item.id === activePresetId;
                    const eff = getEffectiveRoomPreset(item.id, activeTimeOfDay, solarSchedule);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onSelectPreset(item.id);
                          setShowPresetCatalog(false);
                        }}
                        className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                          selected
                            ? 'border-[#11161D] bg-[#11161D] text-white'
                            : 'border-[#E2E6EB] bg-white text-[#11161D] hover:border-slate-300'
                        }`}
                      >
                        <div className="text-xs font-semibold leading-tight">{item.label}</div>
                        <div
                          className={`mt-1 font-mono text-[11px] font-medium tabular-nums ${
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
                          <span className="truncate">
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
                  <span className="text-[11px] text-slate-400">Residential comfort standards</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {EVERYDAY_ROOM_PRESETS.map((item) => {
                    const selected = !hasTargetOverride && item.id === activePresetId;
                    const eff = getEffectiveRoomPreset(item.id, activeTimeOfDay, solarSchedule);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onSelectPreset(item.id);
                          setShowPresetCatalog(false);
                        }}
                        className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                          selected
                            ? 'border-[#11161D] bg-[#11161D] text-white'
                            : 'border-[#E2E6EB] bg-white text-[#11161D] hover:border-slate-300'
                        }`}
                      >
                        <div className="text-xs font-semibold leading-tight">{item.label}</div>
                        <div
                          className={`mt-1 font-mono text-[11px] font-medium tabular-nums ${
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
                          <span className="truncate">{eff.targetLuxMin}–{eff.targetLuxMax} lx</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Active Visual Deviation Alert Banner (only shown on significant deviation) */}
          {visualAlertActive && (
            <div
              role="status"
              aria-live="polite"
              className={`mt-4 rounded-xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                deviation.direction === 'low'
                  ? 'bg-amber-50/90 border-amber-300 text-amber-950'
                  : 'bg-rose-50/90 border-rose-300 text-rose-950'
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                {deviation.direction === 'low' ? (
                  <AlertTriangle className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" aria-hidden="true" />
                ) : (
                  <Sun className="w-4 h-4 text-rose-700 mt-0.5 shrink-0" aria-hidden="true" />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-semibold">
                    {deviation.direction === 'low'
                      ? `Significant Drop · ${deviation.absPercentDelta}% Below ${preset.shortLabel} Target`
                      : `Significant Excess · +${deviation.absPercentDelta}% Above ${preset.shortLabel} Ceiling`}
                  </div>
                  <div className="mt-0.5 text-xs opacity-85 font-mono tabular-nums">
                    {deviation.direction === 'low'
                      ? `${deviation.luxOffTarget.toLocaleString()} lx below ${preset.targetLuxMin} lx minimum`
                      : `${deviation.luxOffTarget.toLocaleString()} lx above ${preset.targetLuxMax} lx ceiling`}
                    {audioAlertActive ? ' · Audio chime active' : ''}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {alertSettings.audioEnabled && (
                  <button
                    type="button"
                    onClick={toggleAudioAlert}
                    className="min-h-[32px] px-2.5 py-1 text-xs font-medium bg-white/85 hover:bg-white border border-black/12 text-[#11161D] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Mute Audio
                  </button>
                )}
                <button
                  type="button"
                  onClick={silenceCurrentBreach}
                  className="min-h-[32px] px-2.5 py-1 text-xs font-medium bg-white/85 hover:bg-white border border-black/12 text-[#11161D] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  Silence
                </button>
              </div>
            </div>
          )}

          {/* Hero Circular Gauge — Immediate Primary Focal Anchor */}
          <div className="py-5 sm:py-7">
            <LuxArcGauge
              lux={sensor.lux}
              preset={preset}
              isSteady={sensor.isSteady}
              timeOfDayLabel={
                activeTaskPreset
                  ? 'Task'
                  : activeCustomTarget
                    ? 'Custom'
                    : timeProfile.label
              }
              visualAlertActive={visualAlertActive}
              alertDirection={deviation.direction}
            />
          </div>

          {/* One-Tap Specialized Task Illuminance Presets (Reading, Drafting, Screen Work, etc.) */}
          <div className="pt-4 border-t border-[#EEF1F4]">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-semibold text-[#11161D]">Quick Task Presets</span>
              {activeTaskPreset ? (
                <button
                  type="button"
                  onClick={() => onSelectCustomTarget(null)}
                  className="text-[11px] font-medium text-amber-700 hover:text-amber-800 underline underline-offset-2 whitespace-nowrap cursor-pointer"
                >
                  Return to {roomPreset.shortLabel}
                </button>
              ) : (
                <span className="text-[11px] text-slate-400">
                  One-tap IES desk &amp; task targets
                </span>
              )}
            </div>

            <div
              className="flex items-center gap-1.5 overflow-x-auto pb-1"
              role="group"
              aria-label="Specialized task illuminance presets"
            >
              <button
                type="button"
                onClick={() => onSelectCustomTarget(null)}
                aria-pressed={!hasTargetOverride}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  !hasTargetOverride
                    ? 'border-[#11161D] bg-[#11161D] text-white'
                    : 'border-[#E2E6EB] bg-white text-slate-600 hover:border-slate-300 hover:text-[#11161D]'
                }`}
              >
                <Home className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{roomPreset.shortLabel}</span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    !hasTargetOverride ? 'text-slate-300' : 'text-slate-400'
                  }`}
                >
                  {roomPreset.targetLuxMin}–{roomPreset.targetLuxMax}
                </span>
              </button>

              {QUICK_TASK_PRESETS.map((task) => {
                const selected = activeTaskPreset?.id === task.id;
                const TaskIcon = TASK_ICONS[task.iconKey];
                return (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => onSelectCustomTarget(selected ? null : task.id)}
                    aria-pressed={selected}
                    title={`${task.label}: ${task.targetLuxMin}–${task.targetLuxMax} lx (${task.targetFcMin}–${task.targetFcMax} fc) · ${task.recommendedKelvin}K · ${task.recommendedCri}`}
                    className={`min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      selected
                        ? 'border-[#11161D] bg-[#11161D] text-white'
                        : 'border-[#E2E6EB] bg-white text-slate-700 hover:border-slate-300 hover:text-[#11161D]'
                    }`}
                  >
                    <TaskIcon
                      className={`w-3.5 h-3.5 shrink-0 ${
                        selected ? 'text-amber-300' : 'text-slate-400'
                      }`}
                      aria-hidden="true"
                    />
                    <span>{task.shortLabel}</span>
                    <span
                      className={`font-mono text-[11px] tabular-nums ${
                        selected ? 'text-amber-300' : 'text-slate-400'
                      }`}
                    >
                      {task.targetLuxMin}–{task.targetLuxMax}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Compact Instrument Controls Dock (Schedule · Custom Targets · Deviation Alerts) */}
          <div className="mt-3 pt-3 border-t border-[#EEF1F4]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => toggleDrawer('schedule')}
                  aria-expanded={activeDrawer === 'schedule'}
                  className={`min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg border inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                    activeDrawer === 'schedule'
                      ? 'border-[#11161D] bg-[#11161D] text-white'
                      : 'border-[#E2E6EB] bg-white text-[#11161D] hover:bg-slate-50'
                  }`}
                >
                  <ActiveTimeIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{timeProfile.label}</span>
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      activeDrawer === 'schedule' ? 'text-slate-300' : 'text-slate-400'
                    }`}
                  >
                    {isAutoTimeOfDay ? 'Auto' : 'Manual'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => toggleDrawer('targets')}
                  aria-expanded={activeDrawer === 'targets'}
                  className={`min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg border inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                    activeDrawer === 'targets' || Boolean(activeCustomTarget)
                      ? 'border-[#11161D] bg-[#11161D] text-white'
                      : 'border-[#E2E6EB] bg-white text-[#11161D] hover:bg-slate-50'
                  }`}
                >
                  <Target className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="max-w-[120px] truncate">
                    {activeCustomTarget ? activeCustomTarget.name : 'Custom Targets'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => toggleDrawer('alerts')}
                  aria-expanded={activeDrawer === 'alerts'}
                  className={`min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg border inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                    activeDrawer === 'alerts'
                      ? 'border-[#11161D] bg-[#11161D] text-white'
                      : 'border-[#E2E6EB] bg-white text-[#11161D] hover:bg-slate-50'
                  }`}
                >
                  {alertSettings.visualEnabled || alertSettings.audioEnabled ? (
                    <Bell className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <BellOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>Alerts</span>
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      activeDrawer === 'alerts' ? 'text-slate-300' : 'text-slate-400'
                    }`}
                  >
                    ±{alertSettings.thresholdPct}%
                  </span>
                </button>
              </div>

              {/* One-tap Audio Alert Mute / Unmute */}
              <button
                type="button"
                onClick={toggleAudioAlert}
                aria-pressed={alertSettings.audioEnabled}
                title={alertSettings.audioEnabled ? 'Mute deviation audio chime' : 'Enable deviation audio chime'}
                className={`min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg border inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  alertSettings.audioEnabled
                    ? 'border-amber-300 bg-amber-50 text-amber-900'
                    : 'border-[#E2E6EB] bg-white text-slate-600 hover:text-[#11161D] hover:bg-slate-50'
                }`}
              >
                {alertSettings.audioEnabled ? (
                  <Volume2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>{alertSettings.audioEnabled ? 'Chime On' : 'Chime Off'}</span>
              </button>
            </div>

            {/* Expandable Drawer 1: Time-of-Day Circadian Selector */}
            {activeDrawer === 'schedule' && (
              <div className="mt-3 p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E6EB] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="text-slate-600">
                    <span className="font-semibold text-[#11161D]">
                      {solarSchedule.isSolarAdapted ? 'Solar Schedule' : 'Time-of-Day Target'}
                    </span>{' '}
                    · <span className="font-mono tabular-nums">{activeWindowLabel}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    {!isAutoTimeOfDay && (
                      <button
                        type="button"
                        onClick={onResetAutoTime}
                        className="font-medium text-amber-700 hover:text-amber-800 underline underline-offset-2 cursor-pointer"
                      >
                        Reset to Auto
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onOpenCircadianSettings}
                      className="font-medium text-[#11161D] hover:text-amber-700 underline underline-offset-2 cursor-pointer"
                    >
                      Solar Settings
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-1 p-1 bg-[#EEF1F4] rounded-xl">
                  {TIME_OF_DAY_LIST.map((slot) => {
                    const active = !hasTargetOverride && slot.id === activeTimeOfDay;
                    const Icon = TIME_ICONS[slot.id];
                    return (
                      <button
                        key={slot.id}
                        type="button"
                        onClick={() => onSelectTimeOfDay(slot.id)}
                        className={`min-h-[36px] px-2.5 py-1.5 text-xs font-medium rounded-lg flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
            )}

            {/* Expandable Drawer 2: Quick Custom Illuminance Targets */}
            {activeDrawer === 'targets' && (
              <div className="mt-3 p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E6EB] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs text-slate-500 min-w-0">
                    <span className="font-semibold text-[#11161D]">Saved Custom Targets</span>
                    {hasTargetOverride && (
                      <button
                        type="button"
                        onClick={() => onSelectCustomTarget(null)}
                        className="text-[11px] font-medium text-amber-700 hover:text-amber-800 underline underline-offset-2 whitespace-nowrap cursor-pointer"
                      >
                        Use {roomPreset.shortLabel}
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCustomForm((prev) => !prev)}
                    className="min-h-[30px] px-2.5 py-1 text-xs font-medium text-[#11161D] bg-white border border-[#E2E6EB] hover:bg-slate-50 rounded-lg inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {showCustomForm ? (
                      <>
                        <X className="w-3 h-3 shrink-0" />
                        <span>Close</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-3 h-3 shrink-0" />
                        <span>New Target</span>
                      </>
                    )}
                  </button>
                </div>

                <div
                  className="flex items-center gap-1.5 overflow-x-auto pb-0.5"
                  role="group"
                  aria-label="Saved custom illuminance target selector"
                >
                  <button
                    type="button"
                    onClick={() => onSelectCustomTarget(null)}
                    className={`min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      !hasTargetOverride
                        ? 'border-[#11161D] bg-[#11161D] text-white'
                        : 'border-[#E2E6EB] bg-white text-slate-600 hover:border-slate-300 hover:text-[#11161D]'
                    }`}
                  >
                    <span>{roomPreset.shortLabel}</span>
                    <span
                      className={`ml-1.5 font-mono text-[11px] tabular-nums ${
                        !hasTargetOverride ? 'text-slate-300' : 'text-slate-400'
                      }`}
                    >
                      {roomPreset.targetLuxMin}–{roomPreset.targetLuxMax}
                    </span>
                  </button>

                  {customTargets.map((target) => {
                    const selected = activeCustomTarget?.id === target.id;
                    return (
                      <button
                        key={target.id}
                        type="button"
                        onClick={() => onSelectCustomTarget(selected ? null : target.id)}
                        className={`min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          selected
                            ? 'border-[#11161D] bg-[#11161D] text-white'
                            : 'border-[#E2E6EB] bg-white text-slate-700 hover:border-slate-300 hover:text-[#11161D]'
                        }`}
                      >
                        <span>{target.name}</span>
                        <span
                          className={`ml-1.5 font-mono text-[11px] tabular-nums ${
                            selected ? 'text-amber-300' : 'text-slate-400'
                          }`}
                        >
                          {target.targetLuxMin}–{target.targetLuxMax}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {showCustomForm && (
                  <form
                    onSubmit={handleSaveCustomTarget}
                    className="pt-3 border-t border-[#E2E6EB] space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#11161D]">
                        Create Custom Target
                      </span>
                      <button
                        type="button"
                        onClick={handleCaptureLiveRange}
                        className="text-[11px] font-medium text-amber-700 hover:text-amber-800 underline underline-offset-2 cursor-pointer"
                      >
                        Match live ({sensor.lux} lx ±20%)
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                      <div className="sm:col-span-6">
                        <label htmlFor="custom-target-name" className="block text-[11px] text-slate-500 mb-1">
                          Label
                        </label>
                        <input
                          id="custom-target-name"
                          type="text"
                          value={draftName}
                          onChange={(e) => setDraftName(e.target.value)}
                          placeholder="e.g., Kitchen Island, Vanity"
                          maxLength={24}
                          className="w-full min-h-[40px] px-3 py-1.5 text-xs bg-white border border-[#D4DBE3] rounded-lg text-[#11161D] placeholder:text-slate-400 focus:outline-none focus:border-[#11161D]"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label htmlFor="custom-target-min" className="block text-[11px] text-slate-500 mb-1">
                          Min (lx)
                        </label>
                        <input
                          id="custom-target-min"
                          type="number"
                          min={5}
                          max={2400}
                          step={5}
                          value={draftMinLux}
                          onChange={(e) => setDraftMinLux(e.target.value)}
                          required
                          className="w-full min-h-[40px] px-2.5 py-1.5 font-mono text-xs bg-white border border-[#D4DBE3] rounded-lg text-[#11161D] tabular-nums focus:outline-none focus:border-[#11161D]"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label htmlFor="custom-target-max" className="block text-[11px] text-slate-500 mb-1">
                          Max (lx)
                        </label>
                        <input
                          id="custom-target-max"
                          type="number"
                          min={25}
                          max={3000}
                          step={5}
                          value={draftMaxLux}
                          onChange={(e) => setDraftMaxLux(e.target.value)}
                          required
                          className="w-full min-h-[40px] px-2.5 py-1.5 font-mono text-xs bg-white border border-[#D4DBE3] rounded-lg text-[#11161D] tabular-nums focus:outline-none focus:border-[#11161D]"
                        />
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] text-slate-500 mr-1">Ideal tone:</span>
                        {QUICK_KELVIN_CHOICES.map((k) => (
                          <button
                            key={k}
                            type="button"
                            onClick={() => setDraftKelvin(k)}
                            className={`px-2 py-1 font-mono text-[11px] rounded-md border transition-colors cursor-pointer ${
                              draftKelvin === k
                                ? 'border-[#11161D] bg-[#11161D] text-white'
                                : 'border-[#E2E6EB] bg-white text-slate-600 hover:border-slate-300'
                            }`}
                          >
                            {k}K
                          </button>
                        ))}
                      </div>

                      <button
                        type="submit"
                        className="min-h-[38px] px-4 py-1.5 bg-[#11161D] hover:bg-[#1E2733] text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                      >
                        Save &amp; Switch
                      </button>
                    </div>

                    {customTargets.length > 0 && (
                      <div className="pt-2.5 border-t border-[#E2E6EB] space-y-1">
                        <div className="text-[11px] text-slate-500">Saved quick targets</div>
                        {customTargets.map((item) => (
                          <div
                            key={item.id}
                            className="flex items-center justify-between gap-2 py-1 text-xs"
                          >
                            <span className="text-[#11161D] font-medium truncate">
                              {item.name}{' '}
                              <span className="font-mono font-normal text-slate-500 tabular-nums">
                                · {item.targetLuxMin}–{item.targetLuxMax} lx · {item.recommendedKelvin}K
                              </span>
                            </span>
                            <button
                              type="button"
                              onClick={() => onDeleteCustomTarget(item.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md transition-colors cursor-pointer shrink-0"
                              aria-label={`Remove ${item.name}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </form>
                )}
              </div>
            )}

            {/* Expandable Drawer 3: Audio & Visual Deviation Alert Settings */}
            {activeDrawer === 'alerts' && (
              <div className="mt-3 p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E6EB] space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-[#11161D]">Alert Channels</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Notify when live lux deviates sharply from {preset.targetLuxMin}–{preset.targetLuxMax} lx
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={toggleVisualAlert}
                      aria-pressed={alertSettings.visualEnabled}
                      className={`min-h-[34px] px-2.5 py-1 text-xs font-medium rounded-lg border inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                        alertSettings.visualEnabled
                          ? 'border-[#11161D] bg-[#11161D] text-white'
                          : 'border-[#E2E6EB] bg-white text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      <Eye className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Visual</span>
                    </button>
                    <button
                      type="button"
                      onClick={toggleAudioAlert}
                      aria-pressed={alertSettings.audioEnabled}
                      className={`min-h-[34px] px-2.5 py-1 text-xs font-medium rounded-lg border inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                        alertSettings.audioEnabled
                          ? 'border-[#11161D] bg-[#11161D] text-white'
                          : 'border-[#E2E6EB] bg-white text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      {alertSettings.audioEnabled ? (
                        <Volume2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      ) : (
                        <VolumeX className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      )}
                      <span>Audio</span>
                    </button>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#E2E6EB] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-[#11161D]">Deviation Threshold</div>
                  <div className="grid grid-cols-4 gap-1 p-1 bg-[#EEF1F4] rounded-lg shrink-0">
                    {ALERT_THRESHOLD_OPTIONS.map((pct) => {
                      const active = alertSettings.thresholdPct === pct;
                      return (
                        <button
                          key={pct}
                          type="button"
                          onClick={() =>
                            onChangeAlertSettings({ ...alertSettings, thresholdPct: pct })
                          }
                          className={`min-h-[32px] px-2.5 py-1 font-mono text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                            active
                              ? 'bg-white text-[#11161D] shadow-xs'
                              : 'text-slate-600 hover:text-[#11161D]'
                          }`}
                        >
                          ±{pct}%
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-3 border-t border-[#E2E6EB] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-[#11161D]">Audio Chime Interval</div>
                  <div className="grid grid-cols-4 gap-1 p-1 bg-[#EEF1F4] rounded-lg shrink-0">
                    {ALERT_COOLDOWN_OPTIONS.map((opt) => {
                      const active = alertSettings.cooldownSeconds === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() =>
                            onChangeAlertSettings({ ...alertSettings, cooldownSeconds: opt.value })
                          }
                          className={`min-h-[32px] px-2.5 py-1 font-mono text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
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

                <div className="pt-3 border-t border-[#E2E6EB] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <label htmlFor="alert-volume-slider" className="font-medium text-[#11161D]">
                        Chime Volume
                      </label>
                      <span className="font-mono text-[11px] text-slate-600 tabular-nums">
                        {Math.round(alertSettings.volume * 100)}%
                      </span>
                    </div>
                    <input
                      id="alert-volume-slider"
                      type="range"
                      min={10}
                      max={100}
                      step={5}
                      value={Math.round(alertSettings.volume * 100)}
                      onChange={(e) =>
                        onChangeAlertSettings({
                          ...alertSettings,
                          volume: Number(e.target.value) / 100,
                        })
                      }
                      className="luma-slider w-full"
                    />
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        unlockAlertAudio();
                        playDeviationTone('low', alertSettings.volume);
                      }}
                      className="min-h-[34px] px-2.5 py-1 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100/70 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Test Dim
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        unlockAlertAudio();
                        playDeviationTone('high', alertSettings.volume);
                      }}
                      className="min-h-[34px] px-2.5 py-1 text-xs font-medium text-rose-800 bg-rose-50 border border-rose-200 hover:bg-rose-100/70 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Test Bright
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Live Min / Avg / Max + Real-time Trace */}
          <div className="mt-4 pt-5 border-t border-[#EEF1F4] grid grid-cols-1 sm:grid-cols-12 gap-5 items-center">
          <div className="sm:col-span-7 grid grid-cols-3 gap-4">
            <div>
              <div className="text-xs text-slate-500">Min</div>
              <div className="mt-0.5 font-mono text-lg font-semibold text-[#11161D] tabular-nums">
                {sensor.minLux.toLocaleString()} <span className="text-xs font-normal text-slate-400">lx</span>
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Average</div>
              <div className="mt-0.5 font-mono text-lg font-semibold text-[#11161D] tabular-nums">
                {sensor.avgLux.toLocaleString()} <span className="text-xs font-normal text-slate-400">lx</span>
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Peak</div>
              <div className="mt-0.5 font-mono text-lg font-semibold text-[#11161D] tabular-nums">
                {sensor.maxLux.toLocaleString()} <span className="text-xs font-normal text-slate-400">lx</span>
              </div>
            </div>
          </div>

          <div className="sm:col-span-5 flex items-center gap-3">
            <LuxLiveSparkline
              values={sensor.history}
              targetLuxMin={preset.targetLuxMin}
              targetLuxMax={preset.targetLuxMax}
            />
            <button
              type="button"
              onClick={sensor.resetStats}
              title="Reset min, average, and peak"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-[#E2E6EB] text-slate-600 hover:text-[#11161D] hover:bg-slate-50 transition-colors shrink-0 cursor-pointer"
              aria-label="Reset session statistics"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Right Context, Action & Circadian Panel */}
      <aside className="lg:col-span-5 flex flex-col gap-5">
        {/* Instant Plain-English Verdict & Primary CTA */}
        <section className="bg-white border border-[#E2E6EB] rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>
              {activeTaskPreset
                ? `${activeTaskPreset.label} · Task Preset`
                : activeCustomTarget
                  ? `${activeCustomTarget.name} · Custom Target`
                  : `${preset.label} · ${timeProfile.label}`}
            </span>
            <span className="font-mono tabular-nums flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-full border border-black/15 shrink-0"
                style={{ backgroundColor: kelvinToRgbCss(preset.recommendedKelvin) }}
                aria-hidden="true"
              />
              <span>Ideal {preset.recommendedKelvin}K</span>
            </span>
          </div>

          <h2 className="mt-2.5 text-lg font-semibold text-[#11161D] leading-snug">
            {activeTaskPreset
              ? status === 'Too Dim'
                ? `Too dim for ${activeTaskPreset.label.toLowerCase()} (${Math.abs(delta)}% under ${preset.targetLuxMin} lx)`
                : status === 'Too Bright'
                  ? `Above ${activeTaskPreset.label.toLowerCase()} ceiling (+${delta}% over ${preset.targetLuxMax} lx)`
                  : `Optimal brightness for ${activeTaskPreset.label.toLowerCase()}`
              : activeCustomTarget
                ? status === 'Too Dim'
                  ? `Below ${activeCustomTarget.name} target (${Math.abs(delta)}% under ${preset.targetLuxMin} lx)`
                  : status === 'Too Bright'
                    ? `Above ${activeCustomTarget.name} ceiling (+${delta}% over ${preset.targetLuxMax} lx)`
                    : `Right on target for ${activeCustomTarget.name}`
                : status === 'Too Dim'
                  ? `Too dim for ${timeProfile.label.toLowerCase()} ${preset.label.toLowerCase()} use (${Math.abs(delta)}% below minimum)`
                  : status === 'Too Bright'
                    ? activeTimeOfDay === 'night' || activeTimeOfDay === 'evening'
                      ? `Too bright for ${timeProfile.label.toLowerCase()} wind-down (+${delta}% over ceiling)`
                      : `Harsh brightness for a ${preset.label.toLowerCase()} (+${delta}% over target)`
                    : `Optimal ${timeProfile.label.toLowerCase()} lighting for your ${preset.label.toLowerCase()}`}
          </h2>

          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            {activeTaskPreset
              ? status === 'Too Dim'
                ? `Add roughly ${estimatedQuickLumensGap.toLocaleString()} lumens of focused ${preset.recommendedKelvin}K (${preset.recommendedCri}) task lighting to reach the ${preset.targetLuxMin}–${preset.targetLuxMax} lx ${activeTaskPreset.label.toLowerCase()} band.`
                : status === 'Too Bright'
                  ? `Current light exceeds the ${preset.targetLuxMax} lx ${activeTaskPreset.label.toLowerCase()} ceiling. Dim overhead fixtures or angle your task lamp to cut glare.`
                  : activeTaskPreset.guidance
              : activeCustomTarget
                ? status === 'Too Dim'
                  ? `Increase local task or ambient light by roughly ${estimatedQuickLumensGap.toLocaleString()} lumens at ${preset.recommendedKelvin}K to reach your ${preset.targetLuxMin}–${preset.targetLuxMax} lx custom band.`
                  : status === 'Too Bright'
                    ? `Current reading exceeds your ${preset.targetLuxMax} lx custom upper limit. Dim fixtures or diffuse nearby light sources.`
                    : preset.description
                : status === 'Too Dim'
                  ? `For a typical ${(preset.defaultLengthM * preset.defaultWidthM).toFixed(0)} m² ${preset.label.toLowerCase()} during ${timeProfile.label.toLowerCase()}, you would need roughly ${estimatedQuickLumensGap.toLocaleString()} extra lumens at ${preset.recommendedKelvin}K. Run a 5-point scan for exact dimensions.`
                  : status === 'Too Bright'
                    ? activeTimeOfDay === 'night' || activeTimeOfDay === 'evening'
                      ? `Bright overhead light suppresses melatonin after sunset. Switch to dimmed ${preset.recommendedKelvin}K lamps to stay within ${preset.targetLuxMin}–${preset.targetLuxMax} lx.`
                      : `Output exceeds the ${preset.targetLuxMax} lx ${timeProfile.label.toLowerCase()} ceiling for comfortable ${preset.label.toLowerCase()} use. Consider dimming or frosted diffusers.`
                    : preset.description}
          </p>

          {/* Customized Foot-Candle, Kelvin & CRI Target Strip */}
          <div className="mt-4 pt-3.5 border-t border-[#EEF1F4] grid grid-cols-3 gap-2.5">
            <div>
              <div className="text-[11px] text-slate-500">Foot-Candles</div>
              <div className="mt-0.5 font-mono text-xs font-semibold text-[#11161D] tabular-nums">
                {preset.targetFcMin}–{preset.targetFcMax} fc
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Color Temp</div>
              <div className="mt-0.5 font-mono text-xs font-semibold text-[#11161D] tabular-nums flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-full border border-black/15 shrink-0"
                  style={{ backgroundColor: kelvinToRgbCss(preset.recommendedKelvin) }}
                  aria-hidden="true"
                />
                <span>{preset.recommendedKelvin}K</span>
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Color Accuracy</div>
              <div className="mt-0.5 font-mono text-xs font-semibold text-[#11161D] truncate">
                {preset.recommendedCri}
              </div>
            </div>
          </div>

          {!activeCustomTarget && !plantBand && (
            <div className="mt-3.5 pt-3 border-t border-[#EEF1F4] text-xs text-slate-600 leading-relaxed">
              <strong className="font-semibold text-[#11161D]">
                {activeTaskPreset ? `${activeTaskPreset.shortLabel} tip:` : `${preset.shortLabel} spec:`}
              </strong>{' '}
              {preset.specialtyTip}
            </div>
          )}

          {plantBand && (
            <div className="mt-4 pt-3.5 border-t border-[#EEF1F4]">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-emerald-700">{plantBand.tier}</span>
                <span className="font-mono text-slate-500">{plantBand.rangeLabel}</span>
              </div>
              <p className="mt-1 text-xs text-slate-600">{plantBand.summary}</p>
              <div className="mt-2 text-xs text-slate-700">
                <span className="text-slate-500">Thrives here: </span>
                {plantBand.plants.join(' · ')}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={onStartAudit}
            className="mt-5 w-full min-h-[48px] px-5 py-3 bg-[#11161D] hover:bg-[#1E2733] active:scale-[0.99] text-white text-sm font-semibold rounded-xl flex items-center justify-center gap-2 transition-all whitespace-nowrap cursor-pointer"
          >
            <ScanLine className="w-4 h-4 shrink-0" />
            <span>Start {timeProfile.label} 5-Point Audit</span>
          </button>
        </section>

        {/* 24-Hour Circadian Standard Schedule for Active Room */}
        <section className="bg-white border border-[#E2E6EB] rounded-2xl p-5">
          <div className="flex items-start justify-between gap-3 mb-3">
            <div>
              <h3 className="text-xs font-semibold text-[#11161D]">
                24-Hour {roomPreset.label} Standards
              </h3>
              <p className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                {solarSchedule.isSolarAdapted
                  ? `Sunrise ${formatMinutesAsTime(solarSchedule.sunriseMinutes)} · Sunset ${formatMinutesAsTime(solarSchedule.sunsetMinutes)}${
                      circadianSettings.windDownOffsetMinutes !== 0
                        ? ` · ${circadianSettings.windDownOffsetMinutes > 0 ? '+' : ''}${circadianSettings.windDownOffsetMinutes}m`
                        : ''
                    }`
                  : 'Fixed standard hours (solar sync off)'}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenCircadianSettings}
              className="min-h-[32px] px-2.5 py-1 text-xs font-medium text-[#11161D] border border-[#E2E6EB] hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Adjust Sun
            </button>
          </div>

          <div className="divide-y divide-[#EEF1F4]">
            {dailySchedule.map(({ profile, preset: slotPreset }) => {
              const selected = profile.id === activeTimeOfDay;
              const Icon = TIME_ICONS[profile.id];
              return (
                <button
                  key={profile.id}
                  type="button"
                  onClick={() => onSelectTimeOfDay(profile.id)}
                  className={`w-full py-2.5 px-2.5 -mx-2.5 rounded-lg flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                    selected ? 'bg-[#F4F6F9]' : 'hover:bg-[#FAFBFD]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        selected ? 'text-amber-700' : 'text-slate-400'
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#11161D]">
                        {profile.label}
                        <span className="ml-1.5 font-mono font-normal text-[11px] text-slate-400">
                          {profile.windowLabel}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 font-mono text-xs tabular-nums shrink-0">
                    <div className="text-right">
                      <div className="text-[#11161D] font-medium">
                        {slotPreset.targetFcMin}–{slotPreset.targetFcMax} fc
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {slotPreset.targetLuxMin}–{slotPreset.targetLuxMax} lx
                      </div>
                    </div>
                    <span className="flex items-center gap-1 text-slate-500 w-16 justify-end">
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-black/15 shrink-0"
                        style={{ backgroundColor: kelvinToRgbCss(slotPreset.recommendedKelvin) }}
                        aria-hidden="true"
                      />
                      <span>{slotPreset.recommendedKelvin}K</span>
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Quick Actions: Circadian Rhythm + Color Temp + Calibration */}
        <section className="bg-white border border-[#E2E6EB] rounded-2xl divide-y divide-[#EEF1F4]">
          <button
            type="button"
            onClick={onOpenCircadianSettings}
            className="w-full min-h-[58px] px-5 py-3 flex items-center justify-between text-left hover:bg-[#F8FAFC] transition-colors rounded-t-2xl cursor-pointer"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                <Sunrise className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[#11161D]">Circadian Rhythm Schedule</div>
                <div className="text-xs text-slate-500 font-mono tabular-nums truncate">
                  {solarSchedule.isSolarAdapted
                    ? `Auto · Sunrise ${formatMinutesAsTime(solarSchedule.sunriseMinutes)} · Sunset ${formatMinutesAsTime(solarSchedule.sunsetMinutes)}`
                    : 'Manual fixed windows · Tap to enable solar sync'}
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 ml-2" />
          </button>

          <button
            type="button"
            onClick={onOpenColorTab}
            className="w-full min-h-[58px] px-5 py-3 flex items-center justify-between text-left hover:bg-[#F8FAFC] transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                <Thermometer className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[#11161D]">Check Color Temp (K)</div>
                <div className="text-xs text-slate-500 truncate">
                  Verify {preset.recommendedKelvin}K tone &amp; catch clashing bulbs
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 ml-2" />
          </button>

          <button
            type="button"
            onClick={onOpenCalibration}
            className="w-full min-h-[58px] px-5 py-3 flex items-center justify-between text-left hover:bg-[#F8FAFC] transition-colors rounded-b-2xl cursor-pointer"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                <SlidersHorizontal className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[#11161D]">Sensor Calibration</div>
                <div className="text-xs text-slate-500 font-mono tabular-nums">
                  Lux {Math.round(calibration.luxMultiplier * 100)}% · Kelvin {calibration.kelvinOffset >= 0 ? `+${calibration.kelvinOffset}` : calibration.kelvinOffset} K
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 ml-2" />
          </button>
        </section>

        {/* Dedicated Pro Feature Teaser Card (Hidden once Pro is unlocked) */}
        {!proUnlocked && (
          <section
            aria-label="LumaRoom Pro features"
            className="bg-white border border-[#E2E6EB] rounded-2xl p-5"
          >
            <div className="flex items-baseline justify-between gap-2">
              <div className="text-xs text-slate-500">
                <span className="font-semibold text-amber-700">LumaRoom Pro</span>
                <span aria-hidden="true"> · </span>
                <span>One-time unlock</span>
              </div>
              <span className="font-mono text-sm font-bold text-[#11161D] tabular-nums">
                $5.99
              </span>
            </div>

            <h3 className="mt-1.5 text-sm font-semibold text-[#11161D]">
              Upgrade Your Whole-Home Lighting Toolkit
            </h3>

            <div className="mt-3.5 divide-y divide-[#EEF1F4]">
              <button
                type="button"
                onClick={() => onTriggerPaywall('pdf_export')}
                className="w-full py-2.5 flex items-start justify-between gap-3 text-left hover:bg-[#FAFBFD] -mx-2 px-2 rounded-lg transition-colors cursor-pointer"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <FileText className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#11161D]">1-Page PDF Reports</div>
                    <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                      Export 5-point floorplan lux maps and LED bulb specs for hardware store trips
                    </div>
                  </div>
                </div>
                <Lock className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => onTriggerPaywall('second_room')}
                className="w-full py-2.5 flex items-start justify-between gap-3 text-left hover:bg-[#FAFBFD] -mx-2 px-2 rounded-lg transition-colors cursor-pointer"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <Home className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#11161D]">Unlimited Saved Rooms</div>
                    <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                      Audit every room and track before-and-after brightness upgrades over time
                    </div>
                  </div>
                </div>
                <Lock className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => onTriggerPaywall('calibration')}
                className="w-full py-2.5 flex items-start justify-between gap-3 text-left hover:bg-[#FAFBFD] -mx-2 px-2 rounded-lg transition-colors cursor-pointer"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <SlidersHorizontal className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#11161D]">Hardware Sensor Calibration</div>
                    <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                      Fine-tune lux gain multiplier and Kelvin offset against a reference meter
                    </div>
                  </div>
                </div>
                <Lock className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => onTriggerPaywall('header_upgrade')}
              className="mt-4 w-full min-h-[42px] px-4 py-2 bg-[#11161D] hover:bg-[#1E2733] text-white text-xs font-semibold rounded-xl transition-colors whitespace-nowrap cursor-pointer"
            >
              Unlock LumaRoom Pro ($5.99 One-Time)
            </button>
            <p className="mt-2 text-[11px] text-center text-slate-400">
              No subscription · 100% offline · Zero ads
            </p>
          </section>
        )}

        {/* Sensor Input Source Control */}
        <section className="bg-white border border-[#E2E6EB] rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#11161D]">Light Input Source</span>
            <span className="text-xs text-slate-500">
              {sensor.source === 'als'
                ? 'Device Light Sensor'
                : sensor.source === 'camera'
                  ? 'Camera Photometer'
                  : 'Interactive Demo Sensor'}
            </span>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-1.5 p-1 bg-[#F2F4F7] rounded-xl">
            <button
              type="button"
              onClick={() => sensor.setSource('als')}
              disabled={!sensor.alsAvailable}
              className={`min-h-[36px] px-2.5 py-1.5 text-xs font-medium rounded-lg flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                sensor.source === 'als'
                  ? 'bg-white text-[#11161D] shadow-xs'
                  : sensor.alsAvailable
                    ? 'text-slate-600 hover:text-[#11161D] cursor-pointer'
                    : 'text-slate-400 cursor-not-allowed'
              }`}
              title={sensor.alsAvailable ? 'Use built-in Ambient Light Sensor' : 'Hardware ALS unavailable in this browser'}
            >
              <Cpu className="w-3.5 h-3.5 shrink-0" />
              <span>ALS</span>
            </button>
            <button
              type="button"
              onClick={() => sensor.setSource('camera')}
              className={`min-h-[36px] px-2.5 py-1.5 text-xs font-medium rounded-lg flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                sensor.source === 'camera'
                  ? 'bg-white text-[#11161D] shadow-xs'
                  : 'text-slate-600 hover:text-[#11161D]'
              }`}
            >
              <Camera className="w-3.5 h-3.5 shrink-0" />
              <span>Camera</span>
            </button>
            <button
              type="button"
              onClick={() => sensor.setSource('simulator')}
              className={`min-h-[36px] px-2.5 py-1.5 text-xs font-medium rounded-lg flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                sensor.source === 'simulator'
                  ? 'bg-white text-[#11161D] shadow-xs'
                  : 'text-slate-600 hover:text-[#11161D]'
              }`}
            >
              <span>Simulator</span>
            </button>
          </div>

          {sensor.cameraError && (
            <p className="mt-2.5 text-xs text-amber-700">{sensor.cameraError}</p>
          )}

          {sensor.source === 'simulator' && (
            <div className="mt-4 pt-3.5 border-t border-[#EEF1F4]">
              <div className="flex items-center justify-between text-xs mb-2">
                <label htmlFor="sim-lux-slider" className="text-slate-600">
                  Simulate room brightness
                </label>
                <span className="font-mono font-medium text-[#11161D] tabular-nums">
                  {sensor.simulatedBaseLux} lx
                </span>
              </div>
              <input
                id="sim-lux-slider"
                type="range"
                min={10}
                max={1450}
                step={5}
                value={sensor.simulatedBaseLux}
                onChange={(e) => sensor.setSimulatedBaseLux(Number(e.target.value))}
                className="luma-slider w-full"
              />
              <div className="mt-3 flex flex-wrap gap-1.5">
                {SIMULATOR_PRESETS.map((sp) => (
                  <button
                    key={sp.label}
                    type="button"
                    onClick={() => sensor.setSimulatedBaseLux(sp.lux)}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                      Math.abs(sensor.simulatedBaseLux - sp.lux) <= 10
                        ? 'border-[#11161D] bg-[#11161D] text-white'
                        : 'border-[#E2E6EB] bg-white text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    {sp.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {sensor.source === 'camera' && (
            <p className="mt-3 text-xs text-slate-500">
              Estimating illuminance on-device from camera center luminance. Point toward a white sheet of paper or ceiling surface; no video is stored.
            </p>
          )}
        </section>
      </aside>
      </div>
    </div>
  );
};
