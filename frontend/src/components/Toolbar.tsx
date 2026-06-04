import React from 'react';
import { List, Grid, Trash2, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface ToolbarProps {
  viewMode: 'list' | 'grid';
  setViewMode: (mode: 'list' | 'grid') => void;
  selectedIds: Set<string>;
  onBulkDelete: () => void;
  onClearSelection: () => void;
}

export default function Toolbar({
  viewMode,
  setViewMode,
  selectedIds,
  onBulkDelete,
  onClearSelection,
}: ToolbarProps) {
  return (
    <>
      {/* View mode toggle */}
      <div className="flex bg-white rounded-lg border border-[#dadce0] p-1 gap-0.5 w-max">
        <button
          onClick={() => setViewMode('list')}
          className={`p-1.5 rounded cursor-pointer transition-all ${
            viewMode === 'list'
              ? 'text-[#1a73e8] bg-[#e8f0fe]'
              : 'text-[#5f6368] hover:bg-[#f1f3f4]'
          }`}
          title="List view"
        >
          <List className="w-4 h-4" />
        </button>
        <button
          onClick={() => setViewMode('grid')}
          className={`p-1.5 rounded cursor-pointer transition-all ${
            viewMode === 'grid'
              ? 'text-[#1a73e8] bg-[#e8f0fe]'
              : 'text-[#5f6368] hover:bg-[#f1f3f4]'
          }`}
          title="Grid view"
        >
          <Grid className="w-4 h-4" />
        </button>
      </div>

      {/* Advanced sliding bulk action control bar */}
      <AnimatePresence>
        {selectedIds.size > 0 && (
          <motion.div
            initial={{ y: 100, opacity: 0, x: '-50%' }}
            animate={{ y: 0, opacity: 1, x: '-50%' }}
            exit={{ y: 100, opacity: 0, x: '-50%' }}
            transition={{ type: 'spring', stiffness: 260, damping: 20 }}
            className="fixed bottom-6 left-[calc(120px+50%)] bg-white border border-[#dadce0] rounded-full shadow-lg py-2.5 px-5 flex items-center gap-3 z-50"
          >
            <span className="text-[#1a73e8] text-sm font-medium">
              {selectedIds.size} selected
            </span>
            <div className="h-4 w-[1px] bg-[#dadce0]"></div>
            <button
              onClick={onBulkDelete}
              className="text-[#d93025] hover:text-red-700 text-sm flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>Delete</span>
            </button>
            <button
              onClick={onClearSelection}
              className="text-[#5f6368] hover:text-[#202124] p-1 rounded-full hover:bg-[#f1f3f4] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
