import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  apiFetch,
  getSavedToken,
  getSavedUser,
  saveAuthSession,
  clearAuthSession,
} from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => getSavedUser());
  const [loadingAuth, setLoadingAuth] = useState(Boolean(getSavedToken()));

  useEffect(() => {
    const token = getSavedToken();
    if (!token) {
      setLoadingAuth(false);
      return;
    }
    apiFetch('/api/auth/me')
      .then((res) => {
        if (res.user) {
          setUser(res.user);
          saveAuthSession(token, res.user);
        }
      })
      .catch(() => {
        clearAuthSession();
        setUser(null);
      })
      .finally(() => setLoadingAuth(false));

    const onUnauth = () => setUser(null);
    window.addEventListener('jts:unauthorized', onUnauth);
    return () => window.removeEventListener('jts:unauthorized', onUnauth);
  }, []);

  const login = async (email, password) => {
    const res = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    saveAuthSession(res.token, res.user);
    setUser(res.user);
    return res.user;
  };

  const logout = () => {
    clearAuthSession();
    setUser(null);
  };

  const canManageCampaigns = user?.role === 'admin' || user?.role === 'manager';
  const isAdmin = user?.role === 'admin';

  return (
    <AuthContext.Provider value={{ user, loadingAuth, login, logout, canManageCampaigns, isAdmin }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
