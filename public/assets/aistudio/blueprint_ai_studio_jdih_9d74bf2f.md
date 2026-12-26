{
  "app_meta": {
    "name": "JDIH ATR/BPN Smart Assistant",
    "subtitle": "Sistem Pencarian & Tanya-Jawab Hukum Pertanahan Berbasis Hybrid Graph-RAG",
    "version": "1.0.0",
    "architecture": "Frontend React (AI Studio / Cloudflare Pages) + Backend Cloudflare Pages Functions + Turso libSQL + Gemini 3.5 Flash-Lite",
    "security_rules": [
      "JANGAN pernah mengimpor @google/genai atau menaruh GEMINI_API_KEY di kode frontend.",
      "Semua pemanggilan AI, query database Turso, dan proxy PDF wajib melalui endpoint relatif /api/*."
    ]
  },
  "design_system": {
    "layout": "split-screen-50-50",
    "responsive_mobile": "tabbed-view (Chat | Dokumen PDF)",
    "colors": {
      "primary": "#0F2C59",
      "accent": "#C59B27",
      "background": "#F8FAFC",
      "surface": "#FFFFFF",
      "status_badges": {
        "berlaku": "#15803D",
        "diubah": "#B45309",
        "berlaku_sebagian": "#D97706",
        "dicabut": "#B91C1C",
        "perlu_verifikasi": "#475569"
      }
    }
  },
  "quick_prompts": [
    "Syarat dan jangka waktu HGB di atas HPL menurut PP 18/2021",
    "Apakah Permen ATR/BPN Nomor 2 Tahun 2015 masih berlaku?",
    "Bagaimana standar pelayanan Pertimbangan Teknis Pertanahan?"
  ],
  "api_contracts": {
    "chat": {
      "method": "POST",
      "endpoint": "/api/chat",
      "request_body": {
        "query": "string (maks 600 karakter)",
        "useUrlContext": "boolean (opsional, default false)"
      },
      "response_body": {
        "answer": "string (Markdown terstruktur dengan sitasi pasal & peringatan status)",
        "sources": "ChunkSource[]",
        "graphEdges": "GraphEdge[]"
      }
    },
    "search": {
      "method": "POST",
      "endpoint": "/api/search",
      "request_body": {
        "query": "string"
      },
      "response_body": {
        "sources": "ChunkSource[]",
        "graphEdges": "GraphEdge[]"
      }
    },
    "pdf_proxy": {
      "method": "GET",
      "endpoint": "/api/pdf?chunk_id={chunk_id}",
      "behavior": [
        "Jika Content-Type = application/pdf: buat Blob URL lalu tampilkan di <iframe src={blobUrl + '#page=' + pdf_page} />.",
        "Jika Content-Type = application/json dengan fallback_mode = 'iframe': tampilkan <iframe src={drive_preview_url} /> dan sediakan tombol buka detail_url."
      ]
    }
  },
  "data_schemas": {
    "ChunkSource": {
      "chunk_id": "number",
      "canonical_id": "string (contoh: PERMEN_ATR:17:2015)",
      "judul": "string",
      "pasal": "string",
      "pdf_page": "number",
      "status_efektif": "berlaku | diubah | berlaku_sebagian | dicabut | perlu_verifikasi",
      "drive_file_id": "string",
      "pdf_url": "string",
      "detail_url": "string",
      "isi_teks": "string"
    },
    "GraphEdge": {
      "source": "string (ID peraturan baru)",
      "target": "string (ID peraturan lama)",
      "relation": "MENCABUT | MENCABUT_SEBAGIAN | MENGUBAH | MELAKSANAKAN | BERLAKU_BERSYARAT",
      "scope": "penuh | parsial | referensi",
      "evidence": "string",
      "depth": "number (1 atau 2)"
    }
  },
  "mock_preview_data": {
    "note": "Gunakan data mock ini HANYA jika endpoint /api/chat belum tersedia saat preview lokal di AI Studio (catch 404/network error), sambil tampilkan banner kecil 'Mode Preview Mock'.",
    "sample_response": {
      "answer": "**Peringatan Status Hukum:** Peraturan Menteri ATR/Kepala BPN Nomor 2 Tahun 2015 **telah dicabut dan dinyatakan tidak berlaku**.\n\nBerdasarkan **Pasal 10 Peraturan Menteri ATR/Kepala BPN Nomor 17 Tahun 2015** (Halaman 6), ketentuan standar pelayanan pertanahan dalam kegiatan penanaman modal telah digantikan sepenuhnya oleh Permen ATR/BPN 17/2015.",
      "sources": [
        {
          "chunk_id": 1024,
          "canonical_id": "PERMEN_ATR:17:2015",
          "judul": "Peraturan Menteri ATR/Kepala BPN Nomor 17 Tahun 2015 tentang Standar Pelayanan dan Pengaturan Agraria, Tata Ruang dan Pertanahan dalam Kegiatan Penanaman Modal",
          "pasal": "Pasal 10",
          "pdf_page": 6,
          "status_efektif": "berlaku",
          "drive_file_id": "",
          "pdf_url": "",
          "detail_url": "https://jdih.atrbpn.go.id/peraturan/detail/295",
          "isi_teks": "Pada saat Peraturan ini mulai berlaku, Peraturan Menteri Agraria dan Tata Ruang/Kepala Badan Pertanahan Nasional Nomor 2 Tahun 2015 tentang Standar Pelayanan dan Pengaturan Agraria, Tata Ruang dan Pertanahan dalam Kegiatan Penanaman Modal, dicabut dan dinyatakan tidak berlaku."
        }
      ],
      "graphEdges": [
        {
          "source": "PERMEN_ATR:17:2015",
          "target": "PERMEN_ATR:2:2015",
          "relation": "MENCABUT",
          "scope": "penuh",
          "evidence": "Pasal 10: Permen ATR/BPN Nomor 2 Tahun 2015 dicabut dan dinyatakan tidak berlaku.",
          "depth": 1
        }
      ]
    }
  }
}