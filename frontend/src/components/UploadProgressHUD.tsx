import React from 'react';
import { Upload, ChevronDown, ChevronUp } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface UploadProgressHUDProps {
  uploadFileName: string;
  uploadFileSize: string;
  uploadProgress: number | null;
  uploadRate: string;
  uploadQueue: { current: number; total: number } | null;
  isUploadPanelExpanded: boolean;
  setIsUploadPanelExpanded: (expanded: boolean) => void;
}

export default function UploadProgressHUD({
  uploadFileName,
  uploadFileSize,
  uploadProgress,
  uploadRate,
  uploadQueue,
  isUploadPanelExpanded,
  setIsUploadPanelExpanded,
}: UploadProgressHUDProps) {
  return (
    <AnimatePresence>
      {uploadProgress !== null && (
        <motion.div
          initial={{ opacity: 0, scale: 0.9, y: 50 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.9, y: 50 }}
          className="fixed bottom-14 right-6 w-80 bg-white border border-[#dadce0] rounded-xl shadow-lg z-45 overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-[#f1f3f4] flex items-center justify-between">
            <span className="text-sm font-medium text-[#202124] flex items-center gap-1.5">
              <Upload className="w-4 h-4 text-[#1a73e8]" />
              <span>Uploading</span>
              {uploadQueue && uploadQueue.total > 1 && (
                <span className="text-xs font-normal text-[#1a73e8] bg-[#e8f0fe] px-1.5 py-0.5 rounded-full">
                  {uploadQueue.current}/{uploadQueue.total}
                </span>
              )}
            </span>
            <div className="flex gap-1">
              <button
                onClick={() => setIsUploadPanelExpanded(!isUploadPanelExpanded)}
                className="p-1 text-[#5f6368] hover:text-[#202124] hover:bg-[#f1f3f4] rounded cursor-pointer"
              >
                {isUploadPanelExpanded ? (
                  <ChevronDown className="w-4 h-4" />
                ) : (
                  <ChevronUp className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {/* Expandable details */}
          <AnimatePresence>
            {isUploadPanelExpanded && (
              <motion.div
                initial={{ height: 0 }}
                animate={{ height: 'auto' }}
                exit={{ height: 0 }}
                className="p-4 flex flex-col gap-3 overflow-hidden bg-white"
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3 min-w-0">
                    <Upload className="text-[#1a73e8] w-4 h-4 flex-shrink-0" />
                    <div className="flex flex-col min-w-0">
                      <span className="text-sm font-medium text-[#202124] truncate max-w-[200px]">
                        {uploadFileName}
                      </span>
                      <span className="text-xs text-[#5f6368] mt-0.5">
                        {uploadRate}
                      </span>
                    </div>
                  </div>
                  {uploadQueue && uploadQueue.total > 1 && (
                    <span className="text-xs text-[#5f6368] flex-shrink-0 ml-2 mt-0.5">
                      {uploadQueue.current} of {uploadQueue.total}
                    </span>
                  )}
                </div>

                <div className="w-full bg-[#e8eaed] rounded-full h-1.5 overflow-hidden">
                  <div
                    className="bg-[#1a73e8] h-full rounded-full transition-all duration-300 progress-pulse"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
                <div className="flex justify-between items-center text-xs text-[#5f6368] mt-1">
                  <span>{uploadFileSize}</span>
                  <span>Uploading...</span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
