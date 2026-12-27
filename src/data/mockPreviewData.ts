import type { ChatResponse, SearchResponse } from '../types/jdih';

export const QUICK_PROMPTS: string[] = [
  'Syarat dan jangka waktu HGB di atas HPL menurut PP 18/2021',
  'Apakah Permen ATR/BPN Nomor 2 Tahun 2015 masih berlaku?',
  'Bagaimana standar pelayanan Pertimbangan Teknis Pertanahan?',
];

export const PRIMARY_MOCK_RESPONSE: ChatResponse = {
  answer:
    '**Peringatan Status Hukum:** Peraturan Menteri ATR/Kepala BPN Nomor 2 Tahun 2015 **telah dicabut dan dinyatakan tidak berlaku**.\n\nBerdasarkan **Pasal 10 Peraturan Menteri ATR/Kepala BPN Nomor 17 Tahun 2015** (Halaman 6), ketentuan standar pelayanan pertanahan dalam kegiatan penanaman modal telah digantikan sepenuhnya oleh Permen ATR/BPN 17/2015.',
  sources: [
    {
      chunk_id: 1024,
      canonical_id: 'PERMEN_ATR:17:2015',
      judul:
        'Peraturan Menteri ATR/Kepala BPN Nomor 17 Tahun 2015 tentang Standar Pelayanan dan Pengaturan Agraria, Tata Ruang dan Pertanahan dalam Kegiatan Penanaman Modal',
      pasal: 'Pasal 10',
      pdf_page: 6,
      status_efektif: 'berlaku',
      drive_file_id: '',
      pdf_url: '',
      detail_url: 'https://jdih.atrbpn.go.id/peraturan/detail/295',
      isi_teks:
        'Pada saat Peraturan ini mulai berlaku, Peraturan Menteri Agraria dan Tata Ruang/Kepala Badan Pertanahan Nasional Nomor 2 Tahun 2015 tentang Standar Pelayanan dan Pengaturan Agraria, Tata Ruang dan Pertanahan dalam Kegiatan Penanaman Modal, dicabut dan dinyatakan tidak berlaku.',
    },
  ],
  graph: [
    {
      source: 'PERMEN_ATR:17:2015',
      target: 'PERMEN_ATR:2:2015',
      relation: 'MENCABUT',
      scope: 'penuh',
      evidence:
        'Pasal 10: Permen ATR/BPN Nomor 2 Tahun 2015 dicabut dan dinyatakan tidak berlaku.',
      depth: 1,
    },
  ],
  graphEdges: [
    {
      source: 'PERMEN_ATR:17:2015',
      target: 'PERMEN_ATR:2:2015',
      relation: 'MENCABUT',
      scope: 'penuh',
      evidence:
        'Pasal 10: Permen ATR/BPN Nomor 2 Tahun 2015 dicabut dan dinyatakan tidak berlaku.',
      depth: 1,
    },
  ],
};

