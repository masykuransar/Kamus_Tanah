# Panduan Upload & Integrasi ke Google AI Studio

Backend **JDIH ATR/BPN Hybrid RAG** sudah **aktif dan terverifikasi (`200 OK`)** di:
`https://jdih-rag-api.masykuransar.workers.dev`

Gunakan file `jdih_api_config.json` dan panduan ini di **Google AI Studio** untuk langsung menyambungkan frontend **Kamus Tanah** (`https://kamus-tanah.masykuransar.workers.dev`).

---

## Langkah 1: Upload File ke Google AI Studio
1. Buka proyek **Kamus Tanah** Anda di **Google AI Studio**.
2. Upload dua file ini ke dalam chat/konteks proyek:
   - `jdih_api_config.json`
   - `PANDUAN_GOOGLE_AI_STUDIO.md`

---

## Langkah 2: Salin & Tempel Prompt Ini ke AI Studio

```text
Sambungkan frontend React/TypeScript proyek Kamus Tanah ini ke backend Cloudflare Worker yang sudah live berdasarkan file jdih_api_config.json.

Ketentuan wajib:
1. Set API base URL menggunakan `import.meta.env.VITE_API_BASE_URL || "https://jdih-rag-api.masykuransar.workers.dev"` di file service API (misalnya `src/services/api.ts`).
2. Jangan pernah menyimpan atau memanggil `GEMINI_API_KEY`, `TURSO_TOKEN`, atau `TURSO_DB_URL` di frontend. Semua pemanggilan AI dan database harus melewati API Worker.
3. Implementasikan fungsi client TypeScript berikut:
   - `checkHealth()` -> `GET /health`
   - `searchRegulations(query, limit = 6)` -> `POST /api/search` dengan body `{ query, limit }`
   - `chatWithRag(query, limit = 6)` -> `POST /api/chat` dengan body `{ query, limit }`
   - `getPdfUrl(driveFileId)` -> `${API_BASE_URL}/api/pdf?id=${encodeURIComponent(driveFileId)}`
4. Pada tampilan chat, render:
   - Jawaban utama dari field `answer` (beserta badge kecil nama `model` yang digunakan).
   - Daftar rujukan regulasi dari field `sources` (tampilkan `canonical_id`, `judul`, badge `status_efektif`, nomor `pdf_page`, tag `matched_by`, dan tombol buka PDF memakai `getPdfUrl(source.drive_file_id)`).
   - Panel relasi peraturan dari field `graph` (`source --[relation]--> target`).
   - Indikator loading saat menunggu respons dan pesan error yang ramah jika request gagal.
5. Jangan ubah desain/layout utama yang sudah ada kecuali yang diperlukan untuk menampilkan data di atas.
```

---

## Langkah 3: Publikasikan Perubahan
1. Setelah AI Studio selesai memperbarui kode, uji langsung pertanyaan di kolom chat (misalnya: *"Syarat dan jangka waktu HGB di atas HPL menurut PP 18 Tahun 2021"*).
2. Jika sudah berjalan normal, **Push / Commit** perubahan dari AI Studio ke repositori GitHub **`masykuransar/Kamus_Tanah`** branch **`main`**.
3. Cloudflare akan otomatis melakukan *build* ulang dan memperbarui **`https://kamus-tanah.masykuransar.workers.dev`**.

---

## Catatan Keamanan (Disarankan)
Setelah integrasi selesai diuji, lakukan rotasi kunci di **Google AI Studio** (`GEMINI_API_KEY`) dan **Turso** (`TURSO_TOKEN`), lalu perbarui nilainya di:
**Cloudflare Dashboard → Workers & Pages → `jdih-rag-api` → Settings → Variables and secrets** (pastikan dicentang sebagai **Secret**).