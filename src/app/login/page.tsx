'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { login as authLogin, changePassword } from '@/lib/authApi';
import { getPublicSystemStatus } from '@/lib/backendApi';
import type { AuthStatus, MaintenanceStatus } from '@/types';

type LoginPhase = 'login' | 'must-change-password';

function StatusBanner({ status, message }: { status: AuthStatus; message: string }) {
  const styles: Partial<Record<AuthStatus, string>> = {
    INVALID_CREDENTIALS: 'border-rose-200 bg-rose-50 text-rose-800',
    ACCOUNT_LOCKED: 'border-rose-200 bg-rose-50 text-rose-800',
    ACCOUNT_EXPIRED: 'border-amber-200 bg-amber-50 text-amber-800',
    UNAUTHORIZED_GROUP: 'border-rose-200 bg-rose-50 text-rose-800 font-semibold',
    MAINTENANCE_MODE: 'border-amber-300 bg-amber-50 text-amber-900 font-semibold',
    SERVICE_ERROR: 'border-orange-200 bg-orange-50 text-orange-800',
  };
  const cls = styles[status] ?? 'border-slate-200 bg-slate-50 text-slate-700';
  return (
    <div className={`border rounded-xl px-4 py-3 text-xs leading-relaxed flex items-start gap-2.5 ${cls}`}>
      <svg className="w-4 h-4 mt-0.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
      <span>{message}</span>
    </div>
  );
}

