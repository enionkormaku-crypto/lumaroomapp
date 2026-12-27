import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Plus, RefreshCw, TrendingDown, TrendingUp } from 'lucide-react';
import { getLuxStatus, kelvinToLabel } from '../lib/photometry';
import { LightingStatus, RoomPreset, SavedRoomAudit } from '../types/lighting';

interface HistoryDataPoint {
  id: string;
  label: string;
  fullTimestamp: string;
  avgLux: number;
  minLux: number;
  maxLux: number;
  kelvin: number;
  status: LightingStatus;
  sourceLabel: string;
  note?: string;
  isCurrent: boolean;
}

function buildRoomTimeline(
  room: SavedRoomAudit,
  preset: RoomPreset,
  currentAverageLux: number,
  currentMinLux: number,
  currentMaxLux: number
): HistoryDataPoint[] {
  const rawEntries = [
    ...room.history.map((snap) => {
      const luxValues = snap.spots.length > 0 ? snap.spots.map((s) => s.lux) : [snap.averageLux];
      return {
        id: snap.id,
        iso: snap.createdAt,
        avgLux: snap.averageLux,
        minLux: Math.min(...luxValues),
        maxLux: Math.max(...luxValues),
        kelvin: snap.measuredKelvin,
        sourceLabel: snap.source === 'quick' ? 'Live Check-In' : '5-Point Audit',
        note: snap.note,
        isCurrent: false,
      };
    }),
    {
      id: 'current-audit',
      iso: room.updatedAt,
      avgLux: currentAverageLux,
      minLux: currentMinLux,
      maxLux: currentMaxLux,
      kelvin: room.measuredKelvin,
      sourceLabel: 'Latest Audit',
      note: undefined,
      isCurrent: true,
    },
  ].sort((a, b) => new Date(a.iso).getTime() - new Date(b.iso).getTime());

  // Use time-of-day labels if all points fall on the same calendar day, otherwise month + day
  const uniqueDays = new Set(
    rawEntries.map((entry) => new Date(entry.iso).toDateString())
  );
  const sameDay = uniqueDays.size <= 1;

  return rawEntries.map((entry, idx) => {
    const dt = new Date(entry.iso);
    const label = sameDay
      ? dt.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false })
      : dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const fullTimestamp = dt.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    return {
      id: `${entry.id}-${idx}`,
      label,
      fullTimestamp,
      avgLux: entry.avgLux,
      minLux: entry.minLux,
      maxLux: entry.maxLux,
      kelvin: entry.kelvin,
      status: getLuxStatus(entry.avgLux, preset),
      sourceLabel: entry.sourceLabel,
      note: entry.note,
      isCurrent: entry.isCurrent,
    };
  });
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: HistoryDataPoint }>;
}

const HistoryTooltip: React.FC<CustomTooltipProps> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0].payload;
  const statusColor =
    pt.status === 'Optimal'
      ? 'text-emerald-700'
      : pt.status === 'Too Dim'
        ? 'text-amber-700'
        : 'text-rose-700';

  return (
    <div className="bg-white border border-[#E2E6EB] rounded-xl shadow-lg px-3.5 py-2.5 text-xs min-w-[180px]">
      <div className="flex items-center justify-between gap-3">
        <span className="font-semibold text-[#11161D]">{pt.sourceLabel}</span>
        <span className={`font-semibold ${statusColor}`}>{pt.status}</span>
      </div>
      <div className="text-[11px] text-slate-500 mt-0.5">{pt.fullTimestamp}</div>
      {pt.note && <div className="text-[11px] text-slate-600 mt-1">{pt.note}</div>}

      <div className="mt-2 pt-2 border-t border-[#EEF1F4] space-y-1 font-mono tabular-nums">
        <div className="flex items-center justify-between">
          <span className="text-slate-500 font-sans">Average</span>
          <span className="font-semibold text-[#11161D]">{pt.avgLux.toLocaleString()} lx</span>
        </div>
        {pt.minLux !== pt.maxLux && (
          <div className="flex items-center justify-between">
            <span className="text-slate-500 font-sans">Spot Range</span>
            <span className="text-slate-700">
              {pt.minLux}–{pt.maxLux} lx
            </span>
          </div>
        )}
        <div className="flex items-center justify-between">
          <span className="text-slate-500 font-sans">Color Tone</span>
          <span className="text-slate-700">
            {pt.kelvin.toLocaleString()} K · {kelvinToLabel(pt.kelvin)}
          </span>
        </div>
      </div>
    </div>
  );
};

