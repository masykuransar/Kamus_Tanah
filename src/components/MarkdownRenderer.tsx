import React from 'react';
import { AlertTriangle } from 'lucide-react';

interface MarkdownRendererProps {
  content: string;
}

function renderInline(text: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  // Matches **bold**, *italic*, `code`, and [label](https://...)
  const pattern =
    /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^\s)]+\))/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={keyIdx++} className="font-semibold text-slate-900">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={keyIdx++} className="italic text-slate-800">
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={keyIdx++}
          className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[12.5px] text-[#0F2C59]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('[')) {
      const linkMatch = /^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/.exec(token);
      if (linkMatch) {
        nodes.push(
          <a
            key={keyIdx++}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-[#0F2C59] underline decoration-[#C59B27]/70 underline-offset-2 hover:text-[#163B75]"
          >
            {linkMatch[1]}
          </a>
        );
      } else {
        nodes.push(token);
      }
    }

    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

function isStatusWarningParagraph(text: string): boolean {
  const lower = text.toLowerCase();
  return (
    lower.startsWith('**peringatan status hukum') ||
    lower.startsWith('peringatan status hukum') ||
    lower.startsWith('**catatan status hukum') ||
    lower.startsWith('**perhatian:')
  );
}

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({ content }) => {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let blockKey = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const line = rawLine.trim();

    if (!line) {
      i++;
      continue;
    }

    // Headings
    if (line.startsWith('### ')) {
      blocks.push(
        <h4
          key={blockKey++}
          className="mt-4 mb-1.5 text-[14.5px] font-semibold tracking-tight text-[#0F2C59] first:mt-0"
        >
          {renderInline(line.slice(4))}
        </h4>
      );
      i++;
      continue;
    }

    if (line.startsWith('## ')) {
      blocks.push(
        <h3
          key={blockKey++}
          className="mt-4 mb-2 text-[15.5px] font-semibold tracking-tight text-[#0F2C59] first:mt-0"
        >
          {renderInline(line.slice(3))}
        </h3>
      );
      i++;
      continue;
    }

    if (line.startsWith('# ')) {
      blocks.push(
        <h2
          key={blockKey++}
          className="mt-4 mb-2 text-base font-bold tracking-tight text-[#0F2C59] first:mt-0"
        >
          {renderInline(line.slice(2))}
        </h2>
      );
      i++;
      continue;
    }

    // Unordered list
    if (/^[-*•]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
        i++;
      }
      blocks.push(
        <ul
          key={blockKey++}
          className="my-2 space-y-1.5 pl-4 text-[14.5px] leading-relaxed text-slate-700 list-disc marker:text-[#C59B27]"
        >
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item)}</li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i++;
      }
      blocks.push(
        <ol
          key={blockKey++}
          className="my-2 space-y-1.5 pl-5 text-[14.5px] leading-relaxed text-slate-700 list-decimal marker:font-medium marker:text-[#0F2C59]"
        >
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item)}</li>
          ))}
        </ol>
      );
      continue;
    }

    // Blockquote
    if (line.startsWith('> ')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('> ')) {
        quoteLines.push(lines[i].trim().slice(2));
        i++;
      }
      blocks.push(
        <blockquote
          key={blockKey++}
          className="my-2.5 rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-serif text-[14px] leading-relaxed text-slate-700"
        >
          {renderInline(quoteLines.join(' '))}
        </blockquote>
      );
      continue;
    }

    // Paragraph (gather contiguous text lines)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('#') &&
      !/^[-*•]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim()) &&
      !lines[i].trim().startsWith('> ')
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }

    const paragraphText = paraLines.join(' ');

    if (isStatusWarningParagraph(paragraphText)) {
      const isRevoked =
        paragraphText.toLowerCase().includes('dicabut') ||
        paragraphText.toLowerCase().includes('tidak berlaku');
      blocks.push(
        <div
          key={blockKey++}
          role="note"
          className={`my-2.5 flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-[14px] leading-relaxed ${
            isRevoked
              ? 'border-[#B91C1C]/25 bg-[#B91C1C]/[0.05] text-slate-800'
              : 'border-[#B45309]/25 bg-[#B45309]/[0.05] text-slate-800'
          }`}
        >
          <AlertTriangle
            className={`mt-0.5 h-4 w-4 shrink-0 ${
              isRevoked ? 'text-[#B91C1C]' : 'text-[#B45309]'
            }`}
            aria-hidden="true"
          />
          <div>{renderInline(paragraphText)}</div>
        </div>
      );
    } else {
      blocks.push(
        <p
          key={blockKey++}
          className="my-2 text-[14.5px] leading-[1.65] text-slate-700 first:mt-0 last:mb-0"
        >
          {renderInline(paragraphText)}
        </p>
      );
    }
  }

  return <div className="space-y-1">{blocks}</div>;
};
