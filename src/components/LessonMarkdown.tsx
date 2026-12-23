'use client';

import React from 'react';

export interface LessonSection {
  id: string;
  level: 1 | 2 | 3;
  title: string;
  body: string;
}

// Krijon një ID të pastër dhe unik për çdo seksion (për Table of Contents & scroll).
export function slugifyHeading(title: string, index: number): string {
  const base = title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return base ? `sec-${index}-${base}` : `sec-${index}`;
}

// Llogarit kohën e përafërt të leximit (~180 fjalë/min).
export function estimateReadingMinutes(content: string): number {
  const words = String(content || '').trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 180));
}

// Ndan përmbajtjen Markdown në seksione strukturore për:
// 1) Panelin e djathtë "Në këtë mësim" (Table of Contents)
// 2) Pamjen interaktive "Hap pas hapi" (stili Protocol Explorer / OS Visualized)
export function extractLessonSections(content: string): LessonSection[] {
  const lines = String(content || '').replace(/\r\n/g, '\n').split('\n');
  const sections: LessonSection[] = [];
  let current: { id: string; level: 1 | 2 | 3; title: string; lines: string[] } | null = null;
  let introLines: string[] = [];
  let inCodeBlock = false;
  let idx = 0;

  const pushCurrent = () => {
    if (!current) return;
    sections.push({
      id: current.id,
      level: current.level,
      title: current.title,
      body: current.lines.join('\n').trim(),
    });
    current = null;
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (trimmed.startsWith('```')) {
      inCodeBlock = !inCodeBlock;
      if (current) current.lines.push(rawLine);
      else introLines.push(rawLine);
      continue;
    }

    if (!inCodeBlock) {
      const h3 = trimmed.match(/^###\s+(.+)$/);
      const h2 = trimmed.match(/^##\s+(.+)$/);
      const h1 = trimmed.match(/^#\s+(.+)$/);
      const hit = h1 || h2 || h3;
      if (hit) {
        if (!current && introLines.some((l) => l.trim())) {
          sections.push({
            id: 'sec-intro',
            level: 2,
            title: 'Hyrje',
            body: introLines.join('\n').trim(),
          });
          introLines = [];
        }
        pushCurrent();
        const level: 1 | 2 | 3 = h1 ? 1 : h2 ? 2 : 3;
        const cleanTitle = hit[1].replace(/\*\*/g, '').replace(/`/g, '').trim();
        current = {
          id: slugifyHeading(cleanTitle, idx++),
          level,
          title: cleanTitle,
          lines: [],
        };
        continue;
      }
    }

    if (current) current.lines.push(rawLine);
    else introLines.push(rawLine);
  }

  pushCurrent();

  if (sections.length === 0 && introLines.some((l) => l.trim())) {
    sections.push({
      id: 'sec-0-permbajtja',
      level: 1,
      title: 'Përmbajtja e mësimit',
      body: introLines.join('\n').trim(),
    });
  }

  return sections;
}

// Renderon bold (**tekst**), italic (*tekst*) dhe inline code (`kod`) pa dangerouslySetInnerHTML.
function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={`${keyPrefix}-${idx}`} className="font-bold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={`${keyPrefix}-${idx}`}
          className="px-1.5 py-0.5 rounded-md bg-slate-100 border border-slate-200 font-mono text-[12.5px] text-[#005073]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={`${keyPrefix}-${idx}`} className="italic text-slate-700">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={`${keyPrefix}-${idx}`}>{part}</React.Fragment>;
  });
}

// Renderon blloqe Markdown-lite të sigurta (tituj, lista, kode, citime/callout).
export function LessonMarkdownBody({
  content,
  sectionIdPrefix,
  onHeadingSeen,
}: {
  content: string;
  sectionIdPrefix?: string;
  onHeadingSeen?: (id: string) => void;
}) {
  const lines = String(content || '').replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];
  let orderedMode = false;
  let quoteLines: string[] = [];
  let codeLines: string[] | null = null;
  let codeLang = '';
  let headingIdx = 0;

  const flushList = (key: number) => {
    if (listItems.length === 0) return;
    if (orderedMode) {
      blocks.push(
        <ol
          key={`ol-${key}`}
          className="list-decimal pl-5 space-y-2 text-[14.5px] text-slate-700 leading-relaxed"
        >
          {listItems.map((item, i) => (
            <li key={i} className="pl-1">
              {renderInline(item, `ol-${key}-${i}`)}
            </li>
          ))}
        </ol>
      );
    } else {
      blocks.push(
        <ul key={`ul-${key}`} className="space-y-2 text-[14.5px] text-slate-700 leading-relaxed">
          {listItems.map((item, i) => (
            <li key={i} className="flex items-start gap-2.5">
              <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#049FD9] shrink-0" />
              <span>{renderInline(item, `ul-${key}-${i}`)}</span>
            </li>
          ))}
        </ul>
      );
    }
    listItems = [];
    orderedMode = false;
  };

  const flushQuote = (key: number) => {
    if (quoteLines.length === 0) return;
    blocks.push(
      <div
        key={`q-${key}`}
        className="border-l-4 border-[#049FD9] bg-sky-50/70 rounded-r-xl px-4 py-3 text-[13.5px] text-[#0B253A] leading-relaxed"
      >
        {quoteLines.map((q, i) => (
          <p key={i}>{renderInline(q, `q-${key}-${i}`)}</p>
        ))}
      </div>
    );
    quoteLines = [];
  };

  // Përdorim `for` loop (jo `.forEach`) që TypeScript të gjurmojë saktë narrowing-un e `codeLines`.
  for (let idx = 0; idx < lines.length; idx += 1) {
    const rawLine = lines[idx];
    const trimmed = rawLine.trim();

    if (trimmed.startsWith('```')) {
      if (codeLines === null) {
        flushList(idx);
        flushQuote(idx);
        codeLang = trimmed.slice(3).trim();
        codeLines = [];
      } else {
        blocks.push(
          <div
            key={`code-${idx}`}
            className="rounded-xl overflow-hidden border border-slate-800 bg-[#0B1929] shadow-sm"
          >
            {codeLang && (
              <div className="px-3.5 py-1.5 bg-slate-900/90 border-b border-slate-800 text-[10px] font-mono uppercase tracking-wider text-sky-300">
                {codeLang}
              </div>
            )}
            <pre className="p-4 overflow-x-auto text-[12.5px] font-mono text-slate-100 leading-relaxed">
              <code>{codeLines.join('\n')}</code>
            </pre>
          </div>
        );
        codeLines = null;
        codeLang = '';
      }
      continue;
    }

    if (codeLines !== null) {
      codeLines.push(rawLine);
      continue;
    }

    if (!trimmed) {
      flushList(idx);
      flushQuote(idx);
      continue;
    }

    if (trimmed.startsWith('> ')) {
      flushList(idx);
      quoteLines.push(trimmed.slice(2).trim());
      continue;
    }

    if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      flushQuote(idx);
      if (orderedMode) flushList(idx);
      orderedMode = false;
      listItems.push(trimmed.slice(2).trim());
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      flushQuote(idx);
      if (!orderedMode && listItems.length > 0) flushList(idx);
      orderedMode = true;
      listItems.push(trimmed.replace(/^\d+\.\s+/, ''));
      continue;
    }

    flushList(idx);
    flushQuote(idx);

    const h3 = trimmed.match(/^###\s+(.+)$/);
    const h2 = trimmed.match(/^##\s+(.+)$/);
    const h1 = trimmed.match(/^#\s+(.+)$/);
    if (h1 || h2 || h3) {
      const cleanTitle = (h1 || h2 || h3)![1].replace(/\*\*/g, '').replace(/`/g, '').trim();
      const id = sectionIdPrefix ? `${sectionIdPrefix}-${headingIdx}` : slugifyHeading(cleanTitle, headingIdx);
      headingIdx += 1;
      onHeadingSeen?.(id);

      if (h1) {
        blocks.push(
          <h2
            key={`h1-${idx}`}
            id={id}
            className="scroll-mt-24 text-xl sm:text-2xl font-extrabold text-[#0B253A] tracking-tight pt-1"
          >
            {renderInline(h1[1], `h1-${idx}`)}
          </h2>
        );
      } else if (h2) {
        blocks.push(
          <h3
            key={`h2-${idx}`}
            id={id}
            className="scroll-mt-24 text-lg font-extrabold text-[#0B253A] pt-5 mt-2 border-t border-slate-100 first:border-t-0 first:pt-0 first:mt-0 flex items-center gap-2"
          >
            <span className="inline-block w-1.5 h-5 rounded-full bg-[#007B3D]" />
            <span>{renderInline(h2[1], `h2-${idx}`)}</span>
          </h3>
        );
      } else if (h3) {
        blocks.push(
          <h4
            key={`h3-${idx}`}
            id={id}
            className="scroll-mt-24 text-[15px] font-bold text-[#005073] pt-3"
          >
            {renderInline(h3[1], `h3-${idx}`)}
          </h4>
        );
      }
      continue;
    }

    blocks.push(
      <p key={`p-${idx}`} className="text-[14.5px] text-slate-700 leading-[1.75]">
        {renderInline(trimmed, `p-${idx}`)}
      </p>
    );
  }

  flushList(lines.length);
  flushQuote(lines.length);

  if (codeLines !== null && codeLines.length > 0) {
    blocks.push(
      <pre
        key="code-tail"
        className="p-4 overflow-x-auto rounded-xl bg-[#0B1929] text-[12.5px] font-mono text-slate-100 leading-relaxed"
      >
        <code>{codeLines.join('\n')}</code>
      </pre>
    );
  }

  return <div className="space-y-3.5">{blocks}</div>;
}
