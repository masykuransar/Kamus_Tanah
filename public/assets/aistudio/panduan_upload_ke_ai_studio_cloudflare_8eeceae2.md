# Panduan Upload ke Google AI Studio Build App & Deploy Cloudflare Pages

Ikuti 4 langkah singkat ini agar aplikasi **JDIH ATR/BPN Smart Assistant** langsung jadi dan terhubung ke database **Turso (52.027 chunk)** secara gratis.

---

## Langkah 1: Upload File JSON ke AI Studio Build App
1. Unduh file **`jdih_aistudio_blueprint.json`** di atas ke komputer Anda.
2. Buka **Google AI Studio → Build** (Web App Studio).
3. Klik ikon **lampiran / upload file (+)** di kolom chat AI Studio, lalu pilih **`jdih_aistudio_blueprint.json`**.
4. Salin dan kirim prompt singkat ini:

> *"Bangun aplikasi web React + TypeScript + Tailwind CSS persis mengikuti spesifikasi di file `jdih_aistudio_blueprint.json` yang saya lampirkan. Patuhi semua `security_rules` (tanpa API Key di frontend), buat layout `split-screen-50-50` (kiri: Chat, Sitasi Pasal, Peta Relasi Graf; kanan: PDF Viewer), dan gunakan `mock_preview_data` sebagai fallback otomatis hanya saat `/api/chat` mengembalikan 404 di mode preview."*

5. Tunggu AI Studio selesai membangun UI. Anda bisa langsung mencoba klik contoh pertanyaan di mode pratinjau (*mock*).

---

## Langkah 2: Sinkronkan ke GitHub
1. Di pojok kanan atas AI Studio Build App, klik **Sync with GitHub** (atau unduh ZIP lalu *push* ke repositori GitHub baru).
2. Buka repositori GitHub Anda, lalu cek file **`vite.config.ts`**:
   - Jika AI Studio menyisipkan blok `define: { 'process.env.GEMINI_API_KEY': ... }`, **hapus blok tersebut** agar tidak ada API Key yang ikut ter-*bundle* ke browser.

---

## Langkah 3: Tambahkan 3 File Backend Cloudflare Pages Functions
Di *root* repositori GitHub Anda, buat folder **`functions/api/`** lalu masukkan 3 file TypeScript yang sudah kita siapkan sebelumnya:
- `functions/api/search.ts` *(Query Router + FTS5 + Graf CTE 2-Hop ke Turso)*
- `functions/api/chat.ts` *(Orkestrator RAG + Gemini 3.5 Flash-Lite + `url_context`)*
- `functions/api/pdf.ts` *(Proksi PDF Drive-First + Web-Fallback + Edge Cache)*

*Commit & push* ke branch `main`.

---

## Langkah 4: Deploy Gratis di Cloudflare Pages
1. Buka dasbor **Cloudflare → Workers & Pages → Create → Pages → Connect to Git**.
2. Pilih repositori GitHub proyek JDIH Anda.
3. Isi pengaturan build:
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
4. Buka **Settings → Environment Variables**, lalu tambahkan 3 variabel berikut (centang **Encrypt**):
   - `TURSO_DB_URL` → `libsql://jdih-atr-bpn-xxxx.turso.io`
   - `TURSO_TOKEN` → *(Auth Token Turso Anda)*
   - `GEMINI_API_KEY` → *(API Key Google AI Studio Anda)*
5. Klik **Save and Deploy**. Dalam ~1 menit, aplikasi langsung *live* dan terhubung penuh ke 52.027 pasal di Turso.