export type RoomPresetId =
  | 'bedroom'
  | 'living'
  | 'kitchen'
  | 'bathroom'
  | 'office'
  | 'workshop'
  | 'studio'
  | 'reading'
  | 'gym'
  | 'plants';

export type RoomPresetCategory = 'everyday' | 'specialized';

export type TimeOfDay = 'day' | 'noon' | 'evening' | 'night';

export type AreaUnit = 'm2' | 'sqft';

export type LightingStatus = 'Too Dim' | 'Optimal' | 'Too Bright';

export type ReadingConfidence = 'GOOD' | 'TOO_DARK' | 'OVEREXPOSED';

export type SensorSource = 'als' | 'camera' | 'simulator';

export type AppTab = 'meter' | 'rooms' | 'color';

export type PaywallTrigger =
  | 'bulb_calculator'
  | 'second_room'
  | 'pdf_export'
  | 'color_clash'
  | 'flicker_detector'
  | 'calibration'
  | 'header_upgrade';

export interface RoomPreset {
  id: RoomPresetId;
  category: RoomPresetCategory;
  label: string;
  shortLabel: string;
  targetLuxMin: number;
  targetLuxMax: number;
  targetLuxMid: number;
  targetFcMin: number;
  targetFcMax: number;
  idealKelvinMin: number;
  idealKelvinMax: number;
  recommendedKelvin: number;
  recommendedKelvinLabel: string;
  recommendedCri: string;
  specialtyTip: string;
  description: string;
  defaultLengthM: number;
  defaultWidthM: number;
}

export interface TimeOfDayProfile {
  id: TimeOfDay;
  label: string;
  windowLabel: string;
  luxMultiplier: number;
  idealKelvinMin: number;
  idealKelvinMax: number;
  recommendedKelvin: number;
  circadianGuidance: string;
}

export interface SpotReading {
  id: number;
  label: string;
  shortLabel: string;
  instruction: string;
  xPercent: number;
  yPercent: number;
  lux: number;
  sampleCount: number;
}

export type CurrencySymbol = '$' | '€' | '£';

export interface ElectricityTariffSettings {
  ratePerKwh: number; // e.g., 0.16
  hoursPerDay: number; // 1 to 24
  currencySymbol: CurrencySymbol;
}

export interface BulbOption {
  id: string;
  name: string;
  lumensEach: number;
  wattsEach: number;
  unitLabel: string;
  countNeeded: number;
  totalLumens: number;
  totalWatts: number;
  monthlyKwh: number;
  monthlyCost: number;
  annualKwh: number;
  annualCostUsd: number;
}

export type UniformityGrade = 'Even Distribution' | 'Moderate Contrast' | 'Uneven Corners';

export interface DarkestCornerRecommendation {
  cornerId: number;
  cornerName: string;
  cornerLux: number;
  dropBelowAveragePct: number;
  dropBelowCenterPct: number;
  recommendedLampLumens: number;
  headline: string;
  recommendation: string;
}

export interface AuditAnalysis {
  averageLux: number;
  minLux: number;
  maxLux: number;
  uniformityRatio: number;
  uniformityGrade: UniformityGrade;
  status: LightingStatus;
  percentDelta: number;
  estimatedUsefulLumens: number;
  lumenGap: number;
  lumenSurplus: number;
  darkestSpot: SpotReading;
  brightestSpot: SpotReading;
  darkestCorner: DarkestCornerRecommendation;
  darkSpotInsight: string;
  plainEnglishVerdict: string;
  bulbOptions: BulbOption[];
  kelvinMatchStatus: 'Aligned' | 'Too Warm' | 'Too Cool';
  kelvinAdvice: string;
}

export interface RoomAuditSnapshot {
  id: string;
  createdAt: string;
  spots: SpotReading[];
  averageLux: number;
  measuredKelvin: number;
  status: LightingStatus;
  lumenGap: number;
  source?: 'scan' | 'quick';
  note?: string;
}

export interface SavedRoomAudit {
  id: string;
  name: string;
  presetId: RoomPresetId;
  timeOfDay?: TimeOfDay;
  lengthM: number;
  widthM: number;
  areaSqMeters: number;
  measuredKelvin: number;
  spots: SpotReading[];
  createdAt: string;
  updatedAt: string;
  history: RoomAuditSnapshot[];
}

export interface CalibrationSettings {
  luxMultiplier: number; // 0.50 to 1.50
  kelvinOffset: number; // -600 to +600
}

export interface CircadianSettings {
  enabled: boolean;
  mode: 'solar' | 'manual';
  latitude?: number;
  longitude?: number;
  locationLabel?: string;
  manualSunriseMinutes: number; // minutes from midnight (e.g. 435 = 07:15)
  manualSunsetMinutes: number; // minutes from midnight (e.g. 1035 = 17:15)
  windDownOffsetMinutes: number; // -60 (Early Bird), 0 (Standard), +60 (Night Owl)
}

export interface CustomLuxTarget {
  id: string;
  name: string;
  targetLuxMin: number;
  targetLuxMax: number;
  recommendedKelvin: number;
}

export type TaskPresetIconKey =
  | 'reading'
  | 'drafting'
  | 'screen'
  | 'video'
  | 'craft'
  | 'winddown';

export interface TaskIlluminancePreset {
  id: string;
  label: string;
  shortLabel: string;
  targetLuxMin: number;
  targetLuxMax: number;
  targetFcMin: number;
  targetFcMax: number;
  recommendedKelvin: number;
  recommendedCri: string;
  guidance: string;
  iconKey: TaskPresetIconKey;
}

export interface LuxAlertSettings {
  visualEnabled: boolean;
  audioEnabled: boolean;
  thresholdPct: number; // 15 | 25 | 40 | 60
  cooldownSeconds: number; // 0 (once per breach) | 4 | 8 | 15
  volume: number; // 0.1 to 1.0
}

export interface KelvinReading {
  kelvin: number;
  confidence: ReadingConfidence;
  label: string;
  avgLuma: number;
  rgb: [number, number, number];
}

export interface PinnedFixture {
  label: string;
  kelvin: number;
  colorLabel: string;
  pinnedAt: string;
}

export interface ColorClashResult {
  deltaK: number;
  severity: 'Harmonious' | 'Noticeable Shift' | 'Color Clash';
  headline: string;
  advice: string;
  suggestedTargetK: number;
}
