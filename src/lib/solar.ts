import { CircadianSettings, TimeOfDay } from '../types/lighting';

export interface SolarSchedule {
  sunriseMinutes: number;
  solarNoonMinutes: number;
  sunsetMinutes: number;
  windows: Record<TimeOfDay, { startMin: number; endMin: number; label: string }>;
  activeTimeOfDay: TimeOfDay;
  /** 0.0 (deep night) to 1.0 (solar noon peak), used to smoothly refine targets */
  daylightFactor: number;
  isSolarAdapted: boolean;
}

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

export function formatMinutesAsTime(totalMinutes: number): string {
  const wrapped = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function parseTimeInputToMinutes(hhmm: string, fallback: number): number {
  const parts = hhmm.split(':');
  if (parts.length !== 2) return fallback;
  const h = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  if (Number.isNaN(h) || Number.isNaN(m)) return fallback;
  return Math.max(0, Math.min(1439, h * 60 + m));
}

/**
 * Offline NOAA astronomical sunrise/sunset calculation (zero network calls).
 * Returns sunrise, solar noon, and sunset in local minutes from midnight.
 */
export function computeSunTimes(
  latitude: number,
  longitude: number,
  date: Date = new Date()
): { sunriseMinutes: number; solarNoonMinutes: number; sunsetMinutes: number } {
  const startOfYear = new Date(date.getFullYear(), 0, 0);
  const dayOfYear = Math.floor(
    (date.getTime() - startOfYear.getTime()) / (1000 * 60 * 60 * 24)
  );
  const tzOffsetMinutes = -date.getTimezoneOffset(); // minutes east of UTC

  const gamma = ((2 * Math.PI) / 365) * (dayOfYear - 1);

  // Equation of time (minutes)
  const eqTime =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma));

  // Solar declination angle (radians)
  const decl =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);

  const latRad = latitude * DEG2RAD;
  const zenithRad = 90.833 * DEG2RAD;

  const cosHa =
    Math.cos(zenithRad) / (Math.cos(latRad) * Math.cos(decl)) -
    Math.tan(latRad) * Math.tan(decl);

  // Clamp cleanly for polar day / polar night edge cases
  const clampedCosHa = Math.max(-0.98, Math.min(0.98, cosHa));
  const haDeg = Math.acos(clampedCosHa) * RAD2DEG;

  const solarNoonUtc = 720 - 4 * longitude - eqTime;
  const sunriseUtc = solarNoonUtc - haDeg * 4;
  const sunsetUtc = solarNoonUtc + haDeg * 4;

  const normalize = (utcMin: number) =>
    ((Math.round(utcMin + tzOffsetMinutes) % 1440) + 1440) % 1440;

  return {
    sunriseMinutes: normalize(sunriseUtc),
    solarNoonMinutes: normalize(solarNoonUtc),
    sunsetMinutes: normalize(sunsetUtc),
  };
}

function isMinuteInWindow(nowMin: number, startMin: number, endMin: number): boolean {
  const s = ((startMin % 1440) + 1440) % 1440;
  const e = ((endMin % 1440) + 1440) % 1440;
  if (s <= e) {
    return nowMin >= s && nowMin < e;
  }
  // Wraps across midnight (e.g., Night 20:30 -> 06:45)
  return nowMin >= s || nowMin < e;
}

/**
 * Builds the 4 circadian time-of-day windows (Day, Noon, Evening, Night)
 * adapted to the user's sunrise/sunset schedule and wind-down shift.
 */
