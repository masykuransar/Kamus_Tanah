import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  HelpCircle,
  XCircle,
} from 'lucide-react';
import { STATUS_META, type ChunkSource, type StatusEfektif } from '../types/jdih';

interface SourceListProps {
  sources: ChunkSource[];
  activeChunkId: number | null;
  onSelectSource: (source: ChunkSource) => void;
  compact?: boolean;
}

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
      {sources.map((source) => {
        const isActive = activeChunkId === source.chunk_id;

        return (
          <button
            key={`${source.chunk_id}-${source.pasal}`}
            type="button"
            onClick={() => onSelectSource(source)}
            className={`group w-full text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0F2C59] ${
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
                  {source.canonical_id}
                </span>
                <span className="text-slate-300" aria-hidden="true">
                  ·
                </span>
                <span className="font-semibold text-slate-800">
                  {source.pasal}
                </span>
                <span className="text-slate-300" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono text-slate-500 tabular-nums">
                  Hal. {source.pdf_page}
                </span>
              </div>

              <StatusLabel status={source.status_efektif} />
            </div>

            <p className="mt-1.5 text-[13.5px] font-medium leading-snug text-slate-900 group-hover:text-[#0F2C59] transition-colors">
              {source.judul}
            </p>

            {source.isi_teks && (
              <p className="mt-1.5 line-clamp-2 font-serif text-[13px] leading-relaxed text-slate-600">
                “{source.isi_teks}”
              </p>
            )}

            <div className="mt-2 flex items-center justify-between text-[12px]">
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
                    ? 'Sedang ditampilkan di penampil PDF'
                    : `Buka dokumen di halaman ${source.pdf_page}`}
                </span>
              </span>
              <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                #{source.chunk_id}
              </span>
            </div>
          </button>
        );
      })}
    </div>
  );
};
