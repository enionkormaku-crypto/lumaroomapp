import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState<boolean>(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={
          compact
            ? 'min-h-[38px] px-3 py-1.5 rounded-lg border border-[#D4DBE3] bg-white hover:bg-slate-50 text-xs font-semibold text-[#11161D] flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer'
            : 'min-h-[42px] px-4 py-2 rounded-xl bg-[#11161D] hover:bg-[#1E2733] text-xs font-semibold text-white flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer'
        }
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#D4DBE3] bg-white hover:bg-slate-50 text-xs font-semibold text-[#11161D] flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
        >
          <Smartphone className="w-3.5 h-3.5 shrink-0" />
          <span>Install on iOS</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#11161D]/55 backdrop-blur-xs p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
          >
            <div className="w-full max-w-sm rounded-2xl bg-white border border-[#E2E6EB] p-6 shadow-xl">
              <div className="flex items-center justify-between gap-2">
                <h3 id="ios-install-title" className="text-base font-semibold text-[#11161D]">
                  Install LumaRoom on iOS
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                  aria-label="Close instructions"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="mt-3 space-y-2 text-sm text-slate-600 list-decimal list-inside">
                <li>
                  Tap the <strong className="font-semibold text-[#11161D]">Share</strong> icon in Safari&apos;s toolbar.
                </li>
                <li>
                  Scroll down and select{' '}
                  <strong className="font-semibold text-[#11161D]">Add to Home Screen</strong>.
                </li>
                <li>
                  Tap <strong className="font-semibold text-[#11161D]">Add</strong> to launch LumaRoom offline in standalone mode.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full min-h-[44px] rounded-xl bg-[#11161D] text-white text-sm font-semibold hover:bg-[#1E2733] transition-colors cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 md:bottom-5 left-4 z-50 flex items-center gap-2 rounded-xl bg-[#11161D] border border-slate-700 px-3.5 py-2 text-xs font-medium text-white shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
      <span>Offline Mode — All sensors and room audits work locally</span>
    </div>
  );
};
