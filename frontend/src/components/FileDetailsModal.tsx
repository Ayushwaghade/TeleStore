import React, { useState, useEffect, useRef } from 'react';
import { FileItem } from '../types';
import {
  X,
  FileText,
  Image as ImageIcon,
  Video,
  FileCode,
  Archive,
  File,
  Trash2,
  Edit2,
  FolderSymlink,
  Download,
  Copy,
  Check,
  ChevronLeft,
  ChevronRight,
  Info,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Share2,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { api } from '../services/api';

interface FileDetailsModalProps {
  files: FileItem[];
  initialIndex: number;
  onClose: () => void;
  onDelete: (id: string) => void;
  onRename: (id: string, newName: string) => void;
  onMove: (id: string, folderId: string | null) => void;
  onDownload: (file: FileItem) => void;
  onShare: (file: FileItem) => void;
  folders: Array<{ _id: string; name: string }>;
}

export default function FileDetailsModal({
  files,
  initialIndex,
  onClose,
  onDelete,
  onRename,
  onMove,
  onDownload,
  onShare,
  folders,
}: FileDetailsModalProps) {
  const [activeIndex, setActiveIndex] = useState(initialIndex);
  const [activeUrl, setActiveUrl] = useState<string | null>(null);
  const [previewText, setPreviewText] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [isRenaming, setIsRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState('');
  const [isMoving, setIsMoving] = useState(false);
  const [newFolderId, setNewFolderId] = useState<string>('root');
  const [copied, setCopied] = useState(false);
  const [showInfoPanel, setShowInfoPanel] = useState(false);

  // Zoom & Pan state
  const [zoom, setZoom] = useState(1);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const dragStartRef = useRef({ x: 0, y: 0 });

  // Gallery Refs
  const cacheRef = useRef<Map<string, string>>(new Map());
  const inflightRef = useRef<Set<string>>(new Set());
  const directionRef = useRef<1 | -1>(1);

  const activeFile = files[activeIndex];

  const isPreviewable = (mimeType: string) =>
    mimeType.startsWith('image/') ||
    mimeType.startsWith('video/') ||
    mimeType === 'application/pdf' ||
    mimeType.startsWith('text/') ||
    mimeType === 'application/json';

  const isPrefetchable = (mimeType: string) =>
    mimeType.startsWith('image/');

  const loadFile = async (fileId: string) => {
    if (cacheRef.current.has(fileId)) return;
    if (inflightRef.current.has(fileId)) return;

    inflightRef.current.add(fileId);

    try {
      const targetFile = files.find((f) => f.id === fileId);
      if (!targetFile) throw new Error('File not found');

      const isTextType = targetFile.mimeType.startsWith('text/') || 
                         targetFile.name.toLowerCase().endsWith('.json') ||
                         targetFile.name.toLowerCase().endsWith('.txt') ||
                         targetFile.name.toLowerCase().endsWith('.md');

      const response = await api.get(`/api/files/${fileId}/download`, {
        responseType: isTextType ? 'text' : 'blob'
      });

      if (isTextType) {
        const textContent = typeof response.data === 'string'
          ? response.data
          : JSON.stringify(response.data, null, 2);
        cacheRef.current.set(fileId, `text:${textContent}`);
      } else {
        const blob = new Blob([response.data], { type: targetFile.mimeType });
        const url = URL.createObjectURL(blob);
        cacheRef.current.set(fileId, url);
      }
    } catch (err) {
      console.error(`Failed to load file ${fileId}:`, err);
      cacheRef.current.set(fileId, 'error');
    } finally {
      inflightRef.current.delete(fileId);
    }
  };

  // Active file load & adjacent prefetch effect
  useEffect(() => {
    if (!activeFile) return;

    setError(null);
    setPreviewText(null);
    setZoom(1);
    setPanOffset({ x: 0, y: 0 });
    setIsPanning(false);

    const cachedVal = cacheRef.current.get(activeFile.id);

    if (cachedVal === 'error') {
      setError('Preview failed. Please download the file directly.');
      setActiveUrl(null);
      return;
    }

    if (cachedVal) {
      if (cachedVal.startsWith('text:')) {
        setPreviewText(cachedVal.substring(5));
        setActiveUrl(null);
      } else {
        setActiveUrl(cachedVal);
        setPreviewText(null);
      }
      setIsLoading(false);
    } else {
      setIsLoading(true);
      setActiveUrl(null);
      loadFile(activeFile.id).then(() => {
        const result = cacheRef.current.get(activeFile.id);
        if (result && result !== 'error') {
          if (result.startsWith('text:')) {
            setPreviewText(result.substring(5));
            setActiveUrl(null);
          } else {
            setActiveUrl(result);
            setPreviewText(null);
          }
        } else {
          setError('Preview failed. Please download the file directly.');
        }
        setIsLoading(false);
      });
    }

    // Prefetch adjacent files (images only)
    const prefetchTargets = [
      files[activeIndex - 1],
      files[activeIndex + 1]
    ].filter((f) => f && isPrefetchable(f.mimeType));

    prefetchTargets.forEach((f) => loadFile(f.id));
  }, [activeIndex, activeFile]);

  // Keyboard navigation bindings
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') navigate(1);
      if (e.key === 'ArrowLeft') navigate(-1);
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [activeIndex, files.length]);

  // Clean up Object URLs on unmount
  useEffect(() => {
    return () => {
      cacheRef.current.forEach((url) => {
        if (url && url !== 'error' && !url.startsWith('text:')) {
          URL.revokeObjectURL(url);
        }
      });
      cacheRef.current.clear();
      inflightRef.current.clear();
    };
  }, []);

  const navigate = (dir: 1 | -1) => {
    directionRef.current = dir;
    const next = activeIndex + dir;
    if (next >= 0 && next < files.length) {
      setActiveIndex(next);
      setIsRenaming(false);
      setIsMoving(false);
    }
  };

  const getIcon = () => {
    switch (activeFile.type) {
      case 'folder':
        return <File className="text-blue-400 w-6 h-6" />;
      case 'pdf':
        return <FileText className="text-rose-400 w-6 h-6" />;
      case 'image':
        return <ImageIcon className="text-emerald-400 w-6 h-6" />;
      case 'video':
        return <Video className="text-indigo-400 w-6 h-6" />;
      case 'code':
        return <FileCode className="text-blue-400 w-6 h-6" />;
      case 'zip':
        return <Archive className="text-amber-500 w-6 h-6" />;
      default:
        return <File className="text-neutral-400 w-6 h-6" />;
    }
  };

  const handleCopyChecksum = () => {
    navigator.clipboard.writeText(activeFile.checksum);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Zoom & Pan Mouse Events
  const handleZoomIn = () => {
    setZoom((prev) => Math.min(prev + 0.5, 4));
  };

  const handleZoomOut = () => {
    setZoom((prev) => {
      const next = Math.max(prev - 0.5, 1);
      if (next === 1) {
        setPanOffset({ x: 0, y: 0 });
      }
      return next;
    });
  };

  const handleResetZoom = () => {
    setZoom(1);
    setPanOffset({ x: 0, y: 0 });
  };

  const handleDoubleClick = () => {
    if (zoom === 1) {
      setZoom(2.5);
    } else {
      handleResetZoom();
    }
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLImageElement>) => {
    if (zoom > 1) {
      e.preventDefault();
      setIsPanning(true);
      dragStartRef.current = {
        x: e.clientX - panOffset.x,
        y: e.clientY - panOffset.y,
      };
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isPanning) {
      const newX = e.clientX - dragStartRef.current.x;
      const newY = e.clientY - dragStartRef.current.y;
      setPanOffset({ x: newX, y: newY });
    }
  };

  const handleMouseUp = () => {
    setIsPanning(false);
  };

  const startRename = () => {
    setRenameValue(activeFile.name);
    setIsRenaming(true);
  };

  const submitRename = (e: React.FormEvent) => {
    e.preventDefault();
    if (renameValue.trim() && renameValue.trim() !== activeFile.name) {
      onRename(activeFile.id, renameValue.trim());
    }
    setIsRenaming(false);
  };

  const startMove = () => {
    setNewFolderId('root');
    setIsMoving(true);
  };

  const submitMove = (e: React.FormEvent) => {
    e.preventDefault();
    const destFolderId = newFolderId === 'root' ? null : newFolderId;
    onMove(activeFile.id, destFolderId);
    setIsMoving(false);
  };

  const renderActiveMedia = () => {
    if (!activeFile) return null;

    if (!isPreviewable(activeFile.mimeType)) {
      return (
        <div className="flex flex-col items-center justify-center p-8 bg-neutral-900/50 rounded-2xl border border-neutral-800 text-center max-w-md w-full">
          <div className="p-4 rounded-full bg-neutral-800/80 mb-4 border border-neutral-700">
            {getIcon()}
          </div>
          <h3 className="text-white font-medium text-lg mb-2">{activeFile.name}</h3>
          <p className="text-neutral-400 text-sm mb-6">Preview is not supported for this file type.</p>
          <button
            onClick={() => onDownload(activeFile)}
            className="flex items-center gap-2 px-5 py-2.5 bg-gd-blue hover:bg-gd-blue-hover text-white rounded-full text-sm font-semibold transition-colors"
          >
            <Download className="w-4 h-4" />
            Download File
          </button>
        </div>
      );
    }

    if (isLoading) {
      return (
        <div className="flex flex-col items-center justify-center gap-3">
          <div className="w-10 h-10 border-3 border-gd-blue border-t-transparent rounded-full animate-spin"></div>
          <p className="text-neutral-400 font-medium text-sm animate-pulse">Retrieving payload from Telegram...</p>
        </div>
      );
    }

    if (error) {
      return (
        <div className="flex flex-col items-center justify-center p-8 bg-rose-950/20 rounded-2xl border border-rose-500/20 text-center max-w-md w-full">
          <p className="text-rose-400 text-sm font-medium mb-5">{error}</p>
          <button
            onClick={() => onDownload(activeFile)}
            className="flex items-center gap-2 px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-full text-sm font-semibold transition-colors"
          >
            <Download className="w-4 h-4" />
            Download Directly
          </button>
        </div>
      );
    }

    return (
      <div className="w-full h-full flex items-center justify-center p-4">
        {activeFile.type === 'image' && activeUrl && (
          <div
            className="relative overflow-hidden w-full h-full flex items-center justify-center cursor-default"
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
          >
            <img
              src={activeUrl}
              alt={activeFile.name}
              style={{
                transform: `translate(${panOffset.x}px, ${panOffset.y}px) scale(${zoom})`,
                transition: isPanning ? 'none' : 'transform 0.22s cubic-bezier(0.16, 1, 0.3, 1)',
                cursor: zoom > 1 ? (isPanning ? 'grabbing' : 'grab') : 'zoom-in',
                maxHeight: '82vh',
                maxWidth: '100%',
              }}
              onMouseDown={handleMouseDown}
              onDoubleClick={handleDoubleClick}
              className="object-contain rounded-lg shadow-2xl select-none"
              draggable={false}
            />
          </div>
        )}

        {activeFile.type === 'video' && activeUrl && (
          <div className="flex flex-col items-center max-h-[82vh] w-full max-w-4xl">
            {activeFile.rawSize > 50 * 1024 * 1024 && (
              <span className="text-[10px] text-amber-400 bg-amber-950/40 border border-amber-500/20 px-3 py-1 rounded-full mb-3 font-semibold tracking-wide">
                Large file: Decoding video stream...
              </span>
            )}
            <video
              controls
              autoPlay
              src={activeUrl}
              className="max-h-[75vh] w-full object-contain rounded-lg shadow-2xl"
            />
          </div>
        )}

        {activeFile.type === 'pdf' && activeUrl && (
          <div className="w-full max-w-4xl h-[78vh] flex flex-col gap-3">
            <embed
              src={`${activeUrl}#toolbar=0`}
              type="application/pdf"
              className="w-full h-full rounded-lg shadow-2xl bg-neutral-900"
            />
            <div className="flex justify-center">
              <a
                href={activeUrl}
                target="_blank"
                rel="noreferrer"
                className="text-xs bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-neutral-700 px-4 py-2 rounded-full font-medium transition-colors"
              >
                Open PDF in New Tab
              </a>
            </div>
          </div>
        )}

        {previewText !== null && (
          <pre className="font-mono text-xs leading-relaxed text-neutral-300 overflow-auto p-6 max-w-3xl w-full max-h-[75vh] select-text text-left bg-neutral-950/80 rounded-xl border border-neutral-800 shadow-2xl">
            <code>{previewText}</code>
          </pre>
        )}
      </div>
    );
  };

  return (
    <AnimatePresence>
      <div 
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 backdrop-blur-md select-none"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        {/* Top Control Bar Overlay */}
        <div className="absolute top-0 inset-x-0 h-18 bg-gradient-to-b from-black/85 to-transparent flex items-center justify-between px-6 z-30">
          {/* File Metadata Details */}
          <div className="flex items-center gap-4 overflow-hidden pr-4">
            <div className="p-2 rounded-lg bg-neutral-900 border border-neutral-800 text-neutral-300">
              {getIcon()}
            </div>
            <div className="min-w-0">
              {isRenaming ? (
                <form onSubmit={submitRename} className="flex gap-2">
                  <input
                    type="text"
                    className="bg-neutral-900 border border-gd-blue text-white px-3 py-1 rounded-lg text-sm outline-none focus:ring-2 focus:ring-gd-blue/50 min-w-[200px]"
                    value={renameValue}
                    onChange={(e) => setRenameValue(e.target.value)}
                    autoFocus
                  />
                  <button
                    type="submit"
                    className="bg-gd-blue text-white text-xs px-3 py-1 rounded-lg hover:bg-gd-blue-hover transition-colors font-semibold"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsRenaming(false)}
                    className="text-neutral-400 hover:text-white text-xs px-3 py-1 transition-colors"
                  >
                    Cancel
                  </button>
                </form>
              ) : (
                <h2
                  className="text-base font-semibold text-white truncate cursor-pointer hover:text-gd-blue flex items-center gap-2 group"
                  title="Click to rename"
                  onClick={startRename}
                >
                  <span>{activeFile.name}</span>
                  <Edit2 className="w-3.5 h-3.5 text-neutral-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                </h2>
              )}
              <div className="text-xs text-neutral-400 flex items-center gap-2 mt-0.5 font-medium">
                <span>{activeFile.size}</span>
                <span>•</span>
                <span>{activeFile.dateUploaded}</span>
              </div>
            </div>
          </div>

          {/* Action Toolbar buttons */}
          <div className="flex items-center gap-3">
            <button
              onClick={() => onDownload(activeFile)}
              className="p-2.5 rounded-full bg-neutral-900/60 hover:bg-neutral-800 text-neutral-300 hover:text-white border border-neutral-850 hover:border-neutral-700 transition-all cursor-pointer"
              title="Download file"
            >
              <Download className="w-5 h-5" />
            </button>

            <button
              onClick={() => onShare(activeFile)}
              className="p-2.5 rounded-full bg-neutral-900/60 hover:bg-neutral-800 text-neutral-300 hover:text-white border border-neutral-850 hover:border-neutral-700 transition-all cursor-pointer"
              title="Share file link"
            >
              <Share2 className="w-5 h-5" />
            </button>

            <button
              onClick={() => setShowInfoPanel(!showInfoPanel)}
              className={`p-2.5 rounded-full transition-all cursor-pointer border ${
                showInfoPanel 
                  ? "bg-gd-blue/20 text-gd-blue border-gd-blue/30" 
                  : "bg-neutral-900/60 hover:bg-neutral-800 text-neutral-300 hover:text-white border-neutral-850 hover:border-neutral-700"
              }`}
              title="File details"
            >
              <Info className="w-5 h-5" />
            </button>

            <div className="w-px h-6 bg-neutral-800"></div>

            <button
              onClick={onClose}
              className="p-2.5 rounded-full bg-neutral-900/60 hover:bg-neutral-800 text-neutral-300 hover:text-white border border-neutral-850 hover:border-neutral-700 transition-all cursor-pointer"
              title="Close gallery"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Gallery Slider Controls (Previous / Next Arrows) */}
        {activeIndex > 0 && (
          <button
            onClick={() => navigate(-1)}
            className="absolute left-6 z-30 p-3 rounded-full bg-neutral-900/70 hover:bg-neutral-800 text-neutral-400 hover:text-white border border-neutral-800 hover:border-neutral-700 transition-all cursor-pointer shadow-lg"
            title="Previous item"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
        )}

        {activeIndex < files.length - 1 && (
          <button
            onClick={() => navigate(1)}
            className="absolute right-6 z-30 p-3 rounded-full bg-neutral-900/70 hover:bg-neutral-800 text-neutral-400 hover:text-white border border-neutral-800 hover:border-neutral-700 transition-all cursor-pointer shadow-lg"
            title="Next item"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        )}

        {/* Centered Gallery content with slide animations */}
        <div className="w-full h-full flex items-center justify-center z-10 pt-16">
          <AnimatePresence mode="wait" custom={directionRef.current}>
            <motion.div
              key={activeFile.id}
              custom={directionRef.current}
              variants={{
                enter: (dir) => ({ x: dir * 180, opacity: 0, scale: 0.95 }),
                center: { x: 0, opacity: 1, scale: 1 },
                exit: (dir) => ({ x: dir * -180, opacity: 0, scale: 0.95 }),
              }}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.22, ease: 'easeOut' }}
              className="w-full h-full flex items-center justify-center p-8"
            >
              {renderActiveMedia()}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Bottom Page Indicator HUD */}
        <div className="absolute bottom-6 inset-x-0 flex justify-center z-30 pointer-events-none">
          <div className="bg-neutral-900/80 border border-neutral-800 px-4 py-1.5 rounded-full text-xs font-mono text-neutral-400 shadow-md">
            {activeIndex + 1} / {files.length}
          </div>
        </div>

        {/* Floating Zoom Controls for Images */}
        {activeFile.type === 'image' && activeUrl && (
          <div className="absolute bottom-16 inset-x-0 flex justify-center z-30">
            <div className="flex items-center gap-1 bg-neutral-900/90 border border-neutral-800 rounded-full py-1 px-2.5 shadow-xl backdrop-blur-sm">
              <button
                onClick={handleZoomOut}
                disabled={zoom === 1}
                className="p-1.5 text-neutral-400 hover:text-white disabled:opacity-40 disabled:hover:text-neutral-400 rounded-full hover:bg-neutral-850 transition-all cursor-pointer"
                title="Zoom Out"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <span className="text-[11px] font-mono text-neutral-300 font-semibold px-2 min-w-[44px] text-center select-none">
                {Math.round(zoom * 100)}%
              </span>
              <button
                onClick={handleZoomIn}
                disabled={zoom === 4}
                className="p-1.5 text-neutral-400 hover:text-white disabled:opacity-40 disabled:hover:text-neutral-400 rounded-full hover:bg-neutral-850 transition-all cursor-pointer"
                title="Zoom In"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              {zoom > 1 && (
                <>
                  <div className="w-px h-4 bg-neutral-800 mx-1"></div>
                  <button
                    onClick={handleResetZoom}
                    className="p-1.5 text-neutral-400 hover:text-white rounded-full hover:bg-neutral-850 transition-all cursor-pointer"
                    title="Reset Zoom"
                  >
                    <Maximize2 className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {/* Sliding Right-side Drawer for Advanced details */}
        <AnimatePresence>
          {showInfoPanel && (
            <motion.div
              initial={{ x: 320, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: 320, opacity: 0 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="absolute right-0 top-0 bottom-0 w-80 bg-neutral-950 border-l border-neutral-850 p-6 pt-22 z-20 flex flex-col gap-6 shadow-[0_0_24px_rgba(0,0,0,0.5)] overflow-y-auto text-left"
            >
              <div className="flex justify-between items-center">
                <h3 className="text-white font-semibold text-sm uppercase tracking-wider">File Metadata</h3>
                <button 
                  onClick={() => setShowInfoPanel(false)}
                  className="text-neutral-400 hover:text-white p-1 rounded-md transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Grid Metadata details list */}
              <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] font-bold text-neutral-500 uppercase tracking-widest">Name</span>
                  <span className="text-sm text-neutral-200 font-medium break-all">{activeFile.name}</span>
                </div>

                <div className="flex flex-col gap-1">
                  <span className="text-[10px] font-bold text-neutral-500 uppercase tracking-widest">File Size</span>
                  <span className="text-sm text-neutral-200 font-medium">{activeFile.size}</span>
                </div>

                <div className="flex flex-col gap-1">
                  <span className="text-[10px] font-bold text-neutral-500 uppercase tracking-widest">MIME Type</span>
                  <span className="text-xs font-mono text-neutral-350 bg-neutral-900 border border-neutral-800 px-2 py-1 rounded w-max select-text">
                    {activeFile.mimeType}
                  </span>
                </div>

                <div className="flex flex-col gap-1 font-mono">
                  <span className="text-[10px] font-bold text-neutral-500 uppercase tracking-widest">Location</span>
                  {isMoving ? (
                    <form onSubmit={submitMove} className="flex gap-2 mt-1">
                      <select
                        className="bg-neutral-900 border border-neutral-750 text-neutral-200 px-2 py-1 rounded text-xs outline-none focus:border-gd-blue w-full"
                        value={newFolderId}
                        onChange={(e) => setNewFolderId(e.target.value)}
                      >
                        <option value="root">/ (Root)</option>
                        {folders.map((f) => (
                          <option key={f._id} value={f._id}>
                            /{f.name}
                          </option>
                        ))}
                      </select>
                      <button
                        type="submit"
                        className="bg-gd-blue text-white text-xs px-3 py-1 rounded-md hover:bg-gd-blue-hover transition-colors font-semibold"
                      >
                        Move
                      </button>
                    </form>
                  ) : (
                    <span
                      className="text-xs text-neutral-300 flex items-center gap-1.5 cursor-pointer hover:text-gd-blue group"
                      onClick={startMove}
                      title="Click to move"
                    >
                      <FolderSymlink className="w-3.5 h-3.5 text-neutral-450" />
                      <span>{activeFile.location || '/ (Root)'}</span>
                      <Edit2 className="w-3 h-3 text-neutral-500 opacity-0 group-hover:opacity-100 transition-opacity ml-1" />
                    </span>
                  )}
                </div>

                <div className="flex flex-col gap-1">
                  <span className="text-[10px] font-bold text-neutral-500 uppercase tracking-widest">SHA-256 Checksum</span>
                  <div className="flex items-center gap-2 bg-neutral-900 p-2.5 rounded-lg border border-neutral-800 mt-1 select-none">
                    <code className="text-[10px] text-neutral-400 break-all flex-1 select-all font-mono leading-relaxed">
                      {activeFile.checksum || 'N/A'}
                    </code>
                    {activeFile.checksum && (
                      <button
                        onClick={handleCopyChecksum}
                        className="text-neutral-405 hover:text-white transition-colors p-1 rounded hover:bg-neutral-800 flex-shrink-0"
                        title="Copy hash"
                      >
                        {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Action Buttons panel */}
              <div className="mt-auto pt-6 border-t border-neutral-850 flex flex-col gap-2">
                <button
                  onClick={startRename}
                  className="w-full py-2 rounded-lg text-xs font-mono uppercase tracking-wider font-semibold text-neutral-250 bg-neutral-900 border border-neutral-800 hover:bg-neutral-800 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  Rename
                </button>
                
                <button
                  onClick={() => {
                    if (confirm(`Are you sure you want to permanently strip "${activeFile.name}" from TeleStore coordinates?`)) {
                      onDelete(activeFile.id);
                    }
                  }}
                  className="w-full py-2 rounded-lg text-xs font-mono uppercase tracking-wider font-semibold text-rose-400 bg-rose-950/20 border border-rose-900/30 hover:bg-rose-950/40 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete File
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </AnimatePresence>
  );
}
