import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Lock,
  Plus,
  ScanLine,
  Sun,
} from 'lucide-react';
import {
  calculateRoomAudit,
  getEffectiveRoomPreset,
  kelvinToLabel,
  kelvinToRgbCss,
  SQFT_PER_SQM,
  TIME_OF_DAY_PROFILES,
} from '../lib/photometry';
import { SolarSchedule } from '../lib/solar';
import { AreaUnit, PaywallTrigger, SavedRoomAudit } from '../types/lighting';
import { LuxHistorySparkline } from './LuxHistoryChart';

interface SavedRoomsViewProps {
  rooms: SavedRoomAudit[];
  areaUnit: AreaUnit;
  proUnlocked: boolean;
  solarSchedule: SolarSchedule;
  onSelectRoom: (room: SavedRoomAudit) => void;
  onStartAudit: () => void;
  onLoadSampleAudit: () => void;
  onTriggerPaywall: (trigger: PaywallTrigger) => void;
}

export const SavedRoomsView: React.FC<SavedRoomsViewProps> = ({
  rooms,
  areaUnit,
  proUnlocked,
  solarSchedule,
  onSelectRoom,
  onStartAudit,
  onLoadSampleAudit,
  onTriggerPaywall,
}) => {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#11161D]">Saved Room Audits</h1>
          <p className="text-sm text-slate-500 mt-1">
            Stored 100% locally on this device for before/after comparisons and bulb specs
          </p>
        </div>

        <button
          type="button"
          onClick={onStartAudit}
          className="min-h-[44px] px-4 py-2.5 bg-[#11161D] hover:bg-[#1E2733] text-white text-sm font-semibold rounded-xl flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>New Room Audit</span>
        </button>
      </div>

      {rooms.length === 0 ? (
        <section className="bg-white border border-[#E2E6EB] rounded-2xl p-8 sm:p-12 text-center flex flex-col items-center">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-[#11161D] flex items-center justify-center mb-4">
            <ScanLine className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-semibold text-[#11161D]">No rooms audited yet</h2>
          <p className="mt-2 text-sm text-slate-600 max-w-md leading-relaxed">
            Run a 60-second 5-point room scan to measure dark corners, calculate your lumen gap, and generate an exact LED bulb shopping plan.
          </p>
          <div className="mt-6 flex flex-col sm:flex-row items-center gap-3">
            <button
              type="button"
              onClick={onStartAudit}
              className="w-full sm:w-auto min-h-[46px] px-6 py-2.5 bg-[#11161D] hover:bg-[#1E2733] text-white text-sm font-semibold rounded-xl transition-colors whitespace-nowrap cursor-pointer"
            >
              Audit Your First Room
            </button>
            <button
              type="button"
              onClick={onLoadSampleAudit}
              className="w-full sm:w-auto min-h-[46px] px-5 py-2.5 bg-white border border-[#D4DBE3] hover:bg-slate-50 text-[#11161D] text-sm font-semibold rounded-xl transition-colors whitespace-nowrap cursor-pointer"
            >
              Load Sample Home Office Audit
            </button>
          </div>
        </section>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {rooms.map((room) => {
              const slotId = room.timeOfDay ?? 'day';
              const preset = getEffectiveRoomPreset(room.presetId, slotId, solarSchedule);
              const timeProfile = TIME_OF_DAY_PROFILES[slotId];
              const analysis = calculateRoomAudit(
                room.spots,
                room.areaSqMeters,
                preset,
                room.measuredKelvin
              );
              const areaText =
                areaUnit === 'sqft'
                  ? `${Math.round(room.areaSqMeters * SQFT_PER_SQM)} sq ft`
                  : `${room.areaSqMeters.toFixed(1)} m²`;

              const statusColor =
                analysis.status === 'Optimal'
                  ? 'text-emerald-700'
                  : analysis.status === 'Too Dim'
                    ? 'text-amber-700'
                    : 'text-rose-700';

              return (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => onSelectRoom(room)}
                  className="bg-white border border-[#E2E6EB] hover:border-slate-300 rounded-2xl p-5 text-left transition-colors flex flex-col justify-between cursor-pointer group"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <h2 className="text-base font-semibold text-[#11161D] group-hover:text-amber-700 transition-colors">
                        {room.name}
                      </h2>
                      <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition-transform shrink-0 mt-1" />
                    </div>

                    {/* Clean unboxed metadata (zero pills) */}
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                      <span>{preset.label}</span>
                      <span aria-hidden="true">·</span>
                      <span>{timeProfile.label}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{areaText}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {new Date(room.updatedAt).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                        })}
                      </span>
                    </div>

                    {/* Primary Metrics Row */}
                    <div className="mt-5 pt-4 border-t border-[#EEF1F4] flex items-end justify-between gap-3">
                      <div>
                        <div className="text-[11px] text-slate-500">Average Lux</div>
                        <div className="font-mono text-2xl font-semibold text-[#11161D] tabular-nums">
                          {analysis.averageLux}{' '}
                          <span className="text-xs font-normal text-slate-400">lx</span>
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="text-[11px] text-slate-500">Tone</div>
                        <div className="flex items-center justify-end gap-1.5 font-mono text-sm font-medium text-[#11161D] tabular-nums">
                          <span
                            className="w-2.5 h-2.5 rounded-full border border-black/15"
                            style={{ backgroundColor: kelvinToRgbCss(room.measuredKelvin) }}
                            aria-hidden="true"
                          />
                          <span>{room.measuredKelvin.toLocaleString()} K</span>
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {kelvinToLabel(room.measuredKelvin)}
                        </div>
                      </div>
                    </div>

                    {/* Historical Lux Sparkline (Recharts) */}
                    <div className="mt-3.5 pt-3 border-t border-[#F1F5F9]">
                      <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
                        <span>
                          History ({room.history.length + 1}{' '}
                          {room.history.length === 0 ? 'reading' : 'readings'})
                        </span>
                        {room.history.length > 0 && (() => {
                          const timeline = [
                            ...room.history.map((snap) => ({
                              lux: snap.averageLux,
                              ts: new Date(snap.createdAt).getTime(),
                            })),
                            {
                              lux: analysis.averageLux,
                              ts: new Date(room.updatedAt).getTime(),
                            },
                          ].sort((a, b) => a.ts - b.ts);
                          const delta = timeline[timeline.length - 1].lux - timeline[0].lux;
                          return (
                            <span
                              className={`font-mono font-medium tabular-nums ${
                                delta >= 0 ? 'text-emerald-700' : 'text-amber-700'
                              }`}
                            >
                              {delta >= 0 ? `+${delta}` : delta} lx
                            </span>
                          );
                        })()}
                      </div>
                      <LuxHistorySparkline
                        room={room}
                        currentAverageLux={analysis.averageLux}
                        preset={preset}
                        height={44}
                      />
                    </div>
                  </div>

                  {/* Explicit Status Footer */}
                  <div className="mt-4 pt-3 border-t border-[#EEF1F4] flex items-center justify-between text-xs">
                    <span className={`font-semibold flex items-center gap-1.5 ${statusColor}`}>
                      {analysis.status === 'Optimal' ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : analysis.status === 'Too Dim' ? (
                        <AlertTriangle className="w-3.5 h-3.5" />
                      ) : (
                        <Sun className="w-3.5 h-3.5" />
                      )}
                      <span>{analysis.status}</span>
                    </span>
                    <span className="font-mono text-slate-500 tabular-nums">
                      {analysis.lumenGap > 0
                        ? `+${analysis.lumenGap.toLocaleString()} lm gap`
                        : 'Target met'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Subtle Free Tier Limit Footer */}
          {!proUnlocked && (
            <div className="bg-white border border-[#E2E6EB] rounded-2xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs text-slate-600">
                <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  <strong className="font-semibold text-[#11161D]">
                    {rooms.length} of 1 free room used
                  </strong>{' '}
                  · Unlock Pro for unlimited room audits, full bulb plans, and PDF reports.
                </span>
              </div>
              <button
                type="button"
                onClick={() => onTriggerPaywall('second_room')}
                className="min-h-[40px] px-4 py-2 bg-[#11161D] hover:bg-[#1E2733] text-white text-xs font-semibold rounded-xl transition-colors whitespace-nowrap cursor-pointer shrink-0"
              >
                Unlock Pro
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};
