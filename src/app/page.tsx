'use client';

import React from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';

const TRACKS = [
  {
    title: 'Web Application Security',
    badge: 'OWASP Top 10 · HTTP',
    level: 'Easy – Medium',
    runtime: 'Mjedis Web i Izoluar',
    accent: 'from-[#007B3D] to-[#1D9A58]',
    desc: 'Eksploro dobësi reale web si SQL Injection, XSS, Broken Access Control dhe API misconfigurations në laboratorë të dedikuar.',
    icon: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9"
      />
    ),
  },
  {
    title: 'Network Security & Traffic Analysis',
    badge: 'TCP/IP · SSH · Scanning',
    level: 'Medium',
    runtime: 'Laborator Rrjeti',
    accent: 'from-[#005073] to-[#049FD9]',
    desc: 'Praktiko skanimin e portave, analizën e shërbimeve të rrjetit dhe zbulimin e konfigurimeve të pasigurta në sesione të ndara.',
    icon: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M8.111 16.404a5.5 5.5 0 017.778 0M12 20h.01m-7.08-7.071c3.904-3.905 10.236-3.905 14.14 0M1.394 9.393c5.857-5.857 15.355-5.857 21.213 0"
      />
    ),
  },
  {
    title: 'Linux & Privilege Escalation',
    badge: 'SSH Terminal · Sudo / Kernel',
    level: 'Medium – Hard',
    runtime: 'Sistem Linux i Dedikuar',
    accent: 'from-[#0B253A] to-[#007B3D]',
    desc: 'Lidhu me SSH në mjedise praktike Linux, analizo shërbimet e sistemit, lejet e skedarëve dhe rrit privilegjet si profesionist.',
    icon: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M8 9l3 3-3 3m5 0h3M5 20h14a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
      />
    ),
  },
  {
    title: 'Digital Forensics & Blue Team',
    badge: 'Logs · Incident Response',
    level: 'Medium',
    runtime: 'Laborator Analitik',
    accent: 'from-[#0F766E] to-[#049FD9]',
    desc: 'Gjurmo incidentet përmes log-eve të sistemit, skedarëve të memories dhe sinjaleve të sigurisë në mjedise të dedikuara.',
    icon: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
      />
    ),
  },
  {
    title: 'Reverse Engineering & Binary',
    badge: 'ELF · Assembly · TCP',
    level: 'Hard',
    runtime: 'Shërbim i Dedikuar',
    accent: 'from-[#1E293B] to-[#4F46E5]',
    desc: 'Dekompilo dhe analizo binare, kupto rrjedhën e ekzekutimit dhe identifiko dobësitë e memories në shërbime TCP.',
    icon: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4"
      />
    ),
  },
  {
    title: 'Cryptography & Active Defense',
    badge: 'TLS · Ciphers · Auth',
    level: 'Easy – Hard',
    runtime: 'Mjedis Praktik',
    accent: 'from-[#B45309] to-[#D97706]',
    desc: 'Testo implementime kriptografike, gjenerimin e çelësave, token-et dhe protokollet e autentikimit në sfida praktike.',
    icon: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
      />
    ),
  },
];

const STEPS = [
  {
    num: '01',
    title: 'Identifikohu me Llogarinë Akademike',
    desc: 'Përdor llogarinë tënde ekzistuese të shkollës pa regjistrime të dyfishta. Sistemi sinkronizon aksesin automatikisht.',
  },
  {
    num: '02',
    title: 'Caktimi Automatik i Burimeve',
    desc: 'Platforma balancon automatikisht ngarkesën dhe cakton burimet optimale të laboratorit për sesionin tënd.',
  },
  {
    num: '03',
    title: 'Nisja e Sesionit & Verifikimi',
    desc: 'Brenda pak çastesh hapet mjedisi yt privat me akses të autorizuar Web ose SSH dhe pastrim automatik pas përfundimit.',
  },
];

