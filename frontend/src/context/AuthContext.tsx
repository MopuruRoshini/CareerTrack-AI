import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { User } from '../types';

interface AuthContextValue {
  user: User | null;
  token: string | null;
  loading: boolean;
  theme: 'dark' | 'light';
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string, targetRole?: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  setUserState: (user: User) => void;
  toggleTheme: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function applyHtmlTheme(theme: 'dark' | 'light') {
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  localStorage.setItem('careertrack_theme', theme);
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('careertrack_token'));
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('careertrack_theme');
    return saved === 'light' ? 'light' : 'dark';
  });

  useEffect(() => {
    applyHtmlTheme(theme);
  }, [theme]);

  const refreshUser = useCallback(async () => {
    const storedToken = localStorage.getItem('careertrack_token');
    if (!storedToken) {
      setUser(null);
      setToken(null);
      setLoading(false);
      return;
    }

    try {
      const { data } = await api.get<{ user: User }>('/auth/me');
      setUser(data.user);
      setToken(storedToken);
      if (data.user.themePreference === 'light' || data.user.themePreference === 'dark') {
        setTheme(data.user.themePreference);
      }
    } catch {
      localStorage.removeItem('careertrack_token');
      setToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (email: string, password: string) => {
    const { data } = await api.post<{ user: User; token: string }>('/auth/login', { email, password });
    localStorage.setItem('careertrack_token', data.token);
    setToken(data.token);
    setUser(data.user);
    if (data.user.themePreference === 'light' || data.user.themePreference === 'dark') {
      setTheme(data.user.themePreference);
    }
  };

  const register = async (name: string, email: string, password: string, targetRole?: string) => {
    const { data } = await api.post<{ user: User; token: string }>('/auth/register', {
      name,
      email,
      password,
      targetRole,
    });
    localStorage.setItem('careertrack_token', data.token);
    setToken(data.token);
    setUser(data.user);
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // ignore network error on logout
    }
    localStorage.removeItem('careertrack_token');
    setToken(null);
    setUser(null);
  };

  const toggleTheme = async () => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
    if (token) {
      try {
        const { data } = await api.put<{ user: User }>('/profile/settings', {
          themePreference: nextTheme,
        });
        setUser(data.user);
      } catch {
        // local theme already toggled
      }
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        theme,
        login,
        register,
        logout,
        refreshUser,
        setUserState: setUser,
        toggleTheme,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
