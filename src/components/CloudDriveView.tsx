import { useCallback, useEffect, useMemo, useState, type ChangeEvent } from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  Folder,
  HardDrive,
  Lock,
  Menu,
  Share2,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { api, readAnyFileAsDataUrl, resolveApiUrl } from '../lib/api';
import { ecosystemApi } from '../lib/ecosystemApi';
import type { CloudFileRecord, PublicUser } from '../types';

interface CloudDriveViewProps {
  currentUser: PublicUser;
  onOpenMobileNav: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function CloudDriveView({ onOpenMobileNav }: CloudDriveViewProps) {
  const [myFiles, setMyFiles] = useState<CloudFileRecord[]>([]);
  const [sharedWithMe, setSharedWithMe] = useState<CloudFileRecord[]>([]);
  const [usedBytes, setUsedBytes] = useState(0);
  const [quotaBytes, setQuotaBytes] = useState(50 * 1024 * 1024);
  const [folderFilter, setFolderFilter] = useState('All');
  const [uploadFolder, setUploadFolder] = useState('General');
  const [uploadShareMode, setUploadShareMode] = useState<CloudFileRecord['shareMode']>('private');
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [shareTargetInputs, setShareTargetInputs] = useState<Record<string, string>>({});

  const loadFiles = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await ecosystemApi.getCloudFiles();
      setMyFiles(res.myFiles);
      setSharedWithMe(res.sharedWithMe);
      setUsedBytes(res.usedBytes);
      setQuotaBytes(res.quotaBytes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load NEXORA Cloud files.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFiles();
  }, [loadFiles]);

  const folders = useMemo(() => {
    const set = new Set(['All', 'General', 'Study', 'Media', 'Work']);
    for (const f of myFiles) set.add(f.folderName || 'General');
    return Array.from(set);
  }, [myFiles]);

  const visibleMyFiles = useMemo(
    () =>
      folderFilter === 'All'
        ? myFiles
        : myFiles.filter((f) => (f.folderName || 'General') === folderFilter),
    [myFiles, folderFilter]
  );

  async function handleFileUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    setError(null);
    setNotice(null);
    try {
      const dataUrl = await readAnyFileAsDataUrl(file, 10);
      const uploaded = await api.uploadImage(dataUrl, 'file');
      const created = await ecosystemApi.createCloudFile({
        fileName: file.name,
        folderName: uploadFolder.trim() || 'General',
        url: uploaded.url,
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size || 1024,
        shareMode: uploadShareMode,
      });
      setMyFiles((prev) => [created.file, ...prev]);
      setUsedBytes(created.usedBytes);
      setQuotaBytes(created.quotaBytes);
      setNotice(`Uploaded "${file.name}" to ${created.file.folderName}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cloud upload failed.');
    } finally {
      setUploading(false);
    }
  }

  async function handleUpdateShareMode(fileId: string, shareMode: CloudFileRecord['shareMode']) {
    setError(null);
    try {
      const res = await ecosystemApi.updateCloudFile(fileId, { shareMode });
      setMyFiles((prev) => prev.map((f) => (f.id === fileId ? res.file : f)));
      setNotice(`Updated sharing permission to ${shareMode}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update sharing.');
    }
  }

