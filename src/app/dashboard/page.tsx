'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import Navbar from '@/components/Navbar';
import UserDashboard from '@/components/UserDashboard';
import AdminDashboard from '@/components/AdminDashboard';

export default function DashboardPage() {
  const { user, isLoading, isAdmin } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace('/login');
    }
  }, [user, isLoading, router]);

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

  return (
    <div className="min-h-screen bg-[#F4F7FA] flex flex-col">
      <Navbar />

      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8">
        {isAdmin ? <AdminDashboard /> : <UserDashboard />}
      </main>

      <footer className="bg-white border-t border-slate-200 py-5 mt-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <div className="flex items-center gap-2 font-medium text-slate-600">
            <span className="inline-block w-2 h-2 rounded-full bg-[#007B3D]" />
            CyberRange Academy · Datacenter CHF1 Virtual Labs
          </div>
          <span>Aktiviteti në laboratorë monitorohet dhe regjistrohet automatikisht.</span>
        </div>
      </footer>
    </div>
  );
}
