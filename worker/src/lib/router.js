/**
 * Exact Entity Router & FTS5 Query Builder for Indonesian Agrarian/Land Law (JDIH ATR/BPN).
 */

const ENTITY_PATTERNS = [
  // Direct canonical IDs already present in query, e.g. PP:18:2021, PERMEN_ATR:18:2021
  {
    regex: /\b(UU|PERPPU|PP|PERPRES|INPRES|KEPPRES|PERMEN_ATR|KEPMEN_ATR|SE_ATR|PERKA_BPN|KEPKA_BPN|PERMEN|KEPMEN):(\d+[A-Za-z]?):(\d{4})\b/gi,
    build: (m) => ({
      canonical_id: `${m[1].toUpperCase()}:${m[2].toUpperCase()}:${m[3]}`,
      jenis: m[1].toUpperCase(),
      nomor: m[2].toUpperCase(),
      tahun: Number(m[3]),
    }),
  },
  // Peraturan Menteri ATR/BPN / Permen ATR/Kepala BPN / Permen ATR / PMATR
  {
    regex: /\b(?:peraturan\s+menteri\s+(?:agraria\s+dan\s+tata\s+ruang\s*\/?\s*(?:kepala\s+)?(?:bpn|badan\s+pertanahan\s+nasional)|atr\s*\/?\s*(?:kepala\s+)?bpn|atr)|permen\s*\.?\s*atr\s*\/?\s*(?:kepala\s+)?bpn|permen\s+atr|pmatr)\s*(?:nomor|no\.?)?\s*(\d+[A-Za-z]?)\s*(?:tahun|thn\.?|th\.?|\/)\s*(\d{4})\b/gi,
    build: (m) => ({
      canonical_id: `PERMEN_ATR:${m[1].toUpperCase()}:${m[2]}`,
      jenis: 'PERMEN_ATR',
      nomor: m[1].toUpperCase(),
      tahun: Number(m[2]),
    }),
  },
  // Keputusan Menteri ATR/BPN
  {
    regex: /\b(?:keputusan\s+menteri\s+(?:atr\s*\/?\s*(?:kepala\s+)?bpn|atr)|kepmen\s*\.?\s*atr\s*\/?\s*(?:kepala\s+)?bpn|kepmen\s+atr)\s*(?:nomor|no\.?)?\s*(\d+[A-Za-z]?)\s*(?:tahun|thn\.?|th\.?|\/)\s*(\d{4})\b/gi,
    build: (m) => ({
      canonical_id: `KEPMEN_ATR:${m[1].toUpperCase()}:${m[2]}`,
      jenis: 'KEPMEN_ATR',
      nomor: m[1].toUpperCase(),
      tahun: Number(m[2]),
    }),
  },
  // Surat Edaran Menteri ATR/BPN
  {
    regex: /\b(?:surat\s+edaran\s+(?:menteri\s+)?atr(?:\s*\/?\s*bpn)?|se\s+(?:menteri\s+)?atr(?:\s*\/?\s*bpn)?)\s*(?:nomor|no\.?)?\s*(\d+[A-Za-z]?)\s*(?:tahun|thn\.?|th\.?|\/)\s*(\d{4})\b/gi,
    build: (m) => ({
      canonical_id: `SE_ATR:${m[1].toUpperCase()}:${m[2]}`,
      jenis: 'SE_ATR',
      nomor: m[1].toUpperCase(),
      tahun: Number(m[2]),
    }),
  },
  // Peraturan Kepala BPN / Perka BPN / PERBPN
  {
    regex: /\b(?:peraturan\s+kepala\s+(?:bpn|badan\s+pertanahan\s+nasional)|perka\s*\.?\s*bpn|perbpn)\s*(?:nomor|no\.?)?\s*(\d+[A-Za-z]?)\s*(?:tahun|thn\.?|th\.?|\/)\s*(\d{4})\b/gi,
    build: (m) => ({
      canonical_id: `PERKA_BPN:${m[1].toUpperCase()}:${m[2]}`,
      jenis: 'PERKA_BPN',
      nomor: m[1].toUpperCase(),
      tahun: Number(m[2]),
    }),
  },
  // Keputusan Kepala BPN
  {
    regex: /\b(?:keputusan\s+kepala\s+(?:bpn|badan\s+pertanahan\s+nasional)|kepka\s*\.?\s*bpn)\s*(?:nomor|no\.?)?\s*(\d+[A-Za-z]?)\s*(?:tahun|thn\.?|th\.?|\/)\s*(\d{4})\b/gi,
    build: (m) => ({
      canonical_id: `KEPKA_BPN:${m[1].toUpperCase()}:${m[2]}`,
      jenis: 'KEPKA_BPN',
      nomor: m[1].toUpperCase(),
      tahun: Number(m[2]),
    }),
  },
  // Peraturan Pemerintah / PP
  {
    regex: /\b(?:peraturan\s+pemerintah|pp)\s*(?:nomor|no\.?)?\s*(\d+[A-Za-z]?)\s*(?:tahun|thn\.?|th\.?|\/)\s*(\d{4})\b/gi,
    build: (m) => ({
      canonical_id: `PP:${m[1].toUpperCase()}:${m[2]}`,
      jenis: 'PP',
      nomor: m[1].toUpperCase(),
      tahun: Number(m[2]),
    }),
  },
  // Peraturan Presiden / Perpres
  {
    regex: /\b(?:peraturan\s+presiden|perpres)\s*(?:nomor|no\.?)?\s*(\d+[A-Za-z]?)\s*(?:tahun|thn\.?|th\.?|\/)\s*(\d{4})\b/gi,
    build: (m) => ({
      canonical_id: `PERPRES:${m[1].toUpperCase()}:${m[2]}`,
      jenis: 'PERPRES',
      nomor: m[1].toUpperCase(),
      tahun: Number(m[2]),
    }),
  },
  // Keputusan Presiden / Keppres
  {
    regex: /\b(?:keputusan\s+presiden|keppres)\s*(?:nomor|no\.?)?\s*(\d+[A-Za-z]?)\s*(?:tahun|thn\.?|th\.?|\/)\s*(\d{4})\b/gi,
    build: (m) => ({
      canonical_id: `KEPPRES:${m[1].toUpperCase()}:${m[2]}`,
      jenis: 'KEPPRES',
      nomor: m[1].toUpperCase(),
      tahun: Number(m[2]),
    }),
  },
  // Instruksi Presiden / Inpres
  {
    regex: /\b(?:instruksi\s+presiden|inpres)\s*(?:nomor|no\.?)?\s*(\d+[A-Za-z]?)\s*(?:tahun|thn\.?|th\.?|\/)\s*(\d{4})\b/gi,
    build: (m) => ({
      canonical_id: `INPRES:${m[1].toUpperCase()}:${m[2]}`,
      jenis: 'INPRES',
      nomor: m[1].toUpperCase(),
      tahun: Number(m[2]),
    }),
  },
  // Perppu
  {
    regex: /\b(?:peraturan\s+pemerintah\s+pengganti\s+undang[- ]undang|perppu|perpu)\s*(?:nomor|no\.?)?\s*(\d+[A-Za-z]?)\s*(?:tahun|thn\.?|th\.?|\/)\s*(\d{4})\b/gi,
    build: (m) => ({
      canonical_id: `PERPPU:${m[1].toUpperCase()}:${m[2]}`,
      jenis: 'PERPPU',
      nomor: m[1].toUpperCase(),
      tahun: Number(m[2]),
    }),
  },
  // Undang-Undang / UU
  {
    regex: /\b(?:undang[- ]undang|uu)\s*(?:nomor|no\.?)?\s*(\d+[A-Za-z]?)\s*(?:tahun|thn\.?|th\.?|\/)\s*(\d{4})\b/gi,
    build: (m) => ({
      canonical_id: `UU:${m[1].toUpperCase()}:${m[2]}`,
      jenis: 'UU',
      nomor: m[1].toUpperCase(),
      tahun: Number(m[2]),
    }),
  },
];

