import React from 'react';
import { ChevronRight } from 'lucide-react';

interface BreadcrumbsProps {
  folders: any[];
  currentFolderId: string | null;
  setCurrentFolderId: (id: string | null) => void;
  setSearchQuery?: (q: string) => void;
}

export default function Breadcrumbs({
  folders,
  currentFolderId,
  setCurrentFolderId,
  setSearchQuery,
}: BreadcrumbsProps) {
  // Compute breadcrumbs path
  const getBreadcrumbs = () => {
    const crumbs: any[] = [];
    let activeId = currentFolderId;

    while (activeId) {
      const folder = folders.find((f) => f._id === activeId);
      if (folder) {
        crumbs.unshift(folder);
        activeId = folder.parentId;
      } else {
        break;
      }
    }
    return crumbs;
  };

  const breadcrumbs = getBreadcrumbs();

  return (
    <div className="hidden md:flex items-center gap-2 text-xs font-mono text-[#5f6368]">
      <button
        onClick={() => {
          setCurrentFolderId(null);
          if (setSearchQuery) setSearchQuery('');
        }}
        className="hover:text-[#1a73e8] transition-colors cursor-pointer"
      >
        Root
      </button>
      {breadcrumbs.map((crumb) => (
        <React.Fragment key={crumb._id}>
          <ChevronRight className="w-3.5 h-3.5 text-[#5f6368]" />
          <button
            onClick={() => setCurrentFolderId(crumb._id)}
            className="hover:text-[#1a73e8] transition-colors cursor-pointer text-[#1a73e8] font-bold"
          >
            {crumb.name}
          </button>
        </React.Fragment>
      ))}
    </div>
  );
}
