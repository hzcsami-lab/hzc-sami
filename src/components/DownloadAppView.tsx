import { Download, FileCheck2, ShieldAlert, Smartphone } from 'lucide-react';
import { resolveApkDownloadUrl } from '../lib/api';
import type { ApkReleaseRecord } from '../types';

interface DownloadAppViewProps {
  apkRelease: ApkReleaseRecord | null;
  isVerifiedOwner: boolean;
  onOpenOwnerApkManager?: () => void;
}

export function DownloadAppView({ apkRelease, isVerifiedOwner, onOpenOwnerApkManager }: DownloadAppViewProps) {
  const formatBytes = (bytes: number) => {
    if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#16171B] p-4 sm:p-6">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="rounded-2xl bg-gradient-to-br from-[#1D1B38] via-[#171E33] to-[#13222F] border border-white/10 p-6 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#22D3EE]">
            <Smartphone className="w-4 h-4" />
            <span>NEXORA CHAT Android App</span>
          </div>
          <h2 className="font-display text-2xl font-bold text-white">Download Official Android APK</h2>
          <p className="text-sm text-zinc-300">
            Install the official Android build signed and published directly by the NEXORA Platform Owner. No third-party mirrors or unverified files.
          </p>
        </div>

        {apkRelease ? (
          <div className="rounded-2xl bg-[#1B1C22] border border-white/10 p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#6D5DF6] to-[#06B6D4] flex items-center justify-center text-white shrink-0">
                  <FileCheck2 className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-lg text-white">
                    {apkRelease.fileName}
                  </h3>
                  <div className="text-xs text-zinc-400 tabular-nums">
                    Version {apkRelease.version} · {formatBytes(apkRelease.sizeBytes)} · Uploaded{' '}
                    {new Date(apkRelease.uploadedAt).toLocaleDateString()}
                  </div>
                </div>
              </div>

              <a
                href={resolveApkDownloadUrl()}
                download={apkRelease.fileName}
                className="min-h-[46px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#6D5DF6] to-[#3B82F6] hover:brightness-110 text-white text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                <span>Download APK</span>
              </a>
            </div>

            <div className="pt-4 border-t border-white/[0.06] space-y-2">
              <div className="text-xs font-semibold text-zinc-300">Release Notes</div>
              <p className="text-sm text-zinc-300 whitespace-pre-wrap">{apkRelease.releaseNotes}</p>
              <div className="text-xs text-zinc-500">
                Verified publisher: {apkRelease.uploadedByUsername}
              </div>
            </div>

            <div className="rounded-xl bg-[#141519] border border-white/[0.06] p-4 text-xs text-zinc-400 space-y-1">
              <div className="font-semibold text-zinc-200">Android Install Steps</div>
              <p>1. Tap Download APK above and save the package on your Android device.</p>
              <p>2. Open the downloaded .apk file and allow installation from your browser if prompted.</p>
              <p>3. Sign in with your existing NEXORA CHAT account — all messages, servers, and wallet data sync automatically.</p>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl bg-[#1B1C22] border border-white/10 p-8 text-center space-y-3">
            <ShieldAlert className="w-9 h-9 text-amber-400 mx-auto" />
            <h3 className="font-display font-bold text-base text-white">No Android APK Published Yet</h3>
            <p className="text-xs text-zinc-400 max-w-md mx-auto">
              The Platform Owner has not uploaded an official Android APK release to this server yet. You can continue using the full NEXORA CHAT responsive mobile web experience in Chrome or Safari.
            </p>
            {isVerifiedOwner && onOpenOwnerApkManager && (
              <button
                type="button"
                onClick={onOpenOwnerApkManager}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#6D5DF6] hover:bg-[#7A6BF8] text-white text-xs font-semibold cursor-pointer"
              >
                Upload APK in Owner Dashboard
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
