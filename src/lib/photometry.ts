import {
  AuditAnalysis,
  BulbOption,
  ColorClashResult,
  CustomLuxTarget,
  DarkestCornerRecommendation,
  ElectricityTariffSettings,
  LightingStatus,
  RoomPreset,
  RoomPresetId,
  SpotReading,
  TaskIlluminancePreset,
  TimeOfDay,
  TimeOfDayProfile,
  UniformityGrade,
} from '../types/lighting';
import { SolarSchedule } from './solar';

export const LUX_PER_FOOTCANDLE = 10.7639;

export function luxToFootCandles(lux: number, decimals = 1): number {
  const safeLux = Math.max(0, lux);
  const raw = safeLux / LUX_PER_FOOTCANDLE;
  if (decimals <= 0) return Math.round(raw);
  const factor = Math.pow(10, decimals);
  return Math.round(raw * factor) / factor;
}

export function formatFootCandles(lux: number): string {
  const fc = luxToFootCandles(lux, lux >= 200 ? 0 : 1);
  return lux >= 200 ? `${Math.round(fc)} fc` : `${fc.toFixed(1)} fc`;
}

export const ROOM_PRESETS: Record<RoomPresetId, RoomPreset> = {
  living: {
    id: 'living',
    category: 'everyday',
    label: 'Living Room',
    shortLabel: 'Living',
    targetLuxMin: 150,
    targetLuxMax: 300,
    targetLuxMid: 225,
    targetFcMin: 14,
    targetFcMax: 28,
    idealKelvinMin: 2700,
    idealKelvinMax: 3200,
    recommendedKelvin: 3000,
    recommendedKelvinLabel: '3000K Soft White',
    recommendedCri: 'CRI 85+',
    specialtyTip:
      'Layer warm 3000K floor lamps with dimmed overhead lighting (14–28 fc) to keep conversation cozy without TV glare.',
    description: 'Balanced warmth for conversation, reading lamps, and evening comfort.',
    defaultLengthM: 5.0,
    defaultWidthM: 4.0,
  },
  kitchen: {
    id: 'kitchen',
    category: 'everyday',
    label: 'Kitchen',
    shortLabel: 'Kitchen',
    targetLuxMin: 300,
    targetLuxMax: 500,
    targetLuxMid: 400,
    targetFcMin: 28,
    targetFcMax: 46,
    idealKelvinMin: 3000,
    idealKelvinMax: 4200,
    recommendedKelvin: 3500,
    recommendedKelvinLabel: '3500K–4000K Clean Neutral',
    recommendedCri: 'CRI 90+',
    specialtyTip:
      'Aim for 28–46 fc across prep counters with CRI 90+ under-cabinet strips so fresh ingredients look accurate and knives cast minimal shadow.',
    description: 'Crisp counter visibility for safe food preparation and accurate colors.',
    defaultLengthM: 4.0,
    defaultWidthM: 3.0,
  },
  bedroom: {
    id: 'bedroom',
    category: 'everyday',
    label: 'Bedroom',
    shortLabel: 'Bedroom',
    targetLuxMin: 100,
    targetLuxMax: 180,
    targetLuxMid: 140,
    targetFcMin: 9,
    targetFcMax: 17,
    idealKelvinMin: 2400,
    idealKelvinMax: 3000,
    recommendedKelvin: 2700,
    recommendedKelvinLabel: '2700K Warm White',
    recommendedCri: 'CRI 85+',
    specialtyTip:
      'Keep general ambient light gentle (9–17 fc) at 2700K and rely on shaded bedside lamps to preserve evening melatonin.',
    description: 'Relaxed low-glare ambient illumination suited for winding down.',
    defaultLengthM: 4.0,
    defaultWidthM: 3.5,
  },
  bathroom: {
    id: 'bathroom',
    category: 'everyday',
    label: 'Bathroom Vanity',
    shortLabel: 'Vanity',
    targetLuxMin: 300,
    targetLuxMax: 550,
    targetLuxMid: 425,
    targetFcMin: 28,
    targetFcMax: 51,
    idealKelvinMin: 2700,
    idealKelvinMax: 3500,
    recommendedKelvin: 3000,
    recommendedKelvinLabel: '3000K Warm-Neutral',
    recommendedCri: 'CRI 90+ (High R9)',
    specialtyTip:
      'Mount eye-level vertical sconces flanking the mirror (28–51 fc, 3000K, CRI 90+) to eliminate under-eye shadows and flatter natural skin tones.',
    description: 'Shadow-free, true-skin-tone illumination around vanity mirrors and grooming stations.',
    defaultLengthM: 2.8,
    defaultWidthM: 2.2,
  },
  office: {
    id: 'office',
    category: 'specialized',
    label: 'Home Office',
    shortLabel: 'Home Office',
    targetLuxMin: 350,
    targetLuxMax: 550,
    targetLuxMid: 450,
    targetFcMin: 33,
    targetFcMax: 51,
    idealKelvinMin: 3600,
    idealKelvinMax: 4600,
    recommendedKelvin: 4000,
    recommendedKelvinLabel: '4000K Neutral White',
    recommendedCri: 'CRI 90+',
    specialtyTip:
      'Hold desk ambient illumination within 33–51 fc (350–550 lx) at 4000K so bright monitors do not strain eyes against dark walls.',
    description: 'Alert, low-fatigue workplane brightness matched to monitor contrast.',
    defaultLengthM: 3.6,
    defaultWidthM: 3.0,
  },
  workshop: {
    id: 'workshop',
    category: 'specialized',
    label: 'Workshop & Garage',
    shortLabel: 'Workshop',
    targetLuxMin: 500,
    targetLuxMax: 1000,
    targetLuxMid: 750,
    targetFcMin: 46,
    targetFcMax: 93,
    idealKelvinMin: 4500,
    idealKelvinMax: 5500,
    recommendedKelvin: 5000,
    recommendedKelvinLabel: '5000K Crisp Daylight',
    recommendedCri: 'CRI 85+',
    specialtyTip:
      'High-output 46–93 fc overhead shop lights at 5000K sharpen tool edges, scribe marks, and small fasteners while cutting workbench shadows.',
    description: 'High-contrast, shadow-free bench illumination for woodworking, repairs, and power tools.',
    defaultLengthM: 5.5,
    defaultWidthM: 4.0,
  },
  studio: {
    id: 'studio',
    category: 'specialized',
    label: 'Art Studio',
    shortLabel: 'Art Studio',
    targetLuxMin: 750,
    targetLuxMax: 1200,
    targetLuxMid: 975,
    targetFcMin: 70,
    targetFcMax: 111,
    idealKelvinMin: 4800,
    idealKelvinMax: 5500,
    recommendedKelvin: 5000,
    recommendedKelvinLabel: '5000K D50 Gallery Daylight',
    recommendedCri: 'CRI 95+ (R9 > 80)',
    specialtyTip:
      'Use gallery-grade CRI 95+ 5000K lamps delivering 70–111 fc onto your easel or drafting board so pigments, inks, and fabrics stay color-true.',
    description: 'Color-critical D50 daylight workplane for painting, illustration, photography, and textiles.',
    defaultLengthM: 4.5,
    defaultWidthM: 3.8,
  },
  reading: {
    id: 'reading',
    category: 'specialized',
    label: 'Reading & Study',
    shortLabel: 'Reading',
    targetLuxMin: 350,
    targetLuxMax: 600,
    targetLuxMid: 475,
    targetFcMin: 33,
    targetFcMax: 56,
    idealKelvinMin: 3000,
    idealKelvinMax: 4000,
    recommendedKelvin: 3500,
    recommendedKelvinLabel: '3500K Soft Neutral',
    recommendedCri: 'CRI 90+',
    specialtyTip:
      'Aim a directional 3500K lamp from slightly behind your shoulder to deliver 33–56 fc across pages for crisp print contrast without glossy glare.',
    description: 'Focused page-level clarity for long reading sessions, studying, and fine print.',
    defaultLengthM: 3.2,
    defaultWidthM: 2.8,
  },
  gym: {
    id: 'gym',
    category: 'specialized',
    label: 'Home Gym',
    shortLabel: 'Home Gym',
    targetLuxMin: 300,
    targetLuxMax: 500,
    targetLuxMid: 400,
    targetFcMin: 28,
    targetFcMax: 46,
    idealKelvinMin: 4000,
    idealKelvinMax: 5000,
    recommendedKelvin: 4500,
    recommendedKelvinLabel: '4500K Energizing Cool',
    recommendedCri: 'CRI 85+',
    specialtyTip:
      'Even 28–46 fc cool-neutral 4500K illumination boosts alertness while diffused ceiling panels prevent blinding glare during floor or bench sets.',
    description: 'Energizing, low-glare overhead brightness for home workouts and training spaces.',
    defaultLengthM: 4.2,
    defaultWidthM: 3.6,
  },
  plants: {
    id: 'plants',
    category: 'specialized',
    label: 'Indoor Plants',
    shortLabel: 'Plants',
    targetLuxMin: 500,
    targetLuxMax: 2000,
    targetLuxMid: 1000,
    targetFcMin: 46,
    targetFcMax: 186,
    idealKelvinMin: 4000,
    idealKelvinMax: 6500,
    recommendedKelvin: 5000,
    recommendedKelvinLabel: '5000K Full-Spectrum Daylight',
    recommendedCri: 'Full-Spectrum',
    specialtyTip:
      'Keep tropical foliage within 46–186 fc of bright indirect daylight or 5000K full-spectrum grow LEDs, with a dark rest period (<4 fc) overnight.',
    description: 'Photosynthetically effective indoor brightness for houseplants and seedlings.',
    defaultLengthM: 2.5,
    defaultWidthM: 2.0,
  },
};

