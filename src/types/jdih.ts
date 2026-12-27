export type StatusEfektif =
  | 'berlaku'
  | 'diubah'
  | 'berlaku_sebagian'
  | 'dicabut'
  | 'perlu_verifikasi';

export type RelationType =
  | 'MENCABUT'
  | 'MENCABUT_SEBAGIAN'
  | 'MENGUBAH'
  | 'MELAKSANAKAN'
  | 'BERLAKU_BERSYARAT';

export type EdgeScope = 'penuh' | 'parsial' | 'referensi' | string;

export interface ChunkSource {
  chunk_id: number;
  chunk_uid?: number | string;
  canonical_id: string;
  judul: string;
  pasal: string;
  pdf_page: number | string;
  status_efektif: StatusEfektif;
  drive_file_id: string;
  pdf_url: string;
  detail_url: string;
  isi_teks: string;
  text?: string;
  score?: number;
  matched_by?: string[];
}

export interface GraphEdge {
  source: string;
  target: string;
  relation: RelationType | string;
  scope?: EdgeScope;
  evidence?: string;
  depth?: number;
}

export interface HealthResponse {
  ok?: boolean;
  status?: string;
  service?: string;
  [key: string]: unknown;
}

export interface ChatRequest {
  query: string;
  limit?: number;
  useUrlContext?: boolean;
}

export interface ChatResponse {
  query?: string;
  answer: string;
  model?: string;
  detected_entities?: string[];
  sources: ChunkSource[];
  graph: GraphEdge[];
  graphEdges: GraphEdge[];
  metrics?: Record<string, unknown>;
}

export interface SearchRequest {
  query: string;
  limit?: number;
}

export interface SearchResponse {
  query?: string;
  detected_entities?: string[];
  sources: ChunkSource[];
  graph: GraphEdge[];
  graphEdges: GraphEdge[];
  metrics?: Record<string, unknown>;
}

export interface PdfFallbackResponse {
  fallback_mode: 'iframe';
  drive_preview_url: string;
  detail_url?: string;
}

export type PdfLoadResult =
  | {
      kind: 'blob';
      blobUrl: string;
      isMock: false;
    }
  | {
      kind: 'iframe';
      drivePreviewUrl: string;
      detailUrl?: string;
      isMock: false;
    }
  | {
      kind: 'mock_preview';
      reason: string;
      isMock: true;
    };

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  model?: string;
  detectedEntities?: string[];
  createdAt: string;
  useUrlContext?: boolean;
  sources?: ChunkSource[];
  graphEdges?: GraphEdge[];
  isMock?: boolean;
  error?: string;
}

export function normalizeStatusEfektif(raw: unknown): StatusEfektif {
  const normalized = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');

  if (normalized === 'berlaku') return 'berlaku';
  if (normalized === 'diubah') return 'diubah';
  if (normalized === 'berlaku_sebagian') return 'berlaku_sebagian';
  if (normalized === 'dicabut' || normalized === 'tidak_berlaku') {
    return 'dicabut';
  }
  return 'perlu_verifikasi';
}

export const STATUS_META: Record<
  StatusEfektif,
  { label: string; color: string; bgTint: string; borderTint: string }
> = {
  berlaku: {
    label: 'Berlaku',
    color: '#15803D',
    bgTint: 'rgba(21, 128, 61, 0.08)',
    borderTint: 'rgba(21, 128, 61, 0.22)',
  },
  diubah: {
    label: 'Diubah',
    color: '#B45309',
    bgTint: 'rgba(180, 83, 9, 0.08)',
    borderTint: 'rgba(180, 83, 9, 0.22)',
  },
  berlaku_sebagian: {
    label: 'Berlaku Sebagian',
    color: '#D97706',
    bgTint: 'rgba(217, 119, 6, 0.08)',
    borderTint: 'rgba(217, 119, 6, 0.24)',
  },
  dicabut: {
    label: 'Dicabut',
    color: '#B91C1C',
    bgTint: 'rgba(185, 28, 28, 0.08)',
    borderTint: 'rgba(185, 28, 28, 0.24)',
  },
  perlu_verifikasi: {
    label: 'Perlu Verifikasi',
    color: '#475569',
    bgTint: 'rgba(71, 85, 105, 0.08)',
    borderTint: 'rgba(71, 85, 105, 0.24)',
  },
};

export const RELATION_META: Record<string, { label: string; color: string }> = {
  MENCABUT: { label: 'Mencabut', color: '#B91C1C' },
  MENCABUT_SEBAGIAN: { label: 'Mencabut Sebagian', color: '#D97706' },
  MENGUBAH: { label: 'Mengubah', color: '#B45309' },
  MELAKSANAKAN: { label: 'Melaksanakan', color: '#0F2C59' },
  BERLAKU_BERSYARAT: { label: 'Berlaku Bersyarat', color: '#475569' },
};
