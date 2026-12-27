import {
  normalizeStatusEfektif,
  type ChatRequest,
  type ChatResponse,
  type ChunkSource,
  type GraphEdge,
  type HealthResponse,
  type PdfFallbackResponse,
  type PdfLoadResult,
  type SearchRequest,
  type SearchResponse,
} from '../types/jdih';

export interface ApiResult<T> {
  data: T;
  isMock: boolean;
}

const DEFAULT_API_BASE_URL = 'https://jdih-rag-api.masykuransar.workers.dev';
const REQUEST_TIMEOUT_MS = 40000;

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || DEFAULT_API_BASE_URL
)
  .trim()
  .replace(/\/+$/, '');

export function resolveApiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalizedPath}`;
}

export function getPdfUrl(driveFileId: string): string {
  return `${API_BASE_URL}/api/pdf?id=${encodeURIComponent(driveFileId.trim())}`;
}

async function fetchWithTimeout(
  input: string,
  init: RequestInit,
  timeoutMs = REQUEST_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const externalSignal = init.signal;

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(input, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    window.clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

function normalizeSource(raw: Record<string, unknown>, fallbackIndex: number): ChunkSource {
  const rawUid = raw.chunk_uid ?? raw.chunk_id;
  const numericId = Number(rawUid);
  const chunkId =
    Number.isFinite(numericId) && numericId > 0 ? numericId : fallbackIndex + 1;

  const rawText =
    typeof raw.text === 'string'
      ? raw.text
      : typeof raw.isi_teks === 'string'
      ? raw.isi_teks
      : '';

  const rawPage = raw.pdf_page;
  const pdfPage =
    typeof rawPage === 'number' || typeof rawPage === 'string' ? rawPage : '';

  const matchedBy = Array.isArray(raw.matched_by)
    ? raw.matched_by.map((item) => String(item)).filter(Boolean)
    : typeof raw.matched_by === 'string' && raw.matched_by.trim()
    ? raw.matched_by
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)
    : undefined;

  return {
    chunk_id: chunkId,
    chunk_uid:
      typeof rawUid === 'number' || typeof rawUid === 'string'
        ? rawUid
        : chunkId,
    canonical_id: String(raw.canonical_id || '').trim(),
    judul: String(raw.judul || 'Dokumen Peraturan Pertanahan').trim(),
    pasal: String(raw.pasal || '').trim(),
    pdf_page: pdfPage,
    status_efektif: normalizeStatusEfektif(raw.status_efektif),
    drive_file_id: String(raw.drive_file_id || '').trim(),
    pdf_url: String(raw.pdf_url || '').trim(),
    detail_url: String(raw.detail_url || '').trim(),
    isi_teks: rawText,
    text: rawText,
    score: typeof raw.score === 'number' ? raw.score : undefined,
    matched_by: matchedBy,
  };
}

function normalizeEdge(raw: Record<string, unknown>): GraphEdge {
  const relation = String(raw.relation || 'MENGUBAH')
    .trim()
    .toUpperCase();
  const depthNum = Number(raw.depth);

  return {
    source: String(raw.source || '').trim(),
    target: String(raw.target || '').trim(),
    relation,
    scope: raw.scope ? String(raw.scope).trim() : undefined,
    evidence: raw.evidence ? String(raw.evidence).trim() : undefined,
    depth: Number.isFinite(depthNum) && depthNum > 0 ? depthNum : 1,
  };
}

function extractEdges(data: Record<string, unknown>): GraphEdge[] {
  const rawList = Array.isArray(data.graph)
    ? data.graph
    : Array.isArray(data.graphEdges)
    ? data.graphEdges
    : [];

  return rawList
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map(normalizeEdge)
    .filter((edge) => edge.source && edge.target);
}

function extractSources(data: Record<string, unknown>): ChunkSource[] {
  const rawList = Array.isArray(data.sources) ? data.sources : [];
  return rawList
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => normalizeSource(item, idx));
}

async function parseErrorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const errBody = (await response.json()) as {
      error?: string;
      message?: string;
      detail?: string;
    };
    const msg = errBody.error || errBody.message || errBody.detail;
    if (msg && typeof msg === 'string') {
      return msg;
    }
  } catch {
    // ignore non-JSON error body
  }
  return `${fallback} (HTTP ${response.status})`;
}

export async function checkHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const response = await fetchWithTimeout(
    resolveApiUrl('/health'),
    {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    },
    15000
  );

  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(response, 'Gagal memeriksa status layanan backend')
    );
  }

  return (await response.json()) as HealthResponse;
}

export async function searchRegulations(
  query: string,
  limit = 6,
  signal?: AbortSignal
): Promise<SearchResponse> {
  const trimmedQuery = query.trim().slice(0, 600);
  const clampedLimit = Math.min(12, Math.max(1, Math.floor(limit)));

  const response = await fetchWithTimeout(
    resolveApiUrl('/api/search'),
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        query: trimmedQuery,
        limit: clampedLimit,
      }),
      signal,
    }
  );

  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(
        response,
        'Pencarian peraturan gagal dijalankan. Silakan coba lagi.'
      )
    );
  }

  const raw = (await response.json()) as Record<string, unknown>;
  const sources = extractSources(raw);
  const graph = extractEdges(raw);

  return {
    query: typeof raw.query === 'string' ? raw.query : trimmedQuery,
    detected_entities: Array.isArray(raw.detected_entities)
      ? raw.detected_entities.map((e) => String(e))
      : undefined,
    sources,
    graph,
    graphEdges: graph,
    metrics:
      raw.metrics && typeof raw.metrics === 'object'
        ? (raw.metrics as Record<string, unknown>)
        : undefined,
  };
}

export async function chatWithRag(
  query: string,
  limit = 6,
  signal?: AbortSignal
): Promise<ChatResponse> {
  const trimmedQuery = query.trim().slice(0, 600);
  const clampedLimit = Math.min(12, Math.max(1, Math.floor(limit)));

  const response = await fetchWithTimeout(
    resolveApiUrl('/api/chat'),
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        query: trimmedQuery,
        limit: clampedLimit,
      }),
      signal,
    }
  );

  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(
        response,
        'Layanan asisten hukum sedang tidak dapat merespons. Silakan coba beberapa saat lagi.'
      )
    );
  }

  const raw = (await response.json()) as Record<string, unknown>;
  const sources = extractSources(raw);
  const graph = extractEdges(raw);
  const meta =
    raw.meta && typeof raw.meta === 'object'
      ? (raw.meta as Record<string, unknown>)
      : undefined;
  const model =
    typeof raw.model === 'string'
      ? raw.model
      : typeof meta?.modelUsed === 'string'
      ? meta.modelUsed
      : undefined;

  return {
    query: typeof raw.query === 'string' ? raw.query : trimmedQuery,
    answer: typeof raw.answer === 'string' ? raw.answer : '',
    model,
    detected_entities: Array.isArray(raw.detected_entities)
      ? raw.detected_entities.map((e) => String(e))
      : undefined,
    sources,
    graph,
    graphEdges: graph,
    metrics:
      raw.metrics && typeof raw.metrics === 'object'
        ? (raw.metrics as Record<string, unknown>)
        : undefined,
  };
}

export async function postChat(
  payload: ChatRequest,
  signal?: AbortSignal
): Promise<ApiResult<ChatResponse>> {
  const data = await chatWithRag(payload.query, payload.limit ?? 6, signal);
  return { data, isMock: false };
}

export async function postSearch(
  payload: SearchRequest,
  signal?: AbortSignal
): Promise<ApiResult<SearchResponse>> {
  const data = await searchRegulations(payload.query, payload.limit ?? 6, signal);
  return { data, isMock: false };
}

export async function fetchPdfForChunk(
  chunkId: number,
  signal?: AbortSignal
): Promise<PdfLoadResult> {
  const response = await fetchWithTimeout(
    resolveApiUrl(`/api/pdf?chunk_id=${encodeURIComponent(String(chunkId))}`),
    {
      method: 'GET',
      headers: {
        Accept: 'application/pdf, application/json',
      },
      signal,
    },
    25000
  );

  const contentType = (response.headers.get('content-type') || '').toLowerCase();

  if (response.ok && contentType.includes('application/pdf')) {
    const blob = await response.blob();
    const blobUrl = URL.createObjectURL(blob);
    return {
      kind: 'blob',
      blobUrl,
      isMock: false,
    };
  }

  if (contentType.includes('application/json')) {
    const json = (await response.json()) as Partial<PdfFallbackResponse> & {
      error?: string;
    };
    if (json.fallback_mode === 'iframe' && json.drive_preview_url) {
      return {
        kind: 'iframe',
        drivePreviewUrl: json.drive_preview_url,
        detailUrl: json.detail_url,
        isMock: false,
      };
    }
    throw new Error(json.error || 'Dokumen PDF tidak tersedia dari server.');
  }

  throw new Error(`Gagal memuat dokumen PDF (HTTP ${response.status}).`);
}
