import React from 'react';
import { Cloud, Search, X, Upload, FolderPlus, RefreshCw } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { FileItem } from '../types';
import Breadcrumbs from './Breadcrumbs';

interface TopbarProps {
  userEmail: string;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  searchSuggestions: FileItem[];
  showSearchSuggestions: boolean;
  setShowSearchSuggestions: (show: boolean) => void;
  setDetailedFile: (file: FileItem) => void;
  folders: any[];
  currentFolderId: string | null;
  setCurrentFolderId: (id: string | null) => void;
  onUploadClick: () => void;
  onCreateFolderClick: () => void;
  refreshData: () => void;
  getFileIcon: (file: FileItem) => React.ReactNode;
}

export default function Topbar({
  userEmail,
  searchQuery,
  setSearchQuery,
  searchSuggestions,
  showSearchSuggestions,
  setShowSearchSuggestions,
  setDetailedFile,
  folders,
  currentFolderId,
  setCurrentFolderId,
  onUploadClick,
  onCreateFolderClick,
  refreshData,
  getFileIcon,
}: TopbarProps) {
  return (
    <header className="bg-white border-b border-[#e0e0e0] fixed top-0 right-0 w-full md:w-[calc(100%-240px)] h-16 px-6 z-35 flex items-center justify-between">
      {/* Breadcrumbs or brand for mobile */}
      <div className="flex items-center gap-4 flex-1">
        <div className="md:hidden flex items-center gap-2">
          <Cloud className="text-gd-blue w-6 h-6 animate-pulse" />
          <span className="font-bold text-[#202124] tracking-wider">TeleStore</span>
        </div>

        <Breadcrumbs
          folders={folders}
          currentFolderId={currentFolderId}
          setCurrentFolderId={setCurrentFolderId}
          setSearchQuery={setSearchQuery}
        />

        {/* Drive-style search bar */}
        <div className="relative w-full max-w-lg ml-4 mr-2">
          <div className="relative flex items-center bg-[#f1f3f4] rounded-full focus-within:bg-white focus-within:shadow-md focus-within:ring-0 border border-transparent focus-within:border-[#dfe1e5] transition-all">
            <Search className="text-[#5f6368] w-4 h-4 ml-4" />
            <input
              type="text"
              placeholder="Search in Drive"
              className="w-full bg-transparent border-none text-[#202124] text-sm focus:ring-0 py-3 px-3 outline-none placeholder:text-[#5f6368]"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => setShowSearchSuggestions(true)}
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="text-[#5f6368] hover:text-[#202124] mr-3 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Autocomplete suggestions dropdown */}
          <AnimatePresence>
            {showSearchSuggestions && searchSuggestions.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                className="absolute top-full left-0 w-full mt-2 bg-white border border-[#dadce0] rounded-lg shadow-2xl z-50 overflow-hidden max-h-60 overflow-y-auto text-left"
              >
                <div className="p-2 border-b border-[#e8eaed] bg-[#f8fafd] text-[10px] font-mono font-semibold tracking-wider text-[#5f6368] flex justify-between uppercase">
                  <span>Matches ({searchSuggestions.length})</span>
                  <span>Size</span>
                </div>
                <ul>
                  {searchSuggestions.map((file) => (
                    <li
                      key={file.id}
                      onClick={() => {
                        setDetailedFile(file);
                        setShowSearchSuggestions(false);
                        setSearchQuery('');
                      }}
                      className="px-4 py-2 hover:bg-[#f1f3f4] cursor-pointer flex items-center justify-between border-b border-[#e8eaed]"
                    >
                      <div className="flex items-center gap-3">
                        {getFileIcon(file)}
                        <div className="flex flex-col min-w-0">
                          <span className="text-xs text-[#202124] font-medium truncate max-w-[240px]">
                            {file.name}
                          </span>
                          <span className="text-[10px] text-[#5f6368] truncate">
                            {file.location || 'Root'}
                          </span>
                        </div>
                      </div>
                      <span className="text-[10px] font-mono text-[#5f6368]">
                        {file.size}
                      </span>
                    </li>
                  ))}
                </ul>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Header right actions */}
      <div className="flex items-center gap-2">
        <button
          onClick={onUploadClick}
          className="flex items-center gap-2 bg-white hover:bg-[#f1f3f4] text-[#202124] border border-[#dadce0] text-sm font-medium py-2 px-4 rounded-full shadow-sm transition-colors cursor-pointer"
        >
          <Upload className="w-4 h-4 text-gd-blue" />
          <span>Upload</span>
        </button>
        <button
          onClick={onCreateFolderClick}
          className="flex items-center gap-2 bg-white hover:bg-[#f1f3f4] text-[#202124] border border-[#dadce0] text-sm font-medium py-2 px-4 rounded-full shadow-sm transition-colors cursor-pointer"
        >
          <FolderPlus className="w-4 h-4 text-gd-blue" />
          <span>New folder</span>
        </button>
        <button
          onClick={refreshData}
          className="p-2 text-[#5f6368] hover:bg-[#f1f3f4] rounded-full transition-all cursor-pointer"
          title="Refresh"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
        <button
          onClick={() => alert(`Signed in as: ${userEmail}`)}
          className="w-9 h-9 rounded-full bg-gd-blue flex items-center justify-center text-white font-semibold text-sm cursor-pointer hover:opacity-90 transition-opacity"
        >
          {userEmail.substring(0, 1).toUpperCase()}
        </button>
      </div>
    </header>
  );
}
