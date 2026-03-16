import { useState, useEffect, createContext, useContext, useCallback } from 'react';
import { queryClient } from '@/lib/queryClient';
import { identifyUser, resetAnalytics, trackEvent } from '@/lib/analytics';

export type Role = 'B2C' | 'B2B' | 'ADMIN';

export interface FeatureFlags {
  templates?: boolean;
  planFromText?: boolean;
  planFromVoice?: boolean;
  planFromImage?: boolean;
  mealPhoto?: boolean;
  fridgeScan?: boolean;
  csvImport?: boolean;
  analytics?: boolean;
  customLogo?: boolean;
  draftReview?: boolean;
  maxClients?: number;
  maxRecipes?: number;
  maxTemplates?: number;
  maxPlansPerWeek?: number;
  maxMealPhotosPerPatientPerDay?: number;
}

export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
  profileComplete: boolean;
  avatar?: string;
  logoUrl?: string | null;
  coachId?: string | null;
  staffVerified?: boolean;
  createdAt?: string;
  trialDeadline?: string;
  accessExpired?: boolean;
  adminVerified?: boolean;
  nutritionistLogoUrl?: string | null;
  nutritionistName?: string | null;
  featureFlags?: FeatureFlags | null;
}

interface AuthContextType {
  user: User | null;
  login: (email: string, password: string) => Promise<string | null>;
  register: (email: string, name: string, password: string, role: Role) => Promise<string | null>;
  logout: () => void;
  updateProfile: (data: Partial<User>) => void;
  isLoading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('wizfood_token');
    if (token) {
      fetch('/api/me', {
        headers: { 'Authorization': `Bearer ${token}` }
      })
        .then(res => {
          if (!res.ok) throw new Error('Invalid token');
          return res.json();
        })
        .then(data => {
          setUser({
            id: data.id,
            email: data.email,
            name: data.name,
            role: data.role as Role,
            profileComplete: data.profileComplete,
            coachId: data.coachId || null,
            staffVerified: data.staffVerified,
            adminVerified: data.adminVerified,
            createdAt: data.createdAt,
            trialDeadline: data.trialDeadline,
            accessExpired: data.accessExpired,
            logoUrl: data.logoUrl || null,
            nutritionistLogoUrl: data.nutritionistLogoUrl || null,
            nutritionistName: data.nutritionistName || null,
            featureFlags: data.featureFlags || null,
          });
        })
        .catch(() => {
          localStorage.removeItem('wizfood_token');
        })
        .finally(() => setIsLoading(false));
    } else {
      setIsLoading(false);
    }
  }, []);

  const login = useCallback(async (email: string, password: string): Promise<string | null> => {
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        trackEvent('login_fail', { reason: data.message });
        return data.message || 'Error al iniciar sesión';
      }
      localStorage.setItem('wizfood_token', data.token);
      setUser({
        id: data.user.id,
        email: data.user.email,
        name: data.user.name,
        role: data.user.role as Role,
        profileComplete: false,
      });
      identifyUser(data.user.id, { role: data.user.role, name: data.user.name });
      trackEvent('login_success', { role: data.user.role });
      try {
        const meRes = await fetch('/api/me', {
          headers: { 'Authorization': `Bearer ${data.token}` }
        });
        if (meRes.ok) {
          const meData = await meRes.json();
          setUser(prev => prev ? {
            ...prev,
            profileComplete: meData.profileComplete,
            coachId: meData.coachId || null,
            staffVerified: meData.staffVerified,
            adminVerified: meData.adminVerified,
            createdAt: meData.createdAt,
            trialDeadline: meData.trialDeadline,
            accessExpired: meData.accessExpired,
            logoUrl: meData.logoUrl || null,
            nutritionistLogoUrl: meData.nutritionistLogoUrl || null,
            nutritionistName: meData.nutritionistName || null,
            featureFlags: meData.featureFlags || null,
          } : null);
        }
      } catch {}
      return null;
    } catch (err: any) {
      trackEvent('login_fail', { reason: 'connection_error' });
      return err.message || 'Error de conexión';
    }
  }, []);

  const register = useCallback(async (email: string, name: string, password: string, role: Role, inviteToken?: string): Promise<string | null> => {
    trackEvent('signup_started', { role, has_invite: !!inviteToken });
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, name, password, role, ...(inviteToken ? { inviteToken } : {}) }),
      });
      const data = await res.json();
      if (!res.ok) return data.message || 'Error al registrar';
      localStorage.setItem('wizfood_token', data.token);
      setUser({
        id: data.user.id,
        email: data.user.email,
        name: data.user.name,
        role: data.user.role as Role,
        profileComplete: false,
      });
      identifyUser(data.user.id, { role: data.user.role, name: data.user.name });
      trackEvent('signup_completed', { role });
      return null;
    } catch (err: any) {
      return err.message || 'Error de conexión';
    }
  }, []);

  const logout = useCallback(() => {
    trackEvent('logout');
    setUser(null);
    localStorage.removeItem('wizfood_token');
    queryClient.clear();
    resetAnalytics();
  }, []);

  const updateProfile = useCallback((data: Partial<User>) => {
    setUser(prev => prev ? { ...prev, ...data } : null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, login, register, logout, updateProfile, isLoading }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