export function buildSolarSchedule(
  settings: CircadianSettings,
  now: Date = new Date()
): SolarSchedule {
  const nowMin = now.getHours() * 60 + now.getMinutes();

  if (!settings.enabled) {
    const fixedWindows: Record<TimeOfDay, { startMin: number; endMin: number; label: string }> = {
      day: { startMin: 360, endMin: 660, label: '06:00–11:00' },
      noon: { startMin: 660, endMin: 960, label: '11:00–16:00' },
      evening: { startMin: 960, endMin: 1260, label: '16:00–21:00' },
      night: { startMin: 1260, endMin: 360, label: '21:00–06:00' },
    };

    const activeTimeOfDay: TimeOfDay = isMinuteInWindow(nowMin, 360, 660)
      ? 'day'
      : isMinuteInWindow(nowMin, 660, 960)
        ? 'noon'
        : isMinuteInWindow(nowMin, 960, 1260)
          ? 'evening'
          : 'night';

    return {
      sunriseMinutes: 360,
      solarNoonMinutes: 750,
      sunsetMinutes: 1140,
      windows: fixedWindows,
      activeTimeOfDay,
      daylightFactor: activeTimeOfDay === 'noon' ? 1 : activeTimeOfDay === 'day' ? 0.8 : activeTimeOfDay === 'evening' ? 0.45 : 0.1,
      isSolarAdapted: false,
    };
  }

  let sunriseMin = settings.manualSunriseMinutes;
  let sunsetMin = settings.manualSunsetMinutes;
  let solarNoonMin = Math.round((sunriseMin + sunsetMin) / 2);

  if (
    settings.mode === 'solar' &&
    typeof settings.latitude === 'number' &&
    typeof settings.longitude === 'number'
  ) {
    const computed = computeSunTimes(settings.latitude, settings.longitude, now);
    sunriseMin = computed.sunriseMinutes;
    solarNoonMin = computed.solarNoonMinutes;
    sunsetMin = computed.sunsetMinutes;
  }

  // Ensure sunset is cleanly after sunrise even with quirky manual entry
  if (sunsetMin <= sunriseMin + 240) {
    sunsetMin = Math.min(1380, sunriseMin + 540);
    solarNoonMin = Math.round((sunriseMin + sunsetMin) / 2);
  }

  const daylightDuration = sunsetMin - sunriseMin;
  const shift = settings.windDownOffsetMinutes;

  // Dynamic circadian phase boundaries anchored to sunrise, solar noon, and sunset:
  // Day: Sunrise -> midpoint toward solar noon (approx 30% of daylight)
  // Noon: End of Day -> 2 hours before sunset (or 78% of daylight on short winter days)
  // Evening: Pre-sunset golden hour -> 1.5 hours after sunset (shifted by user chronotype offset)
  // Night: End of Evening -> Next Sunrise
  const dayStart = sunriseMin;
  const noonStart = Math.round(sunriseMin + Math.max(120, daylightDuration * 0.3));
  const eveningStart = Math.min(
    sunsetMin - 45,
    Math.max(noonStart + 120, Math.round(sunsetMin - Math.min(150, daylightDuration * 0.22)))
  ) + shift;
  const nightStart = Math.min(1425, Math.max(eveningStart + 120, sunsetMin + 90 + shift));

  const windows: Record<TimeOfDay, { startMin: number; endMin: number; label: string }> = {
    day: {
      startMin: dayStart,
      endMin: noonStart,
      label: `${formatMinutesAsTime(dayStart)}–${formatMinutesAsTime(noonStart)}`,
    },
    noon: {
      startMin: noonStart,
      endMin: eveningStart,
      label: `${formatMinutesAsTime(noonStart)}–${formatMinutesAsTime(eveningStart)}`,
    },
    evening: {
      startMin: eveningStart,
      endMin: nightStart,
      label: `${formatMinutesAsTime(eveningStart)}–${formatMinutesAsTime(nightStart)}`,
    },
    night: {
      startMin: nightStart,
      endMin: dayStart,
      label: `${formatMinutesAsTime(nightStart)}–${formatMinutesAsTime(dayStart)}`,
    },
  };

  const activeTimeOfDay: TimeOfDay = isMinuteInWindow(nowMin, dayStart, noonStart)
    ? 'day'
    : isMinuteInWindow(nowMin, noonStart, eveningStart)
      ? 'noon'
      : isMinuteInWindow(nowMin, eveningStart, nightStart)
        ? 'evening'
        : 'night';

  // Smooth sine curve of daylight intensity between sunrise and sunset
  let daylightFactor = 0.1;
  if (nowMin >= sunriseMin && nowMin <= sunsetMin) {
    const progress = (nowMin - sunriseMin) / Math.max(60, daylightDuration);
    daylightFactor = Math.max(0.15, Math.sin(progress * Math.PI));
  }

  return {
    sunriseMinutes: sunriseMin,
    solarNoonMinutes: solarNoonMin,
    sunsetMinutes: sunsetMin,
    windows,
    activeTimeOfDay,
    daylightFactor,
    isSolarAdapted: true,
  };
}