const HGB_HPL_MOCK_RESPONSE: ChatResponse = {
  answer:
    'Berdasarkan **PP Nomor 18 Tahun 2021** tentang Hak Pengelolaan, Hak Atas Tanah, Satuan Rumah Susun, dan Pendaftaran Tanah (**Berlaku**), Hak Guna Bangunan (HGB) di atas tanah Hak Pengelolaan (HPL) diatur dengan ketentuan berikut:\n\n### 1. Syarat Pemberian\n- Pemohon memenuhi persyaratan subjek HGB (Warga Negara Indonesia atau badan hukum yang didirikan menurut hukum Indonesia dan berkedudukan di Indonesia).\n- Terdapat **perjanjian pemanfaatan tanah** tertulis antara pemegang HPL dan pihak ketiga sebagai dasar pemberian HGB di atas HPL (**Pasal 38 ayat (2)**).\n- Keputusan pemberian hak ditetapkan oleh Menteri setelah mendapat persetujuan pemegang HPL.\n\n### 2. Jangka Waktu & Perpanjangan\n- **Pemberian pertama**: paling lama **30 tahun** (**Pasal 37 ayat (1)**).\n- **Perpanjangan**: paling lama **20 tahun**.\n- **Pembaruan**: paling lama **30 tahun**.\n- Permohonan perpanjangan dan pembaruan HGB di atas HPL wajib memperoleh persetujuan dari pemegang HPL dan tetap memenuhi syarat pemanfaatan tanah sesuai tujuan pemberian hak (**Pasal 37 ayat (3)**).\n\n### 3. Ketentuan Pelaksanaan\nTata cara pemberian, perpanjangan, dan pembaruan hak ditindaklanjuti dalam **Permen ATR/Kepala BPN Nomor 18 Tahun 2021** (**Pasal 102**).',
  sources: [
    {
      chunk_id: 4108,
      canonical_id: 'PP:18:2021',
      judul:
        'Peraturan Pemerintah Nomor 18 Tahun 2021 tentang Hak Pengelolaan, Hak Atas Tanah, Satuan Rumah Susun, dan Pendaftaran Tanah',
      pasal: 'Pasal 37',
      pdf_page: 28,
      status_efektif: 'berlaku',
      drive_file_id: '',
      pdf_url: '',
      detail_url: 'https://jdih.atrbpn.go.id/peraturan/detail/1064',
      isi_teks:
        '(1) Hak guna bangunan di atas Tanah Negara dan Tanah Hak Pengelolaan diberikan untuk jangka waktu paling lama 30 (tiga puluh) tahun, diperpanjang untuk jangka waktu paling lama 20 (dua puluh) tahun, dan diperbarui untuk jangka waktu paling lama 30 (tiga puluh) tahun.\n(3) Permohonan perpanjangan atau pembaruan hak guna bangunan di atas Tanah Hak Pengelolaan dapat diajukan setelah tanahnya sudah digunakan dan dimanfaatkan sesuai dengan tujuan pemberian haknya serta memperoleh persetujuan dari pemegang Hak Pengelolaan.',
    },
    {
      chunk_id: 4111,
      canonical_id: 'PP:18:2021',
      judul:
        'Peraturan Pemerintah Nomor 18 Tahun 2021 tentang Hak Pengelolaan, Hak Atas Tanah, Satuan Rumah Susun, dan Pendaftaran Tanah',
      pasal: 'Pasal 38',
      pdf_page: 29,
      status_efektif: 'berlaku',
      drive_file_id: '',
      pdf_url: '',
      detail_url: 'https://jdih.atrbpn.go.id/peraturan/detail/1064',
      isi_teks:
        '(1) Hak guna bangunan di atas Tanah Negara diberikan dengan keputusan pemberian hak oleh Menteri.\n(2) Hak guna bangunan di atas Tanah Hak Pengelolaan diberikan dengan keputusan pemberian hak oleh Menteri berdasarkan persetujuan pemegang Hak Pengelolaan yang dituangkan dalam perjanjian pemanfaatan tanah.',
    },
    {
      chunk_id: 8942,
      canonical_id: 'PERMEN_ATR:18:2021',
      judul:
        'Peraturan Menteri ATR/Kepala BPN Nomor 18 Tahun 2021 tentang Tata Cara Penetapan Hak Pengelolaan dan Hak Atas Tanah',
      pasal: 'Pasal 102',
      pdf_page: 54,
      status_efektif: 'berlaku',
      drive_file_id: '',
      pdf_url: '',
      detail_url: 'https://jdih.atrbpn.go.id/peraturan/detail/1129',
      isi_teks:
        'Pemberian Hak Guna Bangunan di atas Tanah Hak Pengelolaan diajukan oleh pemohon kepada Menteri melalui Kepala Kantor Pertanahan dengan melampirkan perjanjian pemanfaatan tanah dan rekomendasi persetujuan dari pemegang Hak Pengelolaan.',
    },
  ],
  graph: [
    {
      source: 'PP:18:2021',
      target: 'PP:40:1996',
      relation: 'MENCABUT',
      scope: 'penuh',
      evidence:
        'Pasal 103 huruf a PP 18/2021: PP Nomor 40 Tahun 1996 tentang HGU, HGB, dan Hak Pakai atas Tanah dicabut dan dinyatakan tidak berlaku.',
      depth: 1,
    },
    {
      source: 'PERMEN_ATR:18:2021',
      target: 'PP:18:2021',
      relation: 'MELAKSANAKAN',
      scope: 'penuh',
      evidence:
        'Menimbang & Pasal 1: Melaksanakan ketentuan lebih lanjut mengenai penetapan HPL dan Hak Atas Tanah dari PP Nomor 18 Tahun 2021.',
      depth: 1,
    },
    {
      source: 'PP:18:2021',
      target: 'PP:24:1997',
      relation: 'MENGUBAH',
      scope: 'parsial',
      evidence:
        'Pasal 102 PP 18/2021: Beberapa ketentuan pendaftaran tanah dalam PP 24/1997 tetap berlaku sepanjang tidak bertentangan dengan PP 18/2021.',
      depth: 2,
    },
  ],
  graphEdges: [
    {
      source: 'PP:18:2021',
      target: 'PP:40:1996',
      relation: 'MENCABUT',
      scope: 'penuh',
      evidence:
        'Pasal 103 huruf a PP 18/2021: PP Nomor 40 Tahun 1996 tentang HGU, HGB, dan Hak Pakai atas Tanah dicabut dan dinyatakan tidak berlaku.',
      depth: 1,
    },
    {
      source: 'PERMEN_ATR:18:2021',
      target: 'PP:18:2021',
      relation: 'MELAKSANAKAN',
      scope: 'penuh',
      evidence:
        'Menimbang & Pasal 1: Melaksanakan ketentuan lebih lanjut mengenai penetapan HPL dan Hak Atas Tanah dari PP Nomor 18 Tahun 2021.',
      depth: 1,
    },
    {
      source: 'PP:18:2021',
      target: 'PP:24:1997',
      relation: 'MENGUBAH',
      scope: 'parsial',
      evidence:
        'Pasal 102 PP 18/2021: Beberapa ketentuan pendaftaran tanah dalam PP 24/1997 tetap berlaku sepanjang tidak bertentangan dengan PP 18/2021.',
      depth: 2,
    },
  ],
};