export const EVERYDAY_ROOM_PRESETS: RoomPreset[] = [
  ROOM_PRESETS.living,
  ROOM_PRESETS.kitchen,
  ROOM_PRESETS.bedroom,
  ROOM_PRESETS.bathroom,
];

export const SPECIALIZED_ROOM_PRESETS: RoomPreset[] = [
  ROOM_PRESETS.office,
  ROOM_PRESETS.workshop,
  ROOM_PRESETS.studio,
  ROOM_PRESETS.reading,
  ROOM_PRESETS.gym,
  ROOM_PRESETS.plants,
];

export const ROOM_PRESET_LIST: RoomPreset[] = [
  ROOM_PRESETS.office,
  ROOM_PRESETS.workshop,
  ROOM_PRESETS.studio,
  ROOM_PRESETS.living,
  ROOM_PRESETS.kitchen,
  ROOM_PRESETS.bedroom,
  ROOM_PRESETS.bathroom,
  ROOM_PRESETS.reading,
  ROOM_PRESETS.gym,
  ROOM_PRESETS.plants,
];

/**
 * Circadian & IES / WELL v2 time-of-day lighting standards.
 */
export const TIME_OF_DAY_PROFILES: Record<TimeOfDay, TimeOfDayProfile> = {
  day: {
    id: 'day',
    label: 'Day',
    windowLabel: '6:00–11:00',
    luxMultiplier: 1.0,
    idealKelvinMin: 3800,
    idealKelvinMax: 5000,
    recommendedKelvin: 4500,
    circadianGuidance:
      'Crisp neutral-cool daylight suppresses residual melatonin and supports morning alertness.',
  },
  noon: {
    id: 'noon',
    label: 'Noon',
    windowLabel: '11:00–16:00',
    luxMultiplier: 1.15,
    idealKelvinMin: 4600,
    idealKelvinMax: 5800,
    recommendedKelvin: 5000,
    circadianGuidance:
      'Peak midday brightness and 5000K daylight tone maximize visual contrast and sustained focus.',
  },
  evening: {
    id: 'evening',
    label: 'Evening',
    windowLabel: '16:00–21:00',
    luxMultiplier: 0.65,
    idealKelvinMin: 2600,
    idealKelvinMax: 3200,
    recommendedKelvin: 2800,
    circadianGuidance:
      'Dim overhead light by ~35% and shift to warm 2700K–3000K lamps to ease into evening wind-down.',
  },
  night: {
    id: 'night',
    label: 'Night',
    windowLabel: '21:00–6:00',
    luxMultiplier: 0.3,
    idealKelvinMin: 2000,
    idealKelvinMax: 2500,
    recommendedKelvin: 2200,
    circadianGuidance:
      'Keep illuminance low and ultra-warm (2200K–2400K) to protect natural melatonin and sleep quality.',
  },
};

