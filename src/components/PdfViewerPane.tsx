import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  FileText,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { fetchPdfForChunk } from '../services/api';
import type { ChunkSource, PdfLoadResult } from '../types/jdih';
import { StatusLabel } from './SourceList';

interface PdfViewerPaneProps {
  source: ChunkSource | null;
  onMockDetected: () => void;
}

type ViewerTab = 'pdf' | 'excerpt';

export const PdfViewerPane: React.FC<PdfViewerPaneProps> = ({
  source,
  onMockDetected,
}) => {
  const [viewerTab, setViewerTab] = useState<ViewerTab>('pdf');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pdfResult, setPdfResult] = useState<PdfLoadResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  const activeBlobUrlRef = useRef<string | null>(null);

  useEffect(() => {
    // Cleanup any existing blob URL whenever source changes or on unmount
    const revokeCurrentBlob = () => {
      if (activeBlobUrlRef.current) {
        URL.revokeObjectURL(activeBlobUrlRef.current);
        activeBlobUrlRef.current = null;
      }
    };

    if (!source) {
      revokeCurrentBlob();
      setPdfResult(null);
      setError(null);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setViewerTab('pdf');

    fetchPdfForChunk(source.chunk_id, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) {
          if (result.kind === 'blob') {
            URL.revokeObjectURL(result.blobUrl);
          }
          return;
        }
        revokeCurrentBlob();
        if (result.kind === 'blob') {
          activeBlobUrlRef.current = result.blobUrl;
        }
        if (result.isMock) {
          onMockDetected();
        }
        setPdfResult(result);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        setError(
          err instanceof Error
            ? err.message
            : 'Gagal memuat berkas dokumen PDF.'
        );
        setPdfResult(null);
        setLoading(false);
      });

    return () => {
      controller.abort();
      revokeCurrentBlob();
    };
  }, [source, reloadNonce, onMockDetected]);

  const handleCopyCitation = async () => {
    if (!source) return;
    const citationText = `${source.judul} (${source.canonical_id}), ${source.pasal}, Halaman ${source.pdf_page}.\n\n"${source.isi_teks}"${
      source.detail_url ? `\nSumber: ${source.detail_url}` : ''
    }`;
    try {
      await navigator.clipboard.writeText(citationText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API may be restricted in some sandbox contexts
    }
  };

  if (!source) {
    return (
      <section
        aria-label="Penampil Dokumen PDF"
        className="flex h-full flex-col bg-[#F8FAFC]"
      >
        <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-slate-200 bg-white text-[#0F2C59]">
            <BookOpen className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-slate-900">
            Penampil Dokumen Peraturan
          </h2>
          <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-slate-500">
            Pilih salah satu pasal rujukan dari hasil tanya-jawab atau peta
            relasi di panel kiri untuk membuka berkas PDF resmi tepat pada
            halaman yang disitasi.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-slate-500">
            <span>Proxy PDF Drive-First</span>
            <span aria-hidden="true">·</span>
            <span>Navigasi Otomatis ke Halaman Pasal</span>
            <span aria-hidden="true">·</span>
            <span>Tautan Resmi JDIH</span>
          </div>
        </div>
      </section>
    );
  }

  const resolvedDetailUrl =
    (pdfResult?.kind === 'iframe' && pdfResult.detailUrl) || source.detail_url;

  return (
    <section
      aria-label="Penampil Dokumen PDF"
      className="flex h-full flex-col bg-[#F8FAFC]"
    >
      {/* Document Toolbar */}
      <div className="shrink-0 border-b border-slate-200 bg-white px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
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
                Halaman {source.pdf_page}
              </span>
              <StatusLabel status={source.status_efektif} />
            </div>
            <h2 className="mt-1 truncate text-sm font-semibold text-slate-900" title={source.judul}>
              {source.judul}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyCitation}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F2C59]"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                  <span>Tersalin</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Salin Sitasi</span>
                </>
              )}
            </button>

            {resolvedDetailUrl && (
              <a
                href={resolvedDetailUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-md bg-[#0F2C59] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#163B75] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F2C59] focus-visible:ring-offset-1"
              >
                <span>Buka JDIH</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            )}
          </div>
        </div>

        {/* View Mode Switcher */}
        <div className="mt-2.5 flex items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Mode tampilan dokumen"
            className="inline-flex items-center gap-1 rounded-md bg-slate-100 p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewerTab === 'pdf'}
              onClick={() => setViewerTab('pdf')}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                viewerTab === 'pdf'
                  ? 'bg-white text-[#0F2C59] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Dokumen PDF
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewerTab === 'excerpt'}
              onClick={() => setViewerTab('excerpt')}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                viewerTab === 'excerpt'
                  ? 'bg-white text-[#0F2C59] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Teks Pasal
            </button>
          </div>

          <span className="font-mono text-[11px] text-slate-400 tabular-nums">
            Chunk #{source.chunk_id}
          </span>
        </div>
      </div>

      {/* Main Viewport Area */}
      <div className="relative flex-1 min-h-0 overflow-hidden">
        {viewerTab === 'excerpt' ? (
          <div className="h-full overflow-y-auto px-5 py-6 sm:px-8">
            <article className="mx-auto max-w-2xl rounded-lg border border-slate-200 bg-white px-6 py-7 sm:px-9 sm:py-8">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-4 text-xs text-slate-500">
                <span className="font-mono font-semibold text-[#0F2C59]">
                  {source.canonical_id}
                </span>
                <span className="font-mono tabular-nums">
                  Halaman {source.pdf_page}
                </span>
              </div>
              <h3 className="mt-4 font-serif text-lg font-semibold leading-snug text-slate-900">
                {source.judul}
              </h3>
              <div className="mt-5 rounded-md border border-slate-200 bg-[#F8FAFC] p-5">
                <div className="mb-2 text-xs font-semibold text-[#0F2C59]">
                  {source.pasal}
                </div>
                <p className="whitespace-pre-line font-serif text-[15.5px] leading-[1.8] text-slate-800">
                  {source.isi_teks || 'Teks pasal belum tersedia pada chunk ini.'}
                </p>
              </div>
            </article>
          </div>
        ) : loading ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
            <Loader2
              className="h-6 w-6 animate-spin text-[#0F2C59]"
              aria-hidden="true"
            />
            <p className="text-sm font-medium text-slate-700">
              Memuat berkas PDF ({source.canonical_id}, Hal. {source.pdf_page})…
            </p>
          </div>
        ) : error ? (
          <div className="flex h-full flex-col items-center justify-center px-6 text-center">
            <div className="max-w-md rounded-lg border border-slate-200 bg-white p-6">
              <AlertCircle
                className="mx-auto h-6 w-6 text-[#B91C1C]"
                aria-hidden="true"
              />
              <h3 className="mt-3 text-sm font-semibold text-slate-900">
                Berkas PDF Gagal Dimuat
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                {error}
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setReloadNonce((n) => n + 1)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Muat Ulang</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewerTab('excerpt')}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#0F2C59] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#163B75]"
                >
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Baca Teks Pasal</span>
                </button>
              </div>
            </div>
          </div>
        ) : pdfResult?.kind === 'blob' ? (
          <iframe
            key={`${pdfResult.blobUrl}#page=${source.pdf_page}`}
            src={`${pdfResult.blobUrl}#page=${source.pdf_page}`}
            title={`${source.judul} - Halaman ${source.pdf_page}`}
            className="h-full w-full border-0 bg-slate-200"
          />
        ) : pdfResult?.kind === 'iframe' ? (
          <div className="flex h-full flex-col">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-amber-50/70 px-4 py-2 text-xs text-slate-700">
              <span>
                Menampilkan pratinjau Google Drive. Arahkan ke{' '}
                <strong className="font-semibold">Halaman {source.pdf_page}</strong>{' '}
                untuk melihat {source.pasal}.
              </span>
              {resolvedDetailUrl && (
                <a
                  href={resolvedDetailUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#0F2C59] underline underline-offset-2 whitespace-nowrap shrink-0"
                >
                  Buka Halaman Resmi
                </a>
              )}
            </div>
            <iframe
              key={pdfResult.drivePreviewUrl}
              src={pdfResult.drivePreviewUrl}
              title={`${source.judul} - Pratinjau Drive`}
              className="flex-1 w-full border-0 bg-white"
              allow="autoplay"
            />
          </div>
        ) : (
          /* Mock Preview Institutional Document Sheet when /api/pdf returns 404 in AI Studio preview */
          <div className="h-full overflow-y-auto px-5 py-6 sm:px-8">
            <div className="mx-auto max-w-2xl space-y-4">
              <div className="rounded-lg border border-slate-200 bg-white px-6 py-7 sm:px-9 sm:py-8">
                <div className="flex items-center justify-between border-b border-slate-200 pb-4 text-[11.5px] text-slate-500">
                  <span className="font-medium text-slate-700">
                    Pratinjau Lembar Peraturan · JDIH Kementerian ATR/BPN
                  </span>
                  <span className="font-mono tabular-nums">
                    Hal. {source.pdf_page}
                  </span>
                </div>

                <div className="mt-5 text-center">
                  <div className="font-mono text-xs font-semibold text-[#C59B27]">
                    {source.canonical_id}
                  </div>
                  <h3 className="mt-2 font-serif text-lg font-semibold leading-snug text-slate-900">
                    {source.judul}
                  </h3>
                  <div className="mt-3 flex items-center justify-center gap-2">
                    <StatusLabel status={source.status_efektif} />
                  </div>
                </div>

                <div className="mt-6 rounded-md border border-[#C59B27]/35 bg-[#C59B27]/[0.05] p-5">
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#0F2C59]">
                      {source.pasal} (Kutipan Tersitasi)
                    </span>
                    <span className="font-mono text-slate-500 tabular-nums">
                      #page={source.pdf_page}
                    </span>
                  </div>
                  <p className="whitespace-pre-line font-serif text-[15px] leading-[1.8] text-slate-800">
                    {source.isi_teks}
                  </p>
                </div>

                <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 text-xs text-slate-500">
                  <span>
                    Saat terhubung ke Cloudflare Pages Functions, panel ini
                    memuat PDF asli via <code className="font-mono text-slate-700">/api/pdf?chunk_id={source.chunk_id}</code>.
                  </span>
                  {resolvedDetailUrl && (
                    <a
                      href={resolvedDetailUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-[#0F2C59] hover:underline whitespace-nowrap"
                    >
                      <span>Lihat di portal JDIH</span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