const PTP_MOCK_RESPONSE: ChatResponse = {
  answer:
    'Ketentuan mengenai **Pertimbangan Teknis Pertanahan (PTP)** diatur dalam **Peraturan Menteri ATR/Kepala BPN Nomor 12 Tahun 2021** tentang Pertimbangan Teknis Pertanahan (**Berlaku**).\n\n### 1. Ruang Lingkup Pelayanan\nPTP diterbitkan dalam rangka:\n- Persetujuan Kesesuaian Kegiatan Pemanfaatan Ruang (PKKPR) untuk kegiatan berusaha maupun nonberusaha.\n- Penerbitan izin lokasi atau penegasan status penguasaan, pemilikan, penggunaan, dan pemanfaatan tanah (**Pasal 3**).\n\n### 2. Jangka Waktu Penyelesaian Standar\n- Kantor Pertanahan menyelesaikan pelayanan PTP paling lama **10 (sepuluh) hari kerja** sejak berkas permohonan dinyatakan lengkap dan bukti pembayaran PNBP diterima (**Pasal 19 ayat (1)**).\n- Pemeriksaan lapang dilakukan oleh tim peninjau lapang apabila diperlukan verifikasi fisik bidang tanah.\n\n**Catatan Status Hukum:** Peraturan ini mencabut ketentuan terdahulu pada **Permen ATR/BPN Nomor 27 Tahun 2019** dan **Permen ATR/BPN Nomor 15 Tahun 2018**.',
  sources: [
    {
      chunk_id: 6215,
      canonical_id: 'PERMEN_ATR:12:2021',
      judul:
        'Peraturan Menteri ATR/Kepala BPN Nomor 12 Tahun 2021 tentang Pertimbangan Teknis Pertanahan',
      pasal: 'Pasal 3',
      pdf_page: 5,
      status_efektif: 'berlaku',
      drive_file_id: '',
      pdf_url: '',
      detail_url: 'https://jdih.atrbpn.go.id/peraturan/detail/1082',
      isi_teks:
        'Pertimbangan Teknis Pertanahan diselenggarakan dalam rangka pemberian persetujuan kesesuaian kegiatan pemanfaatan ruang, penegasan status dan rekomendasi penguasaan tanah, serta pengendalian pemanfaatan ruang sesuai rencana tata ruang.',
    },
    {
      chunk_id: 6239,
      canonical_id: 'PERMEN_ATR:12:2021',
      judul:
        'Peraturan Menteri ATR/Kepala BPN Nomor 12 Tahun 2021 tentang Pertimbangan Teknis Pertanahan',
      pasal: 'Pasal 19',
      pdf_page: 14,
      status_efektif: 'berlaku',
      drive_file_id: '',
      pdf_url: '',
      detail_url: 'https://jdih.atrbpn.go.id/peraturan/detail/1082',
      isi_teks:
        '(1) Penerbitan Pertimbangan Teknis Pertanahan dilaksanakan dalam jangka waktu paling lama 10 (sepuluh) hari kerja terhitung sejak pendaftaran permohonan dinyatakan lengkap dan bukti pembayaran penerimaan negara bukan pajak diterima oleh Kantor Pertanahan.',
    },
  ],
  graph: [
    {
      source: 'PERMEN_ATR:12:2021',
      target: 'PERMEN_ATR:27:2019',
      relation: 'MENCABUT',
      scope: 'penuh',
      evidence:
        'Pasal 35 Permen ATR/BPN 12/2021: Mencabut Permen ATR/BPN Nomor 27 Tahun 2019 tentang Pertimbangan Teknis Pertanahan.',
      depth: 1,
    },
    {
      source: 'PERMEN_ATR:27:2019',
      target: 'PERMEN_ATR:15:2018',
      relation: 'MENCABUT',
      scope: 'penuh',
      evidence:
        'Pasal 28 Permen ATR/BPN 27/2019: Mencabut Permen ATR/BPN Nomor 15 Tahun 2018 tentang Pertimbangan Teknis Pertanahan.',
      depth: 2,
    },
  ],
  graphEdges: [
    {
      source: 'PERMEN_ATR:12:2021',
      target: 'PERMEN_ATR:27:2019',
      relation: 'MENCABUT',
      scope: 'penuh',
      evidence:
        'Pasal 35 Permen ATR/BPN 12/2021: Mencabut Permen ATR/BPN Nomor 27 Tahun 2019 tentang Pertimbangan Teknis Pertanahan.',
      depth: 1,
    },
    {
      source: 'PERMEN_ATR:27:2019',
      target: 'PERMEN_ATR:15:2018',
      relation: 'MENCABUT',
      scope: 'penuh',
      evidence:
        'Pasal 28 Permen ATR/BPN 27/2019: Mencabut Permen ATR/BPN Nomor 15 Tahun 2018 tentang Pertimbangan Teknis Pertanahan.',
      depth: 2,
    },
  ],
};