export const TIME_OF_DAY_LIST: TimeOfDayProfile[] = [
  TIME_OF_DAY_PROFILES.day,
  TIME_OF_DAY_PROFILES.noon,
  TIME_OF_DAY_PROFILES.evening,
  TIME_OF_DAY_PROFILES.night,
];

export function getDefaultTimeOfDay(date: Date = new Date()): TimeOfDay {
  const hour = date.getHours();
  if (hour >= 6 && hour < 11) return 'day';
  if (hour >= 11 && hour < 16) return 'noon';
  if (hour >= 16 && hour < 21) return 'evening';
  return 'night';
}

/**
 * Returns a RoomPreset calibrated for both room function and circadian time of day
 * (IES & WELL v2 recommendations), optionally refined by the user's live solar schedule.
 */
export function getEffectiveRoomPreset(
  presetId: RoomPresetId,
  timeOfDay: TimeOfDay,
  solarSchedule?: SolarSchedule
): RoomPreset {
  const base = ROOM_PRESETS[presetId];
  const profile = TIME_OF_DAY_PROFILES[timeOfDay];

  // When solar adaptation is active, short winter days slightly boost midday daytime targets
  // (+5% to counter SAD/low natural window flux) while keeping evening/night gentle.
  const daylightHours = solarSchedule
    ? (solarSchedule.sunsetMinutes - solarSchedule.sunriseMinutes) / 60
    : 12;
  const seasonalDayBoost =
    solarSchedule?.isSolarAdapted && (timeOfDay === 'day' || timeOfDay === 'noon')
      ? daylightHours < 10.5
        ? 1.06
        : daylightHours > 13.5
          ? 0.96
          : 1.0
      : 1.0;

  // Indoor plants need full daytime/midday photon flux and dark rest at night
  if (presetId === 'plants') {
    const plantBands: Record<TimeOfDay, { min: number; max: number; kMin: number; kMax: number; kRec: number }> = {
      day: { min: 500, max: 1800, kMin: 4500, kMax: 6000, kRec: 5000 },
      noon: { min: 800, max: 2500, kMin: 5000, kMax: 6500, kRec: 5500 },
      evening: { min: 250, max: 900, kMin: 3500, kMax: 5000, kRec: 4000 },
      night: { min: 0, max: 40, kMin: 2000, kMax: 2700, kRec: 2200 },
    };
    const b = plantBands[timeOfDay];
    return {
      ...base,
      targetLuxMin: b.min,
      targetLuxMax: b.max,
      targetLuxMid: Math.round((b.min + b.max) / 2),
      targetFcMin: luxToFootCandles(b.min, 0),
      targetFcMax: luxToFootCandles(b.max, 0),
      idealKelvinMin: b.kMin,
      idealKelvinMax: b.kMax,
      recommendedKelvin: b.kRec,
      recommendedKelvinLabel: `${b.kRec}K ${kelvinToLabel(b.kRec)}`,
      description:
        timeOfDay === 'night'
          ? 'Houseplants require a dark nocturnal rest cycle (<4 fc / <40 lx) for healthy respiration.'
          : profile.circadianGuidance,
    };
  }

  // Round to clean 5 lx increments with safe floors for night visibility
  const round5 = (n: number) => Math.max(15, Math.round(n / 5) * 5);

  // Color-critical Art Studio preserves D50 daylight accuracy and strong easel illumination
  if (presetId === 'studio') {
    const studioMult: Record<TimeOfDay, number> = { day: 1.0, noon: 1.05, evening: 0.85, night: 0.55 };
    const minLux = round5(base.targetLuxMin * studioMult[timeOfDay] * seasonalDayBoost);
    const maxLux = Math.max(minLux + 100, round5(base.targetLuxMax * studioMult[timeOfDay] * seasonalDayBoost));
    const kRec = timeOfDay === 'night' ? 4500 : 5000;
    const kMin = timeOfDay === 'night' ? 4200 : 4800;
    const kMax = timeOfDay === 'night' ? 5000 : 5500;
    return {
      ...base,
      targetLuxMin: minLux,
      targetLuxMax: maxLux,
      targetLuxMid: Math.round((minLux + maxLux) / 2),
      targetFcMin: luxToFootCandles(minLux, 0),
      targetFcMax: luxToFootCandles(maxLux, 0),
      idealKelvinMin: kMin,
      idealKelvinMax: kMax,
      recommendedKelvin: kRec,
      recommendedKelvinLabel: `${kRec}K ${kelvinToLabel(kRec)}`,
      description:
        timeOfDay === 'night'
          ? 'Late-night studio work: maintain 4500K CRI 95+ task lighting while dimming ambient fixtures to ease sleep transition.'
          : 'Preserve true 5000K D50 gallery daylight and CRI 95+ rendering so paints, prints, and fabrics match natural daylight.',
    };
  }

  // Workshop & Garage prioritizes bench safety and crisp contrast even after sunset
  if (presetId === 'workshop') {
    const shopMult: Record<TimeOfDay, number> = { day: 1.0, noon: 1.05, evening: 0.85, night: 0.6 };
    const minLux = round5(base.targetLuxMin * shopMult[timeOfDay] * seasonalDayBoost);
    const maxLux = Math.max(minLux + 80, round5(base.targetLuxMax * shopMult[timeOfDay] * seasonalDayBoost));
    const kRec = timeOfDay === 'night' ? 4000 : timeOfDay === 'evening' ? 4500 : 5000;
    const kMin = timeOfDay === 'night' ? 3800 : 4200;
    const kMax = timeOfDay === 'night' ? 4500 : 5500;
    return {
      ...base,
      targetLuxMin: minLux,
      targetLuxMax: maxLux,
      targetLuxMid: Math.round((minLux + maxLux) / 2),
      targetFcMin: luxToFootCandles(minLux, 0),
      targetFcMax: luxToFootCandles(maxLux, 0),
      idealKelvinMin: kMin,
      idealKelvinMax: kMax,
      recommendedKelvin: kRec,
      recommendedKelvinLabel: `${kRec}K ${kelvinToLabel(kRec)}`,
      description:
        timeOfDay === 'evening' || timeOfDay === 'night'
          ? 'Maintain safe, shadow-free workbench visibility (4000K–4500K) whenever operating tools after dark.'
          : 'Bright 5000K overhead shop illumination sharpens measurements, scribe lines, and cutting safety.',
    };
  }

  const minLux = round5(base.targetLuxMin * profile.luxMultiplier * seasonalDayBoost);
  const maxLux = Math.max(
    minLux + 30,
    round5(base.targetLuxMax * profile.luxMultiplier * seasonalDayBoost)
  );
  const midLux = Math.round((minLux + maxLux) / 2);

  // Blend room tone with circadian time-of-day tone (night & evening prioritize warm sleep hygiene)
  const kMin =
    timeOfDay === 'night' || timeOfDay === 'evening'
      ? profile.idealKelvinMin
      : Math.round((base.idealKelvinMin + profile.idealKelvinMin) / 200) * 100;
  const kMax =
    timeOfDay === 'night' || timeOfDay === 'evening'
      ? profile.idealKelvinMax
      : Math.round((base.idealKelvinMax + profile.idealKelvinMax) / 200) * 100;
  const kRec =
    timeOfDay === 'night' || timeOfDay === 'evening'
      ? profile.recommendedKelvin
      : Math.round((base.recommendedKelvin + profile.recommendedKelvin) / 200) * 100;

  return {
    ...base,
    targetLuxMin: minLux,
    targetLuxMax: maxLux,
    targetLuxMid: midLux,
    targetFcMin: Math.max(1, luxToFootCandles(minLux, 0)),
    targetFcMax: Math.max(2, luxToFootCandles(maxLux, 0)),
    idealKelvinMin: kMin,
    idealKelvinMax: kMax,
    recommendedKelvin: kRec,
    recommendedKelvinLabel: `${kRec}K ${kelvinToLabel(kRec)}`,
    description: profile.circadianGuidance,
  };
}