interface LuxHistoryChartProps {
  room: SavedRoomAudit;
  preset: RoomPreset;
  currentAverageLux: number;
  currentMinLux: number;
  currentMaxLux: number;
  liveLux: number;
  onLogQuickLux: () => void;
  onRescanRoom: () => void;
}

export const LuxHistoryChart: React.FC<LuxHistoryChartProps> = ({
  room,
  preset,
  currentAverageLux,
  currentMinLux,
  currentMaxLux,
  liveLux,
  onLogQuickLux,
  onRescanRoom,
}) => {
  const [showRangeLines, setShowRangeLines] = useState<boolean>(false);

  const timeline = useMemo(
    () => buildRoomTimeline(room, preset, currentAverageLux, currentMinLux, currentMaxLux),
    [room, preset, currentAverageLux, currentMinLux, currentMaxLux]
  );

  const firstPoint = timeline[0];
  const latestPoint = timeline[timeline.length - 1];
  const totalDelta =
    timeline.length > 1 ? latestPoint.avgLux - firstPoint.avgLux : null;
  const pctChange =
    totalDelta !== null && firstPoint.avgLux > 0
      ? Math.round((totalDelta / firstPoint.avgLux) * 100)
      : null;

  const yMax = useMemo(() => {
    const maxData = Math.max(
      ...timeline.map((p) => (showRangeLines ? p.maxLux : p.avgLux)),
      preset.targetLuxMax
    );
    return Math.ceil((maxData * 1.15) / 50) * 50;
  }, [timeline, preset.targetLuxMax, showRangeLines]);

  const hasMultiSpotSpread = timeline.some((p) => p.minLux !== p.maxLux);

  return (
    <section className="bg-white border border-[#E2E6EB] rounded-2xl p-5 sm:p-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[#11161D]">
            Historical Illuminance Trend
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
            <span className="font-mono tabular-nums">
              {timeline.length} {timeline.length === 1 ? 'reading' : 'readings'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              Target band {preset.targetLuxMin}–{preset.targetLuxMax} lx
            </span>
            {totalDelta !== null && (
              <>
                <span aria-hidden="true">·</span>
                <span
                  className={`inline-flex items-center gap-1 font-mono font-semibold tabular-nums ${
                    totalDelta >= 0 ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {totalDelta >= 0 ? (
                    <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <TrendingDown className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {totalDelta >= 0 ? `+${totalDelta}` : totalDelta} lx
                    {pctChange !== null ? ` (${pctChange >= 0 ? `+${pctChange}%` : `${pctChange}%`})` : ''}
                  </span>
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {hasMultiSpotSpread && (
            <div className="flex items-center gap-0.5 p-0.5 bg-[#F2F4F7] rounded-lg">
              <button
                type="button"
                onClick={() => setShowRangeLines(false)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  !showRangeLines ? 'bg-white text-[#11161D] shadow-xs' : 'text-slate-600'
                }`}
              >
                Average
              </button>
              <button
                type="button"
                onClick={() => setShowRangeLines(true)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  showRangeLines ? 'bg-white text-[#11161D] shadow-xs' : 'text-slate-600'
                }`}
              >
                Min / Peak
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onLogQuickLux}
            className="min-h-[36px] px-3 py-1.5 bg-[#11161D] hover:bg-[#1E2733] text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>Log Live ({liveLux} lx)</span>
          </button>

          <button
            type="button"
            onClick={onRescanRoom}
            className="min-h-[36px] px-3 py-1.5 bg-white border border-[#E2E6EB] hover:bg-slate-50 text-[#11161D] text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 shrink-0" />
            <span>5-Pt Re-Scan</span>
          </button>
        </div>
      </div>

      {/* Main Recharts AreaChart */}
      <div className="mt-5 h-[220px] sm:h-[240px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={timeline} margin={{ top: 10, right: 12, left: -12, bottom: 2 }}>
            <defs>
              <linearGradient id="lumaHistoryAreaFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#D97706" stopOpacity={0.22} />
                <stop offset="100%" stopColor="#D97706" stopOpacity={0.01} />
              </linearGradient>
            </defs>

            <CartesianGrid strokeDasharray="3 3" stroke="#EEF1F4" vertical={false} />

            {/* Optimal Illuminance Target Band */}
            <ReferenceArea
              y1={preset.targetLuxMin}
              y2={Math.min(preset.targetLuxMax, yMax)}
              fill="#10B981"
              fillOpacity={0.09}
              ifOverflow="extendDomain"
            />
            <ReferenceLine
              y={preset.targetLuxMid}
              stroke="#059669"
              strokeDasharray="4 4"
              strokeOpacity={0.55}
            />

            <XAxis
              dataKey="label"
              axisLine={false}
              tickLine={false}
              tick={{ fill: '#64748B', fontSize: 11, fontFamily: 'IBM Plex Mono, monospace' }}
              dy={8}
            />
            <YAxis
              domain={[0, yMax]}
              axisLine={false}
              tickLine={false}
              width={48}
              tick={{ fill: '#64748B', fontSize: 11, fontFamily: 'IBM Plex Mono, monospace' }}
              tickFormatter={(val: number) => `${val}`}
            />

            <Tooltip content={<HistoryTooltip />} cursor={{ stroke: '#CBD5E1', strokeDasharray: '3 3' }} />

            <Area
              type="monotone"
              dataKey="avgLux"
              name="Average Lux"
              stroke="#11161D"
              strokeWidth={2.25}
              fill="url(#lumaHistoryAreaFill)"
              dot={{ r: 4, fill: '#FFFFFF', stroke: '#11161D', strokeWidth: 2 }}
              activeDot={{ r: 5.5, fill: '#D97706', stroke: '#FFFFFF', strokeWidth: 2 }}
            />

            {showRangeLines && (
              <>
                <Line
                  type="monotone"
                  dataKey="maxLux"
                  name="Brightest Spot"
                  stroke="#D97706"
                  strokeWidth={1.5}
                  strokeDasharray="4 3"
                  dot={{ r: 2.5, fill: '#D97706', strokeWidth: 0 }}
                />
                <Line
                  type="monotone"
                  dataKey="minLux"
                  name="Darkest Corner"
                  stroke="#94A3B8"
                  strokeWidth={1.5}
                  strokeDasharray="4 3"
                  dot={{ r: 2.5, fill: '#94A3B8', strokeWidth: 0 }}
                />
              </>
            )}
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* Quiet Legend & Contextual Guidance */}
      <div className="mt-3 pt-3 border-t border-[#EEF1F4] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-slate-500">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-[#11161D] inline-block" aria-hidden="true" />
            <span>Room average (lx)</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-2.5 rounded-xs bg-emerald-500/20 border border-emerald-600/40 inline-block" aria-hidden="true" />
            <span>Optimal range ({preset.targetLuxMin}–{preset.targetLuxMax} lx)</span>
          </span>
          {showRangeLines && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 border-t border-dashed border-amber-600 inline-block" aria-hidden="true" />
              <span>Peak / Darkest corner</span>
            </span>
          )}
        </div>

        {timeline.length === 1 && (
          <span className="text-slate-500">
            Log a live check-in or re-scan after adding lamps to plot progress over time.
          </span>
        )}
      </div>
    </section>
  );
};

interface LuxHistorySparklineProps {
  room: SavedRoomAudit;
  currentAverageLux: number;
  preset: RoomPreset;
  height?: number;
}

export const LuxHistorySparkline: React.FC<LuxHistorySparklineProps> = ({
  room,
  currentAverageLux,
  preset,
  height = 46,
}) => {
  const data = useMemo(() => {
    const pts = [
      ...room.history.map((snap, idx) => ({
        idx,
        lux: snap.averageLux,
        ts: new Date(snap.createdAt).getTime(),
      })),
      {
        idx: room.history.length,
        lux: currentAverageLux,
        ts: new Date(room.updatedAt).getTime(),
      },
    ].sort((a, b) => a.ts - b.ts);

    // Ensure at least 2 points so AreaChart draws a clean horizontal baseline for single-scan rooms
    if (pts.length === 1) {
      return [
        { idx: 0, lux: pts[0].lux },
        { idx: 1, lux: pts[0].lux },
      ];
    }
    return pts.map((p, idx) => ({ idx, lux: p.lux }));
  }, [room.history, room.updatedAt, currentAverageLux]);

  const status = getLuxStatus(currentAverageLux, preset);
  const strokeColor =
    status === 'Optimal' ? '#059669' : status === 'Too Dim' ? '#D97706' : '#DC2626';
  const gradientId = `spark-${room.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const yMax = Math.max(
    ...data.map((d) => d.lux),
    preset.targetLuxMin * 1.15,
    100
  );

  return (
    <div style={{ height }} className="w-full" aria-hidden="true">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 4, right: 2, left: 2, bottom: 2 }}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeColor} stopOpacity={0.22} />
              <stop offset="100%" stopColor={strokeColor} stopOpacity={0.0} />
            </linearGradient>
          </defs>
          <YAxis hide domain={[0, yMax]} />
          <ReferenceLine
            y={preset.targetLuxMin}
            stroke="#94A3B8"
            strokeDasharray="2 2"
            strokeOpacity={0.6}
          />
          <Area
            type="monotone"
            dataKey="lux"
            stroke={strokeColor}
            strokeWidth={1.75}
            fill={`url(#${gradientId})`}
            dot={false}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
};

interface LuxLiveSparklineProps {
  values: number[];
  targetLuxMin: number;
  targetLuxMax: number;
}

export const LuxLiveSparkline: React.FC<LuxLiveSparklineProps> = ({
  values,
  targetLuxMin,
  targetLuxMax,
}) => {
  const data = useMemo(() => {
    const safe = values.length >= 2 ? values : [values[0] ?? 0, values[0] ?? 0];
    return safe.map((lux, idx) => ({ idx, lux }));
  }, [values]);

  const minVal = Math.max(0, Math.min(...data.map((d) => d.lux), targetLuxMin * 0.5));
  const maxVal = Math.max(...data.map((d) => d.lux), targetLuxMax * 1.1, 100);

  return (
    <div className="flex-1 h-12 min-w-[120px]" aria-label="Live illuminance trend sparkline">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 4, right: 2, left: 2, bottom: 2 }}>
          <defs>
            <linearGradient id="lumaLiveTraceFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#D97706" stopOpacity={0.22} />
              <stop offset="100%" stopColor="#D97706" stopOpacity={0.0} />
            </linearGradient>
          </defs>
          <YAxis hide domain={[minVal, maxVal]} />
          <ReferenceArea
            y1={targetLuxMin}
            y2={Math.min(targetLuxMax, maxVal)}
            fill="#10B981"
            fillOpacity={0.12}
          />
          <Area
            type="monotone"
            dataKey="lux"
            stroke="#D97706"
            strokeWidth={2}
            fill="url(#lumaLiveTraceFill)"
            dot={false}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
};
