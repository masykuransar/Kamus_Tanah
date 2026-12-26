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

export type EdgeScope = 'penuh' | 'parsial' | 'referensi';

export interface ChunkSource {
  chunk_id: number;
  canonical_id: string;
  judul: string;
  pasal: string;
  pdf_page: number;
  status_efektif: StatusEfektif;
  drive_file_id: string;
  pdf_url: string;
  detail_url: string;
  isi_teks: string;
}

export interface GraphEdge {
  source: string;
  target: string;
  relation: RelationType;
  scope: EdgeScope;
  evidence: string;
  depth: number;
}

export interface ChatRequest {
  query: string;
  useUrlContext?: boolean;
}

export interface ChatResponse {
  answer: string;
  sources: ChunkSource[];
  graphEdges: GraphEdge[];
}

export interface SearchRequest {
  query: string;
}

export interface SearchResponse {
  sources: ChunkSource[];
  graphEdges: GraphEdge[];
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
  createdAt: string;
  useUrlContext?: boolean;
  sources?: ChunkSource[];
  graphEdges?: GraphEdge[];
  isMock?: boolean;
  error?: string;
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

export const RELATION_META: Record<
  RelationType,
  { label: string; color: string }
> = {
  MENCABUT: { label: 'Mencabut', color: '#B91C1C' },
  MENCABUT_SEBAGIAN: { label: 'Mencabut Sebagian', color: '#D97706' },
  MENGUBAH: { label: 'Mengubah', color: '#B45309' },
  MELAKSANAKAN: { label: 'Melaksanakan', color: '#0F2C59' },
  BERLAKU_BERSYARAT: { label: 'Berlaku Bersyarat', color: '#475569' },
};
