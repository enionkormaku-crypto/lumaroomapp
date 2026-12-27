import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { playDeviationTone } from '../lib/alertAudio';
import { evaluateLuxDeviation, LuxDeviationState } from '../lib/photometry';
import { LuxAlertSettings, RoomPreset } from '../types/lighting';

export interface LuxDeviationAlertController {
  deviation: LuxDeviationState;
  visualAlertActive: boolean;
  audioAlertActive: boolean;
  isSilenced: boolean;
  silenceCurrentBreach: () => void;
}

export function useLuxDeviationAlert(
  lux: number,
  preset: RoomPreset,
  settings: LuxAlertSettings
): LuxDeviationAlertController {
  const deviation = useMemo(
    () => evaluateLuxDeviation(lux, preset, settings.thresholdPct),
    [lux, preset, settings.thresholdPct]
  );

  const [silencedKey, setSilencedKey] = useState<string | null>(null);

  const breachKey = deviation.isSignificant
    ? `${preset.id}:${preset.targetLuxMin}-${preset.targetLuxMax}:${deviation.direction}`
    : null;

  const isSilenced = Boolean(breachKey && silencedKey === breachKey);

  // Clear silenced flag automatically once reading returns within threshold or switches breach key
  useEffect(() => {
    if (!breachKey && silencedKey !== null) {
      setSilencedKey(null);
    }
  }, [breachKey, silencedKey]);

  const silenceCurrentBreach = useCallback(() => {
    if (breachKey) {
      setSilencedKey(breachKey);
    }
  }, [breachKey]);

  const prevBreachKeyRef = useRef<string | null>(null);
  const lastAudioTimeRef = useRef<number>(0);

  // Trigger audio chime on new breach transitions or when returning to optimal
  useEffect(() => {
    const prevKey = prevBreachKeyRef.current;
    prevBreachKeyRef.current = breachKey;

    if (!settings.audioEnabled) return;

    if (breachKey && breachKey !== prevKey && !isSilenced) {
      if (deviation.direction === 'low' || deviation.direction === 'high') {
        playDeviationTone(deviation.direction, settings.volume);
        lastAudioTimeRef.current = Date.now();
      }
      return;
    }

    // Soft confirmation tone when returning cleanly into the optimal band
    if (!breachKey && prevKey !== null && deviation.direction === 'optimal') {
      playDeviationTone('optimal', settings.volume);
    }
  }, [breachKey, deviation.direction, isSilenced, settings.audioEnabled, settings.volume]);

  // Periodic repeat chime while reading remains significantly outside target (when cooldownSeconds > 0)
  useEffect(() => {
    if (!settings.audioEnabled || !breachKey || isSilenced || settings.cooldownSeconds <= 0) {
      return;
    }
    const direction = deviation.direction;
    if (direction !== 'low' && direction !== 'high') return;

    const intervalMs = settings.cooldownSeconds * 1000;
    const id = window.setInterval(() => {
      const now = Date.now();
      if (now - lastAudioTimeRef.current >= intervalMs - 150) {
        playDeviationTone(direction, settings.volume);
        lastAudioTimeRef.current = now;
      }
    }, Math.min(1000, intervalMs));

    return () => window.clearInterval(id);
  }, [
    breachKey,
    deviation.direction,
    isSilenced,
    settings.audioEnabled,
    settings.cooldownSeconds,
    settings.volume,
  ]);

  return {
    deviation,
    visualAlertActive: settings.visualEnabled && deviation.isSignificant && !isSilenced,
    audioAlertActive: settings.audioEnabled && deviation.isSignificant && !isSilenced,
    isSilenced,
    silenceCurrentBreach,
  };
}
