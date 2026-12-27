import React, { useState } from 'react';
import {
  Check,
  FileText,
  Home,
  Lightbulb,
  Palette,
  ShieldCheck,
  X,
} from 'lucide-react';
import { PaywallTrigger } from '../types/lighting';

interface PaywallModalProps {
  trigger: PaywallTrigger;
  onUnlock: () => void;
  onClose: () => void;
}

const TRIGGER_CONTEXT: Record<PaywallTrigger, string> = {
  bulb_calculator: 'Unlock exact LED bulb counts, wattages, and annual electricity savings for your rooms.',
  second_room: 'Save unlimited room audits and track before/after lighting upgrades across your home.',
  pdf_export: 'Export clean 1-page PDF audit specs to take to the hardware store or share with electricians.',
  color_clash: 'Compare two fixtures side-by-side to catch warm vs. cool bulb color mismatches.',
  flicker_detector: 'Unlock IEEE 1789 luminance variance, Flicker Index, and PWM frequency diagnostics.',
  calibration: 'Fine-tune lux gain and Kelvin offsets to match a calibrated reference meter.',
  header_upgrade: 'Buy the right LED bulbs for every room on the first trip — pay once, keep forever.',
};

const FREE_INCLUDED = [
  'Live Lux Meter & Deviation Alerts',
  'Day / Noon / Evening / Night Targets',
  '1 Complete 5-Point Room Audit',
  'Room Uniformity & Darkest-Corner Check',
];

const PRO_BENEFITS = [
  {
    icon: Lightbulb,
    title: 'Exact LED Bulb Shopping Lists & Energy Savings',
    desc: 'Lumen gaps converted into exact bulb counts (600–1,600 lm), wattages, and annual electricity savings.',
  },
  {
    icon: Home,
    title: 'Unlimited Room Audits & Before/After History',
    desc: 'Save every room in your home and verify your new bulbs hit target brightness.',
  },
  {
    icon: Palette,
    title: 'Color-Clash & LED Flicker Diagnostics',
    desc: 'Match warm/cool Kelvin across fixtures and catch fatiguing LED PWM flicker.',
  },
  {
    icon: FileText,
    title: '1-Page PDF Specs & Sensor Calibration',
    desc: 'Export offline PDF room specs and calibrate lux/Kelvin offsets against a reference meter.',
  },
];

export const PaywallModal: React.FC<PaywallModalProps> = ({
  trigger,
  onUnlock,
  onClose,
}) => {
  const [restoring, setRestoring] = useState(false);

  const handleRestore = () => {
    setRestoring(true);
    window.setTimeout(() => {
      setRestoring(false);
      onUnlock();
    }, 450);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#11161D]/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="paywall-title"
    >
      <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl border border-[#E2E6EB] shadow-2xl overflow-hidden max-h-[94vh] flex flex-col">
        <div className="sm:hidden flex justify-center pt-3 pb-1">
          <div className="w-10 h-1 rounded-full bg-slate-300" />
        </div>

        {/* Top Row: Restore Purchase (left) & Close X (right) */}
        <div className="flex items-center justify-between px-6 pt-4 pb-2">
          <button
            type="button"
            onClick={handleRestore}
            disabled={restoring}
            className="min-h-[36px] text-xs font-medium text-slate-500 hover:text-[#11161D] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
          >
            {restoring ? 'Restoring Purchase...' : 'Restore Purchase'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:text-[#11161D] hover:bg-slate-100 transition-colors cursor-pointer"
            aria-label="Close upgrade modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="overflow-y-auto px-6 pb-6 pt-2">
          <h2 id="paywall-title" className="text-2xl font-bold tracking-tight text-[#11161D]">
            Buy the Right Bulbs — Once.
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
            {TRIGGER_CONTEXT[trigger]}
          </p>

          {/* Transparent Free Forever Summary */}
          <div className="mt-4 p-3.5 rounded-xl bg-[#F8FAFC] border border-[#EEF1F4]">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Already Included Free Forever
            </div>
            <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {FREE_INCLUDED.map((item) => (
                <div key={item} className="flex items-center gap-1.5 text-xs text-slate-600">
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </div>

          {/* 4 Pro Benefit Rows */}
          <div className="mt-5 space-y-3">
            {PRO_BENEFITS.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0 mt-0.5">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-[#11161D]">{item.title}</div>
                    <div className="text-xs text-slate-600 leading-relaxed mt-0.5">{item.desc}</div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pricing Callout */}
          <div className="mt-5 p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E6EB] flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-bold text-[#11161D]">LumaRoom Pro · One-Time Unlock</div>
              <div className="text-xs text-slate-500 mt-0.5">
                Pay once. No subscription. Keep across devices.
              </div>
            </div>
            <div className="font-mono text-2xl font-bold text-[#11161D] tabular-nums shrink-0">
              $5.99
            </div>
          </div>

          {/* Primary CTA & Play Store Trust Footer */}
          <div className="mt-4 pb-safe">
            <button
              type="button"
              onClick={onUnlock}
              className="w-full min-h-[50px] px-5 py-3 bg-[#11161D] hover:bg-[#1E2733] text-white text-sm font-semibold rounded-xl transition-colors whitespace-nowrap cursor-pointer"
            >
              Unlock LumaRoom Pro ($5.99)
            </button>
            <div className="mt-2.5 flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
              <span>One-time Google Play purchase · Zero ads · 100% offline · No account needed</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