export interface DailyScheduleRow {
  profile: TimeOfDayProfile;
  preset: RoomPreset;
}

export function getRoomDailySchedule(
  presetId: RoomPresetId,
  solarSchedule?: SolarSchedule
): DailyScheduleRow[] {
  return TIME_OF_DAY_LIST.map((profile) => ({
    profile: solarSchedule
      ? { ...profile, windowLabel: solarSchedule.windows[profile.id].label }
      : profile,
    preset: getEffectiveRoomPreset(presetId, profile.id, solarSchedule),
  }));
}

export const QUICK_TASK_PRESETS: TaskIlluminancePreset[] = [
  {
    id: 'task-reading',
    label: 'Reading',
    shortLabel: 'Reading',
    targetLuxMin: 350,
    targetLuxMax: 550,
    targetFcMin: 33,
    targetFcMax: 51,
    recommendedKelvin: 3500,
    recommendedCri: 'CRI 90+',
    guidance:
      'Aim a 3500K lamp over your shoulder at 33–51 fc for crisp page contrast without glossy paper glare.',
    iconKey: 'reading',
  },
  {
    id: 'task-drafting',
    label: 'Drafting',
    shortLabel: 'Drafting',
    targetLuxMin: 750,
    targetLuxMax: 1200,
    targetFcMin: 70,
    targetFcMax: 111,
    recommendedKelvin: 5000,
    recommendedCri: 'CRI 95+',
    guidance:
      'Deliver 70–111 fc of 5000K CRI 95+ task light across plans, blueprints, and fine technical line work.',
    iconKey: 'drafting',
  },
  {
    id: 'task-screen',
    label: 'Screen Work',
    shortLabel: 'Screen Work',
    targetLuxMin: 300,
    targetLuxMax: 450,
    targetFcMin: 28,
    targetFcMax: 42,
    recommendedKelvin: 4000,
    recommendedCri: 'CRI 90+',
    guidance:
      'Keep desk ambient light around 28–42 fc at 4000K to balance monitor brightness and cut eye fatigue.',
    iconKey: 'screen',
  },
  {
    id: 'task-video-call',
    label: 'Video Call',
    shortLabel: 'Video Call',
    targetLuxMin: 450,
    targetLuxMax: 700,
    targetFcMin: 42,
    targetFcMax: 65,
    recommendedKelvin: 4500,
    recommendedCri: 'CRI 90+',
    guidance:
      'Diffuse 42–65 fc of flicker-free 4500K front key light behind your camera for natural skin tones.',
    iconKey: 'video',
  },
  {
    id: 'task-fine-craft',
    label: 'Fine Craft',
    shortLabel: 'Fine Craft',
    targetLuxMin: 800,
    targetLuxMax: 1300,
    targetFcMin: 74,
    targetFcMax: 121,
    recommendedKelvin: 5000,
    recommendedCri: 'CRI 95+',
    guidance:
      'Use high-output 74–121 fc 5000K task lamps for sewing, painting, electronics, and intricate detail work.',
    iconKey: 'craft',
  },
  {
    id: 'task-wind-down',
    label: 'Evening Wind-Down',
    shortLabel: 'Wind-Down',
    targetLuxMin: 50,
    targetLuxMax: 120,
    targetFcMin: 5,
    targetFcMax: 11,
    recommendedKelvin: 2400,
    recommendedCri: 'CRI 85+',
    guidance:
      'Keep light gentle (5–11 fc) and ultra-warm (2400K) in the final hour before sleep to protect melatonin.',
    iconKey: 'winddown',
  },
];