export default function HomePage() {
  const { user, isLoading } = useAuth();
  const primaryHref = user ? '/dashboard' : '/login';

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F7FA] text-slate-900">
      {/* Top Sticky NetAcad Navbar */}
      <header className="sticky top-0 z-50 bg-white/95 backdrop-blur border-b border-slate-200 shadow-academy-sm">
        <div className="h-1 w-full bg-gradient-to-r from-[#007B3D] via-[#1D9A58] to-[#049FD9]" />
        <div className="w-full px-3 sm:px-5 lg:px-6 h-14 sm:h-16 flex items-center justify-between gap-4">
          {/* Brand */}
          <Link href="/" className="flex items-center gap-3 group">
            <div className="w-9 h-9 rounded-xl bg-[#0B253A] flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
              <svg
                className="w-5 h-5 text-[#00B55E]"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 3l7 3.5v5c0 4.5-3 8.5-7 9.5-4-1-7-5-7-9.5v-5L12 3z"
                />
                <path strokeLinecap="round" strokeLinejoin="round" d="M9.5 12.5l1.8 1.8 3.7-3.8" />
              </svg>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-lg tracking-tight text-[#0B253A]">CyberRange</span>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-[#007B3D] border border-emerald-200">
                  Academy
                </span>
              </div>
              <span className="text-[11px] text-slate-500 hidden sm:block -mt-0.5">
                Virtual Cybersecurity Labs
              </span>
            </div>
          </Link>

          {/* Center Anchor Links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-semibold text-slate-600">
            <a href="#katalogu" className="hover:text-[#007B3D] transition-colors">
              Fushat e Praktikës
            </a>
            <a href="#si-funksionon" className="hover:text-[#007B3D] transition-colors">
              Si Funksionon
            </a>
            <a href="#platforma" className="hover:text-[#007B3D] transition-colors">
              Siguria &amp; Mjedisi
            </a>
            <a href="#instruktoret" className="hover:text-[#007B3D] transition-colors">
              Për Instruktorët
            </a>
          </nav>

          {/* Right Auth Actions */}
          <div className="flex items-center gap-2.5">
            {!isLoading && user ? (
              <>
                <span className="hidden sm:inline text-xs font-medium text-slate-600">
                  {user.displayName || user.username}
                </span>
                <Link
                  href="/dashboard"
                  className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold bg-[#007B3D] hover:bg-[#006632] text-white px-4 py-2.5 rounded-xl shadow-sm transition-all"
                >
                  <span>Hap Panelin Tim</span>
                  <span>→</span>
                </Link>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className="hidden sm:inline-flex text-xs sm:text-sm font-semibold text-slate-700 hover:text-[#007B3D] px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:border-[#007B3D]/40 transition-all"
                >
                  Hyr në Llogari
                </Link>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold bg-[#007B3D] hover:bg-[#006632] text-white px-4 py-2.5 rounded-xl shadow-sm transition-all"
                >
                  <span>Fillo Laboratorët</span>
                  <span>→</span>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section (NetAcad Signature Navy Showcase) */}
      <section className="netacad-hero-pattern text-white relative overflow-hidden">
        <div className="w-full px-3 sm:px-5 lg:px-6 py-10 sm:py-14 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            {/* Hero Left Copy */}
            <div className="lg:col-span-7 space-y-5">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 text-[#38BDF8]">
                <span className="w-2 h-2 rounded-full bg-[#00B55E] animate-pulse" />
                Platforma Akademike e Sigurisë Kibernetike
              </div>

              <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.12] text-white">
                Ndërto Aftësi Reale në Siguri Kibernetike përmes Praktikës.
              </h1>

              <p className="text-slate-300 text-base sm:text-lg leading-relaxed max-w-3xl">
                Lanso me një klikim laboratorë praktikë për siguri kibernetike. Çdo student merr
                mjedisin e vet të dedikuar me akses të autorizuar Web ose SSH dhe sesione me
                kohëzgjatje të kontrolluar.
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 pt-2">
                <Link
                  href={primaryHref}
                  className="inline-flex items-center justify-center gap-2 bg-[#007B3D] hover:bg-[#009149] text-white font-bold text-sm px-6 py-3.5 rounded-xl shadow-lg transition-all"
                >
                  <span>{user ? 'Shko te Laboratorët e Mi' : 'Hyr dhe Fillo Praktikën'}</span>
                  <span>→</span>
                </Link>
                <a
                  href="#katalogu"
                  className="inline-flex items-center justify-center gap-2 bg-white/10 hover:bg-white/15 border border-white/20 text-white font-semibold text-sm px-6 py-3.5 rounded-xl backdrop-blur-sm transition-all"
                >
                  Eksploro Shtigjet e Sfidave
                </a>
              </div>

              <div className="flex flex-wrap items-center gap-6 pt-3 text-xs text-slate-300">
                <span className="flex items-center gap-1.5">
                  <span className="text-[#00B55E] font-bold">✓</span> Pa instalime lokale
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="text-[#00B55E] font-bold">✓</span> Laboratorë të dedikuar
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="text-[#00B55E] font-bold">✓</span> Llogari Akademike SSO
                </span>
              </div>
            </div>

            {/* Hero Right Visual Preview Card */}
            <div className="lg:col-span-5">
              <div className="bg-white text-slate-900 rounded-2xl shadow-2xl border border-slate-200/80 overflow-hidden">
                <div className="bg-[#0F2F4A] px-5 py-3.5 flex items-center justify-between text-white">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#00B55E]" />
                    <span className="text-xs font-bold tracking-wide uppercase">
                      Pamje e Laboratorit Praktik
                    </span>
                  </div>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                    SESION AKTIV
                  </span>
                </div>

                <div className="p-5 space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#005073]">
                        Web Security · 500 Pikë
                      </span>
                      <h3 className="font-bold text-base text-slate-900 mt-0.5">
                        OWASP Web Security Lab
                      </h3>
                    </div>
                    <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-sky-50 text-[#005073] border border-sky-200">
                      Sesioni #1
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                      <span className="text-slate-500 text-[10px] block">Mjedisi</span>
                      <span className="font-bold text-slate-800">I Dedikuar</span>
                    </div>
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                      <span className="text-slate-500 text-[10px] block">Protokolli</span>
                      <span className="font-bold text-slate-800">HTTPS / SSH</span>
                    </div>
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                      <span className="text-slate-500 text-[10px] block">Kohëzgjatja</span>
                      <span className="font-bold text-slate-800">60 Min TTL</span>
                    </div>
                  </div>

                  <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex items-center justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-bold uppercase text-[#007B3D] block">
                        Aksesi i Autentikuar
                      </span>
                      <span className="font-mono text-xs font-bold text-slate-800">
                        Hyrje e mbrojtur pas sesionit të studentit
                      </span>
                    </div>
                    <Link
                      href={primaryHref}
                      className="text-[11px] font-bold bg-[#007B3D] hover:bg-[#006632] text-white px-3 py-1.5 rounded-lg whitespace-nowrap"
                    >
                      {user ? 'Hap Panelin ↗' : 'Identifikohu →'}
                    </Link>
                  </div>

                  {/* Mini status footer */}
                  <div className="border-t border-slate-100 pt-3 flex items-center justify-between text-[11px] text-slate-500">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-[#007B3D]" />
                      <strong className="text-slate-700">Klasteri Akademik</strong> Aktiv
                    </span>
                    <span className="font-semibold text-[#005073]">Vlerësim Dinamik</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Metrics Trust Bar */}
      <section className="bg-white border-b border-slate-200">
        <div className="w-full px-3 sm:px-5 lg:px-6 py-5 sm:py-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
            {[
              { value: 'Klaster Multi-Nyje', label: 'Balancim Automatik i Ngarkesës' },
              { value: 'Web · SSH · TCP', label: 'Lloje Fleksibël Laboratorësh' },
              { value: 'Teoria e Lojërave', label: 'Pikëzim Dinamik i Drejtë' },
              { value: 'SSO Akademik', label: 'Autentikim i Kontrolluar' },
            ].map((stat) => (
              <div key={stat.label} className="space-y-1">
                <div className="text-lg sm:text-xl font-extrabold text-[#0B253A]">
                  {stat.value}
                </div>
                <div className="text-xs text-slate-500 font-medium">{stat.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Learning Tracks / Categories Section (#katalogu) */}
      <section id="katalogu" className="py-10 sm:py-14">
        <div className="w-full px-3 sm:px-5 lg:px-6 space-y-7">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2 max-w-3xl">
              <span className="text-xs font-bold uppercase tracking-wider text-[#007B3D]">
                Katalogu i Shtigjeve
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                Fushat e Praktikës në CyberRange Academy
              </h2>
              <p className="text-sm text-slate-600">
                Çdo fushë përmban sfida praktike me makina të izoluara, të dizajnuara për të
                zhvilluar aftësi reale ofensive dhe mbrojtëse.
              </p>
            </div>
            <Link
              href={primaryHref}
              className="text-sm font-bold text-[#005073] hover:text-[#049FD9] inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span>Shiko Sfidat Aktive</span>
              <span>→</span>
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            {TRACKS.map((track) => (
              <div
                key={track.title}
                className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-academy-sm hover:shadow-academy-md hover:-translate-y-0.5 transition-all duration-200 flex flex-col"
              >
                <div className={`h-2 w-full bg-gradient-to-r ${track.accent}`} />
                <div className="p-6 flex-1 flex flex-col justify-between space-y-5">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-[#0B253A]">
                        <svg
                          className="w-5 h-5"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                          strokeWidth="1.9"
                        >
                          {track.icon}
                        </svg>
                      </div>
                      <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                        {track.level}
                      </span>
                    </div>

                    <div>
                      <span className="text-[11px] font-bold text-[#005073] uppercase tracking-wider">
                        {track.badge}
                      </span>
                      <h3 className="text-lg font-bold text-slate-900 mt-1">{track.title}</h3>
                      <p className="text-xs text-slate-600 leading-relaxed mt-2">{track.desc}</p>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-500">
                      {track.runtime}
                    </span>
                    <Link
                      href={primaryHref}
                      className="text-xs font-bold text-[#007B3D] hover:text-[#006632] inline-flex items-center gap-1"
                    >
                      <span>{user ? 'Nis Sfidën' : 'Hyr për ta Nisur'}</span>
                      <span>→</span>
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works Section (#si-funksionon) */}
      <section id="si-funksionon" className="py-10 sm:py-12 bg-white border-y border-slate-200">
        <div className="w-full px-3 sm:px-5 lg:px-6 space-y-7">
          <div className="text-center max-w-3xl mx-auto space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[#007B3D]">
              Rrjedha e Punës
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              Nga Identifikimi te Laboratori Yt në 3 Hapa
            </h2>
            <p className="text-sm text-slate-600">
              Platforma automatizon orkestrimin e plotë të makinave virtuale pa konfigurime manuale.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
            {STEPS.map((st) => (
              <div
                key={st.num}
                className="bg-[#F8FAFC] border border-slate-200 rounded-2xl p-6 space-y-3"
              >
                <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#0B253A] text-[#00B55E] font-mono font-bold text-sm">
                  {st.num}
                </span>
                <h3 className="text-base font-bold text-slate-900">{st.title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{st.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Platform & Security Highlight (#platforma) */}
      <section id="platforma" className="py-10 sm:py-12">
        <div className="w-full px-3 sm:px-5 lg:px-6">
          <div className="bg-[#0B253A] text-white rounded-2xl sm:rounded-3xl p-6 sm:p-10 shadow-academy-lg grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-4">
              <span className="text-xs font-bold uppercase tracking-wider text-[#38BDF8]">
                Mjedisi Akademik
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                Laboratorë të Dedikuar me Pastrim Automatik &amp; Vlerësim të Drejtë
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                Çdo sesion laboratorik është i lidhur me llogarinë e studentit, kontrollohet me
                kufij kohorë dhe pastrohet automatikisht pas përfundimit për të garantuar mjedis të
                pastër për çdo ushtrim.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-xs">
                {[
                  'Sesione të dedikuara me kontroll aksesi për çdo student',
                  'Verifikim me Flag, Kontroll Automatik ose Vlerësim Manual',
                  'Pikëzim dinamik sipas Teorisë së Lojërave',
                  'Pastrim automatik i resurseve pas skadimit të kohës',
                ].map((pt) => (
                  <div key={pt} className="flex items-start gap-2 text-slate-200">
                    <span className="text-[#00B55E] font-bold">✓</span>
                    <span>{pt}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 grid grid-cols-2 gap-3 text-xs">
              {[
                { name: 'Akses i Autorizuar', role: 'Verifikim i sesionit për çdo laborator', tag: 'RBAC' },
                { name: 'Nivele Vështirësie', role: 'Nga Easy deri në Legendary', tag: '5 Nivele' },
                { name: 'Koha e Sesionit', role: 'Zgjatje e kontrolluar dhe auto-cleanup', tag: 'TTL' },
                { name: 'Integriteti i Garës', role: 'Monitorim automatik i dorëzimeve', tag: 'Anti-Cheat' },
              ].map((card) => (
                <div
                  key={card.name}
                  className="rounded-2xl bg-white/10 border border-white/15 p-4 space-y-1 backdrop-blur-sm"
                >
                  <div className="font-bold text-white">{card.name}</div>
                  <div className="text-slate-300 text-[11px]">{card.role}</div>
                  <div className="font-mono text-[11px] text-[#38BDF8] pt-1">{card.tag}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* For Instructors / Admins (#instruktoret) */}
      <section id="instruktoret" className="pb-10 sm:pb-12">
        <div className="w-full px-3 sm:px-5 lg:px-6">
          <div className="bg-white border border-slate-200 rounded-2xl sm:rounded-3xl p-6 sm:p-8 shadow-academy-sm flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2 max-w-3xl">
              <span className="text-xs font-bold uppercase tracking-wider text-[#005073]">
                Për Instruktorët &amp; Administratorët
              </span>
              <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight">
                Menaxhim i Plotë i Sfidave, Vlerësimit dhe Studentëve
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Krijo dhe organizo sfida sipas nivelit, cakto metodën e verifikimit, rishiko
                dorëzimet e studentëve dhe monitoro sesionet aktive në kohë reale nga paneli
                administrativ.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 shrink-0">
              <Link
                href={primaryHref}
                className="inline-flex items-center justify-center gap-2 bg-[#0B253A] hover:bg-[#133856] text-white font-bold text-sm px-6 py-3.5 rounded-xl shadow-sm transition-all"
              >
                <span>{user ? 'Hap Panelin' : 'Hyr në Platformë'}</span>
                <span>→</span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* NetAcad Footer */}
      <footer className="bg-white border-t border-slate-200 py-6 mt-auto">
        <div className="w-full px-3 sm:px-5 lg:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-2.5 font-semibold text-slate-700">
            <span className="w-2.5 h-2.5 rounded-full bg-[#007B3D]" />
            <span>CyberRange Academy · Laboratorë Virtualë</span>
          </div>
          <div className="flex items-center gap-5">
            <a href="#katalogu" className="hover:text-[#007B3D]">
              Fushat
            </a>
            <a href="#si-funksionon" className="hover:text-[#007B3D]">
              Si Funksionon
            </a>
            <Link href={primaryHref} className="font-semibold text-[#007B3D] hover:underline">
              {user ? 'Paneli Im' : 'Identifikimi'}
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
