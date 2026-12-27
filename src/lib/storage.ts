import {
  AreaUnit,
  CalibrationSettings,
  CircadianSettings,
  CurrencySymbol,
  CustomLuxTarget,
  ElectricityTariffSettings,
  LuxAlertSettings,
  SavedRoomAudit,
} from '../types/lighting';
import { SCAN_SPOT_TEMPLATES } from './photometry';

const STORAGE_KEYS = {
  rooms: 'lumaroom_saved_rooms_v1',
  calibration: 'lumaroom_calibration_v1',
  circadian: 'lumaroom_circadian_v1',
  customTargets: 'lumaroom_custom_targets_v1',
  luxAlerts: 'lumaroom_lux_alerts_v1',
  electricityTariff: 'lumaroom_electricity_tariff_v1',
  onboardingDone: 'lumaroom_onboarding_done_v1',
  proUnlocked: 'lumaroom_pro_unlocked_v1',
  areaUnit: 'lumaroom_area_unit_v1',
};

export const DEFAULT_ELECTRICITY_TARIFF: ElectricityTariffSettings = {
  ratePerKwh: 0.16,
  hoursPerDay: 4,
  currencySymbol: '$',
};

export const DEFAULT_CALIBRATION: CalibrationSettings = {
  luxMultiplier: 1.0,
  kelvinOffset: 0,
};

export const DEFAULT_CIRCADIAN_SETTINGS: CircadianSettings = {
  enabled: true,
  mode: 'manual',
  manualSunriseMinutes: 7 * 60 + 15, // 07:15
  manualSunsetMinutes: 17 * 60 + 15, // 17:15
  windDownOffsetMinutes: 0,
};

export const DEFAULT_LUX_ALERT_SETTINGS: LuxAlertSettings = {
  visualEnabled: true,
  audioEnabled: false,
  thresholdPct: 25,
  cooldownSeconds: 8,
  volume: 0.65,
};

export const DEFAULT_CUSTOM_TARGETS: CustomLuxTarget[] = [
  {
    id: 'custom-reading',
    name: 'Reading Nook',
    targetLuxMin: 300,
    targetLuxMax: 500,
    recommendedKelvin: 3000,
  },
  {
    id: 'custom-video-call',
    name: 'Video Call',
    targetLuxMin: 450,
    targetLuxMax: 700,
    recommendedKelvin: 4500,
  },
  {
    id: 'custom-craft',
    name: 'Fine Craft',
    targetLuxMin: 750,
    targetLuxMax: 1200,
    recommendedKelvin: 5000,
  },
];

export function loadSavedRooms(): SavedRoomAudit[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.rooms);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveRoomsToStorage(rooms: SavedRoomAudit[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.rooms, JSON.stringify(rooms));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function loadCalibration(): CalibrationSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.calibration);
    if (!raw) return DEFAULT_CALIBRATION;
    const parsed = JSON.parse(raw);
    return {
      luxMultiplier:
        typeof parsed.luxMultiplier === 'number'
          ? Math.max(0.5, Math.min(1.5, parsed.luxMultiplier))
          : 1.0,
      kelvinOffset:
        typeof parsed.kelvinOffset === 'number'
          ? Math.max(-600, Math.min(600, parsed.kelvinOffset))
          : 0,
    };
  } catch {
    return DEFAULT_CALIBRATION;
  }
}

export function saveCalibration(settings: CalibrationSettings): void {
  try {
    localStorage.setItem(STORAGE_KEYS.calibration, JSON.stringify(settings));
  } catch {
    // Ignore
  }
}

