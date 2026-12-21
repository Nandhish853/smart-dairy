'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  fetchCurrentUser,
  logoutUser,
  type FarmerProfileSummary,
  type SafeUser,
} from '@/lib/api';

interface AuthContextValue {
  user: SafeUser | null;
  farmerProfile: FarmerProfileSummary | null;
  loading: boolean;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SafeUser | null>(null);
  const [farmerProfile, setFarmerProfile] = useState<FarmerProfileSummary | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchCurrentUser();
      setUser(data.user);
      setFarmerProfile(data.farmerProfile);
    } catch {
      setUser(null);
      setFarmerProfile(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const logout = useCallback(async () => {
    try {
      await logoutUser();
    } finally {
      setUser(null);
      setFarmerProfile(null);
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, farmerProfile, loading, refreshUser, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
