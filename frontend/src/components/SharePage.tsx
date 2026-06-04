import React, { useState, useEffect } from 'react';
import { FileText, Image as ImageIcon, Video, FileCode, Archive, File, Download, Loader2, AlertCircle, ShieldCheck } from 'lucide-react';
import axios from 'axios';

interface SharePageProps {
  token: string;
}

interface ShareInfo {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  expiresAt: string | null;
}

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

export default function SharePage({ token }: SharePageProps) {
  const [info, setInfo] = useState<ShareInfo | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchInfo = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await axios.get(`${API_URL}/api/share/${token}/info`);
        setInfo(res.data);
      } catch (err: any) {
        console.error(err);
        const status = err.response?.status;
        if (status === 410) {
          setError('This link has expired or been revoked.');
        } else if (status === 401) {
          setError('This link is invalid or has been tampered with.');
        } else if (status === 404) {
          setError('This file no longer exists on TeleStore.');
        } else {
          setError('Storage temporarily unavailable. Please try again shortly.');
        }
      } finally {
        setLoading(false);
      }
    };

    fetchInfo();
  }, [token]);

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const getFileIcon = (mimeType: string) => {
    const w = 'w-16 h-16';
    if (!mimeType) return <File className={`${w} text-neutral-400`} />;
    if (mimeType.startsWith('image/')) return <ImageIcon className={`${w} text-emerald-500`} />;
    if (mimeType.startsWith('video/')) return <Video className={`${w} text-indigo-500`} />;
    if (mimeType === 'application/pdf') return <FileText className={`${w} text-rose-500`} />;
    if (mimeType.startsWith('text/') || mimeType === 'application/json') return <FileCode className={`${w} text-blue-500`} />;
    if (mimeType.includes('zip') || mimeType.includes('tar') || mimeType.includes('rar')) return <Archive className={`${w} text-amber-500`} />;
    return <File className={`${w} text-neutral-400`} />;
  };

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#f8fafd] text-[#202124] p-6">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="w-10 h-10 animate-spin text-[#1a73e8]" />
          <span className="text-sm font-semibold text-[#5f6368] animate-pulse">
            Resolving secure download link...
          </span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#f8fafd] text-[#202124] p-6">
        <div className="bg-white border border-[#e0e0e0] shadow-xl rounded-2xl p-8 max-w-md w-full text-center flex flex-col items-center gap-4">
          <div className="w-14 h-14 bg-red-50 rounded-full flex items-center justify-center border border-red-100">
            <AlertCircle className="w-8 h-8 text-red-500" />
          </div>
          <h2 className="text-lg font-bold text-[#202124]">Link Unavailable</h2>
          <p className="text-sm text-[#5f6368] leading-relaxed">{error}</p>
          <div className="w-full h-px bg-[#e0e0e0] my-2"></div>
          <a
            href="/"
            className="text-xs text-[#1a73e8] hover:underline font-semibold"
          >
            Go to TeleStore Homepage
          </a>
        </div>
      </div>
    );
  }

  if (!info) return null;

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#f8fafd] text-[#202124] p-6">
      {/* Top logo header */}
      <header className="flex items-center gap-2 max-w-4xl mx-auto w-full py-4 select-none">
        <svg width="28" height="28" viewBox="0 0 32 32" fill="none">
          <rect x="2" y="2" width="12" height="12" rx="2" fill="#4285f4"/>
          <rect x="18" y="2" width="12" height="12" rx="2" fill="#ea4335"/>
          <rect x="2" y="18" width="12" height="12" rx="2" fill="#34a853"/>
          <rect x="18" y="18" width="12" height="12" rx="2" fill="#fbbc04"/>
        </svg>
        <span className="text-base font-bold tracking-tight text-[#202124]">TeleStore</span>
      </header>

      {/* Main card */}
      <main className="flex-1 flex items-center justify-center my-6">
        <div className="bg-white border border-[# dadce0] shadow-xl rounded-2xl p-8 max-w-md w-full text-center flex flex-col items-center gap-5">
          <div className="w-24 h-24 bg-[#f8f9fa] border border-[#f1f3f4] rounded-2xl flex items-center justify-center shadow-inner">
            {getFileIcon(info.mimeType)}
          </div>
          
          <div className="flex flex-col gap-1 w-full">
            <h1 className="text-lg font-bold text-[#202124] truncate px-2" title={info.fileName}>
              {info.fileName}
            </h1>
            <span className="text-sm text-[#5f6368] font-semibold font-mono">
              {formatBytes(info.sizeBytes)}
            </span>
          </div>

          <div className="flex items-center gap-1.5 text-xs text-[#1e8e3e] bg-[#e6f4ea] py-1 px-3 rounded-full font-semibold">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Shared securely via Telegram</span>
          </div>

          {info.expiresAt && (
            <span className="text-[11px] text-[#5f6368] font-mono leading-tight">
              Expires: {new Date(info.expiresAt).toLocaleString()}
            </span>
          )}

          <a
            href={`${API_URL}/api/share/${token}`}
            className="w-full flex items-center justify-center gap-2 py-3 px-5 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-full text-sm font-semibold transition-all shadow-sm cursor-pointer mt-2"
          >
            <Download className="w-4 h-4" />
            <span>Download File</span>
          </a>

          <div className="w-full h-px bg-[#dadce0] my-1"></div>

          <div className="text-xs text-[#5f6368] leading-relaxed">
            <p>This link was shared securely via TeleStore.</p>
            <p className="mt-1">
              Get your own free cloud storage at{' '}
              <a href="/" className="text-[#1a73e8] hover:underline font-semibold">
                telestore.app
              </a>
            </p>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="text-center text-xs text-[#80868b] py-4">
        © 2026 TeleStore Drive · Powered by Telegram MTProto
      </footer>
    </div>
  );
}
