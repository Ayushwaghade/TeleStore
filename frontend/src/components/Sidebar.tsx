import React from 'react';
import {
  File as FileIcon,
  Folder,
  Database,
  CheckCircle,
  LogOut,
  Plus,
  FolderPlus,
  Upload,
} from 'lucide-react';

interface SidebarProps {
  folders: any[];
  stats: {
    storageUsedBytes: number;
    storageLogicalBytes: number;
    savedBytes: number;
    fileCount: number;
  };
  percentUsed: number;
  activeTab: 'files' | 'trash' | 'storage';
  currentFolderId: string | null;
  setActiveTab: (tab: 'files' | 'trash' | 'storage') => void;
  setCurrentFolderId: (id: string | null) => void;
  onDeleteFolder: (id: string, e: React.MouseEvent) => void;
  onUploadClick: () => void;
  onCreateFolderClick: () => void;
  onLogout: () => void;
  formatBytes: (bytes: number) => string;
}

export default function Sidebar({
  folders,
  stats,
  percentUsed,
  activeTab,
  currentFolderId,
  setActiveTab,
  setCurrentFolderId,
  onDeleteFolder,
  onUploadClick,
  onCreateFolderClick,
  onLogout,
  formatBytes,
}: SidebarProps) {
  return (
    <aside className="fixed left-0 top-0 h-screen w-60 bg-[#f0f4f9] border-r border-[#e0e0e0] flex flex-col justify-between py-6 z-40 hidden md:flex">
      <div>
        {/* Brand/Logo */}
        <div className="px-5 pb-4 flex items-center gap-2">
          <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
            <rect x="2" y="2" width="12" height="12" rx="2" fill="#4285f4" />
            <rect x="18" y="2" width="12" height="12" rx="2" fill="#ea4335" />
            <rect x="2" y="18" width="12" height="12" rx="2" fill="#34a853" />
            <rect x="18" y="18" width="12" height="12" rx="2" fill="#fbbc04" />
          </svg>
          <span className="text-lg font-semibold text-[#202124]">TeleStore</span>
        </div>

        {/* Action Button: "+ New" */}
        <div className="px-4 mb-4 relative group">
          <button className="flex items-center gap-3 px-6 py-4 bg-white border border-[#dadce0] rounded-2xl shadow-sm text-sm font-semibold text-[#3c4043] hover:shadow-md hover:bg-[#f1f3f4] transition-all cursor-pointer">
            <Plus className="w-5 h-5 text-gd-blue" />
            <span>New</span>
          </button>
          {/* Dropdown overlay */}
          <div className="absolute left-4 top-14 w-48 bg-white border border-[#dadce0] rounded-lg shadow-lg opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto transition-opacity z-50 py-1">
            <button
              onClick={onCreateFolderClick}
              className="w-full flex items-center gap-2 px-4 py-2 text-sm text-[#3c4043] hover:bg-[#f1f3f4] text-left cursor-pointer"
            >
              <FolderPlus className="w-4 h-4 text-[#5f6368]" />
              <span>New folder</span>
            </button>
            <hr className="border-[#dadce0] my-1" />
            <button
              onClick={onUploadClick}
              className="w-full flex items-center gap-2 px-4 py-2 text-sm text-[#3c4043] hover:bg-[#f1f3f4] text-left cursor-pointer"
            >
              <Upload className="w-4 h-4 text-[#5f6368]" />
              <span>File upload</span>
            </button>
          </div>
        </div>

        {/* Primary Navigation links */}
        <nav className="flex flex-col px-3 gap-0.5">
          <button
            onClick={() => {
              setActiveTab('files');
              setCurrentFolderId(null);
            }}
            className={`flex items-center gap-3 px-4 py-2.5 rounded-full text-sm text-left transition-all cursor-pointer ${
              activeTab === 'files' && currentFolderId === null
                ? 'bg-[#d2e3fc] text-[#1967d2] font-medium'
                : 'text-[#444746] hover:bg-[#e4e7ea]'
            }`}
          >
            <FileIcon className="w-4 h-4" />
            <span>My Drive</span>
          </button>
          <div className="mt-3 px-4 text-[11px] font-medium text-[#5f6368] uppercase tracking-wider">
            Folders
          </div>
          <div className="max-h-52 overflow-y-auto mt-1 space-y-0.5">
            {folders.length === 0 ? (
              <span className="text-xs text-[#80868b] px-4 block py-1">
                No folders yet
              </span>
            ) : (
              folders.map((f) => (
                <button
                  key={f._id}
                  onClick={() => {
                    setActiveTab('files');
                    setCurrentFolderId(f._id);
                  }}
                  className={`w-full flex items-center justify-between px-4 py-2 rounded-full text-sm text-left truncate transition-colors ${
                    currentFolderId === f._id
                      ? 'bg-[#d2e3fc] text-[#1967d2] font-medium'
                      : 'text-[#444746] hover:bg-[#e4e7ea]'
                  }`}
                >
                  <div className="flex items-center gap-2 truncate">
                    <Folder className="w-4 h-4 text-[#f9ab00] flex-shrink-0" />
                    <span className="truncate">{f.name}</span>
                  </div>
                  <span
                    onClick={(e) => onDeleteFolder(f._id, e)}
                    className="text-[#80868b] hover:text-red-500 p-0.5 opacity-0 hover:opacity-100 ml-1 font-bold text-base line-height-none leading-none cursor-pointer"
                    title="Delete"
                  >
                    ×
                  </span>
                </button>
              ))
            )}
          </div>
        </nav>
      </div>

      {/* Info & storage telemetry widget */}
      <div className="px-3 flex flex-col gap-4">
        <div className="mx-2 p-4 rounded-xl border border-ts-outline bg-ts-surface-lowest">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-1.5 text-xs text-ts-text font-mono font-semibold">
              <Database className="w-3.5 h-3.5 text-ts-primary-light" />
              <span>Logical Quota</span>
            </div>
            <span className="text-xs font-mono text-ts-primary-light">
              {percentUsed}%
            </span>
          </div>

          {/* Gauge */}
          <div className="w-full bg-[#e8eaed] rounded-full h-2 mb-2 overflow-hidden">
            <div
              className="h-full rounded-full bg-[#1a73e8] transition-all duration-500"
              style={{ width: `${percentUsed}%` }}
            />
          </div>
          <p className="text-[11px] text-[#5f6368] mb-2 text-center">
            {formatBytes(stats.storageUsedBytes)} of 100 GB used
          </p>
          <div className="flex items-center gap-1 text-[10px] text-[#1e8e3e] bg-[#e6f4ea] py-1 px-2 rounded-full leading-tight">
            <CheckCircle className="w-3 h-3 flex-shrink-0" />
            <span>Saved {formatBytes(stats.savedBytes)}</span>
          </div>
        </div>

        <nav className="flex flex-col gap-1 border-t border-[#e0e0e0] pt-3">
          <button
            onClick={onLogout}
            className="flex items-center gap-3 px-4 py-2 rounded-full text-sm text-[#444746] hover:bg-[#e4e7ea] text-left transition-all cursor-pointer"
          >
            <LogOut className="w-4 h-4 text-[#5f6368]" />
            <span>Sign out</span>
          </button>
        </nav>
      </div>
    </aside>
  );
}
