# JDIH ATR/BPN Smart Assistant — Cloudflare Worker Backend

Backend *serverless* berbasis Cloudflare Workers yang menghubungkan frontend `Kamus_Tanah` ke database **Turso (libSQL)**, **Cloudflare Workers AI (`@cf/baai/bge-m3`)**, dan **Gemini API**.

## Endpoint

- `GET /health` — Cek status layanan Worker.
- `POST /api/chat` — Body `{ "query": string, "useUrlContext"?: boolean }`:
  1. Cek `qa_cache` di Turso (0 kuota Gemini & 0 Neurons saat *cache hit*).
  2. Retrieval paralel: *Exact Entity Router* + *DiskANN* (`vector_top_k('idx_chunks_embedding', ...)`) + *FTS5* (`chunks_fts`), filter `is_boilerplate = 0`.
  3. Penggabungan skor **RRF** + *recency boost* + penalti status `dicabut` (kecuali peraturan tersebut ditanyakan secara eksplisit).
  4. Penelusuran graf relasi 1–2 hop dari `reg_edges`.
  5. Estafet LLM 3 lapis:
     - Lapis 1: `gemini-3.5-flash-lite` (`temperature: 0.1`, `maxOutputTokens: 2048`)
     - Lapis 2: `gemini-3.6-flash` (catatan: `gemini-3.5-flash` telah *deprecated* dan otomatis diarahkan ke `gemini-3.6-flash`)
     - Lapis 3: Cloudflare Workers AI (`@cf/meta/llama-3.1-8b-instruct`), lalu *fallback* kutipan langsung pasal + graf dari Turso.
- `POST /api/search` — Body `{ "query": string }`: mengembalikan `{ sources, graphEdges }` tanpa panggilan LLM.
- `GET /api/pdf?chunk_id={id}` — Proksi PDF *Drive-first* dengan *Edge Cache* dan *fallback* `{ fallback_mode: "iframe", drive_preview_url, detail_url }`.

## Pengujian Unit Lokal

```bash
cd worker
npm test
```

## Deploy ke Cloudflare Workers

1. Login ke Cloudflare (sekali saja):
   ```bash
   npx wrangler login
   ```
2. Daftarkan 3 *secret* dari dalam folder `worker/`:
   ```bash
   cd worker
   npx wrangler secret put TURSO_DB_URL
   # Masukkan: libsql://jdih-atr-bpn-masykuransar.aws-ap-southeast-1.turso.io

   npx wrangler secret put TURSO_TOKEN
   # Masukkan: Read & Write auth token dari dashboard Turso

   npx wrangler secret put GEMINI_API_KEY
   # Masukkan: API Key dari Google AI Studio
   ```
3. Sesuaikan `ALLOWED_ORIGINS` di `worker/wrangler.toml` ke domain frontend produksi (mis. `https://kamus-tanah.pages.dev,https://*.pages.dev`).
4. Deploy Worker:
   ```bash
   npx wrangler deploy
   ```
5. Salin URL produksi Worker (mis. `https://jdih-atr-bpn-worker.<subdomain>.workers.dev`) dan set variabel lingkungan **`VITE_API_BASE_URL`** pada proses build frontend (`npm run build` / Cloudflare Pages Environment Variables).
   - Kosongkan `VITE_API_BASE_URL` jika frontend dan backend berada pada origin yang sama (`/api/*`).