export function loadCircadianSettings(): CircadianSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.circadian);
    if (!raw) return DEFAULT_CIRCADIAN_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
      mode: parsed.mode === 'solar' ? 'solar' : 'manual',
      latitude: typeof parsed.latitude === 'number' ? parsed.latitude : undefined,
      longitude: typeof parsed.longitude === 'number' ? parsed.longitude : undefined,
      locationLabel: typeof parsed.locationLabel === 'string' ? parsed.locationLabel : undefined,
      manualSunriseMinutes:
        typeof parsed.manualSunriseMinutes === 'number'
          ? Math.max(180, Math.min(660, parsed.manualSunriseMinutes))
          : DEFAULT_CIRCADIAN_SETTINGS.manualSunriseMinutes,
      manualSunsetMinutes:
        typeof parsed.manualSunsetMinutes === 'number'
          ? Math.max(840, Math.min(1380, parsed.manualSunsetMinutes))
          : DEFAULT_CIRCADIAN_SETTINGS.manualSunsetMinutes,
      windDownOffsetMinutes:
        typeof parsed.windDownOffsetMinutes === 'number'
          ? Math.max(-90, Math.min(90, parsed.windDownOffsetMinutes))
          : 0,
    };
  } catch {
    return DEFAULT_CIRCADIAN_SETTINGS;
  }
}

export function saveCircadianSettings(settings: CircadianSettings): void {
  try {
    localStorage.setItem(STORAGE_KEYS.circadian, JSON.stringify(settings));
  } catch {
    // Ignore
  }
}

export function loadCustomTargets(): CustomLuxTarget[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.customTargets);
    if (!raw) return DEFAULT_CUSTOM_TARGETS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_CUSTOM_TARGETS;
    const valid = parsed.filter(
      (item): item is CustomLuxTarget =>
        typeof item?.id === 'string' &&
        typeof item?.name === 'string' &&
        typeof item?.targetLuxMin === 'number' &&
        typeof item?.targetLuxMax === 'number' &&
        typeof item?.recommendedKelvin === 'number'
    );
    return valid.length > 0 ? valid : DEFAULT_CUSTOM_TARGETS;
  } catch {
    return DEFAULT_CUSTOM_TARGETS;
  }
}

export function saveCustomTargets(targets: CustomLuxTarget[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.customTargets, JSON.stringify(targets));
  } catch {
    // Ignore
  }
}

export function loadLuxAlertSettings(): LuxAlertSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.luxAlerts);
    if (!raw) return DEFAULT_LUX_ALERT_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      visualEnabled:
        typeof parsed.visualEnabled === 'boolean'
          ? parsed.visualEnabled
          : DEFAULT_LUX_ALERT_SETTINGS.visualEnabled,
      audioEnabled:
        typeof parsed.audioEnabled === 'boolean'
          ? parsed.audioEnabled
          : DEFAULT_LUX_ALERT_SETTINGS.audioEnabled,
      thresholdPct:
        typeof parsed.thresholdPct === 'number'
          ? Math.max(10, Math.min(75, Math.round(parsed.thresholdPct)))
          : DEFAULT_LUX_ALERT_SETTINGS.thresholdPct,
      cooldownSeconds:
        typeof parsed.cooldownSeconds === 'number' && [0, 4, 8, 15].includes(parsed.cooldownSeconds)
          ? parsed.cooldownSeconds
          : DEFAULT_LUX_ALERT_SETTINGS.cooldownSeconds,
      volume:
        typeof parsed.volume === 'number'
          ? Math.max(0.1, Math.min(1, parsed.volume))
          : DEFAULT_LUX_ALERT_SETTINGS.volume,
    };
  } catch {
    return DEFAULT_LUX_ALERT_SETTINGS;
  }
}

export function saveLuxAlertSettings(settings: LuxAlertSettings): void {
  try {
    localStorage.setItem(STORAGE_KEYS.luxAlerts, JSON.stringify(settings));
  } catch {
    // Ignore
  }
}

