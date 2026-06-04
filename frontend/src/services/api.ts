import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

export const api = axios.create({
  baseURL: API_URL,
});

// Request interceptor to attach JWT token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('accessToken');
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor to handle token refresh automatically
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;
      const refreshToken = localStorage.getItem('refreshToken');
      if (refreshToken) {
        try {
          // Use fresh axios instance to avoid loops
          const res = await axios.post(`${API_URL}/api/auth/refresh`, { refreshToken });
          const newAccessToken = res.data.accessToken;
          localStorage.setItem('accessToken', newAccessToken);
          
          if (originalRequest.headers) {
            originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
          }
          return api(originalRequest);
        } catch (refreshError) {
          // Refresh token expired or invalid, log out
          localStorage.clear();
          window.location.reload();
        }
      }
    }
    return Promise.reject(error);
  }
);

// Helper to compute SHA-256 of a file in browser
export async function calculateSHA256(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const buffer = e.target?.result as ArrayBuffer;
        const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
        const hashArray = Array.from(new Uint8Array(hashBuffer));
        const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
        resolve(hashHex);
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = (err) => reject(err);
    reader.readAsArrayBuffer(file);
  });
}

// Helper to generate a low-resolution compressed JPEG thumbnail in the browser
export async function generateThumbnail(file: File): Promise<string | null> {
  if (!file.type.startsWith('image/')) return null;

  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.src = url;

    img.onload = () => {
      try {
        const maxDim = 120;
        let width = img.width;
        let height = img.height;

        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(url);
          resolve(null);
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.6);
        URL.revokeObjectURL(url);
        resolve(dataUrl);
      } catch (err) {
        console.error('Thumbnail generation failed:', err);
        URL.revokeObjectURL(url);
        resolve(null);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
  });
}

// Authentication API
export const authApi = {
  async register(email: string, password: string) {
    const res = await api.post('/api/auth/register', { email, password });
    const { accessToken, refreshToken, user } = res.data;
    localStorage.setItem('accessToken', accessToken);
    localStorage.setItem('refreshToken', refreshToken);
    localStorage.setItem('userEmail', user.email);
    return res.data;
  },

  async login(email: string, password: string) {
    const res = await api.post('/api/auth/login', { email, password });
    const { accessToken, refreshToken, user } = res.data;
    localStorage.setItem('accessToken', accessToken);
    localStorage.setItem('refreshToken', refreshToken);
    localStorage.setItem('userEmail', user.email);
    return res.data;
  },

  logout() {
    localStorage.clear();
  },

  async getMe() {
    const res = await api.get('/api/auth/me');
    return res.data;
  }
};

// Folders API
export const foldersApi = {
  async list() {
    const res = await api.get('/api/folders');
    return res.data; // returns flat list of folders
  },

  async create(name: string, parentId: string | null = null) {
    const res = await api.post('/api/folders', { name, parentId });
    return res.data;
  },

  async delete(folderId: string) {
    const res = await api.delete(`/api/folders/${folderId}`);
    return res.data;
  }
};

// Files API
export const filesApi = {
  async list(folderId: string | null = null, page = 0, size = 100) {
    const res = await api.get('/api/files', {
      params: { folderId, page, size }
    });
    return res.data; // returns { files, total, page, size }
  },

  async getMetadata(fileId: string) {
    const res = await api.get(`/api/files/${fileId}`);
    return res.data;
  },

  async upload(file: File, folderId: string | null = null, onProgress?: (progress: number) => void) {
    // 1. Calculate SHA-256 and generate thumbnail
    if (onProgress) onProgress(3); // Initial hashing feedback
    const sha256Hash = await calculateSHA256(file);
    if (onProgress) onProgress(10);

    let thumbnailBase64 = null;
    try {
      thumbnailBase64 = await generateThumbnail(file);
    } catch (err) {
      console.error('Failed to generate thumbnail:', err);
    }
    if (onProgress) onProgress(15);

    // 2. Initiate Upload
    const initRes = await api.post('/api/files/upload/initiate', {
      fileName: file.name,
      mimeType: file.type || 'application/octet-stream',
      totalSizeBytes: file.size,
      sha256Hash,
      thumbnailBase64
    });

    // Check if deduplicated (duplicate status)
    if (initRes.data.status === 'duplicate') {
      const fileId = initRes.data.fileId;
      // If folderId is not null, move the deduplicated file to folderId
      if (folderId) {
        await api.put(`/api/files/${fileId}`, { folderId });
      }
      if (onProgress) onProgress(100);
      return { fileId, status: 'duplicate' };
    }

    const { uploadId, totalChunks, chunkSizeBytes } = initRes.data;

    // 3. Upload Chunks Sequentially
    for (let i = 0; i < totalChunks; i++) {
      const start = i * chunkSizeBytes;
      const end = Math.min(start + chunkSizeBytes, file.size);
      const chunkBlob = file.slice(start, end);

      await api.put(`/api/files/upload/${uploadId}/chunk/${i}`, chunkBlob, {
        headers: {
          'Content-Type': 'application/octet-stream'
        },
        onUploadProgress: (progressEvent) => {
          if (onProgress) {
            const loaded = progressEvent.loaded || 0;
            const overallProgress = Math.round(
              ((start + loaded) / file.size) * 80 + 15
            );
            onProgress(Math.min(overallProgress, 95));
          }
        }
      });
    }

    // 4. Complete Upload
    const completeRes = await api.post(`/api/files/upload/${uploadId}/complete`);
    const fileId = completeRes.data.fileId;

    // Move to folder if specified
    if (folderId) {
      await api.put(`/api/files/${fileId}`, { folderId });
    }

    if (onProgress) onProgress(100);
    return completeRes.data;
  },

  async download(fileId: string, fileName: string, mimeType: string) {
    const res = await api.get(`/api/files/${fileId}/download`, {
      responseType: 'blob'
    });
    
    // Trigger browser download dialog
    const blob = new Blob([res.data], { type: mimeType || 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  },

  async update(fileId: string, updates: { originalName?: string; folderId?: string | null }) {
    const res = await api.put(`/api/files/${fileId}`, updates);
    return res.data;
  },

  async deleteSoft(fileId: string) {
    const res = await api.delete(`/api/files/${fileId}`);
    return res.data;
  },

  async deletePermanent(fileId: string) {
    const res = await api.delete(`/api/files/${fileId}/permanent`);
    return res.data;
  },

  async createShareLink(fileId: string, expiresIn = '24h') {
    const res = await api.post(`/api/files/${fileId}/share`, { expiresIn });
    return res.data;
  },

  async revokeShareLink(fileId: string, token: string) {
    const res = await api.delete(`/api/files/${fileId}/share`, { data: { token } });
    return res.data;
  }
};

// Search API
export const searchApi = {
  async search(q: string) {
    const res = await api.get('/api/search', { params: { q } });
    return res.data.results; // returns array of matches
  }
};

// Stats API
export const statsApi = {
  async get() {
    const res = await api.get('/api/stats');
    return res.data; // returns { storageUsedBytes, storageLogicalBytes, savedBytes, fileCount }
  }
};