export function taskPresetToRoomPreset(task: TaskIlluminancePreset): RoomPreset {
  const midLux = Math.round((task.targetLuxMin + task.targetLuxMax) / 2);
  return {
    id: 'office',
    category: 'specialized',
    label: task.label,
    shortLabel: task.shortLabel,
    targetLuxMin: task.targetLuxMin,
    targetLuxMax: task.targetLuxMax,
    targetLuxMid: midLux,
    targetFcMin: task.targetFcMin,
    targetFcMax: task.targetFcMax,
    idealKelvinMin: Math.max(1800, task.recommendedKelvin - 400),
    idealKelvinMax: Math.min(6500, task.recommendedKelvin + 400),
    recommendedKelvin: task.recommendedKelvin,
    recommendedKelvinLabel: `${task.recommendedKelvin}K ${kelvinToLabel(task.recommendedKelvin)}`,
    recommendedCri: task.recommendedCri,
    specialtyTip: task.guidance,
    description: task.guidance,
    defaultLengthM: 3.2,
    defaultWidthM: 2.8,
  };
}

export function customTargetToRoomPreset(target: CustomLuxTarget): RoomPreset {
  const minLux = Math.max(5, Math.round(target.targetLuxMin));
  const maxLux = Math.max(minLux + 20, Math.round(target.targetLuxMax));
  const midLux = Math.round((minLux + maxLux) / 2);
  const minFc = Math.max(1, luxToFootCandles(minLux, 0));
  const maxFc = Math.max(minFc + 1, luxToFootCandles(maxLux, 0));
  const k = Math.max(1800, Math.min(6500, Math.round(target.recommendedKelvin)));
  return {
    id: 'office',
    category: 'specialized',
    label: target.name,
    shortLabel: target.name,
    targetLuxMin: minLux,
    targetLuxMax: maxLux,
    targetLuxMid: midLux,
    targetFcMin: minFc,
    targetFcMax: maxFc,
    idealKelvinMin: Math.max(1800, k - 400),
    idealKelvinMax: Math.min(6500, k + 400),
    recommendedKelvin: k,
    recommendedKelvinLabel: `${k}K ${kelvinToLabel(k)}`,
    recommendedCri: 'CRI 90+',
    specialtyTip: `Custom workplane target set to ${minFc}–${maxFc} fc (${minLux}–${maxLux} lx) at ${k}K.`,
    description: `Custom illuminance target set to ${minFc}–${maxFc} fc (${minLux}–${maxLux} lx) at ${k}K (${kelvinToLabel(k)}).`,
    defaultLengthM: 3.5,
    defaultWidthM: 3.0,
  };
}

export const SCAN_SPOT_TEMPLATES: Omit<SpotReading, 'lux' | 'sampleCount'>[] = [
  {
    id: 1,
    label: 'Corner 1 (Front-Left)',
    shortLabel: 'Corner 1',
    instruction: 'Stand in the front-left corner, hold your device flat at desk or waist height, and hold steady.',
    xPercent: 18,
    yPercent: 22,
  },
  {
    id: 2,
    label: 'Corner 2 (Front-Right)',
    shortLabel: 'Corner 2',
    instruction: 'Move to the front-right corner, keep the sensor facing the ceiling, and tap Capture Spot.',
    xPercent: 82,
    yPercent: 22,
  },
  {
    id: 3,
    label: 'Room Center',
    shortLabel: 'Center',
    instruction: 'Stand in the center of the room at normal working height, avoiding direct shadow from your body.',
    xPercent: 50,
    yPercent: 50,
  },
  {
    id: 4,
    label: 'Corner 3 (Back-Left)',
    shortLabel: 'Corner 3',
    instruction: 'Step into the back-left corner, hold level at waist height, and capture the fourth reading.',
    xPercent: 18,
    yPercent: 78,
  },
  {
    id: 5,
    label: 'Corner 4 (Back-Right)',
    shortLabel: 'Corner 4',
    instruction: 'Finish in the back-right corner to complete the 5-point luminance map.',
    xPercent: 82,
    yPercent: 78,
  },
];

export const SQFT_PER_SQM = 10.7639;
export const FEET_PER_METER = 3.28084;

