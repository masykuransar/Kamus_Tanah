import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  FileText,
  HelpCircle,
  XCircle,
} from 'lucide-react';
import { getPdfUrl } from '../services/api';
import {
  STATUS_META,
  type ChunkSource,
  type StatusEfektif,
} from '../types/jdih';

interface SourceListProps {
  sources: ChunkSource[];
  activeChunkId: number | null;
  onSelectSource: (source: ChunkSource) => void;
  compact?: boolean;
}

const MATCHED_BY_LABELS: Record<string, string> = {
  vector: 'vector',
  fts5: 'fts5',
  entity: 'entity',
};

export function StatusLabel({ status }: { status: StatusEfektif }) {
  const meta = STATUS_META[status] || STATUS_META.perlu_verifikasi;

  const Icon =
    status === 'berlaku'
      ? CheckCircle2
      : status === 'dicabut'
      ? XCircle
      : status === 'perlu_verifikasi'
      ? HelpCircle
      : AlertCircle;

  return (
    <span
      className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-semibold whitespace-nowrap shrink-0"
      style={{
        color: meta.color,
        backgroundColor: meta.bgTint,
        borderColor: meta.borderTint,
      }}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
}

export const SourceList: React.FC<SourceListProps> = ({
  sources,
  activeChunkId,
  onSelectSource,
  compact = false,
}) => {
  if (sources.length === 0) {
    return (
      <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-3 text-xs text-slate-500">
        Tidak ada pasal rujukan yang ditemukan untuk kueri ini.
      </div>
    );
  }

  return (
    <div className="divide-y divide-slate-200/80 rounded-lg border border-slate-200 bg-white overflow-hidden">
      {sources.map((source, idx) => {
        const isActive = activeChunkId === source.chunk_id;
        const excerpt = source.isi_teks || source.text || '';
        const hasPage =
          source.pdf_page !== '' &&
          source.pdf_page !== undefined &&
          source.pdf_page !== null;
        const pdfExternalUrl = source.drive_file_id
          ? getPdfUrl(source.drive_file_id)
          : '';
        const matchedTags = (source.matched_by || []).filter(Boolean);

        return (
          <div
            key={`${source.chunk_uid ?? source.chunk_id}-${source.canonical_id}-${idx}`}
            role="button"
            tabIndex={0}
            onClick={() => onSelectSource(source)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectSource(source);
              }
            }}
            className={`group w-full cursor-pointer text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0F2C59] ${
              compact ? 'px-3.5 py-3' : 'px-4 py-3.5'
            } ${
              isActive
                ? 'bg-[#0F2C59]/[0.05]'
                : 'bg-white hover:bg-slate-50/90'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                <span className="font-mono font-semibold text-[#0F2C59] tabular-nums">
                  {source.canonical_id || `Dokumen #${source.chunk_id}`}
                </span>
                {source.pasal && (
                  <>
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-semibold text-slate-800">
                      {source.pasal}
                    </span>
                  </>
                )}
                {hasPage && (
                  <>
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono text-slate-500 tabular-nums">
                      Hal. {source.pdf_page}
                    </span>
                  </>
                )}
              </div>

              <StatusLabel status={source.status_efektif} />
            </div>

            <p className="mt-1.5 text-[13.5px] font-medium leading-snug text-slate-900 group-hover:text-[#0F2C59] transition-colors">
              {source.judul}
            </p>

            {excerpt && (
              <p className="mt-1.5 line-clamp-2 font-serif text-[13px] leading-relaxed text-slate-600">
                “{excerpt}”
              </p>
            )}

            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[12px]">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span
                  className={`inline-flex items-center gap-1.5 font-medium ${
                    isActive
                      ? 'text-[#0F2C59]'
                      : 'text-slate-500 group-hover:text-[#0F2C59]'
                  }`}
                >
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {isActive
                      ? 'Ditampilkan di panel PDF'
                      : hasPage
                      ? `Pratinjau halaman ${source.pdf_page}`
                      : 'Pratinjau dokumen'}
                  </span>
                </span>

                {matchedTags.length > 0 && (
                  <>
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono text-[11px] text-slate-500">
                      {matchedTags
                        .map((tag) => MATCHED_BY_LABELS[tag.toLowerCase()] || tag)
                        .join(' / ')}
                    </span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                {pdfExternalUrl && (
                  <a
                    href={pdfExternalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 text-[11.5px] font-semibold text-[#0F2C59] hover:border-[#0F2C59]/40 hover:bg-slate-50 transition-colors whitespace-nowrap"
                  >
                    <span>Buka PDF</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};
