/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FolderKanban,
  Gauge,
  Palette,
  SlidersHorizontal,
} from 'lucide-react';
import { AuditReportView } from './components/AuditReportView';
import { CalibrationModal } from './components/CalibrationModal';
import { CircadianSettingsModal } from './components/CircadianSettingsModal';
import { ColorClashView } from './components/ColorClashView';
import { FivePointScanView } from './components/FivePointScanView';
import { LiveMeterView } from './components/LiveMeterView';
import { PaywallModal } from './components/PaywallModal';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { RoomSetupDraft, RoomSetupModal } from './components/RoomSetupModal';
import { SavedRoomsView } from './components/SavedRoomsView';
import { useLightSensor } from './hooks/useLightSensor';
import { exportAuditToPdf } from './lib/pdfExport';
import {
  calculateRoomAudit,
  getEffectiveRoomPreset,
} from './lib/photometry';
import { buildSolarSchedule } from './lib/solar';
import {
  createSampleRoomAudit,
  loadAreaUnit,
  loadCalibration,
  loadCircadianSettings,
  loadCustomTargets,
  loadElectricityTariff,
  loadLuxAlertSettings,
  loadOnboardingDone,
  loadProUnlocked,
  loadSavedRooms,
  saveAreaUnit,
  saveCalibration,
  saveCircadianSettings,
  saveCustomTargets,
  saveElectricityTariff,
  saveLuxAlertSettings,
  saveOnboardingDone,
  saveProUnlocked,
  saveRoomsToStorage,
} from './lib/storage';
import {
  AppTab,
  AreaUnit,
  CalibrationSettings,
  CircadianSettings,
  CustomLuxTarget,
  ElectricityTariffSettings,
  LuxAlertSettings,
  PaywallTrigger,
  RoomPresetId,
  SavedRoomAudit,
  SpotReading,
  TimeOfDay,
} from './types/lighting';

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('meter');
  const [activePresetId, setActivePresetId] = useState<RoomPresetId>('office');
  const [circadianSettings, setCircadianSettings] = useState<CircadianSettings>(() =>
    loadCircadianSettings()
  );
  const [clockTick, setClockTick] = useState<number>(0);
  const [manualTimeOverride, setManualTimeOverride] = useState<TimeOfDay | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setClockTick((t) => t + 1), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const solarSchedule = useMemo(
    () => buildSolarSchedule(circadianSettings, new Date()),
    // clockTick forces periodic solar boundary re-evaluation every minute
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [circadianSettings, clockTick]
  );

  const activeTimeOfDay: TimeOfDay = manualTimeOverride ?? solarSchedule.activeTimeOfDay;

  const [calibration, setCalibration] = useState<CalibrationSettings>(() => loadCalibration());
  const [customTargets, setCustomTargets] = useState<CustomLuxTarget[]>(() => loadCustomTargets());
  const [activeCustomTargetId, setActiveCustomTargetId] = useState<string | null>(null);
  const [alertSettings, setAlertSettings] = useState<LuxAlertSettings>(() =>
    loadLuxAlertSettings()
  );
  const [electricityTariff, setElectricityTariff] = useState<ElectricityTariffSettings>(() =>
    loadElectricityTariff()
  );
  const [areaUnit, setAreaUnit] = useState<AreaUnit>(() => loadAreaUnit());
  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => !loadOnboardingDone());
  const [proUnlocked, setProUnlocked] = useState<boolean>(() => loadProUnlocked());
  const [savedRooms, setSavedRooms] = useState<SavedRoomAudit[]>(() => loadSavedRooms());

  // Modal & Flow states
  const [showRoomSetup, setShowRoomSetup] = useState<boolean>(false);
  const [setupInitialDraft, setSetupInitialDraft] = useState<RoomSetupDraft | undefined>(undefined);
  const [activeScanDraft, setActiveScanDraft] = useState<RoomSetupDraft | null>(null);
  const [viewingReport, setViewingReport] = useState<SavedRoomAudit | null>(null);
  const [showCalibration, setShowCalibration] = useState<boolean>(false);
  const [showCircadianModal, setShowCircadianModal] = useState<boolean>(false);
  const [paywallTrigger, setPaywallTrigger] = useState<PaywallTrigger | null>(null);
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);

  const sensor = useLightSensor(calibration);

  const handleCalibrationChange = useCallback((next: CalibrationSettings) => {
    setCalibration(next);
    saveCalibration(next);
  }, []);

  const handleTariffChange = useCallback((next: ElectricityTariffSettings) => {
    setElectricityTariff(next);
    saveElectricityTariff(next);
  }, []);

  const handleCircadianChange = useCallback((next: CircadianSettings) => {
    setCircadianSettings(next);
    saveCircadianSettings(next);
    setManualTimeOverride(null);
  }, []);

  const handleAlertSettingsChange = useCallback((next: LuxAlertSettings) => {
    setAlertSettings(next);
    saveLuxAlertSettings(next);
  }, []);

  const handleSelectPreset = useCallback((id: RoomPresetId) => {
    setActivePresetId(id);
    setActiveCustomTargetId(null);
  }, []);

  const handleSelectTimeOfDay = useCallback(
    (slot: TimeOfDay) => {
      setManualTimeOverride(slot === solarSchedule.activeTimeOfDay ? null : slot);
      setActiveCustomTargetId(null);
    },
    [solarSchedule.activeTimeOfDay]
  );

  const handleAddCustomTarget = useCallback((target: Omit<CustomLuxTarget, 'id'>) => {
    const created: CustomLuxTarget = {
      ...target,
      id: `custom-${Date.now()}`,
    };
    setCustomTargets((prev) => {
      const next = [...prev, created];
      saveCustomTargets(next);
      return next;
    });
    setActiveCustomTargetId(created.id);
  }, []);

  const handleDeleteCustomTarget = useCallback((id: string) => {
    setCustomTargets((prev) => {
      const next = prev.filter((item) => item.id !== id);
      saveCustomTargets(next);
      return next;
    });
    setActiveCustomTargetId((current) => (current === id ? null : current));
  }, []);

  const handleAreaUnitChange = useCallback((next: AreaUnit) => {
    setAreaUnit(next);
    saveAreaUnit(next);
  }, []);

  const handleDismissOnboarding = useCallback(() => {
    setShowOnboarding(false);
    saveOnboardingDone(true);
  }, []);

  const triggerPaywall = useCallback((trigger: PaywallTrigger, afterUnlock?: () => void) => {
    setPaywallTrigger(trigger);
    setPendingAction(() => afterUnlock ?? null);
  }, []);

  const handleUnlockPro = useCallback(() => {
    setProUnlocked(true);
    saveProUnlocked(true);
    setPaywallTrigger(null);
    if (pendingAction) {
      const fn = pendingAction;
      setPendingAction(null);
      fn();
    }
  }, [pendingAction]);

  const handleOpenRoomSetup = useCallback((draft?: RoomSetupDraft) => {
    setSetupInitialDraft(draft);
    setShowRoomSetup(true);
  }, []);

  const handleBeginScan = useCallback((draft: RoomSetupDraft) => {
    setShowRoomSetup(false);
    setActiveScanDraft(draft);
  }, []);

  const handleCompleteScan = useCallback(
    (spots: SpotReading[]) => {
      if (!activeScanDraft) return;
      const now = new Date().toISOString();
      const areaSqMeters = Number((activeScanDraft.lengthM * activeScanDraft.widthM).toFixed(2));
      const existing = activeScanDraft.existingRoomId
        ? savedRooms.find((r) => r.id === activeScanDraft.existingRoomId)
        : undefined;

      let history = existing?.history ?? [];
      if (existing) {
        const prevPreset = getEffectiveRoomPreset(
          existing.presetId,
          existing.timeOfDay ?? 'day',
          solarSchedule
        );
        const prevAnalysis = calculateRoomAudit(
          existing.spots,
          existing.areaSqMeters,
          prevPreset,
          existing.measuredKelvin
        );
        history = [
          ...history,
          {
            id: `snap-${Date.now()}`,
            createdAt: existing.updatedAt,
            spots: existing.spots,
            averageLux: prevAnalysis.averageLux,
            measuredKelvin: existing.measuredKelvin,
            status: prevAnalysis.status,
            lumenGap: prevAnalysis.lumenGap,
            source: 'scan',
          },
        ];
      }

      const newReport: SavedRoomAudit = {
        id: existing?.id ?? `room-${Date.now()}`,
        name: activeScanDraft.name,
        presetId: activeScanDraft.presetId,
        timeOfDay: activeScanDraft.timeOfDay,
        lengthM: activeScanDraft.lengthM,
        widthM: activeScanDraft.widthM,
        areaSqMeters,
        measuredKelvin: activeScanDraft.measuredKelvin,
        spots,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
        history,
      };

      setActiveScanDraft(null);
      setViewingReport(newReport);

      // If this was a re-scan of an already saved room, update it directly
      if (existing) {
        const nextRooms = savedRooms.map((r) => (r.id === existing.id ? newReport : r));
        setSavedRooms(nextRooms);
        saveRoomsToStorage(nextRooms);
      }
    },
    [activeScanDraft, savedRooms, solarSchedule]
  );

  const persistRoom = useCallback(
    (room: SavedRoomAudit) => {
      setSavedRooms((prev) => {
        const exists = prev.some((r) => r.id === room.id);
        const next = exists
          ? prev.map((r) => (r.id === room.id ? room : r))
          : [room, ...prev];
        saveRoomsToStorage(next);
        return next;
      });
    },
    []
  );

  const handleSaveRoom = useCallback(
    (room: SavedRoomAudit) => {
      const alreadySaved = savedRooms.some((r) => r.id === room.id);
      if (!alreadySaved && !proUnlocked && savedRooms.length >= 1) {
        triggerPaywall('second_room', () => persistRoom(room));
        return;
      }
      persistRoom(room);
    },
    [savedRooms, proUnlocked, triggerPaywall, persistRoom]
  );

  const handleDeleteRoom = useCallback((id: string) => {
    setSavedRooms((prev) => {
      const next = prev.filter((r) => r.id !== id);
      saveRoomsToStorage(next);
      return next;
    });
    setViewingReport(null);
  }, []);

  const handleExportPdf = useCallback(
    (room: SavedRoomAudit) => {
      if (!proUnlocked) {
        triggerPaywall('pdf_export', () =>
          exportAuditToPdf(room, areaUnit, solarSchedule, electricityTariff)
        );
        return;
      }
      exportAuditToPdf(room, areaUnit, solarSchedule, electricityTariff);
    },
    [proUnlocked, areaUnit, solarSchedule, electricityTariff, triggerPaywall]
  );

  const handleOpenCalibration = useCallback(() => {
    if (!proUnlocked) {
      triggerPaywall('calibration', () => setShowCalibration(true));
      return;
    }
    setShowCalibration(true);
  }, [proUnlocked, triggerPaywall]);

  const handleRescanRoom = useCallback(
    (room: SavedRoomAudit) => {
      handleOpenRoomSetup({
        existingRoomId: room.id,
        name: room.name,
        presetId: room.presetId,
        timeOfDay: room.timeOfDay ?? activeTimeOfDay,
        lengthM: room.lengthM,
        widthM: room.widthM,
        measuredKelvin: room.measuredKelvin,
      });
    },
    [handleOpenRoomSetup, activeTimeOfDay]
  );

  const handleLoadSampleAudit = useCallback(() => {
    const sample = createSampleRoomAudit();
    persistRoom(sample);
    setViewingReport(sample);
  }, [persistRoom]);

  const handleLogQuickLux = useCallback(
    (room: SavedRoomAudit) => {
      const slotId = room.timeOfDay ?? activeTimeOfDay;
      const preset = getEffectiveRoomPreset(room.presetId, slotId, solarSchedule);
      const quickSpot: SpotReading = {
        id: 3,
        label: 'Live Check-In',
        shortLabel: 'Check-In',
        instruction: 'Quick live illuminance reading',
        xPercent: 50,
        yPercent: 50,
        lux: sensor.lux,
        sampleCount: 1,
      };
      const quickAnalysis = calculateRoomAudit(
        [quickSpot],
        room.areaSqMeters,
        preset,
        room.measuredKelvin
      );
      const nextRoom: SavedRoomAudit = {
        ...room,
        history: [
          ...room.history,
          {
            id: `snap-quick-${Date.now()}`,
            createdAt: new Date().toISOString(),
            spots: [quickSpot],
            averageLux: sensor.lux,
            measuredKelvin: room.measuredKelvin,
            status: quickAnalysis.status,
            lumenGap: quickAnalysis.lumenGap,
            source: 'quick',
          },
        ],
      };

      setViewingReport(nextRoom);
      if (savedRooms.some((r) => r.id === room.id)) {
        persistRoom(nextRoom);
      }
    },
    [activeTimeOfDay, solarSchedule, sensor.lux, savedRooms, persistRoom]
  );

  const switchTab = (tab: AppTab) => {
    setViewingReport(null);
    setActiveTab(tab);
  };

  const isViewingSaved = viewingReport
    ? savedRooms.some((r) => r.id === viewingReport.id)
    : false;

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7F9] text-[#11161D]">
      {/* Top Bar: Clean 3-Zone Desktop Contract & Compact Mobile Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E2E6EB]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => switchTab('meter')}
            className="text-lg font-bold tracking-tight text-[#11161D] whitespace-nowrap shrink-0 cursor-pointer"
          >
            LumaRoom
          </button>

          {/* Zone 2: Clean Single-Line Nav Links (Desktop) */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600" aria-label="Main navigation">
            <button
              type="button"
              onClick={() => switchTab('meter')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                activeTab === 'meter' && !viewingReport
                  ? 'text-[#11161D] border-[#11161D]'
                  : 'border-transparent hover:text-[#11161D]'
              }`}
            >
              Live Meter
            </button>
            <button
              type="button"
              onClick={() => switchTab('rooms')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                activeTab === 'rooms' || Boolean(viewingReport)
                  ? 'text-[#11161D] border-[#11161D]'
                  : 'border-transparent hover:text-[#11161D]'
              }`}
            >
              Rooms{savedRooms.length > 0 ? ` (${savedRooms.length})` : ''}
            </button>
            <button
              type="button"
              onClick={() => switchTab('color')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                activeTab === 'color' && !viewingReport
                  ? 'text-[#11161D] border-[#11161D]'
                  : 'border-transparent hover:text-[#11161D]'
              }`}
            >
              Color Clash
            </button>
            <button
              type="button"
              onClick={handleOpenCalibration}
              className="py-1 border-b-2 border-transparent hover:text-[#11161D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Calibration
            </button>
          </nav>

          {/* Zone 3: Single Primary Action (Desktop) / Compact Calibration Icon (Mobile) */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleOpenRoomSetup()}
              className="hidden md:inline-flex min-h-[40px] px-4 py-2 bg-[#11161D] hover:bg-[#1E2733] text-white text-xs font-semibold rounded-xl items-center transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Start Room Audit
            </button>

            <div className="md:hidden flex items-center gap-1.5">
              <PWAInstallButton compact />
              <button
                type="button"
                onClick={handleOpenCalibration}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 hover:text-[#11161D] hover:bg-slate-100 transition-colors cursor-pointer"
                aria-label="Open sensor calibration"
              >
                <SlidersHorizontal className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content Stage */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-24 md:pb-12">
        {viewingReport ? (
          <AuditReportView
            room={viewingReport}
            isSaved={isViewingSaved}
            areaUnit={areaUnit}
            proUnlocked={proUnlocked}
            solarSchedule={solarSchedule}
            tariff={electricityTariff}
            onChangeTariff={handleTariffChange}
            liveLux={sensor.lux}
            onBack={() => setViewingReport(null)}
            onSaveRoom={handleSaveRoom}
            onExportPdf={handleExportPdf}
            onRescanRoom={handleRescanRoom}
            onLogQuickLux={handleLogQuickLux}
            onDeleteRoom={isViewingSaved ? handleDeleteRoom : undefined}
            onTriggerPaywall={(trigger) => triggerPaywall(trigger)}
          />
        ) : activeTab === 'meter' ? (
          <LiveMeterView
            sensor={sensor}
            activePresetId={activePresetId}
            onSelectPreset={handleSelectPreset}
            activeTimeOfDay={activeTimeOfDay}
            onSelectTimeOfDay={handleSelectTimeOfDay}
            customTargets={customTargets}
            activeCustomTargetId={activeCustomTargetId}
            onSelectCustomTarget={setActiveCustomTargetId}
            onAddCustomTarget={handleAddCustomTarget}
            onDeleteCustomTarget={handleDeleteCustomTarget}
            solarSchedule={solarSchedule}
            circadianSettings={circadianSettings}
            isAutoTimeOfDay={manualTimeOverride === null}
            onResetAutoTime={() => {
              setManualTimeOverride(null);
              setActiveCustomTargetId(null);
            }}
            onOpenCircadianSettings={() => setShowCircadianModal(true)}
            calibration={calibration}
            alertSettings={alertSettings}
            onChangeAlertSettings={handleAlertSettingsChange}
            areaUnit={areaUnit}
            onChangeAreaUnit={handleAreaUnitChange}
            proUnlocked={proUnlocked}
            onTriggerPaywall={(trigger) => triggerPaywall(trigger)}
            showOnboarding={showOnboarding}
            onDismissOnboarding={handleDismissOnboarding}
            onStartAudit={() => handleOpenRoomSetup()}
            onOpenColorTab={() => switchTab('color')}
            onOpenCalibration={handleOpenCalibration}
          />
        ) : activeTab === 'rooms' ? (
          <SavedRoomsView
            rooms={savedRooms}
            areaUnit={areaUnit}
            proUnlocked={proUnlocked}
            solarSchedule={solarSchedule}
            onSelectRoom={(room) => setViewingReport(room)}
            onStartAudit={() => handleOpenRoomSetup()}
            onLoadSampleAudit={handleLoadSampleAudit}
            onTriggerPaywall={(trigger) => triggerPaywall(trigger)}
          />
        ) : (
          <ColorClashView
            kelvinOffset={calibration.kelvinOffset}
            proUnlocked={proUnlocked}
            onTriggerPaywall={(trigger) => triggerPaywall(trigger)}
          />
        )}
      </main>

      {/* Quiet Offline Footer (Desktop) */}
      <footer className="hidden md:block border-t border-[#E2E6EB] bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 py-4 flex items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <span>LumaRoom</span>
            <span aria-hidden="true">·</span>
            <span>100% offline &amp; on-device</span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => {
                setViewingReport(null);
                setActiveTab('meter');
                setShowOnboarding(true);
              }}
              className="hover:text-[#11161D] underline underline-offset-2 transition-colors cursor-pointer"
            >
              Quick Start Guide
            </button>
          </div>
          <div className="flex items-center gap-4">
            <PWAInstallButton compact />
            {proUnlocked ? (
              <span className="font-medium text-emerald-700">LumaRoom Pro Unlocked</span>
            ) : (
              <button
                type="button"
                onClick={() => triggerPaywall('header_upgrade')}
                className="font-medium text-[#11161D] hover:text-amber-700 transition-colors cursor-pointer"
              >
                Unlock Pro ($5.99 one-time)
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* Mobile Fixed Bottom Navigation Bar (3 Tabs: Meter, Rooms, Color) */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E2E6EB] pb-safe"
        aria-label="Mobile navigation"
      >
        <div className="grid grid-cols-3 h-15 items-center">
          <button
            type="button"
            onClick={() => switchTab('meter')}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
              activeTab === 'meter' && !viewingReport ? 'text-[#11161D]' : 'text-slate-400'
            }`}
          >
            <Gauge className="w-5 h-5" />
            <span className="text-[11px] font-medium leading-none">Meter</span>
          </button>

          <button
            type="button"
            onClick={() => switchTab('rooms')}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
              activeTab === 'rooms' || Boolean(viewingReport) ? 'text-[#11161D]' : 'text-slate-400'
            }`}
          >
            <FolderKanban className="w-5 h-5" />
            <span className="text-[11px] font-medium leading-none">
              Rooms{savedRooms.length > 0 ? ` (${savedRooms.length})` : ''}
            </span>
          </button>

          <button
            type="button"
            onClick={() => switchTab('color')}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
              activeTab === 'color' && !viewingReport ? 'text-[#11161D]' : 'text-slate-400'
            }`}
          >
            <Palette className="w-5 h-5" />
            <span className="text-[11px] font-medium leading-none">Color</span>
          </button>
        </div>
      </nav>

      {/* Modals & Full-Screen Guided Flows */}
      {showRoomSetup && (
        <RoomSetupModal
          initialPresetId={activePresetId}
          initialTimeOfDay={activeTimeOfDay}
          initialDraft={setupInitialDraft}
          areaUnit={areaUnit}
          solarSchedule={solarSchedule}
          onChangeAreaUnit={handleAreaUnitChange}
          onClose={() => setShowRoomSetup(false)}
          onBeginScan={handleBeginScan}
        />
      )}

      {activeScanDraft && (
        <FivePointScanView
          draft={activeScanDraft}
          sensor={sensor}
          solarSchedule={solarSchedule}
          onCancel={() => setActiveScanDraft(null)}
          onComplete={handleCompleteScan}
        />
      )}

      {showCalibration && (
        <CalibrationModal
          calibration={calibration}
          rawLux={sensor.rawLux}
          areaUnit={areaUnit}
          onChangeCalibration={handleCalibrationChange}
          onChangeAreaUnit={handleAreaUnitChange}
          onClose={() => setShowCalibration(false)}
        />
      )}

      {showCircadianModal && (
        <CircadianSettingsModal
          settings={circadianSettings}
          solarSchedule={solarSchedule}
          onChange={handleCircadianChange}
          onClose={() => setShowCircadianModal(false)}
        />
      )}

      {paywallTrigger && (
        <PaywallModal
          trigger={paywallTrigger}
          onUnlock={handleUnlockPro}
          onClose={() => {
            setPaywallTrigger(null);
            setPendingAction(null);
          }}
        />
      )}

      <OfflineIndicator />
    </div>
  );
}