const ID_STOPWORDS = new Set([
  'yang', 'dan', 'di', 'ke', 'dari', 'untuk', 'pada', 'adalah', 'apa', 'apakah',
  'bagaimana', 'mengenai', 'tentang', 'menurut', 'dengan', 'atau', 'ini', 'itu',
  'dalam', 'sebagai', 'akan', 'bisa', 'dapat', 'harus', 'masih', 'tidak', 'bukan',
  'ya', 'jelaskan', 'sebutkan', 'berikan', 'cari', 'carikan', 'tolong', 'saja',
  'atas', 'oleh', 'karena', 'agar', 'supaya', 'tersebut', 'jika', 'apabila',
  'bila', 'saat', 'ketika', 'telah', 'sudah', 'belum', 'juga', 'serta', 'maupun',
  'antara', 'tahun', 'nomor', 'no', 'thn', 'pasal',
]);

const LEGAL_STATUS_INTENT_RE =
  /\b(masih\s+berlaku|berlaku|dicabut|mencabut|diubah|mengubah|status|revisi|pengganti|digantikan|cabut)\b/i;

/**
 * Parse canonical regulation entities, pasal references, and legal status intent.
 */
export function parseLegalEntities(query) {
  const text = String(query || '');
  const seen = new Set();
  const entities = [];

  for (const pattern of ENTITY_PATTERNS) {
    pattern.regex.lastIndex = 0;
    let match;
    while ((match = pattern.regex.exec(text)) !== null) {
      const entity = pattern.build(match);
      if (entity.tahun < 1945 || entity.tahun > 2100) continue;
      if (!seen.has(entity.canonical_id)) {
        seen.add(entity.canonical_id);
        entities.push(entity);
      }
    }
  }

  const pasals = [];
  const pasalSet = new Set();
  const pasalRe = /\bpasal\s+(\d+[a-z]?)\b/gi;
  let pm;
  while ((pm = pasalRe.exec(text)) !== null) {
    const val = pm[1].toUpperCase();
    if (!pasalSet.has(val)) {
      pasalSet.add(val);
      pasals.push(val);
    }
  }

  return {
    entities,
    pasals,
    asksStatus: LEGAL_STATUS_INTENT_RE.test(text),
  };
}

