'use client';

import React from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';

function getInitials(name?: string, username?: string): string {
  const src = (name || username || 'U').trim();
  const parts = src.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return src.slice(0, 2).toUpperCase();
}

export default function Navbar() {
  const { user, logout, isAdmin, isTester, isImpersonating, exitImpersonation } = useAuth();

  return (
    <header className="sticky top-0 z-50 bg-white border-b border-slate-200 shadow-academy-sm">
      {isImpersonating && user && (
        <div className="bg-amber-500 text-slate-950 px-3 sm:px-5 lg:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
          <div className="flex items-center gap-2">
            <span>👁 Po shikoni dhe testoni platformën realisht si TesterUser:</span>
            <span className="px-2 py-0.5 rounded-md bg-slate-950 text-amber-300 font-mono">
              {user.displayName} (@{user.username})
            </span>
          </div>
          <button
            type="button"
            onClick={exitImpersonation}
            className="px-3 py-1 rounded-lg bg-[#0B253A] hover:bg-slate-800 text-white font-bold transition-colors"
          >
            ← Kthehu te Admini
          </button>
        </div>
      )}
      {/* NetAcad signature top accent bar */}
      <div className="h-1 w-full bg-gradient-to-r from-[#007B3D] via-[#1D9A58] to-[#049FD9]" />

      <div className="w-full px-3 sm:px-5 lg:px-6">
        <div className="flex items-center justify-between gap-3 h-14 sm:h-16">
          {/* Brand Logo */}
          <Link href="/" className="flex items-center gap-2.5 sm:gap-3 group min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#0B253A] flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform shrink-0">
              <svg className="w-5 h-5 text-[#00B55E]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 3l7 3.5v5c0 4.5-3 8.5-7 9.5-4-1-7-5-7-9.5v-5L12 3z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M9.5 12.5l1.8 1.8 3.7-3.8" />
              </svg>
            </div>
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-bold text-base sm:text-lg tracking-tight text-[#0B253A] truncate">
                  CyberRange
                </span>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-[#007B3D] border border-emerald-200 shrink-0">
                  Academy
                </span>
              </div>
              <span className="text-[11px] text-slate-500 hidden sm:block -mt-0.5 truncate">
                Virtual Cybersecurity Lab Environment
              </span>
            </div>
          </Link>

          {/* Right controls */}
          <div className="flex items-center gap-2.5 sm:gap-3.5 shrink-0">
            {user && (
              <span
                className={`hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full border ${
                  isAdmin
                    ? 'bg-sky-50 text-[#005073] border-sky-200'
                    : isTester
                    ? 'bg-purple-50 text-purple-800 border-purple-200'
                    : 'bg-emerald-50 text-[#007B3D] border-emerald-200'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isAdmin ? 'bg-[#049FD9]' : isTester ? 'bg-purple-600' : 'bg-[#007B3D]'
                  }`}
                />
                {isAdmin ? 'Instructor / Admin' : isTester ? 'CTFTester' : 'Student'}
              </span>
            )}

            {user && (
              <div className="flex items-center gap-2.5 pl-2 sm:border-l sm:border-slate-200">
                <div className="w-8 h-8 rounded-full bg-[#0B253A] text-white text-xs font-bold flex items-center justify-center">
                  {getInitials(user.displayName, user.username)}
                </div>
                <div className="hidden md:flex flex-col">
                  <span className="text-sm font-semibold text-slate-800 leading-tight">
                    {user.displayName || user.username}
                  </span>
                  <span className="text-[11px] text-slate-500 leading-tight">{user.email}</span>
                </div>
              </div>
            )}

            <button
              onClick={logout}
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-lg border border-slate-200 text-slate-700 bg-white hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 transition-colors"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
              </svg>
              <span>Dil</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
