import React, { useMemo, useState } from 'react';
import { Bolt, Leaf, Lock, TrendingDown } from 'lucide-react';
import { BulbOption, CurrencySymbol, ElectricityTariffSettings } from '../types/lighting';

type LegacyBulbType = 'incandescent' | 'halogen' | 'cfl';

interface LegacySpec {
  id: LegacyBulbType;
  label: string;
  lumensPerWatt: number;
  note: string;
}

const LEGACY_SPECS: Record<LegacyBulbType, LegacySpec> = {
  incandescent: {
    id: 'incandescent',
    label: 'Incandescent',
    lumensPerWatt: 13.5,
    note: '~60W per 800 lm bulb',
  },
  halogen: {
    id: 'halogen',
    label: 'Halogen',
    lumensPerWatt: 18.5,
    note: '~43W per 800 lm bulb',
  },
  cfl: {
    id: 'cfl',
    label: 'CFL',
    lumensPerWatt: 57,
    note: '~14W per 800 lm bulb',
  },
};

const UNIT_PRICE_ESTIMATE: Record<string, number> = {
  'led-600': 2.5,
  'led-800': 3.5,
  'led-1100': 5.0,
  'led-1600': 7.5,
  'panel-2400': 28.0,
  'strip-1000': 14.0,
};

const CO2_KG_PER_KWH = 0.39;

interface EnergySavingsCalculatorProps {
  selectedBulb: BulbOption;
  lumenGap: number;
  estimatedUsefulLumens: number;
  roomName: string;
  tariff: ElectricityTariffSettings;
  onChangeTariff: (next: ElectricityTariffSettings) => void;
  proUnlocked: boolean;
  onUnlockPro: () => void;
}