export function loadElectricityTariff(): ElectricityTariffSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.electricityTariff);
    if (!raw) return DEFAULT_ELECTRICITY_TARIFF;
    const parsed = JSON.parse(raw);
    const symbol: CurrencySymbol =
      parsed.currencySymbol === '€' || parsed.currencySymbol === '£' ? parsed.currencySymbol : '$';
    return {
      ratePerKwh:
        typeof parsed.ratePerKwh === 'number' && Number.isFinite(parsed.ratePerKwh)
          ? Math.max(0.01, Math.min(2.0, Number(parsed.ratePerKwh.toFixed(3))))
          : DEFAULT_ELECTRICITY_TARIFF.ratePerKwh,
      hoursPerDay:
        typeof parsed.hoursPerDay === 'number' && Number.isFinite(parsed.hoursPerDay)
          ? Math.max(1, Math.min(24, Math.round(parsed.hoursPerDay)))
          : DEFAULT_ELECTRICITY_TARIFF.hoursPerDay,
      currencySymbol: symbol,
    };
  } catch {
    return DEFAULT_ELECTRICITY_TARIFF;
  }
}

export function saveElectricityTariff(settings: ElectricityTariffSettings): void {
  try {
    localStorage.setItem(STORAGE_KEYS.electricityTariff, JSON.stringify(settings));
  } catch {
    // Ignore
  }
}

export function loadProUnlocked(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEYS.proUnlocked) === 'true';
  } catch {
    return false;
  }
}

export function saveProUnlocked(unlocked: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEYS.proUnlocked, unlocked ? 'true' : 'false');
  } catch {
    // Ignore
  }
}

export function loadAreaUnit(): AreaUnit {
  try {
    const val = localStorage.getItem(STORAGE_KEYS.areaUnit);
    return val === 'sqft' ? 'sqft' : 'm2';
  } catch {
    return 'm2';
  }
}

export function saveAreaUnit(unit: AreaUnit): void {
  try {
    localStorage.setItem(STORAGE_KEYS.areaUnit, unit);
  } catch {
    // Ignore
  }
}

export function loadOnboardingDone(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEYS.onboardingDone) === 'true';
  } catch {
    return false;
  }
}

export function saveOnboardingDone(done: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEYS.onboardingDone, done ? 'true' : 'false');
  } catch {
    // Ignore
  }
}

export function createSampleRoomAudit(): SavedRoomAudit {
  const nowMs = Date.now();
  const dayMs = 1000 * 60 * 60 * 24;
  const now = new Date(nowMs).toISOString();
  const t1 = new Date(nowMs - dayMs * 14).toISOString();
  const t2 = new Date(nowMs - dayMs * 9).toISOString();
  const t3 = new Date(nowMs - dayMs * 4).toISOString();

  const makeSpots = (values: number[]) =>
    SCAN_SPOT_TEMPLATES.map((t, idx) => ({
      ...t,
      lux: values[idx],
      sampleCount: 15,
    }));

  const spots1 = makeSpots([118, 134, 204, 102, 128]); // avg 137 lx
  const spots2 = makeSpots([142, 165, 245, 118, 155]); // avg 165 lx
  const spots3 = makeSpots([174, 202, 276, 146, 192]); // avg 198 lx
  const currentSpots = makeSpots([208, 244, 318, 178, 232]); // avg 236 lx

  return {
    id: `room-sample-${nowMs}`,
    name: 'Home Office',
    presetId: 'office',
    timeOfDay: 'day',
    lengthM: 3.6,
    widthM: 3.0,
    areaSqMeters: 10.8,
    measuredKelvin: 3600,
    spots: currentSpots,
    createdAt: t1,
    updatedAt: now,
    history: [
      {
        id: 'snap-sample-1',
        createdAt: t1,
        spots: spots1,
        averageLux: 137,
        measuredKelvin: 2700,
        status: 'Too Dim',
        lumenGap: 3380,
        source: 'scan',
        note: 'Original ceiling fixture',
      },
      {
        id: 'snap-sample-2',
        createdAt: t2,
        spots: spots2,
        averageLux: 165,
        measuredKelvin: 2900,
        status: 'Too Dim',
        lumenGap: 3078,
        source: 'scan',
        note: 'Added warm desk lamp',
      },
      {
        id: 'snap-sample-3',
        createdAt: t3,
        spots: spots3,
        averageLux: 198,
        measuredKelvin: 3200,
        status: 'Too Dim',
        lumenGap: 2722,
        source: 'quick',
        note: 'Afternoon check-in',
      },
    ],
  };
}
