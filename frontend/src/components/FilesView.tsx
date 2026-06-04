import React from 'react';
import { Folder, Trash2, Download, MoreHorizontal, FileText, FileCode, Archive, Video, Image as ImageIcon, File as FileIcon, Share2 } from 'lucide-react';
import { FileItem } from '../types';

interface FilesViewProps {
  files: FileItem[];
  folders: any[];
  currentFolderId: string | null;
  selectedIds: Set<string>;
  viewMode: 'list' | 'grid';
  setCurrentFolderId: (id: string | null) => void;
  handleDeleteFolder: (id: string, e: React.MouseEvent) => void;
  toggleSelectAll: () => void;
  toggleSelectId: (id: string, e: React.ChangeEvent<HTMLInputElement>) => void;
  setDetailedFile: (file: FileItem) => void;
  handleDownloadFile: (file: FileItem) => void;
  getFileIcon: (file: FileItem) => React.ReactNode;
  onShare: (file: FileItem) => void;
}

export default function FilesView({
  files,
  folders,
  currentFolderId,
  selectedIds,
  viewMode,
  setCurrentFolderId,
  handleDeleteFolder,
  toggleSelectAll,
  toggleSelectId,
  setDetailedFile,
  handleDownloadFile,
  getFileIcon,
  onShare,
}: FilesViewProps) {
  const currentSubfolders = folders.filter((f) => f.parentId === currentFolderId);

  return (
    <div className="flex-1 flex flex-col">
      {/* Rendering subfolders first */}
      {currentSubfolders.length > 0 && (
        <div className="mb-6">
          <span className="text-xs font-medium text-[#5f6368] block mb-2 select-none">
            Folders
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {currentSubfolders.map((folder) => (
              <div
                key={folder._id}
                onClick={() => setCurrentFolderId(folder._id)}
                className="flex items-center justify-between p-3 bg-white border border-[#e0e0e0] rounded-xl cursor-pointer hover:bg-[#f1f3f4] transition-colors group shadow-sm"
              >
                <div className="flex items-center gap-2 truncate">
                  <Folder className="text-[#f9ab00] w-5 h-5 flex-shrink-0" />
                  <span className="text-sm text-[#202124] truncate">
                    {folder.name}
                  </span>
                </div>
                <button
                  onClick={(e) => handleDeleteFolder(folder._id, e)}
                  className="text-[#80868b] hover:text-red-500 opacity-0 group-hover:opacity-100 p-0.5 transition-opacity cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Main assets view */}
      {viewMode === 'list' ? (
        <div className="bg-white border border-[#e0e0e0] rounded-xl overflow-hidden flex-1 flex flex-col shadow-sm">
          <div className="grid grid-cols-12 gap-4 px-4 py-3 border-b border-[#f1f3f4] bg-white text-xs font-medium text-[#5f6368] uppercase tracking-wide items-center select-none">
            <div className="col-span-6 md:col-span-5 flex items-center gap-3">
              <input
                type="checkbox"
                checked={files.length > 0 && selectedIds.size === files.length}
                onChange={toggleSelectAll}
                className="rounded border-[#dadce0] text-[#1a73e8] w-4 h-4 cursor-pointer"
              />
              <span>Name</span>
            </div>
            <div className="col-span-2 hidden md:flex items-center">Size</div>
            <div className="col-span-2 hidden md:flex items-center">Type</div>
            <div className="col-span-4 md:col-span-2 flex items-center">Modified</div>
            <div className="col-span-2 md:col-span-1"></div>
          </div>

          <div className="flex-col overflow-y-auto divide-y divide-[#f1f3f4] flex-1 min-h-[300px]">
            {files.length === 0 ? (
              <div className="text-center py-24 text-[#80868b] text-sm select-none">
                Drop files here to upload, or use the Upload button.
              </div>
            ) : (
              files.map((file) => {
                const isChecked = selectedIds.has(file.id);
                return (
                  <div
                    key={file.id}
                    onClick={() => setDetailedFile(file)}
                    className={`grid grid-cols-12 gap-4 px-4 py-3 hover:bg-[#f8f9fa] transition-colors group items-center cursor-pointer ${
                      isChecked ? 'bg-[#e8f0fe]' : ''
                    }`}
                  >
                    <div className="col-span-6 md:col-span-5 flex items-center gap-3 min-w-0">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={(e) => toggleSelectId(file.id, e)}
                        onClick={(e) => e.stopPropagation()}
                        className="rounded border-[#dadce0] text-[#1a73e8] w-4 h-4 transition-all opacity-0 group-hover:opacity-100 checked:opacity-100 cursor-pointer"
                      />
                      <div className="flex-shrink-0">{getFileIcon(file)}</div>
                      <span className="text-sm text-[#202124] truncate pr-2 font-medium">
                        {file.name}
                      </span>
                    </div>

                    <div className="col-span-2 hidden md:flex text-sm text-[#5f6368]">
                      {file.size}
                    </div>
                    <div className="col-span-2 hidden md:flex text-sm text-[#5f6368] capitalize">
                      {file.type}
                    </div>
                    <div className="col-span-4 md:col-span-2 flex text-sm text-[#5f6368]">
                      {file.dateUploaded}
                    </div>

                    <div className="col-span-2 md:col-span-1 flex justify-end opacity-0 group-hover:opacity-100 transition-opacity gap-0.5">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDownloadFile(file);
                        }}
                        className="text-[#5f6368] hover:text-[#202124] p-1.5 rounded-full hover:bg-[#f1f3f4] cursor-pointer"
                        title="Download"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onShare(file);
                        }}
                        className="text-[#5f6368] hover:text-[#202124] p-1.5 rounded-full hover:bg-[#f1f3f4] cursor-pointer"
                        title="Share"
                      >
                        <Share2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setDetailedFile(file);
                        }}
                        className="text-[#5f6368] hover:text-[#202124] p-1.5 rounded-full hover:bg-[#f1f3f4] cursor-pointer"
                        title="Details"
                      >
                        <MoreHorizontal className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4 flex-1 items-start min-h-[300px]">
          {files.length === 0 ? (
            <div className="col-span-full text-center py-24 text-[#80868b] text-sm select-none">
              No files here yet.
            </div>
          ) : (
            files.map((file) => {
              const isChecked = selectedIds.has(file.id);
              return (
                <div
                  key={file.id}
                  onClick={() => setDetailedFile(file)}
                  className={`relative group bg-white border rounded-xl p-3 cursor-pointer transition-all hover:shadow-md ${
                    isChecked
                      ? 'border-[#1a73e8] bg-[#e8f0fe]'
                      : 'border-[#e0e0e0]'
                  }`}
                >
                  <div className="absolute top-2 left-2 z-10 opacity-0 group-hover:opacity-100 focus-within:opacity-100">
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={(e) => toggleSelectId(file.id, e)}
                      onClick={(e) => e.stopPropagation()}
                      className="border-[#dadce0] text-[#1a73e8] w-4 h-4 rounded cursor-pointer"
                    />
                  </div>
                  <div className="absolute top-2 right-2 z-10 opacity-0 group-hover:opacity-100 focus-within:opacity-100">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onShare(file);
                      }}
                      className="bg-white border border-[#dadce0] p-1.5 rounded-full text-[#5f6368] hover:text-[#202124] hover:bg-[#f1f3f4] shadow-xs cursor-pointer transition-all"
                      title="Share link"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="aspect-square bg-[#f8f9fa] rounded-lg mb-3 flex items-center justify-center overflow-hidden border border-[#f1f3f4]">
                    {file.type === 'image' && file.thumbnailUrl ? (
                      <img
                        src={file.thumbnailUrl}
                        alt={file.name}
                        className="w-full h-full object-cover rounded-lg select-none"
                        loading="lazy"
                        draggable={false}
                      />
                    ) : (
                      <div className="flex items-center justify-center">
                        {file.type === 'pdf' && (
                          <FileText className="text-[#ea4335] w-10 h-10" />
                        )}
                        {file.type === 'code' && (
                          <FileCode className="text-[#4285f4] w-10 h-10" />
                        )}
                        {file.type === 'zip' && (
                          <Archive className="text-[#ff6d00] w-10 h-10" />
                        )}
                        {file.type === 'video' && (
                          <Video className="text-[#673ab7] w-10 h-10" />
                        )}
                        {file.type === 'image' && (
                          <ImageIcon className="text-[#0f9d58] w-10 h-10" />
                        )}
                        {!['pdf', 'code', 'zip', 'video', 'image'].includes(
                          file.type
                        ) && <FileIcon className="text-[#80868b] w-10 h-10" />}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <span className="text-sm font-semibold text-[#202124] truncate">
                      {file.name}
                    </span>
                    <span className="text-xs text-[#80868b]">
                      {file.size} · {file.dateUploaded}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
