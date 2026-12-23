'use client';

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  ReactNode,
} from 'react';
import { jwtDecode } from 'jwt-decode';
import { useRouter } from 'next/navigation';
import type { JwtPayload } from '@/types';
import { syncUser, logoutSession } from '@/lib/backendApi';

interface AuthContextValue {
  user: JwtPayload | null;
  token: string | null;
  isLoading: boolean;
  login: (token: string) => void;
  logout: () => void;
  isAdmin: boolean;
  isTester: boolean;
  isImpersonating: boolean;
  startImpersonation: (impersonationToken: string) => void;
  exitImpersonation: () => void;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  token: null,
  isLoading: true,
  login: () => {},
  logout: () => {},
  isAdmin: false,
  isTester: false,
  isImpersonating: false,
  startImpersonation: () => {},
  exitImpersonation: () => {},
});

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}

function isTokenExpired(payload: JwtPayload): boolean {
  return Date.now() >= payload.exp * 1000;
}

// Preserves the admin's original JWT across 2h CTFTester impersonation so exiting restores admin access.
const ADMIN_BACKUP_TOKEN_KEY = 'ctf_admin_backup_token';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<JwtPayload | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [hasAdminBackupToken, setHasAdminBackupToken] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const router = useRouter();

  // On mount — read token from localStorage
  useEffect(() => {
    const stored = localStorage.getItem('ctf_token');
    const adminBackup = localStorage.getItem(ADMIN_BACKUP_TOKEN_KEY);
    setHasAdminBackupToken(Boolean(adminBackup));

    if (stored) {
      try {
        const decoded = jwtDecode<JwtPayload>(stored);
        if (!isTokenExpired(decoded)) {
          setToken(stored);
          setUser(decoded);
        } else {
          localStorage.removeItem('ctf_token');
          localStorage.removeItem(ADMIN_BACKUP_TOKEN_KEY);
          setHasAdminBackupToken(false);
        }
      } catch {
        localStorage.removeItem('ctf_token');
        localStorage.removeItem(ADMIN_BACKUP_TOKEN_KEY);
        setHasAdminBackupToken(false);
      }
    }
    setIsLoading(false);
  }, []);

  const applyToken = useCallback((newToken: string) => {
    const decoded = jwtDecode<JwtPayload>(newToken);
    localStorage.setItem('ctf_token', newToken);
    setToken(newToken);
    setUser(decoded);

    // Fire-and-forget: upsert user record in PostgreSQL and pre-compute optimal Proxmox node placement
    syncUser({
      id: decoded.id,
      username: decoded.username,
      email: decoded.email,
      displayName: decoded.displayName,
      role: decoded.role,
      isTester: decoded.isTester,
    }).catch(() => {
      // Non-fatal: sync failure won't block login
    });
  }, []);

  const login = useCallback(
    (newToken: string) => {
      try {
        localStorage.removeItem(ADMIN_BACKUP_TOKEN_KEY);
        setHasAdminBackupToken(false);
        applyToken(newToken);
      } catch {
        console.error('Failed to decode JWT during login');
      }
    },
    [applyToken]
  );

  const startImpersonation = useCallback(
    (impersonationToken: string) => {
      try {
        const current = localStorage.getItem('ctf_token');
        if (current && !localStorage.getItem(ADMIN_BACKUP_TOKEN_KEY)) {
          localStorage.setItem(ADMIN_BACKUP_TOKEN_KEY, current);
          setHasAdminBackupToken(true);
        }
        applyToken(impersonationToken);
      } catch {
        console.error('Failed to switch into tester impersonation session');
      }
    },
    [applyToken]
  );

  const exitImpersonation = useCallback(() => {
    const adminToken = localStorage.getItem(ADMIN_BACKUP_TOKEN_KEY);
    localStorage.removeItem(ADMIN_BACKUP_TOKEN_KEY);
    setHasAdminBackupToken(false);

    if (adminToken) {
      try {
        const decoded = jwtDecode<JwtPayload>(adminToken);
        if (!isTokenExpired(decoded)) {
          applyToken(adminToken);
          return;
        }
      } catch {
        // Fallback below to logout
      }
    }

    localStorage.removeItem('ctf_token');
    setToken(null);
    setUser(null);
    router.push('/login');
  }, [applyToken, router]);

  const logout = useCallback(() => {
    logoutSession().catch(() => {
      // Best-effort cookie clear
    });
    localStorage.removeItem('ctf_token');
    localStorage.removeItem(ADMIN_BACKUP_TOKEN_KEY);
    setHasAdminBackupToken(false);
    setToken(null);
    setUser(null);
    router.push('/login');
  }, [router]);

  const isAdmin = user?.role === 'ADMIN';
  const isTester = Boolean(user?.isTester);
  const isImpersonating = Boolean(user?.impersonatedBy || hasAdminBackupToken);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        login,
        logout,
        isAdmin,
        isTester,
        isImpersonating,
        startImpersonation,
        exitImpersonation,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