export const EnergySavingsCalculator: React.FC<EnergySavingsCalculatorProps> = ({
  selectedBulb,
  lumenGap,
  estimatedUsefulLumens,
  roomName,
  tariff,
  onChangeTariff,
  proUnlocked,
  onUnlockPro,
}) => {
  const [legacyType, setLegacyType] = useState<LegacyBulbType>('incandescent');
  const { hoursPerDay, ratePerKwh, currencySymbol: sym } = tariff;

  const metrics = useMemo(() => {
    const legacy = LEGACY_SPECS[legacyType];
    const isGapMode = lumenGap > 0 && selectedBulb.countNeeded > 0;

    // Compare equal lumen output: either the recommended LED additions or the room's full existing load
    const comparedLumens = isGapMode
      ? selectedBulb.totalLumens
      : Math.max(800, estimatedUsefulLumens);

    const ledWatts = isGapMode
      ? selectedBulb.totalWatts
      : Number((comparedLumens / 90).toFixed(1));

    const legacyWatts = Number(Math.max(ledWatts, comparedLumens / legacy.lumensPerWatt).toFixed(1));

    const ledAnnualKwh = (ledWatts * hoursPerDay * 365) / 1000;
    const legacyAnnualKwh = (legacyWatts * hoursPerDay * 365) / 1000;
    const ledMonthlyKwh = ledAnnualKwh / 12;
    const legacyMonthlyKwh = legacyAnnualKwh / 12;

    const ledAnnualCost = ledAnnualKwh * ratePerKwh;
    const legacyAnnualCost = legacyAnnualKwh * ratePerKwh;
    const ledMonthlyCost = ledMonthlyKwh * ratePerKwh;
    const legacyMonthlyCost = legacyMonthlyKwh * ratePerKwh;

    const savedWatts = Math.max(0, legacyWatts - ledWatts);
    const savedKwhYear = Math.max(0, legacyAnnualKwh - ledAnnualKwh);
    const savedCostYear = Math.max(0, legacyAnnualCost - ledAnnualCost);
    const savedCostMonth = savedCostYear / 12;
    const savedCost5Yr = savedCostYear * 5;
    const powerReductionPct =
      legacyWatts > 0 ? Math.round((savedWatts / legacyWatts) * 100) : 0;

    const unitCost = UNIT_PRICE_ESTIMATE[selectedBulb.id] ?? 4.0;
    const estimatedFixtureCount = isGapMode
      ? selectedBulb.countNeeded
      : Math.max(1, Math.ceil(comparedLumens / 800));
    const estimatedUpfrontCost = Number((estimatedFixtureCount * unitCost).toFixed(2));

    const paybackMonths =
      savedCostYear > 0 ? Math.max(0.5, (estimatedUpfrontCost / savedCostYear) * 12) : null;

    const co2SavedKgYear = savedKwhYear * CO2_KG_PER_KWH;

    return {
      isGapMode,
      comparedLumens,
      ledWatts,
      legacyWatts,
      ledMonthlyKwh,
      legacyMonthlyKwh,
      ledAnnualKwh,
      legacyAnnualKwh,
      ledMonthlyCost,
      legacyMonthlyCost,
      ledAnnualCost,
      legacyAnnualCost,
      savedKwhYear,
      savedCostMonth,
      savedCostYear,
      savedCost5Yr,
      powerReductionPct,
      estimatedUpfrontCost,
      paybackMonths,
      co2SavedKgYear,
    };
  }, [legacyType, hoursPerDay, ratePerKwh, selectedBulb, lumenGap, estimatedUsefulLumens]);

  const ledBarWidth =
    metrics.legacyWatts > 0
      ? Math.max(6, Math.round((metrics.ledWatts / metrics.legacyWatts) * 100))
      : 100;

  return (
    <section className="bg-white border border-[#E2E6EB] rounded-2xl p-5 sm:p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#EEF1F4]">
        <div>
          <h2 className="text-base font-semibold text-[#11161D]">
            LED Energy Cost &amp; Annual Electricity Savings
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {metrics.isGapMode
              ? `Comparing ${selectedBulb.countNeeded} × ${selectedBulb.name} (${metrics.comparedLumens.toLocaleString()} lm) against equivalent ${LEGACY_SPECS[legacyType].label.toLowerCase()} output`
              : `Estimating annual savings for upgrading ${roomName}'s ${metrics.comparedLumens.toLocaleString()} lm load from ${LEGACY_SPECS[legacyType].label.toLowerCase()} to LED`}
          </p>
        </div>
        <div className="font-mono text-xs font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
          {metrics.powerReductionPct}% less power draw
        </div>
      </div>

      <div className="mt-5 relative">
        <div
          className={`grid grid-cols-1 lg:grid-cols-12 gap-6 items-start ${
            !proUnlocked ? 'select-none pointer-events-none blur-[5px] opacity-65' : ''
          }`}
          aria-hidden={!proUnlocked}
        >
        {/* Left: Interactive Assumptions Controls */}
        <div className="lg:col-span-5 space-y-5">
          {/* Legacy Bulb Type Selector */}
          <div>
            <span className="block text-xs font-semibold text-[#11161D] mb-2">
              Compare Against Existing Bulbs
            </span>
            <div className="grid grid-cols-3 gap-1 p-1 bg-[#F2F4F7] rounded-xl">
              {(Object.values(LEGACY_SPECS) as LegacySpec[]).map((spec) => {
                const active = spec.id === legacyType;
                return (
                  <button
                    key={spec.id}
                    type="button"
                    onClick={() => setLegacyType(spec.id)}
                    className={`min-h-[38px] px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-white text-[#11161D] shadow-xs'
                        : 'text-slate-600 hover:text-[#11161D]'
                    }`}
                  >
                    {spec.label}
                  </button>
                );
              })}
            </div>
            <div className="mt-1.5 text-[11px] text-slate-500">
              Baseline efficacy: {LEGACY_SPECS[legacyType].note}
            </div>
          </div>

          {/* Daily Usage Slider */}
          <div>
            <div className="flex items-center justify-between text-xs mb-2">
              <label htmlFor="energy-hours-slider" className="font-semibold text-[#11161D]">
                Daily Lighting Usage
              </label>
              <span className="font-mono font-semibold text-[#11161D] tabular-nums">
                {hoursPerDay} {hoursPerDay === 1 ? 'hr' : 'hrs'} / day
              </span>
            </div>
            <input
              id="energy-hours-slider"
              type="range"
              min={1}
              max={16}
              step={1}
              value={Math.min(16, hoursPerDay)}
              onChange={(e) => onChangeTariff({ ...tariff, hoursPerDay: Number(e.target.value) })}
              className="luma-slider w-full"
            />
            <div className="mt-1 flex justify-between font-mono text-[11px] text-slate-400 tabular-nums">
              <span>1 hr</span>
              <span>4 hrs</span>
              <span>8 hrs</span>
              <span>16 hrs</span>
            </div>
          </div>

          {/* Electricity Rate Slider + Quick Regional Presets */}
          <div>
            <div className="flex items-center justify-between text-xs mb-2">
              <label htmlFor="energy-rate-slider" className="font-semibold text-[#11161D]">
                Electricity Tariff
              </label>
              <span className="font-mono font-semibold text-[#11161D] tabular-nums">
                {sym}
                {ratePerKwh.toFixed(2)} / kWh
              </span>
            </div>
            <input
              id="energy-rate-slider"
              type="range"
              min={0.05}
              max={0.6}
              step={0.01}
              value={Math.max(0.05, Math.min(0.6, ratePerKwh))}
              onChange={(e) => onChangeTariff({ ...tariff, ratePerKwh: Number(e.target.value) })}
              className="luma-slider w-full"
            />
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {(
                [
                  { label: 'US Avg $0.16', rate: 0.16, currency: '$' },
                  { label: 'High US $0.30', rate: 0.3, currency: '$' },
                  { label: 'EU €0.32', rate: 0.32, currency: '€' },
                  { label: 'UK £0.26', rate: 0.26, currency: '£' },
                ] as Array<{ label: string; rate: number; currency: CurrencySymbol }>
              ).map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    onChangeTariff({
                      ...tariff,
                      ratePerKwh: preset.rate,
                      currencySymbol: preset.currency,
                    })
                  }
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                    sym === preset.currency && Math.abs(ratePerKwh - preset.rate) < 0.005
                      ? 'border-[#11161D] bg-[#11161D] text-white'
                      : 'border-[#E2E6EB] bg-white text-slate-600 hover:border-slate-300'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Side-by-Side Comparison & Monthly / Annual Savings Summary */}
        <div className="lg:col-span-7 flex flex-col justify-between gap-5">
          {/* Proportional Wattage & Monthly/Annual Cost Bars */}
          <div className="p-4 sm:p-5 rounded-xl bg-[#F8FAFC] border border-[#EEF1F4] space-y-4">
            {/* Legacy Bar */}
            <div>
              <div className="flex items-baseline justify-between gap-2 text-xs mb-1.5">
                <span className="font-semibold text-slate-700">
                  {LEGACY_SPECS[legacyType].label} Equivalent ({metrics.legacyWatts} W)
                </span>
                <span className="font-mono font-semibold text-slate-800 tabular-nums">
                  {sym}
                  {metrics.legacyMonthlyCost.toFixed(2)}/mo · {sym}
                  {metrics.legacyAnnualCost.toFixed(2)}/yr
                </span>
              </div>
              <div className="h-3 w-full rounded-full bg-slate-200 overflow-hidden">
                <div className="h-full w-full rounded-full bg-slate-400" />
              </div>
            </div>

            {/* LED Bar */}
            <div>
              <div className="flex items-baseline justify-between gap-2 text-xs mb-1.5">
                <span className="font-semibold text-emerald-800">
                  Recommended LED ({metrics.ledWatts} W)
                </span>
                <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                  {sym}
                  {metrics.ledMonthlyCost.toFixed(2)}/mo · {sym}
                  {metrics.ledAnnualCost.toFixed(2)}/yr
                </span>
              </div>
              <div className="h-3 w-full rounded-full bg-slate-200 overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-600 transition-all duration-200"
                  style={{ width: `${ledBarWidth}%` }}
                />
              </div>
            </div>
          </div>

          {/* 4-Column Bottom-Line Savings Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-1">
            <div>
              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                <Bolt className="w-3.5 h-3.5 text-amber-600 shrink-0" aria-hidden="true" />
                <span>Monthly LED Bill</span>
              </div>
              <div className="mt-1 font-mono text-2xl font-semibold text-[#11161D] tabular-nums">
                {sym}
                {metrics.ledMonthlyCost.toFixed(2)}
              </div>
              <div className="text-[11px] font-mono text-slate-500 tabular-nums mt-0.5">
                {metrics.ledMonthlyKwh.toFixed(1)} kWh/mo · {sym}
                {metrics.ledAnnualCost.toFixed(2)}/yr
              </div>
            </div>

            <div>
              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                <TrendingDown className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
                <span>Monthly Savings</span>
              </div>
              <div className="mt-1 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
                {sym}
                {metrics.savedCostMonth.toFixed(2)}
              </div>
              <div className="text-[11px] font-mono text-slate-500 tabular-nums mt-0.5">
                {sym}
                {metrics.savedCostYear.toFixed(2)}/yr ({metrics.savedKwhYear.toFixed(0)} kWh)
              </div>
            </div>

            <div>
              <div className="text-xs text-slate-500">5-Year Savings</div>
              <div className="mt-1 font-mono text-2xl font-semibold text-[#11161D] tabular-nums">
                {sym}
                {metrics.savedCost5Yr.toFixed(0)}
              </div>
              <div className="text-[11px] font-mono text-slate-500 tabular-nums mt-0.5">
                {metrics.paybackMonths !== null
                  ? `Payback ~${metrics.paybackMonths < 12 ? `${metrics.paybackMonths.toFixed(1)} mo` : `${(metrics.paybackMonths / 12).toFixed(1)} yr`}`
                  : 'Instant payback'}
              </div>
            </div>

            <div>
              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                <Leaf className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
                <span>CO₂ Avoided</span>
              </div>
              <div className="mt-1 font-mono text-2xl font-semibold text-[#11161D] tabular-nums">
                {Math.round(metrics.co2SavedKgYear)}{' '}
                <span className="text-xs font-normal text-slate-500">kg</span>
              </div>
              <div className="text-[11px] font-mono text-slate-500 tabular-nums mt-0.5">
                per year · est. {sym}
                {metrics.estimatedUpfrontCost.toFixed(0)} LEDs
              </div>
            </div>
          </div>
        </div>
        </div>

        {!proUnlocked && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-5 bg-white/75 backdrop-blur-[2px] rounded-xl border border-[#E2E6EB]">
            <Lock className="w-5 h-5 text-amber-700 mb-2" />
            <h3 className="text-base font-semibold text-[#11161D]">
              Unlock LED Energy Cost &amp; Annual Savings Calculator
            </h3>
            <p className="mt-1 text-xs text-slate-600 max-w-md">
              Compare incandescent, halogen, and CFL upgrades with your exact electricity rate, 5-year savings, payback period, and CO₂ impact.
            </p>
            <button
              type="button"
              onClick={onUnlockPro}
              className="mt-4 min-h-[44px] px-5 py-2.5 bg-[#11161D] hover:bg-[#1E2733] text-white text-xs font-semibold rounded-xl transition-colors whitespace-nowrap cursor-pointer"
            >
              Unlock with LumaRoom Pro ($5.99)
            </button>
          </div>
        )}
      </div>
    </section>
  );
};
