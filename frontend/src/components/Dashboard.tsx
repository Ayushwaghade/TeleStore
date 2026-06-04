import React, { useState, useRef, useEffect } from "react";
import { FileItem, ViewMode, ActiveTab } from "../types";
import {
  Cloud,
  Upload,
  Folder,
  FileText,
  Image as ImageIcon,
  Video,
  FileCode,
  Archive,
  File as FileIcon,
  CloudLightning,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import FileDetailsModal from "./FileDetailsModal";
import ShareModal from "./ShareModal";
import { filesApi, foldersApi, statsApi, searchApi } from "../services/api";

import Sidebar from "./Sidebar";
import Topbar from "./Topbar";
import Toolbar from "./Toolbar";
import UploadProgressHUD from "./UploadProgressHUD";
import FilesView from "./FilesView";

interface DashboardProps {
  userEmail: string;
  onLogout: () => void;
}

const formatBytes = (bytes: number) => {
  if (bytes === 0) return "0 Bytes";
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
};

export default function Dashboard({ userEmail, onLogout }: DashboardProps) {
  const [files, setFiles] = useState<FileItem[]>([]);
  const [folders, setFolders] = useState<any[]>([]);
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [activeTab, setActiveTab] = useState<ActiveTab>("files");
  const [searchQuery, setSearchQuery] = useState("");
  const [showSearchSuggestions, setShowSearchSuggestions] = useState(false);
  const [searchSuggestions, setSearchSuggestions] = useState<FileItem[]>([]);
  const [showNotification, setShowNotification] = useState<string | null>(null);
  
  // Modal detail focus
  const [detailedFile, setDetailedFile] = useState<FileItem | null>(null);
  const [sharingFile, setSharingFile] = useState<FileItem | null>(null);

  // Upload Real State
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadFileName, setUploadFileName] = useState("");
  const [uploadFileSize, setUploadFileSize] = useState("");
  const [uploadRate, setUploadRate] = useState("");
  const [isUploadPanelExpanded, setIsUploadPanelExpanded] = useState(true);
  const [uploadQueue, setUploadQueue] = useState<{ current: number; total: number } | null>(null);
  const isUploadingRef = useRef(false);

  // Drag and Drop simulation overlay
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Storage Stats State
  const [stats, setStats] = useState({
    storageUsedBytes: 0,
    storageLogicalBytes: 0,
    savedBytes: 0,
    fileCount: 0
  });

  const percentUsed = Math.min(
    100,
    Math.round((stats.storageUsedBytes / (100 * 1024 * 1024 * 1024)) * 100)
  );

  // Load backend files, folders, and stats
  const refreshData = async () => {
    try {
      // 1. Fetch folders
      const foldersList = await foldersApi.list();
      setFolders(foldersList);

      // 2. Fetch files for current folder
      const filesRes = await filesApi.list(currentFolderId);
      const mappedFiles = filesRes.files.map((file: any) => {
        let type: "folder" | "pdf" | "image" | "video" | "code" | "zip" | "other" = "other";
        const name = file.originalName.toLowerCase();
        if (name.endsWith(".pdf")) type = "pdf";
        else if (/\.(png|jpe?g|gif|svg|webp)$/.test(name)) type = "image";
        else if (/\.(mp4|mkv|mov|avi|webm)$/.test(name)) type = "video";
        else if (/\.(json|js|ts|tsx|html|css|py|go|java|cpp|c|sh)$/.test(name)) type = "code";
        else if (/\.(zip|tar|gz|rar|7z)$/.test(name)) type = "zip";

        const parentFolder = foldersList.find((f: any) => f._id === file.folderId);
        const location = parentFolder ? `/${parentFolder.name}` : "/";

        return {
          id: file._id,
          name: file.originalName,
          type,
          size: formatBytes(file.sizeBytes),
          rawSize: file.sizeBytes,
          dateUploaded: new Date(file.createdAt).toLocaleDateString(),
          mimeType: file.mimeType || "application/octet-stream",
          location,
          checksum: file.sha256Hash,
          synced: true,
          thumbnailUrl: file.thumbnailBase64
        };
      });
      setFiles(mappedFiles);

      // 3. Fetch storage stats
      const statsRes = await statsApi.get();
      setStats(statsRes);
    } catch (err) {
      console.error(err);
      showToast("Telemetry failure: Failed to fetch backend metrics.");
    }
  };

  useEffect(() => {
    refreshData();
  }, [currentFolderId]);

  // Reactive autocomplete search suggestions
  useEffect(() => {
    const fetchSearchSuggestions = async () => {
      if (searchQuery.trim().length > 1) {
        try {
          const results = await searchApi.search(searchQuery);
          const mapped = results.map((file: any) => {
            return {
              id: file._id,
              name: file.originalName,
              type: file.originalName.endsWith(".pdf") ? "pdf" : "other",
              size: formatBytes(file.sizeBytes),
              rawSize: file.sizeBytes,
              dateUploaded: new Date(file.createdAt).toLocaleDateString(),
              mimeType: file.mimeType || "application/octet-stream",
              location: file.folderId ? "Subfolder" : "/",
              checksum: file.sha256Hash,
              synced: true,
              thumbnailUrl: file.thumbnailBase64
            };
          });
          setSearchSuggestions(mapped);
          setShowSearchSuggestions(true);
        } catch (err) {
          console.error(err);
        }
      } else {
        setShowSearchSuggestions(false);
      }
    };

    const timer = setTimeout(fetchSearchSuggestions, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const showToast = (message: string) => {
    setShowNotification(message);
    setTimeout(() => {
      setShowNotification(null);
    }, 4000);
  };

  // Upload a single file (internal — called by the queue processor)
  const uploadSingleFile = async (file: File): Promise<void> => {
    setUploadFileName(file.name);
    setUploadFileSize(formatBytes(file.size));
    setUploadProgress(5);
    setUploadRate("Preparing...");

    const res = await filesApi.upload(file, currentFolderId, (prog) => {
      setUploadProgress(prog);
      if (prog < 15) setUploadRate("Hashing...");
      else if (prog < 90) setUploadRate(`Uploading... ${prog}%`);
      else setUploadRate("Finalizing...");
    });

    if (res.status === "duplicate") {
      showToast(`"${file.name}" linked via deduplication.`);
    } else {
      showToast(`"${file.name}" uploaded successfully.`);
    }
  };

  // Processes an array of files one-by-one
  const handleFileUpload = async (fileList: FileList | File[]) => {
    if (isUploadingRef.current) {
      showToast("An upload is already in progress. Please wait.");
      return;
    }

    const files = Array.from(fileList);
    if (files.length === 0) return;

    isUploadingRef.current = true;
    setIsUploadPanelExpanded(true);
    setUploadQueue({ current: 0, total: files.length });

    let successCount = 0;
    let failCount = 0;

    for (let i = 0; i < files.length; i++) {
      setUploadQueue({ current: i + 1, total: files.length });
      try {
        await uploadSingleFile(files[i]);
        successCount++;
      } catch (err: any) {
        console.error(err);
        failCount++;
        showToast(`Failed to upload "${files[i].name}": ${err.response?.data?.error || err.message}`);
      }
    }

    setUploadProgress(null);
    setUploadQueue(null);
    isUploadingRef.current = false;
    refreshData();

    if (files.length > 1) {
      showToast(`Done: ${successCount} uploaded${failCount > 0 ? `, ${failCount} failed` : ''}.`);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFileUpload(e.dataTransfer.files);
    }
  };

  // Selection handlers
  const toggleSelectAll = () => {
    if (selectedIds.size === files.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(files.map((f) => f.id)));
    }
  };

  const toggleSelectId = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const nextSet = new Set(selectedIds);
    if (nextSet.has(id)) {
      nextSet.delete(id);
    } else {
      nextSet.add(id);
    }
    setSelectedIds(nextSet);
  };

  // Delete handlers
  const handleDeleteFile = async (id: string) => {
    try {
      await filesApi.deletePermanent(id);
      showToast("File permanently purged from Telegram and DB.");
      setDetailedFile(null);
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      refreshData();
    } catch (err: any) {
      showToast("Failed to delete file.");
    }
  };

  const handleBulkDelete = async () => {
    if (confirm(`Purge all ${selectedIds.size} selected coordinates from TeleStore permanently?`)) {
      try {
        for (const id of selectedIds) {
          await filesApi.deletePermanent(id);
        }
        showToast(`Purged ${selectedIds.size} files successfully.`);
        setSelectedIds(new Set());
        refreshData();
      } catch (err) {
        showToast("Error processing bulk deletion.");
      }
    }
  };

  const handleRenameFile = async (id: string, newName: string) => {
    try {
      await filesApi.update(id, { originalName: newName });
      showToast("File renamed successfully.");
      setDetailedFile(null);
      refreshData();
    } catch (err) {
      showToast("Rename failed.");
    }
  };

  const handleMoveFile = async (id: string, destFolderId: string | null) => {
    try {
      await filesApi.update(id, { folderId: destFolderId });
      showToast("File coordinate relocated.");
      setDetailedFile(null);
      refreshData();
    } catch (err) {
      showToast("Failed to relocate file.");
    }
  };

  const handleDownloadFile = async (fileItem: FileItem) => {
    showToast(`Initiating direct payload decrypt for "${fileItem.name}"...`);
    try {
      await filesApi.download(fileItem.id, fileItem.name, fileItem.mimeType);
      showToast("Download completed successfully.");
    } catch (err) {
      showToast("Failed to download file payload.");
    }
  };

  // Folder actions
  const handleCreateFolder = async () => {
    const name = prompt("Enter folder name:");
    if (name && name.trim()) {
      try {
        await foldersApi.create(name.trim(), currentFolderId);
        showToast(`Created folder "${name}"`);
        refreshData();
      } catch (err: any) {
        showToast("Failed to create folder: " + (err.response?.data?.error || err.message));
      }
    }
  };

  const handleDeleteFolder = async (folderId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirm("Delete folder? Subfolders and files inside will revert back to root.")) {
      try {
        await foldersApi.delete(folderId);
        showToast("Folder deleted successfully.");
        if (currentFolderId === folderId) {
          setCurrentFolderId(null);
        }
        refreshData();
      } catch (err) {
        showToast("Failed to delete folder.");
      }
    }
  };

  const getFileIcon = (file: FileItem) => {
    switch (file.type) {
      case "folder":
        return <Folder className="text-indigo-400 w-5 h-5 fill-indigo-400/20" />;
      case "pdf":
        return <FileText className="text-rose-400 w-5 h-5" />;
      case "image":
        return <ImageIcon className="text-emerald-400 w-5 h-5" />;
      case "video":
        return <Video className="text-indigo-400 w-5 h-5" />;
      case "code":
        return <FileCode className="text-blue-400 w-5 h-5" />;
      case "zip":
        return <Archive className="text-amber-500 w-5 h-5" />;
      default:
        return <FileIcon className="text-neutral-400 w-5 h-5" />;
    }
  };

  // Find subfolders under the current parent folder
  const currentSubfolders = folders.filter((f) => f.parentId === currentFolderId);

  // Active breadcrumbs path walk tracker
  const getBreadcrumbs = () => {
    if (!currentFolderId) return [];
    const crumbs = [];
    let current = folders.find((f) => f._id === currentFolderId);
    while (current) {
      crumbs.unshift(current);
      current = folders.find((f) => f._id === current.parentId);
    }
    return crumbs;
  };

  const breadcrumbs = getBreadcrumbs();

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="min-h-screen flex flex-col relative bg-[#f8fafd] text-[#202124]"
    >
      <input
        type="file"
        ref={fileInputRef}
        multiple
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            handleFileUpload(e.target.files);
            e.target.value = ''; // reset so same files can be re-selected
          }
        }}
        className="hidden"
      />

      {/* Toast notifications */}
      <AnimatePresence>
        {showNotification && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 bg-[#323232] text-white rounded-lg py-3 px-5 text-sm flex items-center gap-2 shadow-xl"
          >
            <CloudLightning className="animate-bounce w-4 h-4 text-ts-primary-light" />
            <span>{showNotification}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Drag & Drop Overlay */}
      <AnimatePresence>
        {isDragging && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-50 p-6 bg-[#030712]/90 backdrop-blur-sm pointer-events-none"
          >
            <div className="w-full h-full border-2 border-dashed border-ts-primary rounded-xl bg-ts-primary-light/10 flex flex-col items-center justify-center gap-4 transition-colors">
              <div className="w-16 h-16 bg-ts-primary/20 rounded-full flex items-center justify-center border border-ts-primary">
                <Upload className="w-10 h-10 text-ts-primary-light animate-pulse" />
              </div>
              <h3 className="text-xl font-semibold text-ts-text">Drop files to upload instantly</h3>
              <p className="text-xs text-ts-text-muted">Files will flow directly through memory to Telegram.</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Sidebar Navigation */}
      <Sidebar
        folders={folders}
        stats={stats}
        percentUsed={percentUsed}
        activeTab={activeTab}
        currentFolderId={currentFolderId}
        setActiveTab={setActiveTab}
        setCurrentFolderId={setCurrentFolderId}
        onDeleteFolder={handleDeleteFolder}
        onUploadClick={() => fileInputRef.current?.click()}
        onCreateFolderClick={handleCreateFolder}
        onLogout={onLogout}
        formatBytes={formatBytes}
      />

      {/* Main dashboard content workspace */}
      <main className="flex-1 md:ml-60 pt-16 pb-12 relative flex flex-col">
        {/* Top Navigation Bar */}
        <Topbar
          userEmail={userEmail}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          searchSuggestions={searchSuggestions}
          showSearchSuggestions={showSearchSuggestions}
          setShowSearchSuggestions={setShowSearchSuggestions}
          setDetailedFile={setDetailedFile}
          folders={folders}
          currentFolderId={currentFolderId}
          setCurrentFolderId={setCurrentFolderId}
          onUploadClick={() => fileInputRef.current?.click()}
          onCreateFolderClick={handleCreateFolder}
          refreshData={refreshData}
          getFileIcon={getFileIcon}
        />

        {/* Dashboard inner layout panel */}
        <div className="px-6 py-6 flex-1 flex flex-col max-w-[1600px] w-full mx-auto mt-2">
          {/* Page section Title & view modifiers */}
          <div className="flex justify-between items-center mb-4">
            <div>
              <h2 className="text-xl font-medium text-[#202124]">
                {currentFolderId ? folders.find((f) => f._id === currentFolderId)?.name : "My Drive"}
              </h2>
              <p className="text-xs text-[#5f6368] mt-0.5">
                {files.length} files · {currentSubfolders.length} folders
              </p>
            </div>

            <Toolbar
              viewMode={viewMode}
              setViewMode={setViewMode}
              selectedIds={selectedIds}
              onBulkDelete={handleBulkDelete}
              onClearSelection={() => setSelectedIds(new Set())}
            />
          </div>

          <FilesView
            files={files}
            folders={folders}
            currentFolderId={currentFolderId}
            selectedIds={selectedIds}
            viewMode={viewMode}
            setCurrentFolderId={setCurrentFolderId}
            handleDeleteFolder={handleDeleteFolder}
            toggleSelectAll={toggleSelectAll}
            toggleSelectId={(id) => toggleSelectId(id)}
            setDetailedFile={setDetailedFile}
            handleDownloadFile={handleDownloadFile}
            getFileIcon={getFileIcon}
            onShare={setSharingFile}
          />
        </div>
      </main>

      <UploadProgressHUD
        uploadFileName={uploadFileName}
        uploadFileSize={uploadFileSize}
        uploadProgress={uploadProgress}
        uploadRate={uploadRate}
        uploadQueue={uploadQueue}
        isUploadPanelExpanded={isUploadPanelExpanded}
        setIsUploadPanelExpanded={setIsUploadPanelExpanded}
      />

      <footer className="bg-white border-t border-[#e0e0e0] fixed bottom-0 right-0 w-full md:w-[calc(100%-240px)] flex justify-between items-center px-6 py-2.5 z-30">
        <span className="text-xs text-[#80868b]">© 2026 TeleStore Drive</span>
        <span className="text-xs text-[#80868b]">Powered by Telegram MTProto</span>
      </footer>

      {/* Details modal */}
      {detailedFile && (
        <FileDetailsModal
          files={files}
          initialIndex={files.findIndex((f) => f.id === detailedFile.id)}
          onClose={() => setDetailedFile(null)}
          onDelete={handleDeleteFile}
          onRename={handleRenameFile}
          onMove={handleMoveFile}
          onDownload={handleDownloadFile}
          onShare={setSharingFile}
          folders={folders}
        />
      )}

      {/* Share Modal */}
      {sharingFile && (
        <ShareModal
          file={sharingFile}
          onClose={() => setSharingFile(null)}
        />
      )}
    </div>
  );
}
