import { useCallback, useEffect, useState } from 'react';
import { FileText, Info, MessageSquare, RotateCcw, Scale } from 'lucide-react';
import { ChatWorkspace, type WorkspaceMode } from './components/ChatWorkspace';
import { PdfViewerPane } from './components/PdfViewerPane';
import { checkHealth } from './services/api';
import type { ChatMessage, ChunkSource } from './types/jdih';

type MobileTab = 'chat' | 'pdf';

export default function App() {
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>('chat');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [activeSource, setActiveSource] = useState<ChunkSource | null>(null);
  const [mobileTab, setMobileTab] = useState<MobileTab>('chat');
  const [isMockMode, setIsMockMode] = useState(false);
  const [healthError, setHealthError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    checkHealth(controller.signal)
      .then(() => {
        if (!controller.signal.aborted) {
          setHealthError(null);
        }
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        setHealthError(
          'Layanan JDIH RAG API sedang tidak terjangkau. Beberapa permintaan mungkin gagal.'
        );
      });

    return () => controller.abort();
  }, []);

  const handleSelectSource = useCallback((source: ChunkSource) => {
    setActiveSource(source);
    // Automatically switch to Dokumen PDF tab on mobile viewports when user clicks a citation
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobileTab('pdf');
    }
  }, []);

  const handleMockDetected = useCallback(() => {
    setIsMockMode(true);
  }, []);

  const handleResetSession = () => {
    setMessages([]);
    setActiveSource(null);
    setWorkspaceMode('chat');
    setMobileTab('chat');
  };

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#F8FAFC] text-slate-900">
      {/* Top Navigation Bar (Single-Row 3-Zone Contract) */}
      <header className="shrink-0 border-b border-slate-200 bg-white">
        <div className="flex h-14 items-center justify-between gap-6 px-4 sm:px-6">
          {/* Zone 1: Brand Title */}
          <div className="flex items-center gap-2.5 min-w-0 shrink-0">
            <span
              className="flex h-8 w-8 items-center justify-center rounded-md bg-[#0F2C59] text-[#C59B27] shrink-0"
              aria-hidden="true"
            >
              <Scale className="h-4 w-4" />
            </span>
            <span className="truncate text-[15px] font-bold tracking-tight text-[#0F2C59] whitespace-nowrap">
              JDIH ATR/BPN Smart Assistant
            </span>
          </div>

          {/* Zone 2: Primary Navigation Links */}
          <nav
            aria-label="Navigasi utama"
            className="hidden sm:flex items-center gap-6 text-sm font-medium"
          >
            <button
              type="button"
              onClick={() => {
                setWorkspaceMode('chat');
                setMobileTab('chat');
              }}
              className={`relative py-1 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F2C59] ${
                workspaceMode === 'chat'
                  ? 'text-[#0F2C59] font-semibold after:absolute after:inset-x-0 after:-bottom-[17px] after:h-0.5 after:bg-[#C59B27]'
                  : 'text-slate-600 hover:text-[#0F2C59]'
              }`}
            >
              Tanya Jawab
            </button>
            <button
              type="button"
              onClick={() => {
                setWorkspaceMode('search');
                setMobileTab('chat');
              }}
              className={`relative py-1 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F2C59] ${
                workspaceMode === 'search'
                  ? 'text-[#0F2C59] font-semibold after:absolute after:inset-x-0 after:-bottom-[17px] after:h-0.5 after:bg-[#C59B27]'
                  : 'text-slate-600 hover:text-[#0F2C59]'
              }`}
            >
              Pencarian Pasal
            </button>
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleResetSession}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#0F2C59]/30 hover:text-[#0F2C59] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F2C59]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sesi Baru</span>
            </button>
          </div>
        </div>
      </header>

      {/* Connection Warning Banner (rendered ONLY if /health check fails) */}
      {healthError && (
        <div
          role="alert"
          className="shrink-0 flex items-center justify-between gap-3 border-b border-[#B91C1C]/25 bg-[#B91C1C]/[0.06] px-4 py-1.5 text-xs text-[#991B1B] sm:px-6"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <p className="truncate">{healthError}</p>
          </div>
          <button
            type="button"
            onClick={() => setHealthError(null)}
            className="text-[11px] font-semibold underline underline-offset-2 whitespace-nowrap shrink-0"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Mock Preview Fallback Banner */}
      {isMockMode && (
        <div
          role="status"
          className="shrink-0 flex items-center justify-between gap-3 border-b border-[#C59B27]/35 bg-[#C59B27]/[0.1] px-4 py-1.5 text-xs text-slate-800 sm:px-6"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Info
              className="h-3.5 w-3.5 shrink-0 text-[#B45309]"
              aria-hidden="true"
            />
            <p className="truncate">
              <strong className="font-semibold text-[#0F2C59]">
                Mode Preview Mock
              </strong>{' '}
              — Endpoint <code className="font-mono">/api/*</code> belum aktif
              di pratinjau lokal; menampilkan data simulasi otomatis.
            </p>
          </div>
        </div>
      )}

      {/* Mobile Tabbed Navigation (Chat | Dokumen PDF) */}
      <div className="shrink-0 flex items-center border-b border-slate-200 bg-white lg:hidden">
        <button
          type="button"
          onClick={() => setMobileTab('chat')}
          className={`flex flex-1 items-center justify-center gap-2 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
            mobileTab === 'chat'
              ? 'border-[#0F2C59] text-[#0F2C59]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Chat</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileTab('pdf')}
          className={`flex flex-1 items-center justify-center gap-2 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
            mobileTab === 'pdf'
              ? 'border-[#0F2C59] text-[#0F2C59]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <FileText className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="truncate max-w-[160px]">
            {activeSource
              ? `PDF · ${activeSource.pasal || activeSource.canonical_id}`
              : 'Dokumen PDF'}
          </span>
        </button>
      </div>

      {/* Main Split-Screen 50/50 Workspace (Desktop) / Tabbed View (Mobile) */}
      <main className="flex-1 min-h-0 lg:grid lg:grid-cols-2">
        <div
          className={`h-full min-h-0 lg:block lg:border-r lg:border-slate-200 ${
            mobileTab === 'chat' ? 'block' : 'hidden'
          }`}
        >
          <ChatWorkspace
            mode={workspaceMode}
            onModeChange={setWorkspaceMode}
            messages={messages}
            onMessagesChange={setMessages}
            activeChunkId={activeSource?.chunk_id ?? null}
            onSelectSource={handleSelectSource}
            onMockDetected={handleMockDetected}
          />
        </div>

        <div
          className={`h-full min-h-0 lg:block ${
            mobileTab === 'pdf' ? 'block' : 'hidden'
          }`}
        >
          <PdfViewerPane
            source={activeSource}
            onMockDetected={handleMockDetected}
          />
        </div>
      </main>
    </div>
  );
}
