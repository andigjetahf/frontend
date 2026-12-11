'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { getPublicSystemStatus } from '@/lib/backendApi';
import type { MaintenanceStatus } from '@/types';
import Navbar from '@/components/Navbar';
import UserDashboard from '@/components/UserDashboard';
import AdminDashboard from '@/components/AdminDashboard';

export default function DashboardPage() {
  const { user, isLoading, isAdmin, isTester, logout } = useAuth();
  const router = useRouter();
  const [maintenance, setMaintenance] = useState<MaintenanceStatus | null>(null);

  const refreshSystemStatus = useCallback(async () => {
    try {
      const status = await getPublicSystemStatus();
      setMaintenance(status);
    } catch {
      // Non-fatal
    }
  }, []);

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace('/login');
    }
  }, [user, isLoading, router]);

  useEffect(() => {
    if (!user) return;
    void refreshSystemStatus();
    const timer = setInterval(() => void refreshSystemStatus(), 15_000);
    const onMaint = (ev: Event) => {
      const detail = (ev as CustomEvent<MaintenanceStatus>).detail;
      if (detail) setMaintenance(detail);
    };
    window.addEventListener('ctf:maintenance', onMaint);
    return () => {
      clearInterval(timer);
      window.removeEventListener('ctf:maintenance', onMaint);
    };
  }, [user, refreshSystemStatus]);

  if (isLoading || !user) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-[#F4F7FA]">
        <div className="flex flex-col items-center gap-4">
          <div className="w-10 h-10 border-[3px] border-[#007B3D] border-t-transparent rounded-full animate-spin" />
          <span className="text-sm font-medium text-slate-600">
            Duke verifikuar sesionin...
          </span>
        </div>
      </div>
    );
  }

  const blockedByMaintenance = Boolean(maintenance?.maintenanceEnabled && !isAdmin && !isTester);

  return (
    <div className="min-h-screen bg-[#F4F7FA] flex flex-col">
      <Navbar />

      <main className="flex-1 w-full px-3 sm:px-5 lg:px-6 py-4 sm:py-6">
        {blockedByMaintenance ? (
          <div className="w-full min-h-[70vh] flex items-center justify-center">
            <div className="w-full max-w-2xl bg-white border border-amber-300 rounded-2xl shadow-academy-lg overflow-hidden">
              <div className="h-2 w-full bg-gradient-to-r from-amber-500 via-orange-500 to-amber-500" />
              <div className="p-6 sm:p-8 space-y-4 text-center">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold uppercase tracking-wider">
                  🛠 Përditësim / Mirëmbajtje Aktive
                </div>
                <h1 className="text-2xl font-extrabold text-[#0B253A]">
                  Platforma po bën rregullime teknike
                </h1>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {maintenance?.maintenanceMessage ||
                    'Platforma është përkohësisht në mirëmbajtje. Vetëm Administratori dhe grupi i testimit mund të hyjnë derisa rregullimet të përfundojnë.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => void refreshSystemStatus()}
                    className="px-4 py-2.5 rounded-xl bg-[#007B3D] hover:bg-[#006632] text-white text-xs font-bold transition-colors"
                  >
                    ↻ Kontrollo Përsëri
                  </button>
                  <button
                    type="button"
                    onClick={logout}
                    className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition-colors"
                  >
                    Dil nga Llogaria
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <>
            {maintenance?.maintenanceEnabled && !isAdmin && isTester && (
              <div className="mb-4 rounded-xl border border-purple-300 bg-purple-50 px-4 py-2.5 text-xs text-purple-900 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <strong className="font-bold">🧪 Modaliteti CTFTester (Mirëmbajtje Aktive):</strong>{' '}
                  Studentët e zakonshëm shohin faqen e mirëmbajtjes, ndërsa ju mund të testoni
                  normalisht çdo funksionalitet të platformës.
                </div>
              </div>
            )}
            {isAdmin ? <AdminDashboard /> : <UserDashboard />}
          </>
        )}
      </main>

      <footer className="bg-white border-t border-slate-200 py-4 mt-4">
        <div className="w-full px-3 sm:px-5 lg:px-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <div className="flex items-center gap-2 font-medium text-slate-600">
            <span className="inline-block w-2 h-2 rounded-full bg-[#007B3D]" />
            CyberRange Academy · Virtual Labs
          </div>
          <span>Aktiviteti në laboratorë monitorohet dhe regjistrohet automatikisht.</span>
        </div>
      </footer>
    </div>
  );
}
