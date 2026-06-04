import React, { useState } from 'react';
import { Loader } from 'lucide-react';
import { motion } from 'motion/react';
import { authApi } from '../services/api';

interface AuthScreenProps {
  onAuthenticate: (email: string) => void;
  defaultEmail?: string;
}

export default function AuthScreen({ onAuthenticate, defaultEmail = '' }: AuthScreenProps) {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState(defaultEmail);
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password.trim()) {
      setError('Please fill in all fields.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      if (isLogin) {
        const data = await authApi.login(email, password);
        onAuthenticate(data.user.email);
      } else {
        const data = await authApi.register(email, password);
        onAuthenticate(data.user.email);
      }
    } catch (err: any) {
      console.error(err);
      setError(
        err.response?.data?.error ||
        'Authentication failed. Please check your credentials.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-gd-bg p-4">
      {/* Logo */}
      <motion.div
        initial={{ opacity: 0, y: -16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="flex items-center gap-3 mb-8"
      >
        {/* TeleStore colorful logo mark */}
        <div className="w-10 h-10 flex items-center justify-center relative">
          <svg width="40" height="40" viewBox="0 0 40 40" fill="none">
            <rect x="4" y="4" width="14" height="14" rx="2" fill="#4285f4" />
            <rect x="22" y="4" width="14" height="14" rx="2" fill="#ea4335" />
            <rect x="4" y="22" width="14" height="14" rx="2" fill="#34a853" />
            <rect x="22" y="22" width="14" height="14" rx="2" fill="#fbbc04" />
          </svg>
        </div>
        <div>
          <h1 className="text-2xl font-medium text-gd-text leading-none">TeleStore</h1>
          <p className="text-xs text-gd-text-secondary mt-0.5">Drive</p>
        </div>
      </motion.div>

      {/* Card */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.05 }}
        className="w-full max-w-sm bg-gd-surface rounded-2xl border border-gd-border shadow-sm overflow-hidden"
      >
        <div className="px-10 pt-8 pb-6">
          <h2 className="text-2xl font-normal text-gd-text mb-1">
            {isLogin ? 'Sign in' : 'Create account'}
          </h2>
          <p className="text-sm text-gd-text-secondary mb-6">
            {isLogin ? 'to continue to TeleStore Drive' : 'to get started with TeleStore Drive'}
          </p>

          {error && (
            <div className="mb-4 flex items-start gap-2 p-3 bg-gd-error-bg border border-red-200 rounded-lg text-sm text-gd-error">
              <svg className="w-4 h-4 mt-0.5 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
              </svg>
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="relative">
              <input
                id="email"
                name="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={loading}
                placeholder=" "
                className="peer block w-full rounded-lg border border-gd-border bg-transparent px-3 pt-5 pb-2 text-sm text-gd-text placeholder-transparent focus:border-gd-blue focus:outline-none focus:ring-0 transition-colors"
              />
              <label
                htmlFor="email"
                className="absolute left-3 top-1 text-xs text-gd-text-secondary peer-placeholder-shown:top-3.5 peer-placeholder-shown:text-sm peer-focus:top-1 peer-focus:text-xs peer-focus:text-gd-blue transition-all"
              >
                Email address
              </label>
            </div>

            <div className="relative">
              <input
                id="password"
                name="password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={loading}
                placeholder=" "
                className="peer block w-full rounded-lg border border-gd-border bg-transparent px-3 pt-5 pb-2 text-sm text-gd-text placeholder-transparent focus:border-gd-blue focus:outline-none focus:ring-0 transition-colors"
              />
              <label
                htmlFor="password"
                className="absolute left-3 top-1 text-xs text-gd-text-secondary peer-placeholder-shown:top-3.5 peer-placeholder-shown:text-sm peer-focus:top-1 peer-focus:text-xs peer-focus:text-gd-blue transition-all"
              >
                Password
              </label>
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => { setIsLogin(!isLogin); setError(null); }}
                className="text-sm text-gd-blue hover:text-gd-blue-hover font-medium transition-colors"
              >
                {isLogin ? 'Create account' : 'Sign in instead'}
              </button>

              <button
                type="submit"
                disabled={loading}
                className="flex items-center gap-2 bg-gd-blue hover:bg-gd-blue-hover text-white font-medium text-sm px-6 py-2.5 rounded-full transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? (
                  <>
                    <Loader className="w-4 h-4 animate-spin" />
                    <span>{isLogin ? 'Signing in...' : 'Creating...'}</span>
                  </>
                ) : (
                  <span>{isLogin ? 'Next' : 'Create'}</span>
                )}
              </button>
            </div>
          </form>
        </div>

        <div className="px-10 py-4 bg-gd-surface-hover border-t border-gd-border-light text-center">
          <p className="text-xs text-gd-text-secondary">
            {isLogin ? (
              <>
                Don't have an account?{' '}
                <button
                  type="button"
                  onClick={() => { setIsLogin(false); setError(null); }}
                  className="text-gd-blue hover:text-gd-blue-hover font-medium transition-colors"
                >
                  Create account
                </button>
              </>
            ) : (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => { setIsLogin(true); setError(null); }}
                  className="text-gd-blue hover:text-gd-blue-hover font-medium transition-colors"
                >
                  Sign in
                </button>
              </>
            )}
          </p>
        </div>
      </motion.div>

      <p className="mt-8 text-xs text-gd-text-muted">
        Powered by Telegram MTProto · Secure Cloud Storage
      </p>
    </div>
  );
}
