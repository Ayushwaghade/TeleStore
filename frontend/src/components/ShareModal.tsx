import React, { useState, useEffect } from 'react';
import { X, Copy, Check, AlertTriangle, Trash2, Clock, Link as LinkIcon, Loader2 } from 'lucide-react';
import { FileItem } from '../types';
import { filesApi } from '../services/api';

interface ShareModalProps {
  file: FileItem | null;
  onClose: () => void;
}

export default function ShareModal({ file, onClose }: ShareModalProps) {
  const [expiry, setExpiry] = useState<string>('24h');
  const [shareUrl, setShareUrl] = useState<string>('');
  const [token, setToken] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isCopied, setIsCopied] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [revoked, setRevoked] = useState<boolean>(false);

  useEffect(() => {
    if (!file) return;
    setRevoked(false);
    generateLink(expiry);
  }, [file, expiry]);

  const generateLink = async (expOption: string) => {
    if (!file) return;
    setIsLoading(true);
    setError(null);
    try {
      const data = await filesApi.createShareLink(file.id, expOption);
      setShareUrl(data.shareUrl);
      setToken(data.token);
    } catch (err: any) {
      console.error(err);
      setError(err.response?.data?.error || 'Failed to create share link.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy text: ', err);
    }
  };

  const handleRevoke = async () => {
    if (!file || !token) return;
    setIsLoading(true);
    setError(null);
    try {
      await filesApi.revokeShareLink(file.id, token);
      setShareUrl('');
      setToken('');
      setRevoked(true);
    } catch (err: any) {
      console.error(err);
      setError(err.response?.data?.error || 'Failed to revoke share link.');
    } finally {
      setIsLoading(false);
    }
  };

  if (!file) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div 
        className="bg-white rounded-2xl border border-[#dadce0] shadow-2xl max-w-md w-full p-6 relative flex flex-col gap-5 text-[#202124]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex justify-between items-start">
          <div className="flex flex-col gap-1 min-w-0 pr-4">
            <h3 className="text-lg font-semibold text-[#202124] truncate">
              Share "{file.name}"
            </h3>
            <span className="text-xs text-[#5f6368] font-medium uppercase font-mono">
              {file.size}
            </span>
          </div>
          <button 
            onClick={onClose}
            className="p-1 rounded-full text-[#5f6368] hover:bg-[#f1f3f4] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Expiry Selector */}
        {!revoked && (
          <div className="flex flex-col gap-2">
            <label className="text-xs font-semibold text-[#5f6368] uppercase tracking-wider flex items-center gap-1.5 select-none">
              <Clock className="w-3.5 h-3.5" />
              <span>Link Expiry Time</span>
            </label>
            <div className="grid grid-cols-5 gap-1.5">
              {[
                { label: '1 Hr', value: '1h' },
                { label: '1 Day', value: '24h' },
                { label: '7 Days', value: '7d' },
                { label: '30 Days', value: '30d' },
                { label: 'Never', value: 'never' },
              ].map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => setExpiry(opt.value)}
                  disabled={isLoading}
                  className={`text-[11px] font-semibold py-2 px-1 rounded-lg border text-center transition-all cursor-pointer ${
                    expiry === opt.value
                      ? 'bg-[#e8f0fe] border-[#1a73e8] text-[#1a73e8]'
                      : 'bg-white border-[#dadce0] text-[#5f6368] hover:bg-[#f8f9fa]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Share Link Box / Status */}
        <div className="flex flex-col gap-3 min-h-[96px] justify-center">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-4 gap-2 text-[#1a73e8]">
              <Loader2 className="w-6 h-6 animate-spin" />
              <span className="text-xs font-semibold">Updating link configuration...</span>
            </div>
          ) : error ? (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-600 text-xs font-medium">
              {error}
            </div>
          ) : revoked ? (
            <div className="p-4 bg-[#e6f4ea] border border-[#a8dab5] rounded-xl text-center flex flex-col items-center gap-1">
              <span className="text-sm font-semibold text-[#137333]">Link successfully revoked</span>
              <p className="text-xs text-[#137333] opacity-90">This link is now dead and cannot download the file.</p>
              <button
                onClick={() => {
                  setRevoked(false);
                  generateLink(expiry);
                }}
                className="mt-3 text-xs bg-white text-[#137333] border border-[#a8dab5] hover:bg-[#e6f4ea] py-1.5 px-3 rounded-full font-semibold transition-colors cursor-pointer"
              >
                Generate New Link
              </button>
            </div>
          ) : shareUrl ? (
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2 bg-[#f1f3f4] rounded-lg p-2 border border-transparent focus-within:border-[#dadce0] focus-within:bg-white transition-all">
                <LinkIcon className="text-[#5f6368] w-4 h-4 ml-1 flex-shrink-0" />
                <input
                  type="text"
                  readOnly
                  value={shareUrl}
                  onClick={(e) => (e.target as HTMLInputElement).select()}
                  className="w-full bg-transparent border-none text-[#202124] text-xs focus:ring-0 outline-none select-all"
                />
              </div>

              {/* Copy & Revoke Actions */}
              <div className="flex gap-2 justify-end">
                <button
                  onClick={handleRevoke}
                  className="flex items-center gap-1.5 text-xs text-[#d93025] hover:bg-red-50 py-2 px-3 rounded-full font-semibold border border-transparent hover:border-red-100 transition-colors cursor-pointer"
                  title="Deactivate this link permanently"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Revoke Link</span>
                </button>
                <button
                  onClick={handleCopy}
                  className={`flex items-center gap-1.5 text-xs py-2 px-4 rounded-full font-semibold transition-all cursor-pointer ${
                    isCopied
                      ? 'bg-[#e6f4ea] text-[#137333]'
                      : 'bg-[#1a73e8] text-white hover:bg-[#1557b0] shadow-sm'
                  }`}
                >
                  {isCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{isCopied ? 'Copied!' : 'Copy Link'}</span>
                </button>
              </div>
            </div>
          ) : null}
        </div>

        {/* Security Warning Notice */}
        {!revoked && (
          <div className="flex items-start gap-2.5 p-3.5 bg-amber-50 border border-amber-200/80 rounded-xl text-amber-800 text-[11px] leading-relaxed">
            <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
            <div className="flex flex-col gap-0.5">
              <span className="font-semibold text-amber-900">Anyone with this link can download</span>
              <p className="opacity-90">This link is public and does not require authentication. Ensure you share it with trusted recipients only.</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
