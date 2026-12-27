import React from 'react';
import { AlertTriangle, CheckCircle2, Sun } from 'lucide-react';
import { useSpringTuple } from '../hooks/useSpringValues';
import { formatFootCandles, getLuxStatus, getPercentDelta } from '../lib/photometry';
import { RoomPreset } from '../types/lighting';

interface LuxArcGaugeProps {
  lux: number;
  preset: RoomPreset;
  isSteady: boolean;
  timeOfDayLabel?: string;
  visualAlertActive?: boolean;
  alertDirection?: 'low' | 'high' | 'optimal';
}

const MAX_SCALE_LUX = 1500;

/**
 * Non-linear photometric scale mapping so indoor readings (0-500 lx) get generous angular resolution
 * while still displaying bright window / plant readings up to 1500+ lx.
 */
function luxToNormalized(lux: number): number {
  const clamped = Math.max(0, Math.min(MAX_SCALE_LUX, lux));
  return Math.pow(clamped / MAX_SCALE_LUX, 0.56);
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(cx: number, cy: number, r: number, startAngle: number, endAngle: number): string {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArcFlag} 0 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

const START_ANGLE = -125;
const END_ANGLE = 125;
const SWEEP = END_ANGLE - START_ANGLE;

const TICK_VALUES = [0, 50, 150, 300, 500, 800, 1200, 1500];

export const LuxArcGauge: React.FC<LuxArcGaugeProps> = ({
  lux,
  preset,
  isSteady,
  timeOfDayLabel,
  visualAlertActive = false,
  alertDirection = 'optimal',
}) => {
  const status = getLuxStatus(lux, preset);
  const delta = getPercentDelta(lux, preset);

  const cx = 160;
  const cy = 156;
  const radius = 120;

  const rawValueNorm = luxToNormalized(lux);
  const rawTargetMinNorm = luxToNormalized(preset.targetLuxMin);
  const rawTargetMaxNorm = luxToNormalized(Math.min(MAX_SCALE_LUX, preset.targetLuxMax));

  // Physics-driven springs: smooth slight inertia on preset/time-of-day band shifts & needle glide
  const [springTargetMin, springTargetMax] = useSpringTuple(
    [rawTargetMinNorm, rawTargetMaxNorm] as const,
    { stiffness: 200, damping: 20 }
  );
  const [springValueNorm] = useSpringTuple([rawValueNorm] as const, {
    stiffness: 250,
    damping: 25,
  });

  const clampedValueNorm = Math.max(0, Math.min(1, springValueNorm));
  const clampedTargetMin = Math.max(0, Math.min(1, springTargetMin));
  const clampedTargetMax = Math.max(clampedTargetMin, Math.min(1, springTargetMax));

  const valueAngle = START_ANGLE + clampedValueNorm * SWEEP;
  const targetStartAngle = START_ANGLE + clampedTargetMin * SWEEP;
  const targetEndAngle = START_ANGLE + clampedTargetMax * SWEEP;

  const trackPath = describeArc(cx, cy, radius, START_ANGLE, END_ANGLE);
  const alertRingPath = describeArc(cx, cy, radius - 14, START_ANGLE, END_ANGLE);
  const targetZonePath = describeArc(
    cx,
    cy,
    radius,
    targetStartAngle,
    Math.max(targetStartAngle + 2, targetEndAngle)
  );
  const valuePath =
    clampedValueNorm > 0.004
      ? describeArc(cx, cy, radius, START_ANGLE, Math.max(START_ANGLE + 1, valueAngle))
      : '';

  const pointerPos = polarToCartesian(cx, cy, radius, valueAngle);
  const targetMinTickInner = polarToCartesian(cx, cy, radius - 9, targetStartAngle);
  const targetMinTickOuter = polarToCartesian(cx, cy, radius + 9, targetStartAngle);
  const targetMaxTickInner = polarToCartesian(cx, cy, radius - 9, Math.max(targetStartAngle + 2, targetEndAngle));
  const targetMaxTickOuter = polarToCartesian(cx, cy, radius + 9, Math.max(targetStartAngle + 2, targetEndAngle));

  const statusColor =
    status === 'Optimal'
      ? { stroke: '#059669', text: 'text-emerald-700', label: 'Optimal' }
      : status === 'Too Dim'
        ? { stroke: '#D97706', text: 'text-amber-700', label: 'Too Dim' }
        : { stroke: '#DC2626', text: 'text-rose-700', label: 'Too Bright' };

  return (
    <div className="relative flex flex-col items-center justify-center select-none">
      <svg
        viewBox="0 0 320 262"
        className="w-full max-w-[340px] h-auto overflow-visible"
        role="img"
        aria-label={`Current illuminance ${lux} lux, status ${status} for ${preset.label}`}
      >
        {/* Subtle outer scale ticks */}
        {TICK_VALUES.map((val) => {
          const angle = START_ANGLE + luxToNormalized(val) * SWEEP;
          const inner = polarToCartesian(cx, cy, radius + 11, angle);
          const outer = polarToCartesian(cx, cy, radius + 17, angle);
          const labelPt = polarToCartesian(cx, cy, radius + 29, angle);
          return (
            <g key={val}>
              <line
                x1={inner.x}
                y1={inner.y}
                x2={outer.x}
                y2={outer.y}
                stroke="#CBD5E1"
                strokeWidth={1.5}
                strokeLinecap="round"
              />
              <text
                x={labelPt.x}
                y={labelPt.y}
                textAnchor="middle"
                dominantBaseline="middle"
                className="fill-slate-400 font-mono text-[9.5px] tabular-nums"
              >
                {val === 1500 ? '1.5k' : val}
              </text>
            </g>
          );
        })}

        {/* Active Visual Deviation Limit Arc */}
        {visualAlertActive && alertDirection !== 'optimal' && (
          <path
            d={alertRingPath}
            fill="none"
            stroke={alertDirection === 'low' ? '#D97706' : '#DC2626'}
            strokeWidth={2.5}
            strokeDasharray="6 5"
            strokeLinecap="round"
            className="motion-safe:animate-pulse"
          />
        )}

        {/* Base track */}
        <path
          d={trackPath}
          fill="none"
          stroke="#E5E9F0"
          strokeWidth={14}
          strokeLinecap="round"
        />

        {/* Spring-Animated Optimal Target Band overlay on track */}
        <path
          d={targetZonePath}
          fill="none"
          stroke="#A7F3D0"
          strokeWidth={14}
          strokeLinecap="butt"
          opacity={0.92}
        />

        {/* Crisp Spring-Animated Target Min / Max Boundary Ticks */}
        <line
          x1={targetMinTickInner.x}
          y1={targetMinTickInner.y}
          x2={targetMinTickOuter.x}
          y2={targetMinTickOuter.y}
          stroke="#059669"
          strokeWidth={2}
          strokeLinecap="round"
          opacity={0.85}
        />
        <line
          x1={targetMaxTickInner.x}
          y1={targetMaxTickInner.y}
          x2={targetMaxTickOuter.x}
          y2={targetMaxTickOuter.y}
          stroke="#059669"
          strokeWidth={2}
          strokeLinecap="round"
          opacity={0.85}
        />

        {/* Live Value Arc */}
        {valuePath && (
          <path
            d={valuePath}
            fill="none"
            stroke={statusColor.stroke}
            strokeWidth={14}
            strokeLinecap="round"
            style={{ transition: 'stroke 180ms cubic-bezier(0.16, 1, 0.3, 1)' }}
          />
        )}

        {/* Precision Needle Indicator Dot */}
        <circle
          cx={pointerPos.x}
          cy={pointerPos.y}
          r={8}
          fill="#FFFFFF"
          stroke={statusColor.stroke}
          strokeWidth={3.5}
          style={{ transition: 'stroke 180ms cubic-bezier(0.16, 1, 0.3, 1)' }}
        />
      </svg>

      {/* Center Readout Overlay */}
      <div className="absolute inset-0 flex flex-col items-center justify-center pt-5 pointer-events-none">
        <div className={`flex items-center gap-1.5 text-sm font-semibold ${statusColor.text}`}>
          {status === 'Optimal' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          ) : status === 'Too Dim' ? (
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
          ) : (
            <Sun className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
          <span>{statusColor.label}</span>
          {delta !== 0 && (
            <span className="font-mono text-xs font-medium opacity-85 tabular-nums">
              ({delta > 0 ? `+${delta}%` : `${delta}%`})
            </span>
          )}
        </div>

        <div className="mt-1 flex items-baseline gap-1.5">
          <span className="font-mono text-5xl sm:text-6xl font-semibold tracking-tight text-[#11161D] tabular-nums">
            {lux.toLocaleString()}
          </span>
          <span className="font-mono text-base font-medium text-slate-500">lx</span>
        </div>

        <div className="mt-0.5 font-mono text-xs font-medium text-slate-500 tabular-nums">
          {formatFootCandles(lux)}
        </div>

        <div className="mt-2 flex flex-col items-center gap-0.5 text-xs text-slate-500">
          <span>
            {preset.shortLabel}
            {timeOfDayLabel ? ` · ${timeOfDayLabel}` : ''}:{' '}
            <strong className="font-mono font-medium text-slate-700 tabular-nums">
              {preset.targetFcMin}–{preset.targetFcMax} fc
            </strong>
          </span>
          <span className="font-mono text-[11px] text-slate-400 tabular-nums">
            {preset.targetLuxMin}–{preset.targetLuxMax} lx · {preset.recommendedKelvin}K
          </span>
        </div>

        <div className="mt-1 text-[11px] font-mono text-slate-400">
          {isSteady ? 'Reading steady' : 'Adjusting...'}
        </div>
      </div>
    </div>
  );
};