export default function LoginPage() {
  const { user, isLoading, login: ctxLogin } = useAuth();
  const router = useRouter();

  const [phase, setPhase] = useState<LoginPhase>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [mustChangeToken, setMustChangeToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorStatus, setErrorStatus] = useState<AuthStatus | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [maintenanceStatus, setMaintenanceStatus] = useState<MaintenanceStatus | null>(null);

  useEffect(() => {
    getPublicSystemStatus()
      .then((res) => setMaintenanceStatus(res))
      .catch(() => null);
  }, []);

  useEffect(() => {
    if (!isLoading && user) {
      router.replace('/dashboard');
    }
  }, [user, isLoading, router]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorStatus(null);
    setErrorMsg('');

    const response = await authLogin(username.trim(), password);

    if (response.status === 'SUCCESS' && response.token) {
      ctxLogin(response.token);
      router.replace('/dashboard');
      return;
    }

    if (response.status === 'MUST_CHANGE_PASSWORD' && response.mustChangePasswordToken) {
      setMustChangeToken(response.mustChangePasswordToken);
      setPhase('must-change-password');
      setLoading(false);
      return;
    }

    setErrorStatus(response.status as AuthStatus);
    setErrorMsg(response.message || 'Autentikimi dështoi. Kontrollo kredencialet.');
    setLoading(false);
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorStatus(null);
    setErrorMsg('');
    setSuccessMsg('');

    if (newPassword !== confirmPassword) {
      setErrorStatus('SERVICE_ERROR');
      setErrorMsg('Fjalëkalimet nuk përputhen.');
      return;
    }
    if (newPassword.length < 10) {
      setErrorStatus('SERVICE_ERROR');
      setErrorMsg('Fjalëkalimi i ri duhet të ketë të paktën 10 karaktere.');
      return;
    }

    setLoading(true);
    const result = await changePassword(mustChangeToken, newPassword);
    setLoading(false);

    if (result.success) {
      setSuccessMsg('Fjalëkalimi u ndryshua me sukses! Po identifikoheni...');
      const response = await authLogin(username.trim(), newPassword);
      if (response.status === 'SUCCESS' && response.token) {
        ctxLogin(response.token);
        router.replace('/dashboard');
      } else {
        setSuccessMsg('Fjalëkalimi u ndryshua. Ju lutem hyni përsëri.');
        setPhase('login');
        setPassword('');
      }
    } else {
      setErrorStatus('SERVICE_ERROR');
      setErrorMsg(result.message || 'Ndryshimi i fjalëkalimit dështoi.');
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-[#F4F7FA]">
        <div className="w-9 h-9 border-[3px] border-[#007B3D] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#F4F7FA]">
      {/* Left Brand / NetAcad Showcase Panel */}
      <div className="lg:w-[48%] netacad-hero-pattern text-white flex flex-col justify-between p-6 sm:p-10 lg:p-12 relative overflow-hidden">
        {/* Top Brand */}
        <Link href="/" className="relative z-10 flex items-center gap-3 w-fit group">
          <div className="w-10 h-10 rounded-xl bg-white/10 backdrop-blur border border-white/20 flex items-center justify-center group-hover:scale-105 transition-transform">
            <svg className="w-6 h-6 text-[#00B55E]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 3l7 3.5v5c0 4.5-3 8.5-7 9.5-4-1-7-5-7-9.5v-5L12 3z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M9.5 12.5l1.8 1.8 3.7-3.8" />
            </svg>
          </div>
          <div>
            <span className="font-bold text-xl tracking-tight text-white">CyberRange</span>
            <span className="ml-2 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[#007B3D] text-white">
              Academy
            </span>
          </div>
        </Link>

        {/* Middle Showcase Copy */}
        <div className="relative z-10 my-8 lg:my-0 space-y-5 max-w-xl">
          <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-wide uppercase px-3 py-1 rounded-full bg-white/10 text-[#38BDF8] border border-white/15">
            <span className="w-2 h-2 rounded-full bg-[#00B55E]" />
            Praktikë e Sigurt në Kohë Reale
          </div>

          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight text-white">
            Mëso Sigurinë Kibernetike duke Praktikuar.
          </h1>

          <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
            Platforma interaktive e laboratorëve CTF me mjedise të dedikuara, sesione të
            kontrolluara dhe vlerësim dinamik.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            {[
              { title: 'Laboratorë të Dedikuar', desc: 'Mjedise private për çdo sesion' },
              { title: 'Balancim Automatik', desc: 'Shpërndarje inteligjente e ngarkesës' },
              { title: 'Identifikim Akademik', desc: 'Autentikim i unifikuar i llogarisë' },
              { title: 'Mjedise Web & SSH', desc: 'Akses i autorizuar me 1 klikim' },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-xl bg-white/5 border border-white/10 p-3.5 backdrop-blur-sm"
              >
                <div className="text-xs font-bold text-white flex items-center gap-1.5">
                  <span className="text-[#00B55E]">✓</span> {item.title}
                </div>
                <p className="text-[11px] text-slate-300 mt-1">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom Status */}
        <div className="relative z-10 hidden lg:flex items-center justify-between text-xs text-slate-400 border-t border-white/10 pt-5">
          <span>Autentikim Akademik i Mbrojtur</span>
          <span className="font-mono text-slate-300">CyberRange Academy</span>
        </div>
      </div>

      {/* Right Sign-In Form Panel */}
      <div className="flex-1 flex items-center justify-center p-4 sm:p-8 lg:p-10">
        <div className="w-full max-w-lg space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-academy-lg p-6 sm:p-8 space-y-5">
            {phase === 'login' ? (
              <>
                <div className="space-y-1.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#007B3D]">
                    Hyrja e Përdoruesit
                  </span>
                  <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
                    Identifikohu në CyberRange
                  </h2>
                  <p className="text-sm text-slate-500">
                    Përdor llogarinë tënde të shkollës / Active Directory.
                  </p>
                </div>

                {errorStatus && errorMsg && (
                  <StatusBanner status={errorStatus} message={errorMsg} />
                )}
                {maintenanceStatus?.maintenanceEnabled && errorStatus !== 'MAINTENANCE_MODE' && (
                  <div className="border border-amber-300 bg-amber-50 text-amber-900 text-xs rounded-xl px-4 py-3 leading-relaxed">
                    <div className="font-bold">🛠 Përditësim / Mirëmbajtje Aktive</div>
                    <p className="mt-0.5">
                      {maintenanceStatus.maintenanceMessage ||
                        'Platforma është në rregullim. Vetëm Administratori dhe Testerët (CTFTester) mund të hyjnë.'}
                    </p>
                  </div>
                )}
                {maintenanceStatus?.serviceUnavailable &&
                  !maintenanceStatus?.maintenanceEnabled &&
                  !errorStatus && (
                    <div className="border border-orange-200 bg-orange-50 text-orange-800 text-xs rounded-xl px-4 py-3 leading-relaxed">
                      Shërbimi qendror (Core Backend · CT 118) nuk po përgjigjet aktualisht.
                      Kontrolloni gjendjen e kontejnerëve nëse hyrja ose paneli nuk ngarkohen.
                    </div>
                  )}
                {successMsg && (
                  <div className="border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs rounded-xl px-4 py-3 font-medium">
                    ✓ {successMsg}
                  </div>
                )}

                <form onSubmit={handleLogin} className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700">
                      Username / Përdoruesi
                    </label>
                    <input
                      type="text"
                      autoComplete="username"
                      autoFocus
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:border-[#007B3D] focus:ring-2 focus:ring-[#007B3D]/15 transition-all"
                      placeholder="p.sh. andigjeta ose domain\\username"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700">
                      Fjalëkalimi
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 pr-10 text-sm text-slate-900 placeholder-slate-400 focus:border-[#007B3D] focus:ring-2 focus:ring-[#007B3D]/15 transition-all"
                        placeholder="••••••••••"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500 hover:text-slate-700"
                      >
                        {showPassword ? 'Fshih' : 'Shfaq'}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading || !username || !password}
                    className="w-full bg-[#007B3D] hover:bg-[#006632] text-white font-semibold text-sm py-3 rounded-xl shadow-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {loading ? (
                      <>
                        <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>Po verifikohet...</span>
                      </>
                    ) : (
                      <span>Hyr në Platformë →</span>
                    )}
                  </button>
                </form>
              </>
            ) : (
              <>
                <div className="space-y-1.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-amber-600">
                    Kërkohet Ndryshimi i Fjalëkalimit
                  </span>
                  <h2 className="text-xl font-bold text-slate-900">
                    Vendos Fjalëkalim të Ri
                  </h2>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Llogaria juaj Active Directory kërkon vendosjen e një fjalëkalimi të ri
                    (minimumi 10 karaktere) para se të vazhdoni.
                  </p>
                </div>

                {errorStatus && errorMsg && (
                  <StatusBanner status={errorStatus} message={errorMsg} />
                )}
                {maintenanceStatus?.maintenanceEnabled && errorStatus !== 'MAINTENANCE_MODE' && (
                  <div className="border border-amber-300 bg-amber-50 text-amber-900 text-xs rounded-xl px-4 py-3 leading-relaxed">
                    <div className="font-bold">🛠 Përditësim / Mirëmbajtje Aktive</div>
                    <p className="mt-0.5">
                      {maintenanceStatus.maintenanceMessage ||
                        'Platforma është në rregullim. Vetëm Administratori dhe Testerët (CTFTester) mund të hyjnë.'}
                    </p>
                  </div>
                )}
                {maintenanceStatus?.serviceUnavailable &&
                  !maintenanceStatus?.maintenanceEnabled &&
                  !errorStatus && (
                    <div className="border border-orange-200 bg-orange-50 text-orange-800 text-xs rounded-xl px-4 py-3 leading-relaxed">
                      Shërbimi qendror (Core Backend · CT 118) nuk po përgjigjet aktualisht.
                      Kontrolloni gjendjen e kontejnerëve nëse hyrja ose paneli nuk ngarkohen.
                    </div>
                  )}
                {successMsg && (
                  <div className="border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs rounded-xl px-4 py-3 font-medium">
                    ✓ {successMsg}
                  </div>
                )}

                <form onSubmit={handleChangePassword} className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700">
                      Fjalëkalimi i Ri
                    </label>
                    <input
                      type="password"
                      autoComplete="new-password"
                      autoFocus
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:border-[#007B3D] focus:ring-2 focus:ring-[#007B3D]/15"
                      placeholder="Min 10 karaktere"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700">
                      Konfirmo Fjalëkalimin e Ri
                    </label>
                    <input
                      type="password"
                      autoComplete="new-password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:border-[#007B3D] focus:ring-2 focus:ring-[#007B3D]/15"
                      placeholder="••••••••••"
                    />
                  </div>

                  <div className="flex gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setPhase('login');
                        setNewPassword('');
                        setConfirmPassword('');
                      }}
                      className="flex-1 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-semibold text-xs hover:bg-slate-50 transition-colors"
                    >
                      ← Kthehu
                    </button>
                    <button
                      type="submit"
                      disabled={loading || !newPassword || !confirmPassword}
                      className="flex-1 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs disabled:opacity-50 transition-colors"
                    >
                      {loading ? 'Po ruhet...' : 'Ruaj Fjalëkalimin'}
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500 px-1">
            <Link href="/" className="font-semibold text-[#005073] hover:text-[#007B3D] hover:underline">
              ← Kthehu te Faqja Kryesore
            </Link>
            <span>Aksesi monitorohet.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