export function getMockChatResponse(query: string): ChatResponse {
  const normalized = query.toLowerCase();

  if (
    normalized.includes('hgb') ||
    normalized.includes('hpl') ||
    normalized.includes('18/2021') ||
    normalized.includes('18 tahun 2021')
  ) {
    return HGB_HPL_MOCK_RESPONSE;
  }

  if (
    normalized.includes('pertimbangan teknis') ||
    normalized.includes('ptp') ||
    normalized.includes('12/2021')
  ) {
    return PTP_MOCK_RESPONSE;
  }

  if (
    normalized.includes('2 tahun 2015') ||
    normalized.includes('2/2015') ||
    normalized.includes('17/2015') ||
    normalized.includes('masih berlaku')
  ) {
    return PRIMARY_MOCK_RESPONSE;
  }

  return PRIMARY_MOCK_RESPONSE;
}

export function getMockSearchResponse(query: string): SearchResponse {
  const normalized = query.toLowerCase();
  const allSources = [
    ...PRIMARY_MOCK_RESPONSE.sources,
    ...HGB_HPL_MOCK_RESPONSE.sources,
    ...PTP_MOCK_RESPONSE.sources,
  ];
  const allEdges = [
    ...PRIMARY_MOCK_RESPONSE.graphEdges,
    ...HGB_HPL_MOCK_RESPONSE.graphEdges,
    ...PTP_MOCK_RESPONSE.graphEdges,
  ];

  const tokens = normalized.split(/\s+/).filter((t) => t.length >= 2);
  const matchedSources = allSources.filter((src) => {
    const haystack =
      `${src.canonical_id} ${src.judul} ${src.pasal} ${src.isi_teks}`.toLowerCase();
    return tokens.some((token) => haystack.includes(token));
  });

  if (matchedSources.length === 0) {
    return {
      sources: PRIMARY_MOCK_RESPONSE.sources,
      graph: PRIMARY_MOCK_RESPONSE.graph,
      graphEdges: PRIMARY_MOCK_RESPONSE.graphEdges,
    };
  }

  const matchedIds = new Set(matchedSources.map((s) => s.canonical_id));
  const matchedEdges = allEdges.filter(
    (e) => matchedIds.has(e.source) || matchedIds.has(e.target)
  );
  const finalEdges =
    matchedEdges.length > 0 ? matchedEdges : PRIMARY_MOCK_RESPONSE.graphEdges;

  return {
    sources: matchedSources,
    graph: finalEdges,
    graphEdges: finalEdges,
  };
}
