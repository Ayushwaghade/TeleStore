export interface FileItem {
  id: string;
  name: string;
  type: "folder" | "pdf" | "image" | "video" | "code" | "zip" | "other";
  size: string; // formatted size e.g. "2.4 MB" or "--"
  rawSize: number; // in bytes
  dateUploaded: string;
  mimeType: string;
  location: string;
  checksum: string;
  synced: boolean;
  isUploading?: boolean;
  uploadProgress?: number;
  thumbnailUrl?: string; // high fidelity unsplash thumbnail for images if any
}

export interface StorageStats {
  usedBytes: number; // in bytes or GB scaled
  totalBytes: number; // in bytes
  savedBytes: number; // deduplication saved in bytes
}

export type ViewMode = "list" | "grid";
export type ActiveTab = "files" | "folders" | "shared" | "settings";
