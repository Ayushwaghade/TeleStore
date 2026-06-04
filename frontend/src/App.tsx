import React, { useState, useEffect } from 'react';
import AuthScreen from './components/AuthScreen';
import Dashboard from './components/Dashboard';
import SharePage from './components/SharePage';
import { authApi } from './services/api';
import { Loader } from 'lucide-react';

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [userEmail, setUserEmail] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const verifySession = async () => {
      const token = localStorage.getItem('accessToken');
      const savedEmail = localStorage.getItem('userEmail');

      if (token && savedEmail) {
        try {
          // Verify token against /api/auth/me
          await authApi.getMe();
          setUserEmail(savedEmail);
          setIsAuthenticated(true);
        } catch (error) {
          console.error('Session verification failed, logging out:', error);
          authApi.logout();
        }
      }
      setLoading(false);
    };

    verifySession();
  }, []);

  const handleAuthenticate = (email: string) => {
    setUserEmail(email);
    setIsAuthenticated(true);
  };

  const handleLogout = () => {
    authApi.logout();
    setIsAuthenticated(false);
    setUserEmail('');
  };

  // Intercept secure share paths
  const path = window.location.pathname;
  if (path.startsWith('/share/')) {
    const shareToken = path.substring(7);
    return <SharePage token={shareToken} />;
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f8fafd]">
        <div className="flex flex-col items-center gap-4">
          <svg width="48" height="48" viewBox="0 0 48 48" fill="none">
            <rect x="2" y="2" width="20" height="20" rx="3" fill="#4285f4"/>
            <rect x="26" y="2" width="20" height="20" rx="3" fill="#ea4335"/>
            <rect x="2" y="26" width="20" height="20" rx="3" fill="#34a853"/>
            <rect x="26" y="26" width="20" height="20" rx="3" fill="#fbbc04"/>
          </svg>
          <div className="flex items-center gap-2">
            <Loader className="w-4 h-4 animate-spin text-[#1a73e8]" />
            <span className="text-sm text-[#5f6368]">Loading TeleStore Drive...</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      {!isAuthenticated ? (
        <AuthScreen 
          onAuthenticate={handleAuthenticate} 
          defaultEmail={userEmail}
        />
      ) : (
        <Dashboard 
          userEmail={userEmail} 
          onLogout={handleLogout} 
        />
      )}
    </>
  );
}