export function linearizeSrgbChannel(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/**
 * Exact implementation of McCamy's CCT approximation from linearized sRGB -> CIE XYZ (D65).
 */
export function srgbToKelvin(r: number, g: number, b: number): number {
  const rl = linearizeSrgbChannel(Math.max(0, Math.min(255, r)) / 255);
  const gl = linearizeSrgbChannel(Math.max(0, Math.min(255, g)) / 255);
  const bl = linearizeSrgbChannel(Math.max(0, Math.min(255, b)) / 255);

  const x = 0.4124564 * rl + 0.3575761 * gl + 0.1804375 * bl;
  const y = 0.2126729 * rl + 0.7151522 * gl + 0.072175 * bl;
  const z = 0.0193339 * rl + 0.119192 * gl + 0.9503041 * bl;

  const sum = x + y + z;
  if (sum <= 0.0001) return 4000;

  const xc = x / sum;
  const yc = y / sum;
  const denom = 0.1858 - yc;
  if (Math.abs(denom) < 0.0001) return 4000;

  const n = (xc - 0.332) / denom;
  const cct = 449 * Math.pow(n, 3) + 3525 * Math.pow(n, 2) + 6823.3 * n + 5520.33;
  return Math.max(1800, Math.min(10000, Math.round(cct)));
}

export function kelvinToLabel(kelvin: number): string {
  if (kelvin < 2500) return 'Candlelight';
  if (kelvin < 3100) return 'Warm White';
  if (kelvin < 3800) return 'Soft Neutral';
  if (kelvin < 4600) return 'Neutral White';
  if (kelvin < 5800) return 'Daylight';
  return 'Cool Daylight';
}

/**
 * Converts Kelvin temperature (1800K–10000K) to an accurate visual swatch RGB using Tanner Helland's curve.
 */
export function kelvinToRgb(kelvin: number): [number, number, number] {
  const temp = Math.max(1800, Math.min(10000, kelvin)) / 100;
  let r: number;
  let g: number;
  let b: number;

  if (temp <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(temp) - 161.1195681661;
    b = temp <= 19 ? 0 : 138.5177312231 * Math.log(temp - 10) - 305.0447927307;
  } else {
    r = 329.698727446 * Math.pow(temp - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(temp - 60, -0.0755148492);
    b = 255;
  }

  return [
    Math.round(Math.max(0, Math.min(255, r))),
    Math.round(Math.max(0, Math.min(255, g))),
    Math.round(Math.max(0, Math.min(255, b))),
  ];
}

export function kelvinToRgbCss(kelvin: number): string {
  const [r, g, b] = kelvinToRgb(kelvin);
  return `rgb(${r}, ${g}, ${b})`;
}

export function getLuxStatus(lux: number, preset: RoomPreset): LightingStatus {
  if (lux < preset.targetLuxMin) return 'Too Dim';
  if (lux > preset.targetLuxMax) return 'Too Bright';
  return 'Optimal';
}

export function getPercentDelta(lux: number, preset: RoomPreset): number {
  if (lux < preset.targetLuxMin) {
    return -Math.round(((preset.targetLuxMin - lux) / preset.targetLuxMin) * 100);
  }
  if (lux > preset.targetLuxMax) {
    return Math.round(((lux - preset.targetLuxMax) / preset.targetLuxMax) * 100);
  }
  return 0;
}

export interface LuxDeviationState {
  status: LightingStatus;
  direction: 'low' | 'high' | 'optimal';
  percentDelta: number;
  absPercentDelta: number;
  luxOffTarget: number;
  isSignificant: boolean;
}

export function evaluateLuxDeviation(
  lux: number,
  preset: RoomPreset,
  thresholdPct: number
): LuxDeviationState {
  const status = getLuxStatus(lux, preset);
  const percentDelta = getPercentDelta(lux, preset);
  const absPercentDelta = Math.abs(percentDelta);
  const direction: 'low' | 'high' | 'optimal' =
    status === 'Too Dim' ? 'low' : status === 'Too Bright' ? 'high' : 'optimal';
  const luxOffTarget =
    direction === 'low'
      ? Math.max(0, preset.targetLuxMin - lux)
      : direction === 'high'
        ? Math.max(0, lux - preset.targetLuxMax)
        : 0;
  const isSignificant = direction !== 'optimal' && absPercentDelta >= thresholdPct;

  return {
    status,
    direction,
    percentDelta,
    absPercentDelta,
    luxOffTarget,
    isSignificant,
  };
}

const BULB_CATALOG = [
  { id: 'led-600', name: '600 lm LED Bulb (40W eq.)', lumensEach: 600, wattsEach: 6.5, unitLabel: 'bulbs' },
  { id: 'led-800', name: '800 lm LED Bulb (60W eq.)', lumensEach: 800, wattsEach: 9, unitLabel: 'bulbs' },
  { id: 'led-1100', name: '1,100 lm LED Bulb (75W eq.)', lumensEach: 1100, wattsEach: 12, unitLabel: 'bulbs' },
  { id: 'led-1600', name: '1,600 lm LED Bulb (100W eq.)', lumensEach: 1600, wattsEach: 16, unitLabel: 'bulbs' },
  { id: 'panel-2400', name: '2,400 lm Ceiling LED Panel', lumensEach: 2400, wattsEach: 24, unitLabel: 'panels' },
  { id: 'strip-1000', name: 'LED Strip (1,000 lm / meter)', lumensEach: 1000, wattsEach: 10, unitLabel: 'meters' },
];

const DEFAULT_HOURS_PER_DAY = 4;
const DEFAULT_RATE_PER_KWH = 0.16;
export const DAYS_PER_MONTH = 365 / 12; // 30.4167 average days/month

export function estimateMonthlyElectricityBill(
  totalWatts: number,
  hoursPerDay: number,
  ratePerKwh: number
): { monthlyKwh: number; monthlyCost: number; annualKwh: number; annualCost: number } {
  const safeWatts = Math.max(0, totalWatts);
  const safeHours = Math.max(0.5, Math.min(24, hoursPerDay));
  const safeRate = Math.max(0, ratePerKwh);
  const annualKwh = (safeWatts * safeHours * 365) / 1000;
  const monthlyKwh = annualKwh / 12;
  return {
    monthlyKwh: Number(monthlyKwh.toFixed(2)),
    monthlyCost: Number((monthlyKwh * safeRate).toFixed(2)),
    annualKwh: Number(annualKwh.toFixed(1)),
    annualCost: Number((annualKwh * safeRate).toFixed(2)),
  };
}

export function calculateRoomAudit(
  spots: SpotReading[],
  areaSqMeters: number,
  preset: RoomPreset,
  measuredKelvin: number,
  tariff?: ElectricityTariffSettings
): AuditAnalysis {
  const hoursPerDay = tariff?.hoursPerDay ?? DEFAULT_HOURS_PER_DAY;
  const ratePerKwh = tariff?.ratePerKwh ?? DEFAULT_RATE_PER_KWH;
  const safeArea = Math.max(1, areaSqMeters);
  const validSpots = spots.length > 0 ? spots : [{ ...SCAN_SPOT_TEMPLATES[2], lux: 185, sampleCount: 1 }];

  const totalLux = validSpots.reduce((acc, s) => acc + s.lux, 0);
  const averageLux = Math.round(totalLux / validSpots.length);

  let darkestSpot = validSpots[0];
  let brightestSpot = validSpots[0];
  for (const s of validSpots) {
    if (s.lux < darkestSpot.lux) darkestSpot = s;
    if (s.lux > brightestSpot.lux) brightestSpot = s;
  }

  // IES / EN 12464-1 Room Uniformity Ratio U0 = Emin / Eavg
  const uniformityRatio =
    averageLux > 0
      ? Number(Math.max(0, Math.min(1, darkestSpot.lux / averageLux)).toFixed(2))
      : 0;
  const uniformityGrade: UniformityGrade =
    uniformityRatio >= 0.7
      ? 'Even Distribution'
      : uniformityRatio >= 0.5
        ? 'Moderate Contrast'
        : 'Uneven Corners';

  const status = getLuxStatus(averageLux, preset);
  const percentDelta = getPercentDelta(averageLux, preset);

  const estimatedUsefulLumens = Math.round(averageLux * safeArea);
  const targetMidLumens = Math.round(preset.targetLuxMid * safeArea);
  const lumenGap = Math.max(0, targetMidLumens - estimatedUsefulLumens);
  const lumenSurplus = Math.max(0, estimatedUsefulLumens - Math.round(preset.targetLuxMax * safeArea));

  // Identify the darkest corner specifically (spots 1, 2, 4, 5 when 5-point scan is present)
  const cornerSpots =
    validSpots.length >= 5 ? validSpots.filter((s) => s.id !== 3) : validSpots;
  const darkestCornerSpot = cornerSpots.reduce(
    (min, s) => (s.lux < min.lux ? s : min),
    cornerSpots[0] ?? darkestSpot
  );
  const centerSpot = validSpots.find((s) => s.id === 3) ?? brightestSpot;

  const dropBelowAveragePct =
    averageLux > 0
      ? Math.max(0, Math.round(((averageLux - darkestCornerSpot.lux) / averageLux) * 100))
      : 0;
  const dropBelowCenterPct =
    centerSpot.lux > 0
      ? Math.max(0, Math.round(((centerSpot.lux - darkestCornerSpot.lux) / centerSpot.lux) * 100))
      : 0;

  // Estimate supplemental lumens for that quadrant (~28% effective area) to lift corner to target
  const targetCornerFloor = Math.max(preset.targetLuxMin, Math.round(averageLux * 0.75));
  const rawCornerLumenNeed = Math.round(
    Math.max(0, targetCornerFloor - darkestCornerSpot.lux) * (safeArea * 0.28)
  );
  const recommendedLampLumens =
    rawCornerLumenNeed <= 0 && uniformityRatio >= 0.7
      ? 0
      : rawCornerLumenNeed <= 500
        ? 450
        : rawCornerLumenNeed <= 750
          ? 600
          : rawCornerLumenNeed <= 1000
            ? 800
            : 1100;

  const lampTypeByPreset: Record<RoomPresetId, string> = {
    office: 'task or floor uplight',
    kitchen: 'under-cabinet LED strip or directional pendant',
    bedroom: 'warm shaded bedside or corner floor lamp',
    bathroom: 'damp-rated vertical vanity sconce or backlit mirror',
    workshop: 'linkable 4ft LED shop light or linear workbench fixture',
    studio: 'high-CRI 95+ track spotlight or articulating studio lamp',
    reading: 'adjustable swing-arm reading floor lamp',
    gym: 'diffused flush-mount LED ceiling panel',
    plants: 'full-spectrum clip-on grow lamp',
    living: 'floor uplight or table lamp',
  };

  const darkestCorner: DarkestCornerRecommendation =
    uniformityRatio >= 0.7 && darkestCornerSpot.lux >= preset.targetLuxMin
      ? {
          cornerId: darkestCornerSpot.id,
          cornerName: darkestCornerSpot.label,
          cornerLux: darkestCornerSpot.lux,
          dropBelowAveragePct,
          dropBelowCenterPct,
          recommendedLampLumens: 0,
          headline: `Balanced Corners (${uniformityRatio.toFixed(2)} U₀)`,
          recommendation: `${darkestCornerSpot.label} (${darkestCornerSpot.lux} lx) is your dimmest corner, staying within ${dropBelowAveragePct}% of the room average (${averageLux} lx). No supplemental corner fixture needed.`,
        }
      : {
          cornerId: darkestCornerSpot.id,
          cornerName: darkestCornerSpot.label,
          cornerLux: darkestCornerSpot.lux,
          dropBelowAveragePct,
          dropBelowCenterPct,
          recommendedLampLumens,
          headline: `Brighten ${darkestCornerSpot.label} (${darkestCornerSpot.lux} lx)`,
          recommendation: `${darkestCornerSpot.label} is ${dropBelowAveragePct}% dimmer than the room average (${averageLux} lx) and ${dropBelowCenterPct}% below Center (${centerSpot.lux} lx). Add a ~${recommendedLampLumens} lm ${lampTypeByPreset[preset.id]} at ${preset.recommendedKelvin}K to raise uniformity above 0.70.`,
        };

  const darkSpotInsight = darkestCorner.recommendation;

  // Plain-English verdict
  let plainEnglishVerdict = '';
  if (status === 'Too Dim') {
    const bulbs800 = Math.max(1, Math.ceil(lumenGap / 800));
    plainEnglishVerdict = `Your ${preset.label.toLowerCase()} is ${Math.abs(percentDelta)}% below the ${preset.targetLuxMin}–${preset.targetLuxMax} lx standard. Add roughly ${lumenGap.toLocaleString()} lumens (${bulbs800} × 800 lm LED ${bulbs800 === 1 ? 'bulb' : 'bulbs'}) at ${preset.recommendedKelvin}K.`;
  } else if (status === 'Too Bright') {
    plainEnglishVerdict = `Your ${preset.label.toLowerCase()} is ${percentDelta}% brighter than the ${preset.targetLuxMin}–${preset.targetLuxMax} lx comfort range. Consider a dimmer switch, frosted diffuser, or dropping ~${lumenSurplus.toLocaleString()} lumens to cut glare.`;
  } else {
    plainEnglishVerdict = `Your ${preset.label.toLowerCase()} hits the ${preset.targetLuxMin}–${preset.targetLuxMax} lx target cleanly with ~${estimatedUsefulLumens.toLocaleString()} useful lumens reaching the workplane.`;
  }

  const bulbOptions: BulbOption[] = BULB_CATALOG.map((item) => {
    const countNeeded = lumenGap > 0 ? Math.max(1, Math.ceil(lumenGap / item.lumensEach)) : 0;
    const totalLumens = countNeeded * item.lumensEach;
    const totalWatts = Number((countNeeded * item.wattsEach).toFixed(1));
    const bill = estimateMonthlyElectricityBill(totalWatts, hoursPerDay, ratePerKwh);
    return {
      ...item,
      countNeeded,
      totalLumens,
      totalWatts,
      monthlyKwh: bill.monthlyKwh,
      monthlyCost: bill.monthlyCost,
      annualKwh: bill.annualKwh,
      annualCostUsd: bill.annualCost,
    };
  });

  let kelvinMatchStatus: 'Aligned' | 'Too Warm' | 'Too Cool' = 'Aligned';
  let kelvinAdvice = `${measuredKelvin.toLocaleString()} K (${kelvinToLabel(measuredKelvin)}) matches the recommended ${preset.idealKelvinMin}–${preset.idealKelvinMax} K tone for a ${preset.label.toLowerCase()}.`;

  if (measuredKelvin < preset.idealKelvinMin) {
    kelvinMatchStatus = 'Too Warm';
    kelvinAdvice = `Measured ${measuredKelvin.toLocaleString()} K is warmer than ideal for a ${preset.label.toLowerCase()}. Aim for ${preset.recommendedKelvinLabel} when adding bulbs.`;
  } else if (measuredKelvin > preset.idealKelvinMax) {
    kelvinMatchStatus = 'Too Cool';
    kelvinAdvice = `Measured ${measuredKelvin.toLocaleString()} K is cooler/harsher than ideal for a ${preset.label.toLowerCase()}. Choose ${preset.recommendedKelvinLabel} bulbs to soften the room.`;
  }

  return {
    averageLux,
    minLux: darkestSpot.lux,
    maxLux: brightestSpot.lux,
    uniformityRatio,
    uniformityGrade,
    status,
    percentDelta,
    estimatedUsefulLumens,
    lumenGap,
    lumenSurplus,
    darkestSpot,
    brightestSpot,
    darkestCorner,
    darkSpotInsight,
    plainEnglishVerdict,
    bulbOptions,
    kelvinMatchStatus,
    kelvinAdvice,
  };
}

export function evaluateColorClash(kelvinA: number, kelvinB: number): ColorClashResult {
  const deltaK = Math.abs(Math.round(kelvinA - kelvinB));
  const avgK = Math.round((kelvinA + kelvinB) / 2 / 100) * 100;
  const suggestedTargetK = avgK < 3200 ? 2700 : avgK < 3800 ? 3000 : avgK < 4500 ? 4000 : 5000;

  if (deltaK <= 400) {
    return {
      deltaK,
      severity: 'Harmonious',
      headline: `Matched within ${deltaK} K`,
      advice: `Both fixtures share a cohesive tone (${kelvinToLabel(kelvinA)} & ${kelvinToLabel(kelvinB)}). No bulb swap required.`,
      suggestedTargetK,
    };
  }

  if (deltaK <= 900) {
    return {
      deltaK,
      severity: 'Noticeable Shift',
      headline: `Mild tone shift (${deltaK.toLocaleString()} K gap)`,
      advice: `Noticeable contrast on white walls or desks. For a uniform look, standardize both fixtures near ${suggestedTargetK.toLocaleString()} K.`,
      suggestedTargetK,
    };
  }

  return {
    deltaK,
    severity: 'Color Clash',
    headline: `Color Clash: ${kelvinA.toLocaleString()} K vs ${kelvinB.toLocaleString()} K`,
    advice: `Mixing ${kelvinToLabel(kelvinA).toLowerCase()} with ${kelvinToLabel(kelvinB).toLowerCase()} (${deltaK.toLocaleString()} K apart) creates jarring visual fatigue. Swap one fixture to ${suggestedTargetK.toLocaleString()} K.`,
    suggestedTargetK,
  };
}

export interface PlantLightBand {
  tier: string;
  rangeLabel: string;
  summary: string;
  plants: string[];
}

export function getPlantLightRecommendation(lux: number): PlantLightBand {
  if (lux < 250) {
    return {
      tier: 'Very Low Light',
      rangeLabel: '< 250 lx',
      summary: 'Too dim for active growth. Only ultra-tolerant foliage survives without a supplemental grow bulb.',
      plants: ['ZZ Plant', 'Cast Iron Plant', 'Snake Plant (survival only)'],
    };
  }
  if (lux < 800) {
    return {
      tier: 'Low Indirect Light',
      rangeLabel: '250 – 800 lx',
      summary: 'Suitable for shade-adapted tropical understory plants; slow steady growth.',
      plants: ['Pothos', 'Heartleaf Philodendron', 'Peace Lily', 'Chinese Evergreen'],
    };
  }
  if (lux < 2500) {
    return {
      tier: 'Medium Indirect Light',
      rangeLabel: '800 – 2,500 lx',
      summary: 'Great everyday spot for lush indoor foliage a few feet back from a window.',
      plants: ['Monstera Deliciosa', 'Calathea', 'Rubber Plant', 'Boston Fern', 'Spider Plant'],
    };
  }
  return {
    tier: 'Bright Indirect / High Light',
    rangeLabel: '2,500+ lx',
    summary: 'High-energy spot capable of supporting sun-loving indoor plants and flowering species.',
    plants: ['Fiddle Leaf Fig', 'Bird of Paradise', 'Jade Plant', 'String of Pearls', 'Indoor Herbs'],
  };
}