/**
 * Normalize query text for cache keys and deduplication.
 */
export function normalizeQuery(query) {
  return String(query || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s/]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Convert free-form Indonesian legal query into a safe SQLite FTS5 MATCH string.
 * Returns null if no usable search tokens remain.
 */
export function buildFtsQuery(query) {
  const cleaned = String(query || '')
    .toLowerCase()
    .replace(/['"`*^():;.,!?~+\-\\/[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return null;

  const rawTokens = cleaned.split(' ');
  const seen = new Set();
  const terms = [];

  for (const tok of rawTokens) {
    if (!tok) continue;
    if (seen.has(tok)) continue;
    if (ID_STOPWORDS.has(tok)) continue;
    // Keep 2+ letter tokens or 4-digit years / numbers
    if (tok.length < 2 && !/^\d+$/.test(tok)) continue;
    seen.add(tok);
    terms.push(`"${tok}"`);
    if (terms.length >= 12) break;
  }

  if (terms.length === 0) {
    return null;
  }
  return terms.join(' OR ');
}

/**
 * Extract readable Pasal heading from raw chunk text when no dedicated column exists.
 */
export function extractPasalLabel(text, pdfPage, chunkIdx) {
  const body = String(text || '').trim();
  if (body) {
    const pasalMatch = body.match(
      /\b(Pasal\s+\d+[A-Za-z]?(?:\s+ayat\s*\(\d+\))?)/i
    );
    if (pasalMatch) {
      return pasalMatch[1].replace(/\s+/g, ' ');
    }
    const babMatch = body.match(/\b(BAB\s+[IVXLCDM]+)\b/);
    if (babMatch) {
      return babMatch[1];
    }
    if (/^menimbang\b/i.test(body)) {
      return 'Konsiderans Menimbang';
    }
    if (/^ketentuan\s+penutup\b/i.test(body)) {
      return 'Ketentuan Penutup';
    }
    if (/^ketentuan\s+peralihan\b/i.test(body)) {
      return 'Ketentuan Peralihan';
    }
  }
  if (pdfPage && Number(pdfPage) > 0) {
    return `Halaman ${Number(pdfPage)}`;
  }
  if (typeof chunkIdx === 'number' && chunkIdx >= 0) {
    return `Bagian ${chunkIdx + 1}`;
  }
  return 'Kutipan Dokumen';
}

const VALID_STATUSES = new Set([
  'berlaku',
  'diubah',
  'berlaku_sebagian',
  'dicabut',
  'perlu_verifikasi',
]);

export function normalizeStatusEfektif(raw) {
  const val = String(raw || '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '_');
  if (VALID_STATUSES.has(val)) return val;
  if (val.includes('dicabut')) return 'dicabut';
  if (val.includes('sebagian')) return 'berlaku_sebagian';
  if (val.includes('diubah')) return 'diubah';
  if (val.includes('berlaku')) return 'berlaku';
  return 'perlu_verifikasi';
}
