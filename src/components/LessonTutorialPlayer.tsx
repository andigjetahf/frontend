'use client';

import React, { useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { getLessonTutorials, type LessonTutorialItem } from '@/lib/lessonsApi';

interface TutorialStep {
  title: string;
  caption: string;
  badge: string;
  packetLabel: string;
  packetColor: string;
  fromIdx: number; // 0 = Client, 1 = Server, 2 = Security/DB
  toIdx: number;
  highlightNode: number;
  statusTag: string;
  statusTone: 'sky' | 'amber' | 'rose' | 'emerald';
  codeHint: string;
}

interface TutorialScenario {
  name: string;
  subtitle: string;
  nodes: [
    { icon: string; title: string; sub: string },
    { icon: string; title: string; sub: string },
    { icon: string; title: string; sub: string }
  ];
  steps: TutorialStep[];
}

// Zgjedh animacionin vektorial SVG të përshtatshëm sipas scenarioKey / sfidës / kategorisë së mësimit.
function buildScenario(
  category: string,
  challengeSlug?: string | null,
  scenarioKey?: string | null
): TutorialScenario {
  const key = (scenarioKey || '').toLowerCase();
  const cat = (category || '').toLowerCase();
  const slug = (challengeSlug || '').toLowerCase();

  // Skenari 5W për JWTCasino — Blue Team (pa spoiler: heq CAP-04, "id":3 dhe /admin/flag; përdor shembull gjenerik access.log).
  if (key === 'jwt-blue-5w' || key === 'jwt-blue' || slug.includes('jwt-casino-blue')) {
    return {
      name: 'Metoda 5W: Hetimi SOC & Forenzika JWT (Blue Team)',
      subtitle: 'Kupton Who, What, When, Where dhe Why me shembull të përgjithshëm log-esh (pa spoiler).',
      nodes: [
        { icon: '🕵️', title: 'Aktori / Klienti', sub: 'IP & User-Agent' },
        { icon: '🛡️', title: 'API Middleware', sub: 'jwt.verify + HS256' },
        { icon: '📋', title: 'Log-et & DB', sub: 'access.log & users.role' },
      ],
      steps: [
        {
          title: 'WHO (Kush) — Kush është aktori dhe objektivi?',
          caption: 'Identifiko IP-në burimore, User-Agent, ID e llogarisë dhe endpoint-in e ndjeshëm të synuar (p.sh. GET /api/reports/export) në log-et e sistemit.',
          badge: 'WHO · KUSH',
          packetLabel: 'IP burim + User-Agent → API',
          packetColor: '#049FD9',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 0,
          statusTag: 'Identifiko aktorin & objektivin',
          statusTone: 'sky',
          codeHint: 'ip=203.0.113.x ua=curl/8.x path=/api/reports/export',
        },
        {
          title: 'WHAT (Çfarë) — Çfarë anomalish kërkojmë?',
          caption: 'Kërko 401/403 të ndjekura nga 200 OK, header alg:"none" ose ndryshime të rolit (p.sh. "analyst" → "superadmin") pa ngjarje autentikimi.',
          badge: 'WHAT · ÇFARË',
          packetLabel: '403 → 200 · alg:"none" · T1606.001',
          packetColor: '#f43f5e',
          fromIdx: 1,
          toIdx: 2,
          highlightNode: 1,
          statusTag: 'RREZIK: True Positive i dyshuar',
          statusTone: 'rose',
          codeHint: '{"alg":"none","typ":"JWT"} . {"role":"superadmin"} . ""',
        },
        {
          title: 'WHEN (Kur) — Kur ndodhi incidenti (Timeline)?',
          caption: 'Rendit ngjarjet kronologjikisht përmes timestamp-eve për të ndarë fazën e reconnaissance (403) nga faza e exploitation (200 OK).',
          badge: 'WHEN · KUR',
          packetLabel: '10:01:02 (403) → 10:01:12 (200)',
          packetColor: '#f59e0b',
          fromIdx: 0,
          toIdx: 2,
          highlightNode: 1,
          statusTag: 'Ndërto Timeline kronologjik',
          statusTone: 'amber',
          codeHint: '10:01:02 403 -> 10:01:05 403 -> 10:01:12 200 OK',
        },
        {
          title: 'WHERE (Ku) — Ku gjenden provat digjitale?',
          caption: 'Në access.log, audit logs të autentikimit, reverse proxy logs dhe header-at Authorization: Bearer ... (NIST SP 800-92).',
          badge: 'WHERE · KU',
          packetLabel: 'access.log · Audit · Bearer JWT',
          packetColor: '#049FD9',
          fromIdx: 2,
          toIdx: 1,
          highlightNode: 2,
          statusTag: 'Korrelo 4 burimet e provave',
          statusTone: 'sky',
          codeHint: 'Authorization: Bearer <header>.<payload>.<sig>',
        },
        {
          title: 'WHY (Pse) — Pse korrelimi konfirmon incidentin?',
          caption: 'Lidhja e log-eve me JWT-në e dekoduar, kodin (jwt.verify + HS256) dhe rolin në DB konfirmon True Positive dhe nxjerr IOC-të.',
          badge: 'WHY · PSE',
          packetLabel: 'jwt.verify() + DB Role Check',
          packetColor: '#10b981',
          fromIdx: 1,
          toIdx: 2,
          highlightNode: 2,
          statusTag: 'Mbrojtja: Verify + DB Role',
          statusTone: 'emerald',
          codeHint: "jwt.verify(token, secret, { algorithms: ['HS256'] }); // ✅",
        },
      ],
    };
  }

  // Skenari 5W për JWTCasino — Red Team (pa spoiler: heq /admin/flag dhe payload-in e sfidës; përdor token shembull guest/basic).
  if (key === 'jwt-red-5w' || key === 'jwt-red' || slug.includes('jwt') || cat.includes('jwt')) {
    return {
      name: 'Metoda 5W: Anatomia JWT & Verifikimi i Nënshkrimit (Red Team)',
      subtitle: 'Kupton Who, What, When, Where dhe Why me një token shembull të përgjithshëm (pa spoiler).',
      nodes: [
        { icon: '💻', title: 'Shfletuesi / Klienti', sub: 'Authorization: Bearer' },
        { icon: '⚙️', title: 'Serveri API', sub: 'decode vs verify' },
        { icon: '🔐', title: 'Burim i Mbrojtur', sub: 'Privilegje / Role' },
      ],
      steps: [
        {
          title: 'WHO (Kush) — Kush e gjeneron dhe kush e dërgon JWT-në?',
          caption: 'Serveri e gjeneron token-in pas autentikimit; klienti e ruan (localStorage/Cookie) dhe e dërgon në çdo kërkesë me Authorization: Bearer.',
          badge: 'WHO · KUSH',
          packetLabel: 'Server → Klienti (Bearer JWT)',
          packetColor: '#10b981',
          fromIdx: 1,
          toIdx: 0,
          highlightNode: 1,
          statusTag: 'Gjeneruar nga serveri',
          statusTone: 'emerald',
          codeHint: 'eyJhbGciOiJIUzI1NiJ9.eyJ1c2VyIjoiZ3Vlc3QiLCJ0aWVyIjoiYmFzaWMifQ.<sig>',
        },
        {
          title: 'WHAT (Çfarë) — Çfarë ndodh me decode() ose alg: "none"?',
          caption: 'Kur serveri thërret jwt.decode() ose pranon alg:"none" pa verifikuar nënshkrimin me çelësin sekret, çdo pretendim i rremë pranohet (CWE-347).',
          badge: 'WHAT · ÇFARË',
          packetLabel: 'Pa verifikim nënshkrimi (CWE-347)',
          packetColor: '#f43f5e',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 1,
          statusTag: 'RREZIK: Signature e injoruar',
          statusTone: 'rose',
          codeHint: 'const payload = jwt.decode(token); // ❌ Pa verify!',
        },
        {
          title: 'WHEN (Kur) — Kur ndodh Privilege Escalation?',
          caption: 'Në arkitekturat stateless kur autorizimi bazohet vetëm te vlerat e payload-it të pa-nënshkruar (horizontal me ID, vertical me rol/tier).',
          badge: 'WHEN · KUR',
          packetLabel: 'tier: "basic" → "pro" (stateless)',
          packetColor: '#f59e0b',
          fromIdx: 1,
          toIdx: 2,
          highlightNode: 2,
          statusTag: 'Autorizim i dobët',
          statusTone: 'amber',
          codeHint: '// Vertical vs. Horizontal Privilege Escalation',
        },
        {
          title: 'WHERE (Ku) — Ku inspektohen token-at në DevTools?',
          caption: 'Në skedën Application → Local Storage / Cookies dhe Network → Request Headers → Authorization për të analizuar header-in dhe payload-in.',
          badge: 'WHERE · KU',
          packetLabel: 'Application · Network · Headers',
          packetColor: '#049FD9',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 0,
          statusTag: 'Inspekto token-in në DevTools',
          statusTone: 'sky',
          codeHint: 'F12 -> Application / Network -> Authorization: Bearer ...',
        },
        {
          title: 'WHY (Pse) — Pse Base64URL ≠ enkriptim & si mbrohet?',
          caption: 'Kushdo mund ta lexojë/ndryshojë JSON-in Base64URL. Mbrojtja: detyro jwt.verify() me algorithms: ["HS256"] dhe ri-verifiko privilegjet në server.',
          badge: 'WHY · PSE',
          packetLabel: 'jwt.verify() + algorithms allowlist',
          packetColor: '#10b981',
          fromIdx: 1,
          toIdx: 2,
          highlightNode: 1,
          statusTag: 'Mbrojtja: Verify + Allowlist',
          statusTone: 'emerald',
          codeHint: "jwt.verify(token, secret, { algorithms: ['HS256'] }); // ✅",
        },
      ],
    };
  }

  // Skenari 5W i dedikuar për Contextual OSINT Correlation + SQL Parser Behavior (Faza 24: PARA `sqli-auth-bypass-5w`, shembulli `operators` / `diana.p@corp.example`, pa spoiler).
  if (key === 'contextual-sqli-osint-5w' || slug.includes('juice-22-login-bender')) {
    return {
      name: 'Metoda 5W: Contextual OSINT Correlation & Sjellja e Parser-it SQL',
      subtitle: 'Kupton Who, What, When, Where dhe Why me shembullin e përgjithshëm operators / diana.p@corp.example (pa spoiler).',
      nodes: [
        { icon: '🔎', title: 'OSINT & Kontekst', sub: 'Konvencione & Network' },
        { icon: '⚙️', title: 'Backend / Parser', sub: 'Delimiters & Error Logs' },
        { icon: '🗄️', title: 'Motori SQL', sub: 'Operators & Auth Query' },
      ],
      steps: [
        {
          title: 'WHO (Kush) — Kush është objektivi dhe kush korrelon gjurmët?',
          caption: 'Objektivi është një përdorues specifik i regjistruar në sistem; studiuesi i sigurisë korrelon identitetin e tij nga gjurmët e shpërndara publike (OSINT).',
          badge: 'WHO · KUSH',
          packetLabel: 'Studiuesi (OSINT) → Llogari Specifike',
          packetColor: '#049FD9',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 0,
          statusTag: 'Korrelim identiteti (WSTG-IDNT-04)',
          statusTone: 'sky',
          codeHint: '// Emri publik + formati i domenit zbulojnë hipotezën e login_email',
        },
        {
          title: 'WHAT (Çfarë) — Çfarë ndodh kur korrelimi bashkohet me SQLi?',
          caption: 'Konvencioni i domenit të organizatës bashkohet me emrin e përdoruesit aktiv dhe futet në një pyetësor SQL të pasigurt me koment SQL (`-- `).',
          badge: 'WHAT · ÇFARË',
          packetLabel: 'OSINT Correlation + Targeted SQLi',
          packetColor: '#f43f5e',
          fromIdx: 1,
          toIdx: 2,
          highlightNode: 1,
          statusTag: 'RREZIK: CWE-89 + OSINT',
          statusTone: 'rose',
          codeHint: "SELECT * FROM operators WHERE login_email = 'diana.p@corp.example' -- '",
        },
        {
          title: 'WHEN (Kur) — Kur dështon sintaksa e parser-it SQL?',
          caption: 'Kur harrohet hapësira pas `-- ` në dialekte si MySQL/SQLite ose kur ngatërrohen kufizuesit e stringjeve (`\'` vs `"`), parser-i kthen gabim sintaksor.',
          badge: 'WHEN · KUR',
          packetLabel: 'Mungesë hapësire / Thonjëz e gabuar → Error',
          packetColor: '#f59e0b',
          fromIdx: 2,
          toIdx: 1,
          highlightNode: 2,
          statusTag: 'Gabim sintakse i parser-it SQL',
          statusTone: 'amber',
          codeHint: "--  (me hapësirë) vs '--' (pa hapësirë) ose \" vs '",
        },
        {
          title: 'WHERE (Ku) — Ku gjenden të dhënat ndihmëse për korrelim?',
          caption: 'Te autorët e komenteve/rishikimeve, struktura e emaileve të tjera të ekspozuara dhe përgjigjet HTTP 500 në skedën DevTools → Network.',
          badge: 'WHERE · KU',
          packetLabel: 'Komente · Formati i Domenit · Network 500',
          packetColor: '#049FD9',
          fromIdx: 2,
          toIdx: 0,
          highlightNode: 0,
          statusTag: 'Gjurmë OSINT & Error Responses',
          statusTone: 'sky',
          codeHint: 'F12 -> Network -> Status 500 / Response JSON',
        },
        {
          title: 'WHY (Pse) — Pse kombinimi i OSINT + SQLi është kaq kritik?',
          caption: 'Information Disclosure (formati i emrave/emaileve) shkurton zbulimin e objektivit, ndërsa SQLi e kthen atë në kompromentim direkt. Mbrojtja kërkon Prepared Statements + Generic Errors + Pseudonymization.',
          badge: 'WHY · PSE',
          packetLabel: 'Prepared Statements + Pseudonymization',
          packetColor: '#10b981',
          fromIdx: 1,
          toIdx: 2,
          highlightNode: 2,
          statusTag: 'Mbrojtja: $1 + Generic 401 + Pseudonym',
          statusTone: 'emerald',
          codeHint: 'db.query("SELECT * FROM operators WHERE login_email = $1", [email]); // ✅',
        },
      ],
    };
  }

  // Skenari 5W i dedikuar për Targeted SQL Injection + OSINT (Faza 23: vendoset PARA degës gjenerike `injection`, shembulli `members` / `ana.k`, pa spoiler).
  if (key === 'targeted-sqli-5w' || slug.includes('juice-21-login-jim')) {
    return {
      name: 'Metoda 5W: Targeted SQL Injection & Zbulimi OSINT i Identiteteve',
      subtitle: 'Kupton Who, What, When, Where dhe Why me shembullin e përgjithshëm members / ana.k (pa spoiler).',
      nodes: [
        { icon: '🕵️', title: 'Klienti / OSINT', sub: 'Gjurmë Publike & API' },
        { icon: '⚙️', title: 'Backend', sub: 'Concat vs. Prepared' },
        { icon: '🗄️', title: 'Motori SQL', sub: 'Targeted WHERE vs OR 1=1' },
      ],
      steps: [
        {
          title: 'WHO (Kush) — Kush është objektivi dhe kush e zbulon?',
          caption: 'Objektivi është një llogari specifike joadministrative e një përdoruesi të aplikacionit; sulmuesi e zbulon identitetin e saj nga gjurmët publike në faqe.',
          badge: 'WHO · KUSH',
          packetLabel: 'Sulmuesi (OSINT) → Llogari Specifike',
          packetColor: '#049FD9',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 0,
          statusTag: 'Objektiv: Përdorues jo-admin',
          statusTone: 'sky',
          codeHint: '// Përdoruesi i synuar nuk është rreshti i parë (admin) në tabelë',
        },
        {
          title: 'WHAT (Çfarë) — Çfarë është Targeted SQL Injection + OSINT?',
          caption: 'Kombinimi i gjetjes së email-it/username-it në seksionet publike (Information Disclosure) me barazinë e saktë në WHERE dhe komentin SQL (--).',
          badge: 'WHAT · ÇFARË',
          packetLabel: 'OSINT + WHERE target + --',
          packetColor: '#f43f5e',
          fromIdx: 1,
          toIdx: 2,
          highlightNode: 1,
          statusTag: 'RREZIK: Targeted SQLi (CWE-89)',
          statusTone: 'rose',
          codeHint: "SELECT * FROM members WHERE username = 'ana.k' -- ' AND pass = '...'",
        },
        {
          title: 'WHEN (Kur) — Kur dështon payload-i gjenerik OR 1=1?',
          caption: 'Kur llogaria e synuar nuk është rreshti i parë në tabelën e përdoruesve, OR 1=1 hyn te rreshti #1 (admin); ndaj kërkohet kusht i saktë barazie (=).',
          badge: 'WHEN · KUR',
          packetLabel: 'OR 1=1 -> ID #1 ≠ Objektivi',
          packetColor: '#f59e0b',
          fromIdx: 0,
          toIdx: 2,
          highlightNode: 2,
          statusTag: 'Kërkohet kusht specifik WHERE =',
          statusTone: 'amber',
          codeHint: "username = 'ana.k' --  // Zgjedh saktësisht rreshtin e ana.k",
        },
        {
          title: 'WHERE (Ku) — Ku gjenden gjurmët e identiteteve?',
          caption: 'Në rishikimet e produkteve, postimet ose komentet publike, metadata-t e profilit dhe përgjigjet JSON në skedën DevTools → Network.',
          badge: 'WHERE · KU',
          packetLabel: 'Rishikime · Komente · Network JSON',
          packetColor: '#049FD9',
          fromIdx: 2,
          toIdx: 0,
          highlightNode: 0,
          statusTag: 'OSINT / User Enumeration',
          statusTone: 'sky',
          codeHint: 'F12 -> Network -> Response JSON ({ "author": "...", "email": "..." })',
        },
        {
          title: 'WHY (Pse) — Pse duhen Prepared Statements + Maskimi i Emaileve?',
          caption: 'Parameterized Queries ($1/?) e ndalojnë SQLi në DB, ndërsa maskimi i emaileve (a***@domain.com) në ndërfaqen publike mbyll ekspozimin OSINT.',
          badge: 'WHY · PSE',
          packetLabel: 'Prepared Statements + Data Minimization',
          packetColor: '#10b981',
          fromIdx: 1,
          toIdx: 2,
          highlightNode: 2,
          statusTag: 'Mbrojtja: $1/? + a***@domain.com',
          statusTone: 'emerald',
          codeHint: 'db.query("SELECT * FROM members WHERE username = $1", [user]); // ✅',
        },
      ],
    };
  }

  // Skenari 5W i dedikuar për SQL Injection & Authentication Bypass (pa spoiler: shembulli `staff_accounts` / `badge_id`).
  if (
    key === 'sqli-auth-bypass-5w' ||
    slug.includes('juice-13-login-admin') ||
    cat.includes('injection')
  ) {
    return {
      name: 'Metoda 5W: SQL Injection & Authentication Bypass',
      subtitle: 'Kupton Who, What, When, Where dhe Why me shembullin staff_accounts / badge_id (pa spoiler).',
      nodes: [
        { icon: '💻', title: 'Klienti', sub: 'Input / API Request' },
        { icon: '⚙️', title: 'Backend', sub: 'Concat vs. Prepared' },
        { icon: '🗄️', title: 'Motori SQL', sub: 'Parser & WHERE Clause' },
      ],
      steps: [
        {
          title: 'WHO (Kush) — Kush dërgon vs. kush ekzekuton query-n?',
          caption: 'Klienti dërgon hyrjen e pabesuar përmes fushave të autentikimit/API, ndërsa motori SQL e ekzekuton pyetësorin me privilegjet e aplikacionit.',
          badge: 'WHO · KUSH',
          packetLabel: 'Klienti → Backend → Motori SQL',
          packetColor: '#049FD9',
          fromIdx: 0,
          toIdx: 2,
          highlightNode: 0,
          statusTag: 'Input i pabesuar',
          statusTone: 'sky',
          codeHint: '// Çdo karakter i ardhur nga klienti është i pabesuar',
        },
        {
          title: 'WHAT (Çfarë) — Çfarë ndodh me string concatenation?',
          caption: 'Kur inputi bashkohet direkt me SQL (SELECT * FROM staff_accounts WHERE badge_id = \'...\'), humbet kufiri mes të dhënave dhe kodit.',
          badge: 'WHAT · ÇFARË',
          packetLabel: 'String Concatenation (CWE-89)',
          packetColor: '#f43f5e',
          fromIdx: 1,
          toIdx: 2,
          highlightNode: 1,
          statusTag: 'RREZIK: CWE-89 / SQLi',
          statusTone: 'rose',
          codeHint: '"SELECT * FROM staff_accounts WHERE badge_id = \'" + id + "\'" // ❌',
        },
        {
          title: 'WHEN (Kur) — Kur anashkalohet fjalëkalimi?',
          caption: 'Kur kushti WHERE vlerësohet gjithmonë TRUE (logjikë booleane) ose kur pjesa e verifikimit të fjalëkalimit komentohet (-- / /* */).',
          badge: 'WHEN · KUR',
          packetLabel: 'WHERE → TRUE / Koment SQL',
          packetColor: '#f59e0b',
          fromIdx: 0,
          toIdx: 2,
          highlightNode: 2,
          statusTag: 'Authentication Bypass',
          statusTone: 'amber',
          codeHint: '// Tautologji booleane ose komentim i kushtit të dytë',
        },
        {
          title: 'WHERE (Ku) — Ku vërehen sinjalet e SQLi?',
          caption: 'Te skeda Network në DevTools: përgjigjet e serverit, gabimet sintaksore SQL në HTTP 500 ose ndryshimet e papritura në autentikim.',
          badge: 'WHERE · KU',
          packetLabel: 'Network · Status 500 / Response',
          packetColor: '#049FD9',
          fromIdx: 2,
          toIdx: 0,
          highlightNode: 0,
          statusTag: 'Analizo përgjigjet HTTP',
          statusTone: 'sky',
          codeHint: 'F12 -> Network -> Status (401 vs 500 vs 200)',
        },
        {
          title: 'WHY (Pse) — Pse Prepared Statements e mbyllin në rrënjë?',
          caption: 'Databaza e kompilon strukturën e query-t përpara se të fusë vlerat e parametrave (? / $1), duke ndarë rreptësisht kodin nga të dhënat.',
          badge: 'WHY · PSE',
          packetLabel: 'Parameterized Query (?, $1)',
          packetColor: '#10b981',
          fromIdx: 1,
          toIdx: 2,
          highlightNode: 2,
          statusTag: 'Mbrojtja: Prepared Statement',
          statusTone: 'emerald',
          codeHint: 'db.get("SELECT * FROM staff_accounts WHERE badge_id = ?", [id]); // ✅',
        },
      ],
    };
  }

  // Skenari 5W i dedikuar për IDOR / BOLA (pa spoiler: vendoset përpara degës `cat.includes('access control')`; shembulli `/api/invoices/104`).
  if (key === 'idor-bola-5w' || slug.includes('juice-12-view-basket')) {
    return {
      name: 'Metoda 5W: IDOR & Broken Object Level Authorization (BOLA)',
      subtitle: 'Kupton Who, What, When, Where dhe Why me shembullin /api/invoices/104 vs 105 (pa spoiler).',
      nodes: [
        { icon: '👤', title: 'Përdoruesi A', sub: 'Sesioni aktiv (userId=A)' },
        { icon: '🔀', title: 'API Endpoint', sub: 'GET /api/invoices/:id' },
        { icon: '🗄️', title: 'Databaza', sub: 'Ownership Check' },
      ],
      steps: [
        {
          title: 'WHO (Kush) — Kush kërkon vs. kujt i përket objekti?',
          caption: 'Përdoruesi i autentikuar A bën kërkesën HTTP, por objekti i kërkuar në databazë i përket realisht përdoruesit B.',
          badge: 'WHO · KUSH',
          packetLabel: 'User A → Objekti i User B',
          packetColor: '#049FD9',
          fromIdx: 0,
          toIdx: 2,
          highlightNode: 0,
          statusTag: 'Mospërputhje pronësie',
          statusTone: 'sky',
          codeHint: '// req.user.id (A) !== resource.userId (B)',
        },
        {
          title: 'WHAT (Çfarë) — Çfarë është IDOR / BOLA (API1 / CWE-639)?',
          caption: 'Kur aplikacioni ekspozon një ID sekuenciale (p.sh. /api/invoices/104) dhe kthen të dhënat e 105 pa kontrolluar pronësinë.',
          badge: 'WHAT · ÇFARË',
          packetLabel: 'GET /api/invoices/105 → 200 OK',
          packetColor: '#f43f5e',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 1,
          statusTag: 'RREZIK: CWE-639 / BOLA',
          statusTone: 'rose',
          codeHint: 'db.invoice.findUnique({ where: { id } }); // ❌ Pa userId!',
        },
        {
          title: 'WHEN (Kur) — Kur ndodh shfrytëzimi i IDOR?',
          caption: 'Sa herë që klienti ndryshon një ID/identifikues në URL, trupin JSON ose storage të shfletuesit dhe serveri i beson verbërisht.',
          badge: 'WHEN · KUR',
          packetLabel: 'Ndryshim i ID-së në tranzit/storage',
          packetColor: '#f59e0b',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 1,
          statusTag: 'Çelës i kontrolluar nga klienti',
          statusTone: 'amber',
          codeHint: '// Edhe UUID nuk e zëvendëson kontrollin e pronësisë!',
        },
        {
          title: 'WHERE (Ku) — Ku gjurmohen identifikuesit në DevTools?',
          caption: 'Te skeda Network → Fetch/XHR për thirrjet REST me ID në path/query dhe te Application → Session/Local Storage.',
          badge: 'WHERE · KU',
          packetLabel: 'Network · Application Storage',
          packetColor: '#049FD9',
          fromIdx: 0,
          toIdx: 2,
          highlightNode: 0,
          statusTag: 'Inspekto ID-të e burimeve',
          statusTone: 'sky',
          codeHint: 'F12 -> Network / Application -> Storage',
        },
        {
          title: 'WHY (Pse) — Pse AuthN nuk mjafton?',
          caption: 'Të jesh i loguar nuk të jep të drejtë mbi objektet e të tjerëve. Çdo query në DB duhet filtruar me sesionin aktiv (userId).',
          badge: 'WHY · PSE',
          packetLabel: '403 Forbidden (Ownership Check)',
          packetColor: '#10b981',
          fromIdx: 2,
          toIdx: 0,
          highlightNode: 2,
          statusTag: 'Mbrojtja: resource.userId === req.user.id',
          statusTone: 'emerald',
          codeHint: 'where: { id, userId: req.user.id } // ✅',
        },
      ],
    };
  }

  // Skenari 5W i dedikuar për Directory Listing / Autoindex Exposure (CWE-548) — vendoset përpara `broken-access-control-5w` (shembull i palidhur: GET /uploads/invoices/).
  if (
    key === 'directory-listing-5w' ||
    slug.includes('juice-18-directory-listing')
  ) {
    return {
      name: 'Metoda 5W: Directory Listing (CWE-548) & Autoindex Exposure',
      subtitle: 'Kupton Who, What, When, Where dhe Why me shembullin GET /uploads/invoices/ (pa spoiler).',
      nodes: [
        { icon: '🧭', title: 'Klienti / Skaneri', sub: 'Kërkesë GET /direktori/' },
        { icon: '🗂️', title: 'Web Server', sub: 'autoindex / Indexes' },
        { icon: '📄', title: 'Lista e Skedarëve', sub: 'Index of /uploads/invoices/' },
      ],
      steps: [
        {
          title: 'WHO (Kush) — Kush e gjeneron dhe kush e lexon?',
          caption: 'Moduli i indeksimit të serverit web gjeneron listën automatike; kur mungon autentikimi, çdo vizitor ose skaner i automatizuar e lexon atë.',
          badge: 'WHO · KUSH',
          packetLabel: 'Vizitor / Skaner → Autoindex',
          packetColor: '#049FD9',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 1,
          statusTag: 'Mungon kontrolli i aksesit',
          statusTone: 'sky',
          codeHint: '// Pa auth: lista bëhet publike për këdo',
        },
        {
          title: 'WHAT (Çfarë) — Çfarë ekspozon CWE-548?',
          caption: 'Directory Listing shfaq emrat e skedarëve, madhësitë, datat e modifikimit dhe shpesh skedarë të harruar (.bak, arkiva ose konfigurime të vjetra).',
          badge: 'WHAT · ÇFARË',
          packetLabel: 'Index of /uploads/invoices/',
          packetColor: '#f59e0b',
          fromIdx: 1,
          toIdx: 2,
          highlightNode: 2,
          statusTag: 'CWE-548 · Ekspozim liste',
          statusTone: 'amber',
          codeHint: 'Index of /uploads/invoices/ -> report_old.bak',
        },
        {
          title: 'WHEN (Kur) — Kur aktivizohet indeksimi automatik?',
          caption: 'Kur një direktori nuk përmban skedar parazgjedhur (si index.html) dhe serveri ka të aktivizuar autoindex on (Nginx), Options +Indexes (Apache) ose serve-index (Express).',
          badge: 'WHEN · KUR',
          packetLabel: 'Pa index.html + Autoindex ON',
          packetColor: '#f43f5e',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 1,
          statusTag: 'Konfigurim i pasigurt',
          statusTone: 'rose',
          codeHint: 'GET /uploads/invoices/ -> 200 OK (Index of)',
        },
        {
          title: 'WHERE (Ku) — Ku dallohet gjatë analizës?',
          caption: 'Në skedën Network duke inspektuar rrugët prind të burimeve statike që ngarkon aplikacioni dhe në HTML-në e kthyer me titullin Index of /....',
          badge: 'WHERE · KU',
          packetLabel: 'Network · Parent Path → HTML',
          packetColor: '#049FD9',
          fromIdx: 0,
          toIdx: 2,
          highlightNode: 0,
          statusTag: 'Inspekto titullin Index of',
          statusTone: 'sky',
          codeHint: 'F12 -> Network -> Response: <title>Index of /...</title>',
        },
        {
          title: 'WHY (Pse) — Pse duhen çaktivizimi & RBAC?',
          caption: 'Fshehja e listës me autoindex off / Options -Indexes ndalon zbulimin e hartës së skedarëve, ndërsa autentikimi/RBAC mbron aksesin direkt te çdo skedar.',
          badge: 'WHY · PSE',
          packetLabel: 'autoindex off + RBAC (403)',
          packetColor: '#10b981',
          fromIdx: 1,
          toIdx: 0,
          highlightNode: 1,
          statusTag: 'Mbrojtja: 403 & RBAC',
          statusTone: 'emerald',
          codeHint: 'autoindex off; // Nginx | Options -Indexes // Apache ✅',
        },
      ],
    };
  }

  // Skenari 5W i dedikuar për Identity Spoofing / Payload Tampering (CWE-284) — vendoset përpara `broken-access-control-5w` (shembull i palidhur: POST /api/tickets).
  if (
    key === 'identity-spoofing-5w' ||
    slug.includes('juice-20-forged-feedback')
  ) {
    return {
      name: 'Metoda 5W: Identity Spoofing (CWE-284) & Session-Derived Identity',
      subtitle: 'Kupton Who, What, When, Where dhe Why me shembullin POST /api/tickets (pa spoiler).',
      nodes: [
        { icon: '👤', title: 'Përdoruesi A', sub: 'DevTools / Proxy' },
        { icon: '📨', title: 'Kërkesa POST', sub: 'Payload JSON / Hidden' },
        { icon: '🔐', title: 'Backend & DB', sub: 'JWT req.user.id' },
      ],
      steps: [
        {
          title: 'WHO (Kush) — Kush dërgon vs. në emër të kujt ruhet?',
          caption: 'Përdoruesi A (ose një vizitor) dërgon kërkesën HTTP, por kur serveri i beson payload-it, veprimi regjistrohet sikur ta kishte kryer Përdoruesi B.',
          badge: 'WHO · KUSH',
          packetLabel: 'A dërgon si B (Impersonation)',
          packetColor: '#049FD9',
          fromIdx: 0,
          toIdx: 2,
          highlightNode: 0,
          statusTag: 'Shtirje identiteti (Spoofing)',
          statusTone: 'sky',
          codeHint: '// Klienti A ≠ Autori i pretenduar B',
        },
        {
          title: 'WHAT (Çfarë) — Çfarë është Payload Tampering?',
          caption: 'Ndryshimi i një fushe të fshehur ose parametri identiteti në një kërkesë POST/PUT (shembull: POST /api/tickets me {"reporterId": 102, "message": "..."}).',
          badge: 'WHAT · ÇFARË',
          packetLabel: 'POST /api/tickets {reporterId: 102}',
          packetColor: '#f59e0b',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 1,
          statusTag: 'CWE-284 / CWE-639',
          statusTone: 'amber',
          codeHint: '{ "reporterId": 102, "message": "..." } // i manipuluar',
        },
        {
          title: 'WHEN (Kur) — Kur ndodh kjo dobësi?',
          caption: 'Kur frontend-i e dërgon ID-në e autorit në trupin e kërkesës dhe backend-i e ruan direkt në databazë pa e krahasuar me sesionin e autentikuar.',
          badge: 'WHEN · KUR',
          packetLabel: 'db.create(req.body) pa kontroll',
          packetColor: '#f43f5e',
          fromIdx: 1,
          toIdx: 2,
          highlightNode: 2,
          statusTag: 'Mass Assignment / Spoofing',
          statusTone: 'rose',
          codeHint: 'reporterId: req.body.reporterId // ❌ e pasigurt',
        },
        {
          title: 'WHERE (Ku) — Ku dallohen fushat e fshehura?',
          caption: 'Në DOM / Elements për <input type="hidden"> dhe në skedën Network → Fetch/XHR → Request Payload për objektet JSON.',
          badge: 'WHERE · KU',
          packetLabel: 'DOM & Network → Request Payload',
          packetColor: '#049FD9',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 1,
          statusTag: 'Inspekto Payload-in JSON',
          statusTone: 'sky',
          codeHint: 'F12 -> Network -> Fetch/XHR -> Payload',
        },
        {
          title: 'WHY (Pse) — Pse duhet Session-Derived Identity?',
          caption: 'Identiteti i kryerësit duhet të nxirret ekskluzivisht nga sesioni/JWT i verifikuar në server (req.user.id) me DTO/allowlist strikt.',
          badge: 'WHY · PSE',
          packetLabel: 'reporterId = req.user.id (JWT)',
          packetColor: '#10b981',
          fromIdx: 2,
          toIdx: 0,
          highlightNode: 2,
          statusTag: 'Mbrojtja: req.user.id + DTO',
          statusTone: 'emerald',
          codeHint: 'reporterId: req.user.id // nga JWT ✅',
        },
      ],
    };
  }

  // Skenari 5W i dedikuar për BFLA / OWASP API5 (Faza 26 — 24. Five-Star Feedback) — vendoset përpara `broken-access-control-5w` (shembulli DELETE /api/v1/reviews/88 te market.example, pa spoiler).
  if (
    key === 'bfla-api5-5w' ||
    slug.includes('juice-24-five-star-feedback')
  ) {
    return {
      name: 'Metoda 5W: Broken Function Level Authorization (BFLA — OWASP API5)',
      subtitle: 'Kupton Who, What, When, Where dhe Why me shembullin DELETE /api/v1/reviews/88 te market.example (pa spoiler).',
      nodes: [
        { icon: '👤', title: 'Përdoruesi', sub: 'USER / Vizitor' },
        { icon: '🔀', title: 'REST API Route', sub: 'GET vs DELETE /reviews/:id' },
        { icon: '🛡️', title: 'RBAC & DB', sub: 'requireRole("ADMIN")' },
      ],
      steps: [
        {
          title: 'WHO (Kush) — Kush dërgon DELETE vs. kush duhet lejuar?',
          caption: 'Një përdorues i thjeshtë ose vizitor i paautorizuar dërgon kërkesën DELETE, ndërsa fshirja duhej rezervuar ekskluzivisht për pronarin ose rolin ADMIN.',
          badge: 'WHO · KUSH',
          packetLabel: 'USER / Vizitor → Funksion Administrativ',
          packetColor: '#049FD9',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 0,
          statusTag: 'Kërkues i paautorizuar për funksionin',
          statusTone: 'sky',
          codeHint: '// Kërkuesi: role="USER" ≠ Roli i kërkuar: "ADMIN"',
        },
        {
          title: 'WHAT (Çfarë) — Çfarë është BFLA (OWASP API5)?',
          caption: 'Broken Function Level Authorization ndodh kur një metodë shkatërruese (DELETE/PUT/PATCH) lihet pa kontroll roli, p.sh. DELETE /api/v1/reviews/88 te market.example.',
          badge: 'WHAT · ÇFARË',
          packetLabel: 'DELETE /api/v1/reviews/88',
          packetColor: '#f43f5e',
          fromIdx: 0,
          toIdx: 2,
          highlightNode: 1,
          statusTag: 'RREZIK: OWASP API5 (200/204 OK!)',
          statusTone: 'rose',
          codeHint: 'router.delete("/api/v1/reviews/:id", deleteReview); // pa RBAC ❌',
        },
        {
          title: 'WHEN (Kur) — Kur shfrytëzohet kjo dobësi?',
          caption: 'Kur endpoint-i publikon GET për lexim publik dhe UI-ja e fsheh butonin Delete, por backend-i harron middleware-in e autorizimit te DELETE me të njëjtën rrugë.',
          badge: 'WHEN · KUR',
          packetLabel: 'GET publik + DELETE i pambrojtur në të njëjtën rrugë',
          packetColor: '#f59e0b',
          fromIdx: 1,
          toIdx: 2,
          highlightNode: 1,
          statusTag: 'Fshehja në UI ≠ Siguri në API',
          statusTone: 'amber',
          codeHint: '// UI fsheh butonin, por API pranon DELETE direkt',
        },
        {
          title: 'WHERE (Ku) — Ku analizohen thirrjet REST dhe status kodet?',
          caption: 'Në skedën DevTools → Network → Fetch/XHR për të inspektuar strukturën e endpoint-eve REST, metodat HTTP (GET/POST/PUT/DELETE) dhe status kodet (200/204 vs 401/403).',
          badge: 'WHERE · KU',
          packetLabel: 'Network → Fetch/XHR → Metodat & Statuset',
          packetColor: '#049FD9',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 1,
          statusTag: 'Inspektim: 200/204 vs 401/403',
          statusTone: 'sky',
          codeHint: 'F12 -> Network -> Fetch/XHR -> Request Method & Status',
        },
        {
          title: 'WHY (Pse) — Pse çdo metodë HTTP ka nevojë për RBAC eksplicit?',
          caption: 'Parimi Deny by Default kërkon që GET, POST, PUT dhe DELETE të kenë kontrollin e vet në backend (requireAuth + requireRole / ownership) dhe Audit Log.',
          badge: 'WHY · PSE',
          packetLabel: 'requireAuth + requireRole("ADMIN") → 403',
          packetColor: '#10b981',
          fromIdx: 1,
          toIdx: 2,
          highlightNode: 2,
          statusTag: 'Mbrojtja: RBAC Middleware + 403',
          statusTone: 'emerald',
          codeHint: 'router.delete("/items/:id", requireAuth, requireRole("ADMIN"), del); // ✅',
        },
      ],
    };
  }

  // Skenari 5W i dedikuar për Fazën 30 (28. CSRF, CWE-352 / WSTG-SESS-05, shembulli fiktiv bank-portal.example vs evil-promo.example, pa spoiler).
  // Vendosur para `broken-access-control-5w` sepse ai kontrollon `cat.includes('access control')`.
  if (key === 'csrf-5w' || slug.includes('juice-28-csrf')) {
    return {
      name: 'Metoda 5W: Cross-Site Request Forgery (CSRF — CWE-352) & SameSite',
      subtitle: 'Kupton Who, What, When, Where dhe Why me shembullin fiktiv bank-portal.example (POST /api/settings/email) vs evil-promo.example, pa spoiler.',
      nodes: [
        { icon: '🌐', title: 'evil-promo.example', sub: 'Origjinë e Jashtme' },
        { icon: '🏦', title: 'bank-portal.example', sub: 'Cookie Automatike (Pa Token)' },
        { icon: '🛡️', title: 'Mbrojtja Anti-CSRF', sub: 'Token · SameSite · Origin' },
      ],
      steps: [
        {
          title: 'WHO (Kush) — Kush e nis vs. me identitetin e kujt ekzekutohet?',
          caption: 'Faqja e jashtme evil-promo.example nis kërkesën e rreme, por serveri bank-portal.example e ekzekuton atë me sesionin aktiv të viktimës së loguar.',
          badge: 'WHO · KUSH',
          packetLabel: 'evil-promo.example → Sesioni i Viktimës',
          packetColor: '#049FD9',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 0,
          statusTag: 'Besim i gabuar te shfletuesi',
          statusTone: 'sky',
          codeHint: '// Origin: https://evil-promo.example (faqe e jashtme)',
        },
        {
          title: 'WHAT (Çfarë) — Çfarë është CSRF (CWE-352)?',
          caption: 'Shfletuesi bashkëngjit automatikisht cookie-t e sesionit (Ambient Authority) drejt POST /api/settings/email kur mungon një Anti-CSRF token sekret.',
          badge: 'WHAT · ÇFARË',
          packetLabel: 'POST /api/settings/email + Cookie Automatike',
          packetColor: '#f43f5e',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 1,
          statusTag: 'RREZIK: CWE-352 / WSTG-SESS-05',
          statusTone: 'rose',
          codeHint: 'Cookie: session=abc... // Dërguar automatikisht pa X-CSRF-Token ❌',
        },
        {
          title: 'WHEN (Kur) — Kur është i cenueshëm një endpoint?',
          caption: 'Sa herë autentikimi mbështetet vetëm te cookie-t automatike dhe veprimi shtet-ndryshues nuk verifikon token sekret apo header-in Origin/Referer.',
          badge: 'WHEN · KUR',
          packetLabel: 'Veprim Shtet-Ndryshues pa Token',
          packetColor: '#f59e0b',
          fromIdx: 1,
          toIdx: 0,
          highlightNode: 1,
          statusTag: 'Mungon verifikimi i qëllimit',
          statusTone: 'amber',
          codeHint: '// Pa Synchronizer Token + SameSite=None / i pacaktuar',
        },
        {
          title: 'WHERE (Ku) — Ku inspektohen mbrojtjet në DevTools?',
          caption: 'Në skedën Network → Request Headers (Cookie, Origin, Referer, X-CSRF-Token) dhe në Application → Cookies (kolona SameSite).',
          badge: 'WHERE · KU',
          packetLabel: 'Network Headers & Application Cookies',
          packetColor: '#049FD9',
          fromIdx: 1,
          toIdx: 0,
          highlightNode: 1,
          statusTag: 'Kontrollo SameSite & Origin',
          statusTone: 'sky',
          codeHint: 'F12 -> Network (Origin / X-CSRF-Token) & Application -> Cookies',
        },
        {
          title: 'WHY (Pse) — Pse SOP nuk mjafton dhe duhen SameSite + Token?',
          caption: 'SOP ndalon leximin e përgjigjes, por nuk ndalon dërgimin e POST kryq-origjinë. Vetëm X-CSRF-Token + SameSite=Strict/Lax + verifikimi Origin e bllokojnë plotësisht.',
          badge: 'WHY · PSE',
          packetLabel: 'X-CSRF-Token + SameSite=Strict + Origin',
          packetColor: '#10b981',
          fromIdx: 1,
          toIdx: 2,
          highlightNode: 2,
          statusTag: 'Mbrojtja: Token + SameSite + Origin',
          statusTone: 'emerald',
          codeHint: 'Set-Cookie: sid=...; SameSite=Strict; HttpOnly; Secure // ✅',
        },
      ],
    };
  }

  // Skenari 5W i dedikuar për Fazën 31 (29. Manipulate Basket, HPP / CWE-235 & CWE-436, shembulli fiktiv music-cloud.example, pa spoiler).
  // Vendosur para `broken-access-control-5w` sepse ai kontrollon `cat.includes('access control')`.
  if (key === 'hpp-parser-differential-5w' || slug.includes('juice-29-manipulate-basket')) {
    return {
      name: 'Metoda 5W: HPP, Çelësat e Dyfishtë JSON & Parser Differentials (CWE-436)',
      subtitle: 'Kupton Who, What, When, Where dhe Why me shembullin fiktiv music-cloud.example (POST /api/v1/playlists/items me playlistId të dyfishtë, pa spoiler).',
      nodes: [
        { icon: '👤', title: 'Përdoruesi A', sub: 'Çelësa të Dyfishtë JSON' },
        { icon: '🎵', title: 'music-cloud.example', sub: 'Validatori vs. ORM (CWE-436)' },
        { icon: '🛡️', title: 'Single Source', sub: 'Strict Schema & Session' },
      ],
      steps: [
        {
          title: 'WHO (Kush) — Kush e dërgon vs. kujt i përket burimi?',
          caption: 'Përdoruesi i autentikuar A dërgon një kërkesë me çelësa të dyfishtë, por kur anashkalohet kontrolli modifikohet playlist-i i përdoruesit B.',
          badge: 'WHO · KUSH',
          packetLabel: 'Përdoruesi A → Burimi i Përdoruesit B',
          packetColor: '#049FD9',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 0,
          statusTag: 'Anashkalim pronësie',
          statusTone: 'sky',
          codeHint: '// A (playlistId: 101) synon B (playlistId: 202)',
        },
        {
          title: 'WHAT (Çfarë) — Çfarë është Parser Differential (CWE-436)?',
          caption: 'Te POST /api/v1/playlists/items me {"playlistId": 101, "trackId": 55, "playlistId": 202}, validatori sheh 101 ndërsa JSON.parse/ORM ruan 202 (Last-Write-Wins).',
          badge: 'WHAT · ÇFARË',
          packetLabel: 'Validatori: 101 vs. ORM: 202',
          packetColor: '#f43f5e',
          fromIdx: 1,
          toIdx: 0,
          highlightNode: 1,
          statusTag: 'RREZIK: CWE-235 / CWE-436',
          statusTone: 'rose',
          codeHint: '{"playlistId": 101, "trackId": 55, "playlistId": 202} // ❌',
        },
        {
          title: 'WHEN (Kur) — Kur lind konflikti i interpretimit?',
          caption: 'Kur aplikacioni pranon JSON të papërpunuar ose URL-encoded arrays dhe dy shtresa të ndryshme parse-ojnë trupin e kërkesës në mënyra të ndryshme.',
          badge: 'WHEN · KUR',
          packetLabel: 'Parse-im i Dyfishtë · Pa Normalizim',
          packetColor: '#f59e0b',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 1,
          statusTag: 'First-Value vs. Last-Value',
          statusTone: 'amber',
          codeHint: '// WAF/Regex lexon të parin; ORM merr të fundit',
        },
        {
          title: 'WHERE (Ku) — Ku analizohen trupat JSON në DevTools?',
          caption: 'Në skedën Network → Fetch/XHR → Request Payload (pamja Raw) për të parë strukturën e saktë të dërguar dhe Response për të verifikuar efektin.',
          badge: 'WHERE · KU',
          packetLabel: 'Fetch/XHR → Request Payload & Response',
          packetColor: '#049FD9',
          fromIdx: 1,
          toIdx: 0,
          highlightNode: 1,
          statusTag: 'Inspekto Raw Payload',
          statusTone: 'sky',
          codeHint: 'F12 -> Network -> Fetch/XHR -> Payload (View source)',
        },
        {
          title: 'WHY (Pse) — Pse Schema Validation & Session Ownership?',
          caption: 'Refuzimi i çelësave të dyfishtë, Single Source of Truth me Zod/Joi .strict() dhe nxjerrja e pronësisë nga sesioni i mbyllin plotësisht CWE-235/CWE-436.',
          badge: 'WHY · PSE',
          packetLabel: 'Strict Schema + Single Parse + Session',
          packetColor: '#10b981',
          fromIdx: 1,
          toIdx: 2,
          highlightNode: 2,
          statusTag: 'Mbrojtja: Strict Schema & Session',
          statusTone: 'emerald',
          codeHint: 'const ownerId = req.user.id; // ✅ + schema.strict()',
        },
      ],
    };
  }

  // Skenari 5W i dedikuar për Fazën 32 (30. Admin Registration, Mass Assignment / CWE-915 & OWASP API3 BOPLA, shembulli fiktiv lms.example, pa spoiler).
  // Vendosur para `broken-access-control-5w` sepse ai kontrollon `cat.includes('access control')`.
  if (key === 'mass-assignment-5w' || slug.includes('juice-30-admin-registration')) {
    return {
      name: 'Metoda 5W: Mass Assignment (CWE-915), ORM Autobinding & Allowlist DTOs',
      subtitle: 'Kupton Who, What, When, Where dhe Why me shembullin fiktiv lms.example (POST /api/v1/accounts/signup me staffTier, pa spoiler).',
      nodes: [
        { icon: '👤', title: 'Përdoruesi i Ri', sub: 'Payload JSON i zgjeruar' },
        { icon: '⚙️', title: 'lms.example API', sub: 'Model.create(req.body)' },
        { icon: '🛡️', title: 'Allowlist DTO', sub: 'accountLevel: STANDARD' },
      ],
      steps: [
        {
          title: 'WHO (Kush) — Kush e dërgon vs. çfarë privilegji fiton?',
          caption: 'Një përdorues i ri që regjistrohet dërgon fusha shtesë në JSON; kur serveri nuk i filtron ato, llogaria krijohet me nivel aksesi të privilegjuar.',
          badge: 'WHO · KUSH',
          packetLabel: 'Përdorues i Ri → Llogari e Privilegjuar',
          packetColor: '#049FD9',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 0,
          statusTag: 'Eskalim privilegjesh',
          statusTone: 'sky',
          codeHint: '// Përdoruesi shton "staffTier": "MODERATOR"',
        },
        {
          title: 'WHAT (Çfarë) — Çfarë është Mass Assignment (CWE-915 / API3)?',
          caption: 'Te POST /api/v1/accounts/signup me {"fullName": "Arben", "email": "arben@lms.example", "staffTier": "MODERATOR"}, ORM-ja lidh direkt çelësat e req.body me kolonat e databazës.',
          badge: 'WHAT · ÇFARË',
          packetLabel: 'Model.create(req.body) → Autobinding',
          packetColor: '#f43f5e',
          fromIdx: 1,
          toIdx: 0,
          highlightNode: 1,
          statusTag: 'RREZIK: CWE-915 / API3',
          statusTone: 'rose',
          codeHint: '{"email":"arben@lms.example","staffTier":"MODERATOR"} // ❌',
        },
        {
          title: 'WHEN (Kur) — Kur ndodh shfrytëzimi i BOPLA / Autobinding?',
          caption: 'Gjatë regjistrimit të llogarisë ose përditësimit të profilit, sa herë serveri pranon çelësa shtesë JSON që ekzistojnë në skemën e databazës pa i pastruar.',
          badge: 'WHEN · KUR',
          packetLabel: 'Signup / Profile Update · Pa DTO',
          packetColor: '#f59e0b',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 1,
          statusTag: 'Denylist dështon · Duhet Allowlist',
          statusTone: 'amber',
          codeHint: 'User.create({ ...req.body }); // ❌ spread i pasigurt',
        },
        {
          title: 'WHERE (Ku) — Ku inspektohen fushat e modelit në DevTools?',
          caption: 'Në skedën Network → Fetch/XHR: Response e profilit/login-it zbulon strukturën e objektit dhe Request Payload lejon verifikimin nëse serveri filtron fushat.',
          badge: 'WHERE · KU',
          packetLabel: 'Fetch/XHR → Response & Request Payload',
          packetColor: '#049FD9',
          fromIdx: 1,
          toIdx: 0,
          highlightNode: 1,
          statusTag: 'Inspekto JSON Payload',
          statusTone: 'sky',
          codeHint: 'F12 -> Network -> Fetch/XHR -> Payload / Response',
        },
        {
          title: 'WHY (Pse) — Pse Allowlist DTOs & Defaulte në Server?',
          caption: 'Serveri duhet të zgjedhë eksplicitisht vetëm fushat e lejuara (Zod/Joi .strict()/.strip()) dhe ta caktojë accountLevel: "STANDARD" vetë në backend.',
          badge: 'WHY · PSE',
          packetLabel: 'Allowlist DTO + Server Default',
          packetColor: '#10b981',
          fromIdx: 1,
          toIdx: 2,
          highlightNode: 2,
          statusTag: 'Mbrojtja: Allowlist DTO',
          statusTone: 'emerald',
          codeHint: "const { fullName, email } = dto; accountLevel: 'STANDARD' // ✅",
        },
      ],
    };
  }

  // Skenari 5W i dedikuar për Broken Access Control & Forced Browsing (pa spoiler: shembulli `/panel-menaxhimi`).
  if (
    key === 'broken-access-control-5w' ||
    slug.includes('juice-11-admin-section') ||
    cat.includes('access control')
  ) {
    return {
      name: 'Metoda 5W: Broken Access Control & Forced Browsing',
      subtitle: 'Kupton Who, What, When, Where dhe Why me shembullin /panel-menaxhimi (pa spoiler).',
      nodes: [
        { icon: '👤', title: 'Përdoruesi', sub: 'USER / Vizitor' },
        { icon: '🧭', title: 'SPA Router', sub: 'Bundle JS / UI Menu' },
        { icon: '🛡️', title: 'Backend API', sub: 'RBAC & Deny by Default' },
      ],
      steps: [
        {
          title: 'WHO (Kush) — Kush duhet të ketë akses?',
          caption: 'Panelet administrative u takojnë vetëm llogarive me rol të verifikuar ADMIN. Kur mungon kontrolli i aksesit, çdo përdorues i thjeshtë ose vizitor mund t’i hapë.',
          badge: 'WHO · KUSH',
          packetLabel: 'USER / Vizitor → Panel Admin',
          packetColor: '#049FD9',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 0,
          statusTag: 'Mungesë verifikimi roli',
          statusTone: 'sky',
          codeHint: '// Vetëm roli ADMIN i verifikuar në server duhet të kalojë',
        },
        {
          title: 'WHAT (Çfarë) — Çfarë është Forced Browsing (CWE-425)?',
          caption: 'Aksesi i drejtpërdrejtë në URL të fshehura (p.sh. /panel-menaxhimi) që nuk lidhen në menu, por gjenden në tabelën e routing-ut të klientit.',
          badge: 'WHAT · ÇFARË',
          packetLabel: 'GET /panel-menaxhimi (pa link UI)',
          packetColor: '#f43f5e',
          fromIdx: 0,
          toIdx: 2,
          highlightNode: 1,
          statusTag: 'RREZIK: CWE-425',
          statusTone: 'rose',
          codeHint: '{ path: "/panel-menaxhimi", component: ManagePanel }',
        },
        {
          title: 'WHEN (Kur) — Kur shfaqet dobësia?',
          caption: 'Kur zhvilluesit fshehin vetëm butonin në menynë UI për përdoruesit e thjeshtë, por nuk mbrojnë as rrugën dhe as API-të përkatëse në server.',
          badge: 'WHEN · KUR',
          packetLabel: 'UI hidden ≠ Server protected',
          packetColor: '#f59e0b',
          fromIdx: 1,
          toIdx: 2,
          highlightNode: 1,
          statusTag: 'Security through Obscurity',
          statusTone: 'amber',
          codeHint: 'if (isAdmin) showMenuLink(); // ❌ Pa mbrojtje në API!',
        },
        {
          title: 'WHERE (Ku) — Ku gjurmohen rrugët në një SPA?',
          caption: 'Në skedën Sources / Debugger në DevTools (duke analizuar strukturat e routing-ut në JS) dhe në Network për përgjigjet HTTP.',
          badge: 'WHERE · KU',
          packetLabel: 'Sources · Debugger · Network',
          packetColor: '#049FD9',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 0,
          statusTag: 'Analizo routing-un & API',
          statusTone: 'sky',
          codeHint: 'F12 -> Sources -> Routing table / Network status',
        },
        {
          title: 'WHY (Pse) — Pse duhen Deny by Default & RBAC?',
          caption: 'Parimi Deny by Default dhe Server-Side RBAC janë të detyrueshëm për çdo funksion administrativ (401/403 + audit logging).',
          badge: 'WHY · PSE',
          packetLabel: '403 Forbidden (RBAC Server-Side)',
          packetColor: '#10b981',
          fromIdx: 2,
          toIdx: 0,
          highlightNode: 2,
          statusTag: 'Mbrojtja: Deny by Default',
          statusTone: 'emerald',
          codeHint: 'app.use("/api/admin", requireRole("ADMIN")); // ✅',
        },
      ],
    };
  }

  // Skenari 5W i dedikuar për Fazën 16 (Exposed Metrics & Telemetry Exposure, pa spoiler: shembulli `GET /internal-status/telemetry`).
  // Vendoset PARA degës gjenerike `sensitive-data-5w` që `juice-06-confidential-document` të mbetet 100% e paprekur.
  if (
    key === 'exposed-metrics-5w' ||
    slug.includes('juice-14-exposed-metrics')
  ) {
    return {
      name: 'Metoda 5W: Ekspozimi i Metrikave & Telemetrisë (CWE-200)',
      subtitle: 'Kupton Who, What, When, Where dhe Why me shembullin GET /internal-status/telemetry (pa spoiler).',
      nodes: [
        { icon: '👤', title: 'Klienti / Publiku', sub: 'Kërkesë HTTP GET' },
        { icon: '🛡️', title: 'Reverse Proxy', sub: 'Allowlist / Auth / Port' },
        { icon: '📊', title: 'Telemetria', sub: '/internal-status/telemetry' },
      ],
      steps: [
        {
          title: 'WHO (Kush) — Kush duhet të lexojë telemetrinë?',
          caption: 'Vetëm sistemet e monitorimit (Prometheus/Grafana) dhe administratorët duhet të kenë akses; kur endpoint-i lihet publik, çdo vizitor i lexon të dhënat.',
          badge: 'WHO · KUSH',
          packetLabel: 'Monitorim i autorizuar vs. Publik',
          packetColor: '#049FD9',
          fromIdx: 0,
          toIdx: 2,
          highlightNode: 0,
          statusTag: 'Kush ka akses?',
          statusTone: 'sky',
          codeHint: '// Publiku -> bllokohet | Prometheus -> lejohet',
        },
        {
          title: 'WHAT (Çfarë) — Çfarë zbulojnë metrikat?',
          caption: 'Përgjigjja tipike text/plain përmban CPU/RAM, versione runtime (Node.js/JVM), numërues HTTP dhe statistika aktiviteti/biznesi.',
          badge: 'WHAT · ÇFARË',
          packetLabel: 'text/plain · CPU/RAM · Versione',
          packetColor: '#f59e0b',
          fromIdx: 2,
          toIdx: 0,
          highlightNode: 2,
          statusTag: 'CWE-200: Telemetri',
          statusTone: 'amber',
          codeHint: 'process_resident_memory_bytes / nodejs_version_info',
        },
        {
          title: 'WHEN (Kur) — Kur ndodh ky ekspozim?',
          caption: 'Kur konfigurimet e zhvillimit dhe observability lihen aktive në portën publike të aplikacionit pa autentikim dhe pa ndarje rrjeti.',
          badge: 'WHEN · KUR',
          packetLabel: 'Port publik · Pa auth',
          packetColor: '#f43f5e',
          fromIdx: 0,
          toIdx: 2,
          highlightNode: 1,
          statusTag: 'Konfigurim i pasigurt',
          statusTone: 'rose',
          codeHint: 'GET /internal-status/telemetry -> 200 OK (pa token!) // ❌',
        },
        {
          title: 'WHERE (Ku) — Ku gjurmohen gjatë Reconnaissance?',
          caption: 'Përmes analizës së strukturës së aplikacionit, konventave cloud-native dhe header-ave/përgjigjeve text/plain të telemetrisë.',
          badge: 'WHERE · KU',
          packetLabel: 'Recon · OpenMetrics text/plain',
          packetColor: '#049FD9',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 1,
          statusTag: 'Analizo Content-Type & Status',
          statusTone: 'sky',
          codeHint: 'Content-Type: text/plain; version=0.0.4',
        },
        {
          title: 'WHY (Pse) — Pse duhet ndarë & mbrojtur?',
          caption: 'Telemetria e pambrojtur ndihmon fingerprinting-un e teknologjisë dhe ngarkesës. Zgjidhja: port i dedikuar, IP Allowlist dhe autentikim (401/403).',
          badge: 'WHY · PSE',
          packetLabel: 'Port i brendshëm · Allowlist · Auth',
          packetColor: '#10b981',
          fromIdx: 1,
          toIdx: 2,
          highlightNode: 1,
          statusTag: 'Mbrojtja: 401/403 + Segmentim',
          statusTone: 'emerald',
          codeHint: 'allow 10.0.0.0/24; deny all; // ose Bearer Token ✅',
        },
      ],
    };
  }

  // Skenari 5W për Sensitive Data Exposure & Directory Listing (pa spoiler: pa direktorinë /ftp apo emra skedarësh të sfidës).
  if (
    key === 'sensitive-data-5w' ||
    slug.includes('juice-06-confidential-document') ||
    cat.includes('sensitive')
  ) {
    return {
      name: 'Metoda 5W: Ekspozimi i të Dhënave & Directory Listing',
      subtitle: 'Kupton Who, What, When, Where dhe Why pa zbuluar rrugë apo emra skedarësh të sfidës.',
      nodes: [
        { icon: '👤', title: 'Vizitori / Klienti', sub: 'Kërkesë HTTP GET' },
        { icon: '🗂️', title: 'Web Serveri', sub: 'webroot & autoindex' },
        { icon: '🔒', title: 'Arkivi Privat', sub: 'Autorizim në Backend' },
      ],
      steps: [
        {
          title: 'WHO (Kush) — Kush duhet të ketë akses në dokumente të brendshme?',
          caption: 'Dokumentet e brendshme u takojnë vetëm përdoruesve të autorizuar. Kur serveri nuk verifikon sesionin/rolin, çdo vizitor anonim me HTTP GET mund t’i lexojë.',
          badge: 'WHO · KUSH',
          packetLabel: 'Vizitor anonim → GET skedar',
          packetColor: '#049FD9',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 0,
          statusTag: 'Pa kontroll roli',
          statusTone: 'sky',
          codeHint: '// Kërkesa anonime merr 200 OK në vend të 401/403',
        },
        {
          title: 'WHAT (Çfarë) — Çfarë është Directory Listing & ekspozimi statik?',
          caption: 'Kur web serveri ka listim dosjesh (autoindex) ose skedarë të palidhur në UI brenda rrugëve të parashikueshme, ekspozon dokumente dhe backup-e.',
          badge: 'WHAT · ÇFARË',
          packetLabel: 'autoindex on → Lista e dosjes',
          packetColor: '#f43f5e',
          fromIdx: 1,
          toIdx: 0,
          highlightNode: 1,
          statusTag: 'RREZIK: Listim publik',
          statusTone: 'rose',
          codeHint: 'autoindex on; // ❌ Ekspozon emrat e skedarëve',
        },
        {
          title: 'WHEN (Kur) — Kur ndodh rrjedhja e dokumenteve?',
          caption: 'Gjatë ngarkimit të burimeve statike, kur skedarë të vjetër/backup lihen në folderin publik ose kur harrohen header-at e cache-it për të dhëna private.',
          badge: 'WHEN · KUR',
          packetLabel: 'Deploy / Backup në webroot',
          packetColor: '#f59e0b',
          fromIdx: 1,
          toIdx: 2,
          highlightNode: 2,
          statusTag: 'Higjienë e dobët e webroot-it',
          statusTone: 'amber',
          codeHint: '// Skedarë të harruar në dosjen e publikimit',
        },
        {
          title: 'WHERE (Ku) — Ku gjurmohen burimet statike në DevTools?',
          caption: 'Në skedën Network për të parë nga cilat rrugë/dosje prind shkarkohen asetet ekzistuese, strukturën e URL-ve dhe përgjigjet/header-at HTTP.',
          badge: 'WHERE · KU',
          packetLabel: 'Network · Path · Headers',
          packetColor: '#049FD9',
          fromIdx: 0,
          toIdx: 2,
          highlightNode: 0,
          statusTag: 'Analizo strukturën e URL-ve',
          statusTone: 'sky',
          codeHint: 'F12 -> Network -> Shiko rrugët statike & Cache-Control',
        },
        {
          title: 'WHY (Pse) — Pse fshehja në UI nuk mbron skedarin?',
          caption: 'Heqja e linkut nga menyja nuk e ndalon kërkesën direkte në server. Mbrojtja reale: ruajtje jashtë webroot-it, autoindex off, Cache-Control: no-store dhe autorizim në backend.',
          badge: 'WHY · PSE',
          packetLabel: 'Jashtë webroot + Autorizim',
          packetColor: '#10b981',
          fromIdx: 1,
          toIdx: 2,
          highlightNode: 1,
          statusTag: 'Mbrojtja: Least Privilege',
          statusTone: 'emerald',
          codeHint: 'autoindex off; Cache-Control: no-store; // ✅',
        },
      ],
    };
  }

  // Skenari 5W i dedikuar për Fazën 28 (26. Deprecated Interface, OWASP A05 / API9, shembulli fiktiv logistics.example, pa spoiler).
  // Vendosur para `error-handling-5w` sepse ai kontrollon `cat.includes('misconfig')`.
  if (key === 'deprecated-interface-5w' || slug.includes('juice-26-deprecated-interface')) {
    return {
      name: 'Metoda 5W: Ndërfaqet e Vjetruara (OWASP API9) & Validimi i Content-Type',
      subtitle: 'Kupton Who, What, When, Where dhe Why me shembullin fiktiv logistics.example (POST /api/v2/shipments JSON vs POST /legacy-edi/import, pa spoiler).',
      nodes: [
        { icon: '🛠️', title: 'DevOps / API', sub: 'Inventari & Versionet' },
        { icon: '🧟', title: 'logistics.example', sub: '/legacy-edi/import (Aktiv)' },
        { icon: '🛡️', title: 'Kontrolli Modern', sub: 'HTTP 415 & Decommission' },
      ],
      steps: [
        {
          title: 'WHO (Kush) — Kush i mirëmban vs. kush i zbulon?',
          caption: 'Ekipet e zhvillimit/DevOps menaxhojnë versionet e API-së, ndërsa studiuesit e sigurisë zbulojnë ndërfaqet e vjetruara të harruara aktive në prodhim gjatë auditimit.',
          badge: 'WHO · KUSH',
          packetLabel: 'DevOps (Inventari) vs. Audituesi i Sigurisë',
          packetColor: '#049FD9',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 0,
          statusTag: 'Përgjegjësia e ciklit API',
          statusTone: 'sky',
          codeHint: '// Inventari i plotë i endpoint-eve (OpenAPI / Swagger)',
        },
        {
          title: 'WHAT (Çfarë) — Çfarë është OWASP API9 (Deprecated Interface)?',
          caption: 'Kur një sistem si logistics.example ka kaluar në POST /api/v2/shipments (JSON), por lë aktiv POST /legacy-edi/import që pranon formate të vjetruara pa kontrollet moderne.',
          badge: 'WHAT · ÇFARË',
          packetLabel: 'POST /legacy-edi/import → Format i Vjetruar Aktiv',
          packetColor: '#f43f5e',
          fromIdx: 1,
          toIdx: 0,
          highlightNode: 1,
          statusTag: 'RREZIK: OWASP A05 / API9',
          statusTone: 'rose',
          codeHint: 'app.post("/legacy-edi/import", rawParser, oldHandler); // ❌ Zombie API',
        },
        {
          title: 'WHEN (Kur) — Kur lindin "Zombie APIs"?',
          caption: 'Gjatë migrimeve arkitekturore ose kalimit nga një format i vjetër në një të ri, kur UI-ja përditësohet por rrugët e vjetra nuk fshihen nga router-i i serverit.',
          badge: 'WHEN · KUR',
          packetLabel: 'Migrim v1 → v2 · Rrugë të Harruara',
          packetColor: '#f59e0b',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 1,
          statusTag: 'Header Sunset (RFC 8594) + Afat',
          statusTone: 'amber',
          codeHint: 'Deprecation: true; Sunset: Wed, 31 Dec 2026 23:59:59 GMT',
        },
        {
          title: 'WHERE (Ku) — Ku gjurmohen treguesit gjatë auditimit?',
          caption: 'Në skedarët JS të klientit, në formatet e pranuara nga formularët/ngarkuesit e skedarëve, dhe te header-at Content-Type / Accept në skedën Network.',
          badge: 'WHERE · KU',
          packetLabel: 'JS Bundles · Ngarkime · Network Content-Type',
          packetColor: '#049FD9',
          fromIdx: 1,
          toIdx: 0,
          highlightNode: 1,
          statusTag: 'Analizo formatet & header-at',
          statusTone: 'sky',
          codeHint: 'F12 -> Network -> Headers: Content-Type & Accept',
        },
        {
          title: 'WHY (Pse) — Pse Decommissioning & HTTP 415?',
          caption: 'Vetëm heqja fizike (Decommissioning) e rrugës së vjetër dhe një allowlist i rreptë Content-Type (që kthen 415 Unsupported Media Type) mbyllin plotësisht rrezikun.',
          badge: 'WHY · PSE',
          packetLabel: 'Allowlist JSON · 415 · Decommissioned',
          packetColor: '#10b981',
          fromIdx: 1,
          toIdx: 2,
          highlightNode: 2,
          statusTag: 'Mbrojtja: Decommission + HTTP 415',
          statusTone: 'emerald',
          codeHint: 'if (!req.is("application/json")) return res.sendStatus(415); // ✅',
        },
      ],
    };
  }

  // Skenari 5W për Improper Error Handling & Stack Trace Disclosure (pa spoiler: pa endpoint/input të sfidës).
  if (key === 'error-handling-5w' || slug.includes('juice-05-error-handling') || cat.includes('misconfig')) {
    return {
      name: 'Metoda 5W: Trajtimi i Gabimeve & Ekspozimi i Stack Trace',
      subtitle: 'Kupton Who, What, When, Where dhe Why pa zbuluar endpoint-e apo payload-e të sfidës.',
      nodes: [
        { icon: '👤', title: 'Përdoruesi', sub: 'Kërkesë HTTP / Input' },
        { icon: '⚙️', title: 'Serveri / Handler', sub: 'NODE_ENV & try/catch' },
        { icon: '📋', title: 'Log-et e Brendshme', sub: 'Stack Trace & traceId' },
      ],
      steps: [
        {
          title: 'WHO (Kush) — Kush gjeneron dhe kush lexon gabimet?',
          caption: 'Serveri/framework-u gjeneron exception-e të pakapura; nëse nuk filtrohen, përdoruesi (ose sulmuesi) i lexon direkt në përgjigjen HTTP.',
          badge: 'WHO · KUSH',
          packetLabel: 'Server → Përdorues / Sulmues',
          packetColor: '#049FD9',
          fromIdx: 2,
          toIdx: 0,
          highlightNode: 0,
          statusTag: 'Rrjedhje te klienti',
          statusTone: 'sky',
          codeHint: '// Exception i pakapur dërgohet gabimisht te klienti',
        },
        {
          title: 'WHAT (Çfarë) — Çfarë ndodh me të dhëna të papritura?',
          caption: 'Kur aplikacioni merr tipe të gabuara ose kërkesa të keqformuara pa Global Exception Handler, ai kthen stack trace të plotë në vend të një gabimi gjenerik.',
          badge: 'WHAT · ÇFARË',
          packetLabel: 'Input i papritur → 500 + Stack',
          packetColor: '#f43f5e',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 1,
          statusTag: 'RREZIK: Stack Trace publik',
          statusTone: 'rose',
          codeHint: 'catch (err) { res.status(500).json(err); } // ❌',
        },
        {
          title: 'WHEN (Kur) — Kur ndodh rrjedhja e informacionit?',
          caption: 'Kur aplikacioni lihet në NODE_ENV=development / Debug Mode në prodhim, ose kur dështojnë validimet para se të kthehet një 400 i pastër.',
          badge: 'WHEN · KUR',
          packetLabel: 'Debug Mode në prodhim',
          packetColor: '#f59e0b',
          fromIdx: 1,
          toIdx: 2,
          highlightNode: 1,
          statusTag: 'Konfigurim i pasigurt',
          statusTone: 'amber',
          codeHint: 'NODE_ENV=development // ❌ Nuk lejohet në prodhim!',
        },
        {
          title: 'WHERE (Ku) — Ku analizohen përgjigjet në DevTools?',
          caption: 'Në skedën Network → Response / Headers duke krahasuar kodet 400 Bad Request vs 500 Internal Server Error dhe strukturën JSON/HTML.',
          badge: 'WHERE · KU',
          packetLabel: 'Network · Response · Headers',
          packetColor: '#049FD9',
          fromIdx: 0,
          toIdx: 2,
          highlightNode: 0,
          statusTag: 'Analizo 4xx vs 5xx',
          statusTone: 'sky',
          codeHint: 'F12 -> Network -> Status (400 vs 500) -> Response',
        },
        {
          title: 'WHY (Pse) — Pse stack trace është i rrezikshëm?',
          caption: 'Zbulon rrugë skedarësh, teknologjinë, libraritë dhe pikat e dobëta të kodit. Mbrojtja: NODE_ENV=production, log-e të brendshme dhe Global Exception Handler.',
          badge: 'WHY · PSE',
          packetLabel: 'Mesazh gjenerik + Log i brendshëm',
          packetColor: '#10b981',
          fromIdx: 1,
          toIdx: 2,
          highlightNode: 2,
          statusTag: 'Mbrojtja: Global Handler',
          statusTone: 'emerald',
          codeHint: 'res.status(500).json({ error: "Gabim i brendshëm", traceId }); // ✅',
        },
      ],
    };
  }

  // Skenari 5W për Application Mapping & Reconnaissance (pa spoiler: pa URL dhe pa hapa direktë).
  if (key === 'app-mapping-5w' || slug.includes('juice-04-privacy-policy')) {
    return {
      name: 'Metoda 5W: Application Mapping & Eksplorimi i Navigimit',
      subtitle: 'Kupton Who, What, When, Where dhe Why pa zbuluar rrugë apo hapa direktë të sfidës.',
      nodes: [
        { icon: '👤', title: 'Përdoruesi', sub: 'Anonim / Autentikuar' },
        { icon: '🗺️', title: 'UI & Navigimi', sub: 'Menu · Footer · Llogari' },
        { icon: '📄', title: 'Pamjet & Dokumentet', sub: 'Publike / Ligjore' },
      ],
      steps: [
        {
          title: 'WHO (Kush) — Kush ndërvepron me ndërfaqen dhe dokumentet?',
          caption: 'Vizitorët anonimë dhe përdoruesit e autentikuar shohin pamje të ndryshme; dokumentet publike/ligjore u drejtohen përdoruesve të aplikacionit.',
          badge: 'WHO · KUSH',
          packetLabel: 'Vizitor anonim vs Përdorues',
          packetColor: '#049FD9',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 0,
          statusTag: 'Dy gjendje aksesi',
          statusTone: 'sky',
          codeHint: '// Krahaso pamjen e vizitorit anonim me atë pas autentikimit',
        },
        {
          title: 'WHAT (Çfarë) — Çfarë është "Application Mapping"?',
          caption: 'Hartëzimi i çdo faqeje, lidhjeje dytësore, seksioni të llogarisë dhe dokumenti ligjor/compliance që përbën sipërfaqen e aplikacionit.',
          badge: 'WHAT · ÇFARË',
          packetLabel: 'Harta e faqeve & lidhjeve',
          packetColor: '#f59e0b',
          fromIdx: 1,
          toIdx: 2,
          highlightNode: 1,
          statusTag: 'Inventar i UI-së',
          statusTone: 'amber',
          codeHint: 'map = { publicViews, authViews, legalDocs, secondaryLinks }',
        },
        {
          title: 'WHEN (Kur) — Kur kryhet hartëzimi?',
          caption: 'Gjithmonë në fazën e parë — Reconnaissance / Discovery — përpara se të nisë çdo testim aktiv i dobësive.',
          badge: 'WHEN · KUR',
          packetLabel: 'Faza 1: Reconnaissance',
          packetColor: '#049FD9',
          fromIdx: 0,
          toIdx: 2,
          highlightNode: 1,
          statusTag: 'Para testimit aktiv',
          statusTone: 'sky',
          codeHint: '1. Discovery -> 2. Analysis -> 3. Verification',
        },
        {
          title: 'WHERE (Ku) — Ku gjenden lidhjet dytësore në një SPA?',
          caption: 'Në menu anësore (drawer), footer, seksionin e llogarisë pas identifikimit dhe definicionet e rrugëve në bundle-in JS.',
          badge: 'WHERE · KU',
          packetLabel: 'Drawer · Footer · Account · Routes',
          packetColor: '#f59e0b',
          fromIdx: 2,
          toIdx: 0,
          highlightNode: 2,
          statusTag: 'Kontrollo çdo zonë UI',
          statusTone: 'amber',
          codeHint: 'Header | Sidebar/Drawer | Footer | Account | DevTools Sources',
        },
        {
          title: 'WHY (Pse) — Pse eksplorohet çdo cep para sulmeve të avancuara?',
          caption: 'Seksionet dytësore shpesh fshehin kontekst kritik, rregulla privatësie ose funksione me kontrolle më të dobëta në backend.',
          badge: 'WHY · PSE',
          packetLabel: 'Pamje e plotë = Audit i saktë',
          packetColor: '#10b981',
          fromIdx: 1,
          toIdx: 2,
          highlightNode: 2,
          statusTag: 'Metodologji sistematike',
          statusTone: 'emerald',
          codeHint: '// Fshehja në UI ≠ siguri; autorizimi real bëhet në server',
        },
      ],
    };
  }

  // Skenari 5W për HTML5 DOM Parsing & Filter Bypass (pa spoiler: pa URL dhe pa payload të gatshëm).
  if (key === 'xss-filter-bypass' || slug.includes('juice-03-bonus-payload')) {
    return {
      name: 'Metoda 5W: HTML5 DOM Parsing & Anashkalimi i Filtrave',
      subtitle: 'Kupton Who, What, When, Where dhe Why pa zbuluar payload-e të gatshme.',
      nodes: [
        { icon: '⌨️', title: 'Input HTML', sub: 'Markup i pabesuar' },
        { icon: '🧱', title: 'Filtri & Parser-i', sub: 'HTML5 DOM Parser' },
        { icon: '🌐', title: 'Pema DOM', sub: 'Renderim / CSP' },
      ],
      steps: [
        {
          title: 'WHO (Kush) — Kush e interpreton markup-in HTML?',
          caption: 'Motorri i renderimit të shfletuesit (HTML5 DOM Parser) analizon string-un e injektuar dhe ndërton nyjet reale në pemën DOM.',
          badge: 'WHO · KUSH',
          packetLabel: 'HTML5 DOM Parser (Browser)',
          packetColor: '#049FD9',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 1,
          statusTag: 'Parser-i i shfletuesit',
          statusTone: 'sky',
          codeHint: '// HTML5 DOM Parser vendos cilat nyje dhe atribute krijohen',
        },
        {
          title: 'WHAT (Çfarë) — Vektorët klasikë vs vektorët alternativë',
          caption: 'Kur <script> bllokohet nga një blacklist ose nga rregullat e HTML5 për innerHTML, vektorë të tjerë (embed/media, event handlers) mund të mbeten të lejuar.',
          badge: 'WHAT · ÇFARË',
          packetLabel: '<script> (bllok) vs tag/event alternativ',
          packetColor: '#f59e0b',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 0,
          statusTag: 'Anashkalim i blacklist-it',
          statusTone: 'amber',
          codeHint: '// <script> në innerHTML ≠ i ekzekutuar, por HTML tjetër po',
        },
        {
          title: 'WHEN (Kur) — Kur dështojnë kontrollet e sipërfaqshme?',
          caption: 'Kur aplikacioni përdor blacklist me regex të thjeshtë në vend të parsing real DOM me allowlist dhe sanitizim të plotë.',
          badge: 'WHEN · KUR',
          packetLabel: 'str.replace("<script>", "") -> e dobët',
          packetColor: '#f43f5e',
          fromIdx: 1,
          toIdx: 2,
          highlightNode: 1,
          statusTag: 'RREZIK: Filtër i pjesshëm',
          statusTone: 'rose',
          codeHint: 'clean = input.replace("<script>", ""); // ❌ Jo siguri reale',
        },
        {
          title: 'WHERE (Ku) — Ku verifikohet rezultati në DevTools?',
          caption: 'Te Elements / Inspector kontrollohet pema DOM live për të parë saktësisht si u renderuan nyjet dhe atributet pas filtrimit.',
          badge: 'WHERE · KU',
          packetLabel: 'DevTools → Elements (DOM live)',
          packetColor: '#049FD9',
          fromIdx: 2,
          toIdx: 0,
          highlightNode: 2,
          statusTag: 'Inspekto DOM-in live',
          statusTone: 'sky',
          codeHint: 'F12 -> Elements: verifiko cilat tag-e/atribute mbetën',
        },
        {
          title: 'WHY (Pse) — Pse blacklist-i dështon gjithmonë?',
          caption: 'Standardi HTML5 është shumë i pasur për t’u kufizuar me listë të zezë. Zgjidhja është sanitizim me allowlist (DOMPurify) + CSP (frame-src).',
          badge: 'WHY · PSE',
          packetLabel: 'DOMPurify + Allowlist + CSP',
          packetColor: '#10b981',
          fromIdx: 1,
          toIdx: 2,
          highlightNode: 2,
          statusTag: 'Mbrojtja: Allowlist + CSP',
          statusTone: 'emerald',
          codeHint: 'el.innerHTML = DOMPurify.sanitize(raw); // ✅ + CSP frame-src',
        },
      ],
    };
  }

  // Skenari 5W për DOM-based XSS (pa spoiler: pa fushë kërkimi dhe pa payload të gatshëm).
  // Skenari 5W i dedikuar për Fazën 29 (27. Reflected XSS, CWE-79 / WSTG-INPV-01, shembulli fiktiv courier.example, pa spoiler).
  // Vendosur para `dom-xss` sepse ai kontrollon `cat.includes('xss')`.
  if (key === 'reflected-xss-5w' || slug.includes('juice-27-reflected-xss')) {
    return {
      name: 'Metoda 5W: Reflected XSS (CWE-79 / WSTG-INPV-01) & Output Encoding',
      subtitle: 'Kupton Who, What, When, Where dhe Why me shembullin fiktiv courier.example (GET /parcel-lookup?code=PKG-904 & CANARY904, pa spoiler).',
      nodes: [
        { icon: '🔗', title: 'Linku i Manipuluar', sub: 'Parametri në URL' },
        { icon: '📦', title: 'courier.example', sub: '/parcel-lookup (Reflektim)' },
        { icon: '🛡️', title: 'Mbrojtja 3-Shtresore', sub: 'Encoding · CSP · HttpOnly' },
      ],
      steps: [
        {
          title: 'WHO (Kush) — Kush e krijon vs. kush preket?',
          caption: 'Sulmuesi ndërton një link të manipuluar duke futur kod në parametrin e URL-së; kodi ekzekutohet në shfletuesin e viktimës sapo ajo hap linkun.',
          badge: 'WHO · KUSH',
          packetLabel: 'Sulmuesi (Link) → Viktima (Shfletuesi)',
          packetColor: '#049FD9',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 0,
          statusTag: 'Përhapje përmes linkut',
          statusTone: 'sky',
          codeHint: '// https://courier.example/parcel-lookup?code=PKG-904',
        },
        {
          title: 'WHAT (Çfarë) — Çfarë është Reflected XSS (WSTG-INPV-01)?',
          caption: 'Vlera e një parametri URL pasqyrohet e pakoduar në HTML/DOM-in e faqes së rezultatit, duke lejuar shfletuesin ta interpretojë të dhënën si kod.',
          badge: 'WHAT · ÇFARË',
          packetLabel: 'Parametër i Pakoduar → Ekzekutim në DOM',
          packetColor: '#f43f5e',
          fromIdx: 1,
          toIdx: 0,
          highlightNode: 1,
          statusTag: 'RREZIK: CWE-79 / WSTG-INPV-01',
          statusTone: 'rose',
          codeHint: 'res.send(`<p>Kodi: ${req.query.code}</p>`); // ❌ Pa encoding',
        },
        {
          title: 'WHEN (Kur) — Kur ekzekutohet sulmi?',
          caption: 'Menjëherë kur shfletuesi ngarkon përgjigjen e kërkesës që përmban parametrin e reflektuar — pa u ruajtur asnjëherë në bazën e të dhënave.',
          badge: 'WHEN · KUR',
          packetLabel: 'Kërkesa HTTP → Reflektim i Menjëhershëm',
          packetColor: '#f59e0b',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 1,
          statusTag: 'Jo-persistent (pa DB)',
          statusTone: 'amber',
          codeHint: '// Reflected ≠ Stored (nuk ruhet në bazën e të dhënave)',
        },
        {
          title: 'WHERE (Ku) — Ku gjurmohet pika e reflektimit?',
          caption: 'Dërgohet një Canary String alfanumerik (p.sh. CANARY904) te parametrat e URL-së dhe kërkohet në Elements / View Source për të identifikuar kontekstin HTML.',
          badge: 'WHERE · KU',
          packetLabel: 'CANARY904 → Elements / View Source',
          packetColor: '#049FD9',
          fromIdx: 1,
          toIdx: 0,
          highlightNode: 1,
          statusTag: 'Kontrollo kontekstin HTML',
          statusTone: 'sky',
          codeHint: 'GET /parcel-lookup?code=CANARY904 -> F12 Elements',
        },
        {
          title: 'WHY (Pse) — Pse Output Encoding & CSP e ndalojnë?',
          caption: 'Context-Aware Output Encoding (< → &lt;, > → &gt;) e kthen hyrjen në tekst të thjeshtë, ndërsa CSP (script-src \'self\') dhe HttpOnly cookies ulin ndjeshëm rrezikun.',
          badge: 'WHY · PSE',
          packetLabel: 'Output Encoding + CSP + HttpOnly',
          packetColor: '#10b981',
          fromIdx: 1,
          toIdx: 2,
          highlightNode: 2,
          statusTag: 'Mbrojtja: Encoding + CSP + HttpOnly',
          statusTone: 'emerald',
          codeHint: "textContent = code; // ✅ + script-src 'self' + HttpOnly",
        },
      ],
    };
  }

  if (key === 'dom-xss' || cat.includes('xss')) {
    return {
      name: 'Metoda 5W: Rrjedha Source → Sink në DOM-based XSS',
      subtitle: 'Kupton Who, What, When, Where dhe Why pa zbuluar payload-e apo fusha të sfidës.',
      nodes: [
        { icon: '🧭', title: 'Source (Klient)', sub: 'URL / DOM Input' },
        { icon: '🧩', title: 'Kodi JS në Shfletues', sub: 'Sink / Transformim' },
        { icon: '🌐', title: 'Faqja (DOM)', sub: 'Browser Render' },
      ],
      steps: [
        {
          title: 'WHO (Kush) — Kush e ekzekuton skriptin keqdashës?',
          caption: 'Shfletuesi i viktimës e ekzekuton skriptin direkt në kontekstin e origjinës (origin) dhe sesionit të saj aktiv.',
          badge: 'WHO · KUSH',
          packetLabel: 'Konteksti i sesionit të viktimës',
          packetColor: '#049FD9',
          fromIdx: 1,
          toIdx: 0,
          highlightNode: 0,
          statusTag: 'Ekzekutim në shfletues',
          statusTone: 'sky',
          codeHint: '// Origin i njëjtë -> qasje te konteksti i sesionit të përdoruesit',
        },
        {
          title: 'WHAT (Çfarë) — Source i pakontrolluar → Sink i rrezikshëm',
          caption: 'Kur një Source (p.sh. URL ose vlerë DOM) kalon direkt te një Sink që parson HTML (innerHTML, document.write), të dhënat kthehen në kod.',
          badge: 'WHAT · ÇFARË',
          packetLabel: 'Untrusted Source → Dangerous Sink',
          packetColor: '#f43f5e',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 1,
          statusTag: 'RREZIK: Markup i pa-pastruar',
          statusTone: 'rose',
          codeHint: 'el.innerHTML = untrustedSource; // ❌ Pa kodim / sanitizim',
        },
        {
          title: 'WHEN (Kur) — Kur ndodh ekzekutimi në DOM XSS?',
          caption: 'Gjatë manipulimit dinamik të DOM-it nga JavaScript në klient — shpesh pa u procesuar domosdoshmërisht nga serveri.',
          badge: 'WHEN · KUR',
          packetLabel: 'Dynamic DOM update (klient)',
          packetColor: '#f59e0b',
          fromIdx: 1,
          toIdx: 2,
          highlightNode: 2,
          statusTag: 'Pa kaluar te backend-i',
          statusTone: 'amber',
          codeHint: '// Ndodh në klient sapo JS përditëson nyjet e DOM-it',
        },
        {
          title: 'WHERE (Ku) — Ku gjurmohet rrjedha në DevTools?',
          caption: 'Në Elements (DOM Inspector), Event Listeners dhe Sources për të parë si dhe ku pasqyrohet inputi në faqen e renderuar.',
          badge: 'WHERE · KU',
          packetLabel: 'Elements · Events · Sources',
          packetColor: '#049FD9',
          fromIdx: 0,
          toIdx: 2,
          highlightNode: 2,
          statusTag: 'Gjurmim Source → Sink',
          statusTone: 'sky',
          codeHint: 'F12 -> Elements (DOM) | Event Listeners | Sources',
        },
        {
          title: 'WHY (Pse) — Pse nuk mjafton filtrimi vetëm në backend?',
          caption: 'Shumë Sources (p.sh. location.hash) as nuk dërgohen në server. Zgjidhja është textContent, Context-Aware Encoding/Sanitization dhe CSP.',
          badge: 'WHY · PSE',
          packetLabel: 'textContent + Encoding + CSP',
          packetColor: '#10b981',
          fromIdx: 1,
          toIdx: 2,
          highlightNode: 1,
          statusTag: 'Mbrojtja në klient',
          statusTone: 'emerald',
          codeHint: 'el.textContent = untrustedSource; // ✅ Vetëm tekst i thjeshtë',
        },
      ],
    };
  }

  // Skenari 5W i dedikuar për Cross-Field Validation (pa spoiler: shembuj të përgjithshëm email+confirmEmail / startDate+endDate).
  if (key === 'cross-field-validation-5w' || slug.includes('juice-08-repetitive-registration')) {
    return {
      name: 'Metoda 5W: Validimi Semantik & Konsistenca Ndër-Fushë',
      subtitle: 'Kupton Who, What, When, Where dhe Why me shembuj të përgjithshëm (pa spoiler).',
      nodes: [
        { icon: '🖥️', title: 'Forma / Klienti', sub: 'POST JSON Payload' },
        { icon: '🧪', title: 'Network / Proxy', sub: 'Çiftet key: value' },
        { icon: '🛡️', title: 'Backend Schema', sub: 'Zod / Joi Cross-Field' },
      ],
      steps: [
        {
          title: 'WHO (Kush) — Kush e dërgon strukturën përfundimtare?',
          caption: 'Klienti dërgon kërkesën HTTP POST drejt API-së dhe mund ta modifikojë trupin JSON përpara se të mbërrijë në server.',
          badge: 'WHO · KUSH',
          packetLabel: 'Klienti → POST JSON',
          packetColor: '#049FD9',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 0,
          statusTag: 'Klienti kontrollon payload-in',
          statusTone: 'sky',
          codeHint: '// Struktura JSON mund të ndryshohet në tranzit',
        },
        {
          title: 'WHAT (Çfarë) — Çfarë është mospërputhja ndër-fushë?',
          caption: 'Kur UI-ja kontrollon që email === confirmEmail ose endDate > startDate, por backend-i pranon çdo kombinim pa i krahasuar.',
          badge: 'WHAT · ÇFARË',
          packetLabel: 'email ≠ confirmEmail',
          packetColor: '#f43f5e',
          fromIdx: 1,
          toIdx: 2,
          highlightNode: 1,
          statusTag: 'RREZIK: Mospërputhje semantike',
          statusTone: 'rose',
          codeHint: '{ "email": "a@b.test", "confirmEmail": "x@y.test" } // ❌',
        },
        {
          title: 'WHEN (Kur) — Kur zbulohet mungesa e validimit semantik?',
          caption: 'Gjatë inspektimit dhe testimit të API-së duke dërguar kërkesa me fusha sintaksorisht të sakta, por semantikisht jokonsistente.',
          badge: 'WHEN · KUR',
          packetLabel: 'Testim API me vlera jokonsistente',
          packetColor: '#f59e0b',
          fromIdx: 0,
          toIdx: 2,
          highlightNode: 1,
          statusTag: 'UX ≠ Konsistencë në server',
          statusTone: 'amber',
          codeHint: '// Testo: startDate > endDate ose email ≠ confirmEmail',
        },
        {
          title: 'WHERE (Ku) — Ku analizohet trupi i kërkesës?',
          caption: 'Te skeda Network → Fetch/XHR → Request Payload në DevTools, duke kontrolluar të gjitha çiftet key: value që pranon serveri.',
          badge: 'WHERE · KU',
          packetLabel: 'Network · Request Payload',
          packetColor: '#049FD9',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 0,
          statusTag: 'Inspekto çiftet key: value',
          statusTone: 'sky',
          codeHint: 'F12 -> Network -> Fetch/XHR -> Payload',
        },
        {
          title: 'WHY (Pse) — Pse duhet Schema Enforcement në server?',
          caption: 'Serveri nuk duhet të supozojë kurrë që klienti ka kryer krahasimin. Përdor skema (Zod .refine / Joi.ref) dhe refuzon me 400/422.',
          badge: 'WHY · PSE',
          packetLabel: '422 Unprocessable Entity',
          packetColor: '#10b981',
          fromIdx: 2,
          toIdx: 1,
          highlightNode: 2,
          statusTag: 'Mbrojtja: .refine() / Joi.ref()',
          statusTone: 'emerald',
          codeHint: 'schema.refine(d => d.email === d.confirmEmail) // ✅',
        },
      ],
    };
  }

  // Skenari 5W i dedikuar për Broken Anti-Automation & Sigurinë e Chatbot-ëve (pa spoiler: asistent virtual i përgjithshëm).
  if (key === 'chatbot-security-5w' || slug.includes('juice-10-bully-chatbot')) {
    return {
      name: 'Metoda 5W: Broken Anti-Automation & Siguria e Chatbot-ëve',
      subtitle: 'Kupton Who, What, When, Where dhe Why me shembullin e një asistenti virtual (pa spoiler).',
      nodes: [
        { icon: '👤', title: 'Përdoruesi', sub: 'Sesioni i bisedës' },
        { icon: '🤖', title: 'Chatbot Engine', sub: 'State Machine / Rregulla' },
        { icon: '🛡️', title: 'Server Policy', sub: '429 & Audit Log' },
      ],
      steps: [
        {
          title: 'WHO (Kush) — Kush ndërvepron në bisedë?',
          caption: 'Përdoruesi i autentikuar dërgon mesazhe, ndërsa motorri i vendimmarrjes (state machine) në backend përpunon përgjigjet.',
          badge: 'WHO · KUSH',
          packetLabel: 'Përdoruesi ↔ Chatbot Engine',
          packetColor: '#049FD9',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 0,
          statusTag: 'Ndërveprim me sesion',
          statusTone: 'sky',
          codeHint: '// Mesazhet e përdoruesit janë input i pabesuar',
        },
        {
          title: 'WHAT (Çfarë) — Çfarë ndodh pa anti-automatizim?',
          caption: 'Kur një asistent virtual nuk ka rate limiting apo kufij biznesi, bisedat e përsëritura mund të shtyjnë gjendjen drejt një degëzimi të pambrojtur.',
          badge: 'WHAT · ÇFARË',
          packetLabel: 'Kërkesa të përsëritura pa limit',
          packetColor: '#f43f5e',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 1,
          statusTag: 'RREZIK: Broken Anti-Automation',
          statusTone: 'rose',
          codeHint: 'if (retries >= 3) return grantPrivilege(); // ❌',
        },
        {
          title: 'WHEN (Kur) — Kur shfaqen dobësitë bisedore?',
          caption: 'Kur përdoruesi provon këmbëngulje, hyrje të përsëritura ose ndryshime konteksti për të testuar degëzimet e logjikës.',
          badge: 'WHEN · KUR',
          packetLabel: 'Përsëritje / Ndryshim konteksti',
          packetColor: '#f59e0b',
          fromIdx: 1,
          toIdx: 2,
          highlightNode: 1,
          statusTag: 'Business Logic Flaw',
          statusTone: 'amber',
          codeHint: '// Testo sjelljen e state-machine në kufij',
        },
        {
          title: 'WHERE (Ku) — Ku analizohen komunikimet?',
          caption: 'Në ndërfaqen e bisedës dhe te skeda Network → WebSocket / Fetch/XHR në DevTools për të parë si ruhet gjendja e sesionit.',
          badge: 'WHERE · KU',
          packetLabel: 'Network · WebSocket / Fetch',
          packetColor: '#049FD9',
          fromIdx: 0,
          toIdx: 2,
          highlightNode: 0,
          statusTag: 'Analizo sesionin & mesazhet',
          statusTone: 'sky',
          codeHint: 'F12 -> Network -> WS / Fetch/XHR',
        },
        {
          title: 'WHY (Pse) — Pse duhen kufij të rreptë në server?',
          caption: 'Asistenti virtual nuk duhet të lëshojë shpërblime/privilegje pa verifikim të pavarur. Mbrojtja: 429 Rate Limit, Least Privilege & Audit Log.',
          badge: 'WHY · PSE',
          packetLabel: '429 + Verifikim Server-Side',
          packetColor: '#10b981',
          fromIdx: 2,
          toIdx: 1,
          highlightNode: 2,
          statusTag: 'Mbrojtja: Rate Limit & Policy',
          statusTone: 'emerald',
          codeHint: 'rateLimit({ max: 10, status: 429 }) // ✅',
        },
      ],
    };
  }

  // Skenari 5W i dedikuar për Broken Anti-Automation: Rate Limiting, Idempotenca & TOCTOU (pa spoiler: shembulli POST /api/articles/42/upvote).
  if (
    key === 'rate-limit-idempotency-5w' ||
    slug.includes('juice-17-mass-dislike')
  ) {
    return {
      name: 'Metoda 5W: Rate Limiting, Idempotenca & Race Conditions (TOCTOU)',
      subtitle: 'Kupton Who, What, When, Where dhe Why me shembullin POST /api/articles/42/upvote (pa spoiler).',
      nodes: [
        { icon: '🤖', title: 'Klienti / Skripti', sub: 'Kërkesa të përsëritura' },
        { icon: '🛡️', title: 'API & Rate Limiter', sub: '429 + Idempotency' },
        { icon: '🗄️', title: 'Databaza / Redis', sub: 'UNIQUE & Atomike' },
      ],
      steps: [
        {
          title: 'WHO (Kush) — Kush dërgon dhe kush frenon?',
          caption: 'Kërkesat e përsëritura mund të nisen nga një skript automatik, konsola e shfletuesit ose proxy; middleware-i i Rate Limiting dhe backend-i duhet t’i kufizojnë ato.',
          badge: 'WHO · KUSH',
          packetLabel: 'Client vs. Server Guard',
          packetColor: '#049FD9',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 1,
          statusTag: 'Mbrojtja është në backend',
          statusTone: 'sky',
          codeHint: '// UI disabled != mbrojtje në server',
        },
        {
          title: 'WHAT (Çfarë) — Çfarë ndodh pa idempotencë?',
          caption: 'Kur POST /api/articles/42/upvote nuk ruan kush ka votuar tashmë dhe nuk vendos kufi kohor, çdo përsëritje rrit numëruesin pa u ndalur.',
          badge: 'WHAT · ÇFARË',
          packetLabel: 'POST /api/articles/42/upvote × N',
          packetColor: '#f59e0b',
          fromIdx: 0,
          toIdx: 2,
          highlightNode: 2,
          statusTag: 'Mungon Idempotency & Limit',
          statusTone: 'amber',
          codeHint: 'count = count + 1; // rrezik pa UNIQUE/check',
        },
        {
          title: 'WHEN (Kur) — Kur shfaqet Race Condition (TOCTOU)?',
          caption: 'Kur dhjetëra kërkesa identike mbërrijnë paralelisht në sekondë, përpara se serveri të përditësojë gjendjen e kontrollit të parë.',
          badge: 'WHEN · KUR',
          packetLabel: 'Kërkesa Paralele (TOCTOU)',
          packetColor: '#f43f5e',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 1,
          statusTag: 'CWE-362 · Race Condition',
          statusTone: 'rose',
          codeHint: '// Kontrollo-pastaj-ruaj (jo atomike) = dritare garë',
        },
        {
          title: 'WHERE (Ku) — Ku analizohet sjellja në DevTools?',
          caption: 'Te skeda Network → Fetch/XHR për të inspektuar metodën HTTP, header-at e autorizimit dhe përgjigjen JSON të numëruesit.',
          badge: 'WHERE · KU',
          packetLabel: 'Network · Fetch/XHR → JSON',
          packetColor: '#049FD9',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 0,
          statusTag: 'Inspekto kërkesën & përgjigjen',
          statusTone: 'sky',
          codeHint: 'F12 -> Network -> Fetch/XHR -> Response JSON',
        },
        {
          title: 'WHY (Pse) — Si mbrohet integriteti i të dhënave?',
          caption: 'Pa kufij atomikë, votat dhe statistikat manipulohen lehtësisht. Mbrojtja: HTTP 429, UNIQUE(user_id, item_id) dhe veprime atomike në Redis/DB.',
          badge: 'WHY · PSE',
          packetLabel: '429 + UNIQUE + Atomic Lock',
          packetColor: '#10b981',
          fromIdx: 1,
          toIdx: 2,
          highlightNode: 2,
          statusTag: 'Mbrojtja: 429 & UNIQUE',
          statusTone: 'emerald',
          codeHint: 'UNIQUE(user_id, item_id) + HTTP 429 // ✅',
        },
      ],
    };
  }

  // Skenari 5W i dedikuar për Unvalidated Redirects / Open Redirect (pa spoiler: shembulli `/goto?url=https://example.com`).
  if (
    key === 'open-redirect-5w' ||
    slug.includes('juice-09-outdated-allowlist') ||
    cat.includes('redirect')
  ) {
    return {
      name: 'Metoda 5W: Unvalidated Redirects & Mirëmbajtja e Allowlist',
      subtitle: 'Kupton Who, What, When, Where dhe Why me shembullin /goto?url=https://example.com (pa spoiler).',
      nodes: [
        { icon: '🔗', title: 'URL / Përdoruesi', sub: 'Parametër query' },
        { icon: '🔀', title: 'Redirect Handler', sub: 'Allowlist / Validation' },
        { icon: '🌐', title: 'Destinacioni', sub: '302 + Location' },
      ],
      steps: [
        {
          title: 'WHO (Kush) — Kush e kontrollon destinacionin?',
          caption: 'Parametri në URL mund të manipulohet nga një sulmues në një link phishing, ndërsa serveri ose JS e ekzekuton ridrejtimin.',
          badge: 'WHO · KUSH',
          packetLabel: 'Link me parametër → Shfletuesi',
          packetColor: '#049FD9',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 0,
          statusTag: 'Input i jashtëm i pabesuar',
          statusTone: 'sky',
          codeHint: '// Destinacioni vjen nga parametri i URL-së së përdoruesit',
        },
        {
          title: 'WHAT (Çfarë) — Çfarë është Open Redirect & allowlist e vjetruar?',
          caption: 'Kur një allowlist nuk përditësohet ose përmban destinacione të panevojshme, aplikacioni lejon ridrejtime te adresa të jashtme të harruara.',
          badge: 'WHAT · ÇFARË',
          packetLabel: '/goto?url=https://example.com',
          packetColor: '#f43f5e',
          fromIdx: 1,
          toIdx: 2,
          highlightNode: 1,
          statusTag: 'RREZIK: CWE-601',
          statusTone: 'rose',
          codeHint: 'if (url.includes("trusted.test")) res.redirect(url); // ❌',
        },
        {
          title: 'WHEN (Kur) — Kur ndodh ridrejtimi i pasigurt?',
          caption: 'Gjatë login/logout, pagesave të jashtme ose lidhjeve të partnerëve ku URL-ja e kthimit kalohet si parametër query.',
          badge: 'WHEN · KUR',
          packetLabel: 'Login / Partner / Callback',
          packetColor: '#f59e0b',
          fromIdx: 0,
          toIdx: 2,
          highlightNode: 1,
          statusTag: 'Kontrollo destinacionet e vjetra',
          statusTone: 'amber',
          codeHint: '// Pastro allowlist-in sa herë mbyllet një integrim/fushatë',
        },
        {
          title: 'WHERE (Ku) — Ku gjurmohen ridrejtimet në DevTools?',
          caption: 'Në skedën Network duke parë përgjigjet 302 Found dhe header-in Location, ose logjikën e validimit URL në kodin klient/server.',
          badge: 'WHERE · KU',
          packetLabel: '302 Found · Header: Location',
          packetColor: '#049FD9',
          fromIdx: 1,
          toIdx: 0,
          highlightNode: 2,
          statusTag: 'Inspekto 301/302 & Location',
          statusTone: 'sky',
          codeHint: 'F12 -> Network -> Status 302 -> Response Header: Location',
        },
        {
          title: 'WHY (Pse) — Pse është rrezik dhe si mbrohet?',
          caption: 'Shfrytëzohet për Phishing (besimi i domenit zyrtar) dhe vjedhje token-ash OAuth. Mbrojtja: ID/slug të mapuar në server ose exact hostname match.',
          badge: 'WHY · PSE',
          packetLabel: '?dest=docs → URL fikse në server',
          packetColor: '#10b981',
          fromIdx: 1,
          toIdx: 2,
          highlightNode: 2,
          statusTag: 'Mbrojtja: ID Map / Exact Origin',
          statusTone: 'emerald',
          codeHint: 'const ALLOWED = { docs: "https://docs.example.com" }; // ✅',
        },
      ],
    };
  }

  // Skenari 5W i dedikuar për Fazën 17 (Missing Encoding & RFC 3986, pa spoiler: shembulli `/files/raporti#2026.pdf`).
  // Vendoset PARA degës gjenerike `input-validation-5w` që `juice-07`/`juice-08` të mbeten 100% të paprekura.
  if (
    key === 'url-encoding-5w' ||
    slug.includes('juice-15-missing-encoding')
  ) {
    return {
      name: 'Metoda 5W: URL Encoding & Karakteret e Rezervuara (RFC 3986)',
      subtitle: 'Kupton Who, What, When, Where dhe Why me shembullin /files/raporti#2026.pdf (pa spoiler).',
      nodes: [
        { icon: '💻', title: 'Shfletuesi', sub: 'URI Parser (#fragment)' },
        { icon: '🔗', title: 'Kërkesa HTTP', sub: 'Percent-Encoding %XX' },
        { icon: '🗄️', title: 'Web Serveri', sub: 'Statik / 404 vs 200' },
      ],
      steps: [
        {
          title: 'WHO (Kush) — Kush e lexon URL-në e parë?',
          caption: 'Parser-i URI i shfletuesit e ndan URL-në në scheme/host/path/query/fragment përpara se kërkesa të dalë në rrjet; serveri merr vetëm pjesën pa fragment.',
          badge: 'WHO · KUSH',
          packetLabel: 'Browser URI Parser → Serveri',
          packetColor: '#049FD9',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 0,
          statusTag: 'Ndani klientin nga serveri',
          statusTone: 'sky',
          codeHint: 'scheme://host/path?query#fragment // # mbetet lokal',
        },
        {
          title: 'WHAT (Çfarë) — Çfarë ndodh me `#` të pakoduar?',
          caption: 'Kur emri i skedarit përmban `#` ose `?` pa Percent-Encoding (%XX), URL-ja pritet: /files/raporti#2026.pdf bëhet /files/raporti.',
          badge: 'WHAT · ÇFARË',
          packetLabel: '/files/raporti#2026.pdf → pritet!',
          packetColor: '#f43f5e',
          fromIdx: 0,
          toIdx: 2,
          highlightNode: 1,
          statusTag: 'Rruga e prerë në #',
          statusTone: 'rose',
          codeHint: 'GET /files/raporti HTTP/1.1  // 2026.pdf nuk dërgohet ❌',
        },
        {
          title: 'WHEN (Kur) — Kur shfaqet kjo anomali?',
          caption: 'Kur aplikacioni gjeneron dinamikisht linqe ose rrugë skedarësh duke bashkuar emra të papërpunuar pa funksione kodimi (encodeURIComponent).',
          badge: 'WHEN · KUR',
          packetLabel: 'Bashkim i papërpunuar → Missing Encoding',
          packetColor: '#f59e0b',
          fromIdx: 1,
          toIdx: 0,
          highlightNode: 1,
          statusTag: 'Mungon encodeURIComponent()',
          statusTone: 'amber',
          codeHint: 'src="/files/" + fileName; // ❌ pa kodim',
        },
        {
          title: 'WHERE (Ku) — Ku dallohet problemi?',
          caption: 'Në DevTools: Elements/DOM shfaq atributin src/href të papërpunuar, ndërsa Network tregon URL-në e prerë dhe statusin 404 Not Found.',
          badge: 'WHERE · KU',
          packetLabel: 'Elements (DOM) + Network (404)',
          packetColor: '#049FD9',
          fromIdx: 2,
          toIdx: 0,
          highlightNode: 0,
          statusTag: '404 Not Found në Network',
          statusTone: 'sky',
          codeHint: 'F12 -> Elements (src/href) & Network (404)',
        },
        {
          title: 'WHY (Pse) — Pse duhet Context-Aware Encoding?',
          caption: 'Percent-Encoding (%23, %3F, %25, %20) ruan integritetin e URI-t dhe shmang keqinterpretimin apo Double Encoding.',
          badge: 'WHY · PSE',
          packetLabel: '/files/raporti%232026.pdf → 200 OK',
          packetColor: '#10b981',
          fromIdx: 0,
          toIdx: 2,
          highlightNode: 2,
          statusTag: 'Mbrojtja: encodeURIComponent()',
          statusTone: 'emerald',
          codeHint: 'src="/files/" + encodeURIComponent(fileName); // ✅ %23',
        },
      ],
    };
  }

  // Skenari 5W për Validimin e Inputeve (pa spoiler: shembull i përgjithshëm `/api/orders`, jo endpoint-i i sfidës).
  if (
    key === 'input-validation-5w' ||
    key === 'input-validation' ||
    slug.includes('juice-07-zero-stars') ||
    cat.includes('validation')
  ) {
    return {
      name: 'Metoda 5W: Validimi në Klient vs. Validimi në Server',
      subtitle: 'Kupton Who, What, When, Where dhe Why me shembullin e përgjithshëm /api/orders (pa spoiler).',
      nodes: [
        { icon: '🖥️', title: 'Forma HTML/JS', sub: 'min="1" max="10"' },
        { icon: '🧪', title: 'DevTools / Proxy', sub: 'Kërkesa HTTP' },
        { icon: '✅', title: 'Backend Server', sub: 'Validimi i vërtetë' },
      ],
      steps: [
        {
          title: 'WHO (Kush) — Kush e kontrollon kërkesën HTTP?',
          caption: 'Klienti/përdoruesi ka kontroll të plotë mbi kërkesën që largohet nga pajisja e tij — përmes DevTools, fetch/curl ose një HTTP Proxy.',
          badge: 'WHO · KUSH',
          packetLabel: 'Klienti / Proxy → API',
          packetColor: '#049FD9',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 0,
          statusTag: 'Klienti i pabesuar',
          statusTone: 'sky',
          codeHint: '// Çdo kërkesë mund të modifikohet para se të arrijë në server',
        },
        {
          title: 'WHAT (Çfarë) — Çfarë ndodh jashtë diapazonit të UI-së?',
          caption: 'Nëse forma HTML lejon quantity nga 1–10, por API-ja nuk e kontrollon, një kërkesë me vlerë 0 ose -3 mund të pranohet gabimisht.',
          badge: 'WHAT · ÇFARË',
          packetLabel: 'POST /api/orders { quantity: 0 }',
          packetColor: '#f43f5e',
          fromIdx: 1,
          toIdx: 2,
          highlightNode: 1,
          statusTag: 'RREZIK: Kufiri anashkalohet',
          statusTone: 'rose',
          codeHint: 'curl -X POST /api/orders -d \'{"quantity":0}\'',
        },
        {
          title: 'WHEN (Kur) — Kur anashkalohet validimi i klientit?',
          caption: 'Sa herë që kërkesa HTTP kapet, modifikohet ose ridërgohet drejtpërdrejt në endpoint-in e API-së pa kaluar nga logjika e UI-së.',
          badge: 'WHEN · KUR',
          packetLabel: 'Bypass i HTML/JS',
          packetColor: '#f59e0b',
          fromIdx: 0,
          toIdx: 2,
          highlightNode: 1,
          statusTag: 'UX ≠ Siguri',
          statusTone: 'amber',
          codeHint: '<input type="number" min="1" max="10" /> // Vetëm për UX!',
        },
        {
          title: 'WHERE (Ku) — Ku inspektohen kërkesat e formave?',
          caption: 'Në skedën Network → Fetch/XHR → Payload / Headers në DevTools, ose me mjete të autorizuara të testimit të API-ve.',
          badge: 'WHERE · KU',
          packetLabel: 'Network · Fetch/XHR · Payload',
          packetColor: '#049FD9',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 0,
          statusTag: 'Inspekto JSON Payload',
          statusTone: 'sky',
          codeHint: 'F12 -> Network -> Fetch/XHR -> Payload / Headers',
        },
        {
          title: 'WHY (Pse) — Pse serveri duhet të validojë me rreptësi?',
          caption: 'Backend-i duhet ta trajtojë çdo input si të pabesuar dhe të kontrollojë tipin, diapazonin dhe kufijtë (duke kthyer 400 Bad Request).',
          badge: 'WHY · PSE',
          packetLabel: '400 Bad Request (e refuzuar)',
          packetColor: '#10b981',
          fromIdx: 2,
          toIdx: 1,
          highlightNode: 2,
          statusTag: 'Mbrojtja: Server Validation',
          statusTone: 'emerald',
          codeHint: 'if (!Number.isInteger(qty) || qty < 1 || qty > 10) return res.status(400); // ✅',
        },
      ],
    };
  }

  // Skenari 5W i dedikuar për Fazën 18 (RFC 8615 & RFC 9116 CVD, shembuj të palidhur: `/.well-known/change-password` / `/.well-known/openid-configuration`, pa spoiler).
  // Vendoset PARA fallback-ut gjenerik `Miscellaneous / SPA` që `juice-01`, `juice-04`, `juice-10` të mbeten 100% të paprekura.
  if (
    key === 'security-policy-5w' ||
    slug.includes('juice-16-security-policy')
  ) {
    return {
      name: 'Metoda 5W: Politika e Sigurisë & Well-Known URIs (RFC 8615 / 9116)',
      subtitle: 'Kupton Who, What, When, Where dhe Why me shembuj të palidhur RFC 8615 (pa spoiler).',
      nodes: [
        { icon: '🔎', title: 'Studiuesi Etik', sub: 'Passive Recon / Policy' },
        { icon: '🌐', title: 'Rrënja e Domenit', sub: 'RFC 8615 (Well-Known)' },
        { icon: '🛡️', title: 'Ekipi PSIRT', sub: 'RFC 9116 & PGP' },
      ],
      steps: [
        {
          title: 'WHO (Kush) — Kush e krijon vs. kush e lexon?',
          caption: 'Ekipi i sigurisë/PSIRT e publikon politikën e sigurisë, ndërsa studiuesit etikë dhe skanerët e pajtueshmërisë e lexojnë për të gjetur kanalin zyrtar të raportimit.',
          badge: 'WHO · KUSH',
          packetLabel: 'PSIRT → Studiuesit Etikë',
          packetColor: '#049FD9',
          fromIdx: 2,
          toIdx: 0,
          highlightNode: 0,
          statusTag: 'Komunikim i autorizuar',
          statusTone: 'sky',
          codeHint: '// PSIRT publikon · Studiuesit raportojnë',
        },
        {
          title: 'WHAT (Çfarë) — Çfarë përcakton RFC 9116?',
          caption: 'Një format të strukturuar teksti key: value me fushat e detyrueshme Contact dhe Expires (ISO 8601), plus fusha opsionale si Encryption (PGP).',
          badge: 'WHAT · ÇFARË',
          packetLabel: 'RFC 9116 · Contact & Expires',
          packetColor: '#f59e0b',
          fromIdx: 2,
          toIdx: 0,
          highlightNode: 2,
          statusTag: 'Format text/plain key: value',
          statusTone: 'amber',
          codeHint: 'Contact: mailto:psirt@example.org · Expires: 2028-01-01',
        },
        {
          title: 'WHEN (Kur) — Kur konsultohet kjo deklaratë?',
          caption: 'Gjatë fazës së Passive Reconnaissance / Policy Check, përpara se një studiues të kontaktojë organizatën për një dobësi të zbuluar.',
          badge: 'WHEN · KUR',
          packetLabel: 'Passive Recon → Policy Check',
          packetColor: '#049FD9',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 1,
          statusTag: 'Para raportimit të dobësisë',
          statusTone: 'sky',
          codeHint: '// Kontrollo politikën & datën Expires para kontaktit',
        },
        {
          title: 'WHERE (Ku) — Ku gjenden metadata-t standarde?',
          caption: 'Nën prefiksin e standardizuar RFC 8615 në rrënjën e domenit (shembuj të palidhur: /.well-known/change-password, /.well-known/openid-configuration).',
          badge: 'WHERE · KU',
          packetLabel: 'RFC 8615 · Content-Type: text/plain',
          packetColor: '#049FD9',
          fromIdx: 0,
          toIdx: 2,
          highlightNode: 1,
          statusTag: 'Direktoria e rezervuar RFC 8615',
          statusTone: 'sky',
          codeHint: 'GET /.well-known/openid-configuration // shembull RFC 8615',
        },
        {
          title: 'WHY (Pse) — Pse ul rrezikun ligjor dhe teknik?',
          caption: 'Një kanal i qartë, i përditësuar dhe i nënshkruar me PGP garanton Coordinated Vulnerability Disclosure dhe përshpejton mbylljen e dobësive.',
          badge: 'WHY · PSE',
          packetLabel: 'CVD · PGP Verified · Safe Channel',
          packetColor: '#10b981',
          fromIdx: 0,
          toIdx: 2,
          highlightNode: 2,
          statusTag: 'Mbrojtja: CVD + PGP',
          statusTone: 'emerald',
          codeHint: '// Mbaje Expires aktiv dhe shto Encryption (PGP) ✅',
        },
      ],
    };
  }

  // Skenari 5W i dedikuar për Security through Obscurity (CWE-656) & Higjienën e Build-it — vendoset përpara fallback-ut gjenerik (shembull i palidhur: /#/beta-lab-preview).
  if (
    key === 'security-obscurity-5w' ||
    slug.includes('juice-19-web3-sandbox') ||
    cat.includes('obscurity')
  ) {
    return {
      name: 'Metoda 5W: Security through Obscurity (CWE-656) & Higjiena e Build-it',
      subtitle: 'Kupton Who, What, When, Where dhe Why me shembullin /#/beta-lab-preview (pa spoiler).',
      nodes: [
        { icon: '🌐', title: 'Shfletuesi', sub: 'DevTools (Sources/Network)' },
        { icon: '📦', title: 'SPA Bundle / Chunks', sub: 'Router & Feature Flags' },
        { icon: '🛡️', title: 'Build & Backend', sub: 'Tree Shaking + RBAC' },
      ],
      steps: [
        {
          title: 'WHO (Kush) — Kush e merr kodin e navigimit?',
          caption: 'Çdo klient/shfletues që hap një SPA shkarkon dhe ruan në memorie konfigurimet e rrugëve dhe logjikën e klientit.',
          badge: 'WHO · KUSH',
          packetLabel: 'SPA Bundle → Shfletuesi',
          packetColor: '#049FD9',
          fromIdx: 2,
          toIdx: 0,
          highlightNode: 0,
          statusTag: 'Akses leximi për çdo klient',
          statusTone: 'sky',
          codeHint: '// Çdo skedar JS në klient është publik',
        },
        {
          title: 'WHAT (Çfarë) — Çfarë është CWE-656?',
          caption: 'Security through Obscurity ndodh kur një mjedis eksperimental (p.sh. /#/beta-lab-preview) fshihet vetëm në UI, por mbetet aktiv pa autorizim.',
          badge: 'WHAT · ÇFARË',
          packetLabel: 'Hidden Route: /#/beta-lab-preview',
          packetColor: '#f59e0b',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 1,
          statusTag: 'CWE-656 · Obscurity ≠ Siguri',
          statusTone: 'amber',
          codeHint: '{ path: "beta-lab-preview" } // pa auth guard',
        },
        {
          title: 'WHEN (Kur) — Kur ekspozohen veçoritë e fshehura?',
          caption: 'Kur zhvilluesit i çaktivizojnë vetëm në meny ose harrojnë t’i heqin nga konfigurimi i rrugëve dhe nga Source Maps gjatë build-it të prodhimit.',
          badge: 'WHEN · KUR',
          packetLabel: 'Build prodhimi me debug / .map',
          packetColor: '#f43f5e',
          fromIdx: 2,
          toIdx: 1,
          highlightNode: 1,
          statusTag: 'Higjienë e dobët e build-it',
          statusTone: 'rose',
          codeHint: '// Source Maps (.js.map) publike në prodhim',
        },
        {
          title: 'WHERE (Ku) — Ku gjurmohen në DevTools?',
          caption: 'Te skeda Sources (skedarët JS dhe chunks), Network (ngarkimi i skedarëve .js) dhe konfigurimi i router-it të aplikacionit.',
          badge: 'WHERE · KU',
          packetLabel: 'Sources & Network → JS Chunks',
          packetColor: '#049FD9',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 0,
          statusTag: 'Inspekto skedarët JS/chunks',
          statusTone: 'sky',
          codeHint: 'F12 -> Sources / Network -> *.js',
        },
        {
          title: 'WHY (Pse) — Si zbatohet siguria reale?',
          caption: 'Mjediset sandbox/staging/debug duhen hequr në build time (Tree Shaking) dhe mbrojtur me Server-Side Feature Flags e RBAC.',
          badge: 'WHY · PSE',
          packetLabel: 'Tree Shaking + Server-Side Flag',
          packetColor: '#10b981',
          fromIdx: 2,
          toIdx: 1,
          highlightNode: 2,
          statusTag: 'Mbrojtja: Build Hygiene & RBAC',
          statusTone: 'emerald',
          codeHint: 'if (isProd) excludeSandbox(); // + auth në server ✅',
        },
      ],
    };
  }

  // Skenari 5W i dedikuar për Fazën 25 (23. Password Strength, CWE-521 & NIST SP 800-63B, pa spoiler: shembulli POST /api/v1/auth/register).
  if (
    key === 'weak-password-5w' ||
    slug.includes('juice-23-password-strength') ||
    cat.includes('broken authentication')
  ) {
    return {
      name: 'Metoda 5W: Politikat e Fjalëkalimeve (CWE-521) & NIST SP 800-63B',
      subtitle: 'Kupton Who, What, When, Where dhe Why me shembullin POST /api/v1/auth/register dhe password: "welcome1" (pa spoiler).',
      nodes: [
        { icon: '🌐', title: 'Klienti (UI)', sub: 'POST /api/v1/auth/register' },
        { icon: '⚙️', title: 'Backend Policy', sub: 'NIST SP 800-63B + zxcvbn' },
        { icon: '🗄️', title: 'Auth & Storage', sub: 'Argon2id + Rate Limit + MFA' },
      ],
      steps: [
        {
          title: 'WHO (Kush) — Kush i vendos rregullat dhe kush rrezikon?',
          caption: 'Serveri ka përgjegjësinë të vendosë politikat e sigurisë; kur ato mungojnë, rrezikohen përdoruesit e zakonshëm dhe sidomos llogaritë e privilegjuara.',
          badge: 'WHO · KUSH',
          packetLabel: 'Politika e Serverit → Mbrojtja e Llogarive',
          packetColor: '#049FD9',
          fromIdx: 1,
          toIdx: 0,
          highlightNode: 1,
          statusTag: 'Përgjegjësia e arkitekturës së autentikimit',
          statusTone: 'sky',
          codeHint: '// Përdoruesit + llogaritë e privilegjuara varen nga kontrollet në server',
        },
        {
          title: 'WHAT (Çfarë) — Çfarë është dobësia CWE-521?',
          caption: 'Weak Password Requirements ndodh kur sistemi pranon fjalëkalime të shkurtra, fjalë fjalori ose kredenciale parazgjedhje (p.sh. password: "welcome1" te shop.example).',
          badge: 'WHAT · ÇFARË',
          packetLabel: 'POST /api/v1/auth/register {"password":"welcome1"}',
          packetColor: '#f43f5e',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 1,
          statusTag: 'RREZIK: CWE-521 (201 Accepted!)',
          statusTone: 'rose',
          codeHint: 'POST /api/v1/auth/register -> { "password": "welcome1" } // pa politikë ❌',
        },
        {
          title: 'WHEN (Kur) — Kur duhen zbatuar kontrollet e forcës?',
          caption: 'Kontrolli duhet të zbatohet në regjistrim, gjatë rivendosjes së fjalëkalimit (password reset), dhe gjatë konfigurimit fillestar të çdo llogarie.',
          badge: 'WHEN · KUR',
          packetLabel: 'Regjistrim · Password Reset · Seed/Setup',
          packetColor: '#f59e0b',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 1,
          statusTag: 'Çdo pikë hyrjeje e fjalëkalimit',
          statusTone: 'amber',
          codeHint: 'onRegister() && onPasswordReset() && onInitialSetup()',
        },
        {
          title: 'WHERE (Ku) — Ku duhet verifikuar politika e fjalëkalimit?',
          caption: 'Në backend para hash-imit me Argon2id/bcrypt — jo vetëm me shirit ngjyrash në UI — duke kontrolluar gjatësinë, entropinë (zxcvbn) dhe listat e rrjedhura.',
          badge: 'WHERE · KU',
          packetLabel: 'validatePasswordPolicy() → Breached List → Argon2id',
          packetColor: '#049FD9',
          fromIdx: 1,
          toIdx: 2,
          highlightNode: 2,
          statusTag: 'Server-Side Enforcement + Breached Check',
          statusTone: 'sky',
          codeHint: 'if (!validatePasswordPolicy(pw) || isBreached(pw)) return 400;',
        },
        {
          title: 'WHY (Pse) — Pse fjalëkalimet e parashikueshme janë kritike?',
          caption: 'Sulmet Dictionary, Brute-Force dhe Credential Stuffing çojnë direkt në Account Takeover. Mbrojtja kombinon NIST SP 800-63B, Argon2id, Rate Limiting dhe MFA.',
          badge: 'WHY · PSE',
          packetLabel: 'NIST 800-63B + Argon2id + Rate Limit + MFA',
          packetColor: '#10b981',
          fromIdx: 1,
          toIdx: 2,
          highlightNode: 2,
          statusTag: 'Mbrojtja: Entropi e Lartë + MFA',
          statusTone: 'emerald',
          codeHint: 'const hash = await argon2.hash(pw, { type: argon2.argon2id }); // ✅',
        },
      ],
    };
  }

  // Skenari 5W i dedikuar për Fazën 27 (25. Weird Crypto, OWASP A02 / CWE-327, shembulli fiktiv vault.example me MD5/ROT13/AES-ECB, pa spoiler).
  if (
    key === 'weird-crypto-5w' ||
    slug.includes('juice-25-weird-crypto') ||
    cat.includes('cryptographic')
  ) {
    return {
      name: 'Metoda 5W: Cryptographic Issues (CWE-327) & Standardet Moderne AEAD',
      subtitle: 'Kupton Who, What, When, Where dhe Why me shembullin vault.example (ROT13/MD5/AES-ECB vs. AES-256-GCM, pa spoiler).',
      nodes: [
        { icon: '👩‍💻', title: 'Kodi / Arkitektura', sub: 'Zgjedhja e Primitivit' },
        { icon: '🔀', title: 'Shërbimi vault.example', sub: 'Encoding / Broken Hash / ECB' },
        { icon: '🔐', title: 'AEAD Modern', sub: 'AES-256-GCM & SHA-256' },
      ],
      steps: [
        {
          title: 'WHO (Kush) — Kush zgjedh vs. kush analizon kriptografinë?',
          caption: 'Arkitektët dhe zhvilluesit zgjedhin primitivët kriptografikë; kur përdoren algoritme të vjetruara ose skema custom, studiuesit i dallojnë dhe i thyejnë lehtë.',
          badge: 'WHO · KUSH',
          packetLabel: 'Zhvilluesi (Primitiv i dobët) vs. Analizuesi',
          packetColor: '#049FD9',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 0,
          statusTag: 'Përgjegjësia e zgjedhjes kriptografike',
          statusTone: 'sky',
          codeHint: '// Siguria varet nga çelësi + algoritmi standard (Kerckhoffs)',
        },
        {
          title: 'WHAT (Çfarë) — Çfarë është dobësia CWE-327?',
          caption: 'Ndodh kur një sistem ngatërron kodimin (Base64/ROT13) me enkriptimin, ose përdor MD5/SHA-1/DES/RC4/AES-ECB (p.sh. ruajtja e shënimeve në vault.example me ROT13/MD5).',
          badge: 'WHAT · ÇFARË',
          packetLabel: 'ROT13 / MD5 / AES-ECB → Kriptim i Thyer',
          packetColor: '#f43f5e',
          fromIdx: 1,
          toIdx: 0,
          highlightNode: 1,
          statusTag: 'RREZIK: OWASP A02 / CWE-327',
          statusTone: 'rose',
          codeHint: 'crypto.createHash("md5") || AES_ECB // Encoding ≠ Encryption ❌',
        },
        {
          title: 'WHEN (Kur) — Kur duhen zëvendësuar primitivët e vjetruar?',
          caption: 'Menjëherë sa herë që në kod, konfigurime TLS ose dokumentacion gjenden MD5, SHA-1, DES, 3DES, RC4, ECB ose skema "custom" të shpikura vetë.',
          badge: 'WHEN · KUR',
          packetLabel: 'Audit Kodi · Konfigurim TLS · Specifikime',
          packetColor: '#f59e0b',
          fromIdx: 0,
          toIdx: 1,
          highlightNode: 1,
          statusTag: 'Migrim urgjent drejt standardeve',
          statusTone: 'amber',
          codeHint: '// Zëvendëso çdo MD5 / SHA-1 / RC4 / DES / ECB sa më parë',
        },
        {
          title: 'WHERE (Ku) — Ku gjurmohen treguesit e kriptografisë së dobët?',
          caption: 'Në përgjigjet API, token-at e sesionit, skedarët JS të klientit (Sources/Network) dhe specifikimet teknike të sistemit.',
          badge: 'WHERE · KU',
          packetLabel: 'API Responses · Tokens · JS & Specifikime',
          packetColor: '#049FD9',
          fromIdx: 1,
          toIdx: 0,
          highlightNode: 1,
          statusTag: 'Gjurmë në API, Token-a & JS',
          statusTone: 'sky',
          codeHint: 'F12 -> Network / Sources -> Formatimi & Headers TLS',
        },
        {
          title: 'WHY (Pse) — Pse Never Roll Your Own Crypto + AEAD?',
          caption: 'Algoritmet vetjake thyejnë Parimin e Kerckhoffs. Vetëm bibliotekat e audituara me AEAD (AES-256-GCM / ChaCha20-Poly1305) dhe SHA-256/Argon2id garantojnë siguri.',
          badge: 'WHY · PSE',
          packetLabel: 'AES-256-GCM / ChaCha20-Poly1305 (AEAD)',
          packetColor: '#10b981',
          fromIdx: 1,
          toIdx: 2,
          highlightNode: 2,
          statusTag: 'Mbrojtja: AEAD + Biblioteka Standarde',
          statusTone: 'emerald',
          codeHint: 'crypto.createCipheriv("aes-256-gcm", key, iv); // + authTag ✅',
        },
      ],
    };
  }

  // Fallback 5W (pa referenca spoiler si /robots.txt apo /ftp) për kategorinë Miscellaneous / SPA.
  return {
    name: 'Metoda 5W: Ekspozimi i Burimeve në Klient (SPA & DevTools)',
    subtitle: 'Kupton Who, What, When, Where dhe Why pa zbuluar zgjidhje direkte të sfidës.',
    nodes: [
      { icon: '🌐', title: 'Shfletuesi', sub: 'DevTools (F12)' },
      { icon: '📡', title: 'Burimet Statike', sub: 'HTML / JS Bundles' },
      { icon: '🖥️', title: 'Web Server', sub: 'Backend & RBAC' },
    ],
    steps: [
      {
        title: 'WHO (Kush) — Kush e ekzekuton kodin frontend?',
        caption: 'Shfletuesi i çdo përdoruesi shkarkon dhe ekzekuton skedarët statikë HTML/JS lokalisht. Çdo vizitor ka akses leximi në kodin që merr pajisja e tij.',
        badge: 'WHO · KUSH',
        packetLabel: 'Skedarë statikë → Shfletuesi',
        packetColor: '#049FD9',
        fromIdx: 2,
        toIdx: 0,
        highlightNode: 0,
        statusTag: 'Akses publik leximi',
        statusTone: 'sky',
        codeHint: '// Çdo kod i ekzekutuar në klient është i dukshëm për përdoruesin',
      },
      {
        title: 'WHAT (Çfarë) — Çfarë ekspozohet në klient?',
        caption: 'Paketimi frontend shpesh përmban emra rrugësh (client-side routes), komente zhvilluesish, konfigurime UI dhe referenca API.',
        badge: 'WHAT · ÇFARË',
        packetLabel: 'Routes · Komente · API paths',
        packetColor: '#f59e0b',
        fromIdx: 2,
        toIdx: 1,
        highlightNode: 1,
        statusTag: 'Konfigurim i lexueshëm',
        statusTone: 'amber',
        codeHint: 'const navConfig = [ { view: "home" }, { view: "settings" } ];',
      },
      {
        title: 'WHEN (Kur) — Kur ndodh ekspozimi?',
        caption: 'Rrugët dhe komentet hyjnë në paketën statike gjatë build-it dhe ekspozohen sapo shfletuesi ngarkon faqen.',
        badge: 'WHEN · KUR',
        packetLabel: 'Build time → Page load',
        packetColor: '#f59e0b',
        fromIdx: 1,
        toIdx: 0,
        highlightNode: 1,
        statusTag: 'Në ngarkimin e bundle-it',
        statusTone: 'amber',
        codeHint: 'HTTP 200 OK · bundle.js (shkarkohet para login-it)',
      },
      {
        title: 'WHERE (Ku) — Ku vëzhgohen gjurmët?',
        caption: 'Te mjetet e zhvilluesit (DevTools): Sources/Debugger (Ctrl+Shift+F), Network dhe Elements/Console.',
        badge: 'WHERE · KU',
        packetLabel: 'Sources · Network · Debugger',
        packetColor: '#049FD9',
        fromIdx: 0,
        toIdx: 1,
        highlightNode: 0,
        statusTag: 'Inspektim me F12',
        statusTone: 'sky',
        codeHint: 'F12 -> Sources (Ctrl+Shift+F) | Network | Elements',
      },
      {
        title: 'WHY (Pse) — Pse "Security through Obscurity" dështon?',
        caption: 'Fshehja e një linku nga menuja nuk është mbrojtje. Pa autentikim dhe autorizim në server (401/403), dobësia mbetet aktive.',
        badge: 'WHY · PSE',
        packetLabel: 'Pa auth në server → Dobësi!',
        packetColor: '#10b981',
        fromIdx: 1,
        toIdx: 2,
        highlightNode: 2,
        statusTag: 'Mbrojtja: RBAC në server',
        statusTone: 'emerald',
        codeHint: 'if (!req.user || !hasRole(req.user)) return res.status(403);',
      },
    ],
  };
}

const NODE_X = [120, 360, 600];
const NODE_Y = 128;

// Player interaktiv i animacioneve me vektorë (SVG) me Play/Pause, Step, Speed & Timeline.
// Lexon tutorialin nga CT 106 (DB) nëse ekziston, me fallback automatik (fail-open) te skenarët e gatshëm.
export default function LessonTutorialPlayer({
  lessonId,
  category,
  challengeSlug,
}: {
  lessonId?: string;
  category: string;
  challengeSlug?: string | null;
}) {
  const [dbTutorials, setDbTutorials] = useState<LessonTutorialItem[]>([]);

  useEffect(() => {
    if (!lessonId) return;
    let active = true;
    void getLessonTutorials(lessonId)
      .then((list) => {
        if (active) setDbTutorials(list);
      })
      .catch(() => {
        if (active) setDbTutorials([]);
      });
    return () => {
      active = false;
    };
  }, [lessonId]);

  const activeDbTutorial = dbTutorials[0] || null;

  const scenario = useMemo(() => {
    const base = buildScenario(
      activeDbTutorial?.category || category,
      activeDbTutorial?.challengeSlug ?? challengeSlug,
      activeDbTutorial?.scenarioKey
    );
    if (!activeDbTutorial) return base;
    return {
      ...base,
      name: activeDbTutorial.title || base.name,
      subtitle: activeDbTutorial.subtitle || base.subtitle,
      ...(Array.isArray(activeDbTutorial.steps) && activeDbTutorial.steps.length > 0
        ? { steps: activeDbTutorial.steps as TutorialStep[] }
        : {}),
    };
  }, [activeDbTutorial, category, challengeSlug]);

  const [stepIdx, setStepIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(2600);

  useEffect(() => {
    setStepIdx(0);
    setPlaying(false);
  }, [scenario.name]);

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      setStepIdx((prev) => {
        if (prev >= scenario.steps.length - 1) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, speedMs);
    return () => clearInterval(timer);
  }, [playing, speedMs, scenario.steps.length]);

  const step = scenario.steps[stepIdx] || scenario.steps[0];
  const fromX = NODE_X[step.fromIdx];
  const toX = NODE_X[step.toIdx];
  const midX = (fromX + toX) / 2;
  const selfLoop = step.fromIdx === step.toIdx;

  const toneClass: Record<TutorialStep['statusTone'], string> = {
    sky: 'bg-sky-500/20 text-sky-200 border-sky-400/40',
    amber: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
    rose: 'bg-rose-500/20 text-rose-200 border-rose-400/40',
    emerald: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-academy-sm">
      {/* Header & VCR Playback Controls */}
      <div className="bg-[#0B1929] text-white px-5 py-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
              🎬 Animacion Vektorial Interaktiv
            </div>
            <h2 className="text-base font-extrabold">{scenario.name}</h2>
            <p className="text-xs text-slate-300 mt-0.5">{scenario.subtitle}</p>
          </div>
          <span
            className={clsx(
              'text-[11px] font-bold px-2.5 py-1 rounded-full border shrink-0',
              toneClass[step.statusTone]
            )}
          >
            {step.statusTag}
          </span>
        </div>

        {/* SVG Vector Stage */}
        <div className="rounded-xl bg-[#07121E] border border-slate-800 p-2 sm:p-4 overflow-x-auto">
          <svg
            viewBox="0 0 720 230"
            className="w-full min-w-[560px] h-auto select-none"
            role="img"
            aria-label={step.title}
          >
            <defs>
              <pattern id="tutGrid" width="24" height="24" patternUnits="userSpaceOnUse">
                <path
                  d="M 24 0 L 0 0 0 24"
                  fill="none"
                  stroke="rgba(148,163,184,0.08)"
                  strokeWidth="1"
                />
              </pattern>
              <marker
                id="tutArrow"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 0 L 10 5 L 0 10 z" fill={step.packetColor} />
              </marker>
            </defs>

            <rect width="720" height="230" fill="url(#tutGrid)" rx="12" />

            {/* Connection baseline */}
            <line
              x1={NODE_X[0] + 64}
              y1={NODE_Y}
              x2={NODE_X[1] - 64}
              y2={NODE_Y}
              stroke="rgba(148,163,184,0.28)"
              strokeWidth="2"
              strokeDasharray="6 6"
            />
            <line
              x1={NODE_X[1] + 64}
              y1={NODE_Y}
              x2={NODE_X[2] - 64}
              y2={NODE_Y}
              stroke="rgba(148,163,184,0.28)"
              strokeWidth="2"
              strokeDasharray="6 6"
            />

            {/* Active animated vector flow */}
            {selfLoop ? (
              <path
                d={`M ${fromX - 24} ${NODE_Y - 46} C ${fromX - 60} ${NODE_Y - 102}, ${fromX + 60} ${NODE_Y - 102}, ${fromX + 24} ${NODE_Y - 46}`}
                fill="none"
                stroke={step.packetColor}
                strokeWidth="3"
                strokeDasharray="8 5"
                markerEnd="url(#tutArrow)"
              >
                <animate
                  attributeName="stroke-dashoffset"
                  from="26"
                  to="0"
                  dur="1.2s"
                  repeatCount="indefinite"
                />
              </path>
            ) : (
              <>
                <path
                  d={`M ${fromX} ${NODE_Y - 46} Q ${midX} ${NODE_Y - 105} ${toX} ${NODE_Y - 46}`}
                  fill="none"
                  stroke={step.packetColor}
                  strokeWidth="3"
                  strokeDasharray="8 5"
                  markerEnd="url(#tutArrow)"
                >
                  <animate
                    attributeName="stroke-dashoffset"
                    from="26"
                    to="0"
                    dur="1.2s"
                    repeatCount="indefinite"
                  />
                </path>

                {/* Moving packet pulse dot */}
                <circle r="7" fill={step.packetColor}>
                  <animateMotion
                    dur="1.8s"
                    repeatCount="indefinite"
                    path={`M ${fromX} ${NODE_Y - 46} Q ${midX} ${NODE_Y - 105} ${toX} ${NODE_Y - 46}`}
                  />
                </circle>
              </>
            )}

            {/* Floating packet pill */}
            <g transform={`translate(${midX}, ${NODE_Y - 96})`}>
              <rect
                x="-115"
                y="-15"
                width="230"
                height="26"
                rx="13"
                fill="#0f172a"
                stroke={step.packetColor}
                strokeWidth="1.5"
              />
              <text
                x="0"
                y="2"
                textAnchor="middle"
                fill="#f8fafc"
                fontSize="11"
                fontFamily="monospace"
                fontWeight="700"
              >
                {step.packetLabel}
              </text>
            </g>

            {/* Nodes */}
            {scenario.nodes.map((node, idx) => {
              const cx = NODE_X[idx];
              const active = idx === step.highlightNode;
              return (
                <g key={idx} transform={`translate(${cx}, ${NODE_Y})`}>
                  {active && (
                    <rect
                      x="-74"
                      y="-48"
                      width="148"
                      height="96"
                      rx="18"
                      fill="none"
                      stroke={step.packetColor}
                      strokeWidth="2"
                      opacity="0.65"
                    >
                      <animate
                        attributeName="opacity"
                        values="0.25;0.9;0.25"
                        dur="2s"
                        repeatCount="indefinite"
                      />
                    </rect>
                  )}
                  <rect
                    x="-68"
                    y="-42"
                    width="136"
                    height="84"
                    rx="14"
                    fill={active ? '#132f48' : '#0f2236'}
                    stroke={active ? step.packetColor : 'rgba(148,163,184,0.3)'}
                    strokeWidth={active ? '2' : '1'}
                  />
                  <text x="0" y="-8" textAnchor="middle" fontSize="24">
                    {node.icon}
                  </text>
                  <text
                    x="0"
                    y="15"
                    textAnchor="middle"
                    fill="#f8fafc"
                    fontSize="12"
                    fontWeight="700"
                  >
                    {node.title}
                  </text>
                  <text
                    x="0"
                    y="31"
                    textAnchor="middle"
                    fill="#94a3b8"
                    fontSize="10"
                    fontFamily="monospace"
                  >
                    {node.sub}
                  </text>
                </g>
              );
            })}

            {/* Bottom badge */}
            <text
              x="360"
              y="212"
              textAnchor="middle"
              fill="#64748b"
              fontSize="10"
              fontFamily="monospace"
            >
              {step.badge} · HAPI {stepIdx + 1} / {scenario.steps.length}
            </text>
          </svg>
        </div>

        {/* Playback Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={stepIdx <= 0}
              onClick={() => {
                setPlaying(false);
                setStepIdx((i) => Math.max(0, i - 1));
              }}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold disabled:opacity-35"
            >
              ‹ Prapa
            </button>
            <button
              type="button"
              onClick={() => {
                if (stepIdx >= scenario.steps.length - 1 && !playing) {
                  setStepIdx(0);
                }
                setPlaying((p) => !p);
              }}
              className="px-4 py-1.5 rounded-lg bg-[#049FD9] hover:bg-sky-400 text-[#0B253A] text-xs font-extrabold"
            >
              {playing ? '⏸ Ndalo' : '▶ Luaj Animacionin'}
            </button>
            <button
              type="button"
              disabled={stepIdx >= scenario.steps.length - 1}
              onClick={() => {
                setPlaying(false);
                setStepIdx((i) => Math.min(scenario.steps.length - 1, i + 1));
              }}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold disabled:opacity-35"
            >
              Para ›
            </button>
            <button
              type="button"
              onClick={() => {
                setPlaying(false);
                setStepIdx(0);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold"
              title="Rifillo"
            >
              ↺
            </button>
          </div>

          <div className="flex items-center gap-1.5 text-[11px]">
            <span className="text-slate-400">Shpejtësia:</span>
            {[
              { label: '0.7x', ms: 3800 },
              { label: '1x', ms: 2600 },
              { label: '1.5x', ms: 1600 },
            ].map((sp) => (
              <button
                key={sp.ms}
                type="button"
                onClick={() => setSpeedMs(sp.ms)}
                className={clsx(
                  'px-2 py-1 rounded-md font-mono font-bold transition-colors',
                  speedMs === sp.ms
                    ? 'bg-emerald-500 text-[#0B253A]'
                    : 'bg-white/10 text-slate-300 hover:bg-white/20'
                )}
              >
                {sp.label}
              </button>
            ))}
          </div>
        </div>

        {/* Timeline Step Pills */}
        <div className="flex items-center gap-1.5">
          {scenario.steps.map((s, idx) => (
            <button
              key={s.title}
              type="button"
              onClick={() => {
                setPlaying(false);
                setStepIdx(idx);
              }}
              className={clsx(
                'h-2 rounded-full flex-1 transition-all',
                idx === stepIdx
                  ? 'bg-[#049FD9]'
                  : idx < stepIdx
                  ? 'bg-emerald-500/80'
                  : 'bg-white/15 hover:bg-white/30'
              )}
              title={s.title}
            />
          ))}
        </div>
      </div>

      {/* Step Explanation & Code Snapshot */}
      <div className="p-5 sm:p-6 space-y-3">
        <h3 className="text-lg font-extrabold text-[#0B253A]">{step.title}</h3>
        <p className="text-sm text-slate-700 leading-relaxed">{step.caption}</p>
        <pre className="rounded-xl bg-[#0B1929] text-sky-200 border border-slate-800 p-3.5 text-xs font-mono overflow-x-auto leading-relaxed">
          <code>{step.codeHint}</code>
        </pre>
      </div>
    </div>
  );
}