  async function handleShareSpecific(fileId: string) {
    const identifier = (shareTargetInputs[fileId] || '').trim();
    if (!identifier) return;
    setError(null);
    try {
      const res = await ecosystemApi.updateCloudFile(fileId, { shareWithIdentifier: identifier });
      setMyFiles((prev) => prev.map((f) => (f.id === fileId ? res.file : f)));
      setShareTargetInputs((prev) => ({ ...prev, [fileId]: '' }));
      setNotice(`Shared file with ${identifier}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to share file.');
    }
  }

  async function handleDelete(fileId: string) {
    setError(null);
    try {
      await ecosystemApi.deleteCloudFile(fileId);
      setMyFiles((prev) => prev.filter((f) => f.id !== fileId));
      void loadFiles();
      setNotice('File removed from NEXORA Cloud.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete file.');
    }
  }

  async function handleExportMyData() {
    setError(null);
    try {
      const data = await ecosystemApi.exportMyAccountBackup();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `nexora-my-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setNotice('Downloaded personal JSON backup.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to export backup.');
    }
  }

  const quotaPct = Math.min(100, Math.round((usedBytes / Math.max(1, quotaBytes)) * 100));

  return (
    <div className="flex-1 flex flex-col bg-[#1B1C21] min-w-0 h-full overflow-hidden">
      <header className="h-[52px] shrink-0 px-3 sm:px-5 border-b border-white/[0.06] bg-[#16171B] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileNav}
            aria-label="Open navigation"
            className="lg:hidden min-w-[44px] min-h-[44px] -ml-1 flex items-center justify-center rounded-lg text-zinc-400 hover:text-white cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
          <HardDrive className="w-4 h-4 text-[#22D3EE] shrink-0" />
          <h1 className="font-display font-bold text-sm sm:text-base text-white truncate">
            NEXORA Cloud Drive
          </h1>
        </div>
        <button
          type="button"
          onClick={() => void handleExportMyData()}
          className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#212329] border border-white/10 hover:border-[#22D3EE]/40 text-xs font-medium text-[#22D3EE] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export My Backup</span>
        </button>
      </header>

      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 max-w-5xl w-full mx-auto">
        {error && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300">
            {error}
          </div>
        )}
        {notice && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        {/* Storage Quota & Upload Card */}
        <section className="p-5 rounded-2xl bg-[#16171B] border border-white/[0.06] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div>
              <h2 className="font-display font-bold text-sm text-white">Storage Quota</h2>
              <p className="text-zinc-400 mt-0.5 font-mono-tabular">
                {formatBytes(usedBytes)} used of {formatBytes(quotaBytes)} ({quotaPct}%)
              </p>
            </div>
            <label className="min-h-[40px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#6D5DF6] to-[#3B82F6] text-white text-xs font-semibold flex items-center gap-2 cursor-pointer">
              <Upload className="w-4 h-4" />
              <span>{uploading ? 'Uploading...' : 'Upload File'}</span>
              <input type="file" onChange={handleFileUpload} disabled={uploading} className="hidden" />
            </label>
          </div>
          <div className="h-2 rounded-full bg-[#111214] overflow-hidden">
            <div
              style={{ width: `${quotaPct}%` }}
              className="h-full bg-gradient-to-r from-[#6D5DF6] to-[#22D3EE] transition-all"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div className="space-y-1">
              <label className="text-xs text-zinc-400">Target Folder</label>
              <input
                type="text"
                value={uploadFolder}
                onChange={(e) => setUploadFolder(e.target.value)}
                placeholder="General, Study, Design..."
                className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-[#111214] border border-white/10 text-xs text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-zinc-400">Default Privacy</label>
              <select
                value={uploadShareMode}
                onChange={(e) => setUploadShareMode(e.target.value as CloudFileRecord['shareMode'])}
                className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-[#111214] border border-white/10 text-xs text-white"
              >
                <option value="private">Private (Only Me)</option>
                <option value="friends">Accepted Friends</option>
                <option value="specific_users">Specific Users</option>
              </select>
            </div>
          </div>
        </section>

        {/* Folder Filter */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {folders.map((folder) => (
            <button
              key={folder}
              type="button"
              onClick={() => setFolderFilter(folder)}
              className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                folderFilter === folder
                  ? 'bg-[#6D5DF6] text-white'
                  : 'bg-[#16171B] text-zinc-400 hover:text-white border border-white/[0.06]'
              }`}
            >
              <Folder className="w-3.5 h-3.5" />
              <span>{folder}</span>
            </button>
          ))}
        </div>

        {/* My Files */}
        <section className="space-y-3">
          <h2 className="font-display font-bold text-sm text-white">My Cloud Files</h2>
          {loading ? (
            <div className="text-xs text-zinc-400">Loading files...</div>
          ) : visibleMyFiles.length === 0 ? (
            <div className="p-6 rounded-2xl bg-[#16171B] border border-white/[0.06] text-center text-xs text-zinc-400">
              No files in this folder yet. Upload any document, image, or asset above.
            </div>
          ) : (
            <div className="space-y-2.5">
              {visibleMyFiles.map((f) => (
                <div
                  key={f.id}
                  className="p-4 rounded-xl bg-[#16171B] border border-white/[0.06] space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <FileText className="w-5 h-5 text-[#22D3EE] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white truncate">{f.fileName}</div>
                        <div className="text-[11px] text-zinc-400 font-mono-tabular">
                          {f.folderName} · {formatBytes(f.sizeBytes)} · {f.shareMode}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <a
                        href={resolveApiUrl(f.url)}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-1.5 rounded-lg bg-[#212329] border border-white/10 text-xs text-[#22D3EE]"
                      >
                        Open
                      </a>
                      <button
                        type="button"
                        onClick={() => void handleDelete(f.id)}
                        className="p-2 rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                        aria-label="Delete file"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/[0.06] text-xs">
                    <Lock className="w-3.5 h-3.5 text-zinc-400" />
                    <select
                      value={f.shareMode}
                      onChange={(e) =>
                        void handleUpdateShareMode(f.id, e.target.value as CloudFileRecord['shareMode'])
                      }
                      className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#111214] border border-white/10 text-xs text-white"
                    >
                      <option value="private">Private</option>
                      <option value="friends">Accepted Friends</option>
                      <option value="specific_users">Specific Users</option>
                    </select>
                    <input
                      type="text"
                      value={shareTargetInputs[f.id] || ''}
                      onChange={(e) =>
                        setShareTargetInputs((prev) => ({ ...prev, [f.id]: e.target.value }))
                      }
                      placeholder="Share with username or NXR-..."
                      className="flex-1 min-w-[160px] min-h-[34px] px-2.5 py-1 rounded-lg bg-[#111214] border border-white/10 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={() => void handleShareSpecific(f.id)}
                      className="min-h-[34px] px-3 py-1 rounded-lg bg-[#212329] border border-white/10 text-zinc-200 hover:text-white flex items-center gap-1 cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Share</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Shared With Me */}
        <section className="space-y-3">
          <h2 className="font-display font-bold text-sm text-white flex items-center gap-2">
            <Users className="w-4 h-4 text-[#6D5DF6]" />
            <span>Shared With Me</span>
          </h2>
          {sharedWithMe.length === 0 ? (
            <div className="p-5 rounded-xl bg-[#16171B] border border-white/[0.06] text-xs text-zinc-400">
              No files have been shared with you yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {sharedWithMe.map((f) => (
                <div
                  key={f.id}
                  className="p-4 rounded-xl bg-[#16171B] border border-white/[0.06] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white truncate">{f.fileName}</div>
                    <div className="text-[11px] text-zinc-400">
                      From {f.ownerUsername} · {formatBytes(f.sizeBytes)}
                    </div>
                  </div>
                  <a
                    href={resolveApiUrl(f.url)}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-1.5 rounded-lg bg-[#6D5DF6] text-white text-xs font-semibold shrink-0"
                  >
                    Open
                  </a>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
