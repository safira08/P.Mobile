/**
 * =========================================================================
 * DATA MATA KULIAH TERSTRUKTUR SEMESTER 1–8 + INFO DOSEN & PENGALAMAN KULIAH
 * =========================================================================
 * Mendukung fitur utama SIMAK:
 * - Cari Mata Kuliah per Semester (1–8)
 * - Info Dosen Pengampu & Pengalaman Mahasiswa
 * - Alur: Cari MK -> Detail Mata Kuliah -> Detail Catatan -> Baca PDF
 * =========================================================================
 */

export interface CourseExperience {
  id: string;
  studentName: string;
  angkatan: string;
  rating: number;
  comment: string;
  tips: string;
}

export interface CourseInfo {
  code: string;
  name: string;
  semester: number; // 1 - 8
  credits: number;
  lecturer: string;
  count: number;
  minPrice: number;
  level: string;
  overview: string;
  experiences: CourseExperience[];
}

export const SEMESTER_FILTERS: number[] = [1, 2, 3, 4, 5, 6, 7, 8];

export const INITIAL_COURSES_LIST: CourseInfo[] = [
  {
    code: 'IF-101',
    name: 'Algoritma & Pemrograman Dasar',
    semester: 1,
    credits: 4,
    lecturer: 'Dr. Budi Santoso, M.Kom.',
    count: 10,
    minPrice: 10000,
    level: 'Dasar (Termurah)',
    overview: 'Pengenalan logika pemrograman, percabangan, perulangan, fungsi, array, dan dasar pemecahan masalah.',
    experiences: [
      {
        id: 'exp-101-1',
        studentName: 'Nadia Putri',
        angkatan: '2023',
        rating: 5,
        comment: 'Penjelasan dosen sangat runtut dari flowchart sampai koding. Praktikum mingguan sangat membantu untuk UTS.',
        tips: 'Sering latihan trace loop di kertas sebelum ujian tulis.',
      },
    ],
  },
  {
    code: 'MT-102',
    name: 'Matematika Diskrit',
    semester: 2,
    credits: 3,
    lecturer: 'Dra. Siti Rahmawati, M.Si.',
    count: 8,
    minPrice: 10000,
    level: 'Dasar',
    overview: 'Logika proposisi, himpunan, relasi, fungsi, induksi matematika, kombinatorika, dan teori graf.',
    experiences: [
      {
        id: 'exp-102-1',
        studentName: 'Raka Pratama',
        angkatan: '2023',
        rating: 5,
        comment: 'Materi graf dan induksi sering keluar dengan pola soal mirip latihan kelas.',
        tips: 'Kumpulkan bank soal tahun lalu dan pahami langkah pembuktian induksi.',
      },
    ],
  },
  {
    code: 'CS-201',
    name: 'Struktur Data & Algoritma',
    semester: 3,
    credits: 4,
    lecturer: 'Ir. Hendra Wijaya, M.T.',
    count: 14,
    minPrice: 25000,
    level: 'Sulit',
    overview: 'Linked List, Stack, Queue, Binary Search Tree, AVL Tree, Heap, Hashing, dan Graph Traversal (DFS/BFS).',
    experiences: [
      {
        id: 'exp-201-1',
        studentName: 'Martin Kusuma',
        angkatan: '2022',
        rating: 5,
        comment: 'Mata kuliah paling menantang tapi seru. Pak Hendra sangat detail menilai kompleksitas Big-O.',
        tips: 'Pahami rotasi AVL Tree (LL, RR, LR, RL) dan simulasi Dijkstra dengan gambar.',
      },
      {
        id: 'exp-201-2',
        studentName: 'Alya Nabila',
        angkatan: '2023',
        rating: 4,
        comment: 'Tugas praktikumnya cukup padat, tapi sangat kepakai saat wawancara magang.',
        tips: 'Jangan menunda modul praktikum karena soal responsi diambil dari sana.',
      },
    ],
  },
  {
    code: 'BD-103',
    name: 'Basis Data Terdistribusi',
    semester: 3,
    credits: 3,
    lecturer: 'Yusuf Arifin, S.Kom., M.Cs.',
    count: 8,
    minPrice: 15000,
    level: 'Menengah',
    overview: 'Perancangan ERD, normalisasi 1NF–BCNF, SQL lanjutan, indexing, transaksi ACID, dan replikasi basis data.',
    experiences: [
      {
        id: 'exp-103-1',
        studentName: 'Dimas Aditya',
        angkatan: '2023',
        rating: 5,
        comment: 'Studi kasus ERD kampus langsung relevan dengan proyek akhir. Dosen ramah saat konsultasi.',
        tips: 'Latih query JOIN, GROUP BY, dan subquery untuk ujian praktik.',
      },
    ],
  },
  {
    code: 'CS-302',
    name: 'Pemrograman Mobile',
    semester: 4,
    credits: 3,
    lecturer: 'Galih Wasis Wicaksono, S.Kom., M.Cs.',
    count: 11,
    minPrice: 10000,
    level: 'Dasar (Termurah)',
    overview: 'Pengembangan aplikasi cross-platform dengan React Native & Expo: navigasi, REST API, LBS, notifikasi, state management, dan optimasi performa.',
    experiences: [
      {
        id: 'exp-302-1',
        studentName: 'Safira',
        angkatan: '2024',
        rating: 5,
        comment: 'Tiap minggu langsung praktik sprint aplikasi nyata sampai siap production build.',
        tips: 'Selalu rapikan commit Git per sprint dan uji langsung di perangkat fisik.',
      },
    ],
  },
  {
    code: 'IF-204',
    name: 'Jaringan Komputer',
    semester: 4,
    credits: 3,
    lecturer: 'Agus Eko Minarno, S.Kom., M.Kom.',
    count: 11,
    minPrice: 15000,
    level: 'Menengah',
    overview: 'Model OSI/TCP-IP, subnetting CIDR & VLSM, routing statis/dinamis, VLAN, dan simulasi Cisco Packet Tracer.',
    experiences: [
      {
        id: 'exp-204-1',
        studentName: 'Fajar Hidayat',
        angkatan: '2023',
        rating: 5,
        comment: 'Kalau sudah paham pola tabel subnetting cepat, ujian subnetting bisa kelar kurang dari 15 menit.',
        tips: 'Hafalkan blok subnet /24 sampai /30 dan biasakan CLI switch/router Cisco.',
      },
    ],
  },
  {
    code: 'CS-206',
    name: 'Sistem Operasi',
    semester: 4,
    credits: 3,
    lecturer: 'Dr. Eko Budi Cahyono, M.T.',
    count: 9,
    minPrice: 25000,
    level: 'Sulit',
    overview: 'Manajemen proses, thread, CPU scheduling, sinkronisasi, deadlock, virtual memory, dan sistem berkas.',
    experiences: [
      {
        id: 'exp-206-1',
        studentName: 'Bagas Prakoso',
        angkatan: '2022',
        rating: 4,
        comment: 'Perhitungan Gantt chart Round Robin dan Banker Algorithm wajib teliti.',
        tips: 'Buat catatan rumus waiting time dan turnaround time untuk tiap algoritma.',
      },
    ],
  },
  {
    code: 'AI-401',
    name: 'Kecerdasan Buatan',
    semester: 5,
    credits: 3,
    lecturer: 'Prof. Dr. Ilyas Nuryasin, M.Kom.',
    count: 7,
    minPrice: 35000,
    level: 'Eksklusif',
    overview: 'Pencarian heuristik, logika fuzzy, supervised learning, neural network, CNN, dan evaluasi model AI.',
    experiences: [
      {
        id: 'exp-401-1',
        studentName: 'Laila Rahma',
        angkatan: '2022',
        rating: 5,
        comment: 'Materi sangat up-to-date dengan praktik PyTorch dan studi kasus klasifikasi citra.',
        tips: 'Pahami konsep loss function, backpropagation, dan confusion matrix.',
      },
    ],
  },
  {
    code: 'SE-305',
    name: 'Rekayasa Perangkat Lunak',
    semester: 5,
    credits: 3,
    lecturer: 'Christian Sri Kusuma Aditya, S.Kom., M.Kom.',
    count: 9,
    minPrice: 10000,
    level: 'Dasar',
    overview: 'SDLC, Agile Scrum, analisis kebutuhan SRS, pemodelan UML (Use Case, Sequence, Class), dan pengujian perangkat lunak.',
    experiences: [
      {
        id: 'exp-305-1',
        studentName: 'Tari Wulandari',
        angkatan: '2023',
        rating: 5,
        comment: 'Sangat membantu menyusun dokumentasi proyek tim dan kerja kolaboratif.',
        tips: 'Pastikan relasi antar diagram Use Case, Sequence, dan Class konsisten.',
      },
    ],
  },
  {
    code: 'IF-301',
    name: 'Pemrograman Web',
    semester: 5,
    credits: 3,
    lecturer: 'Maskur, S.Kom., M.Kom.',
    count: 10,
    minPrice: 15000,
    level: 'Menengah',
    overview: 'Arsitektur web modern, frontend interaktif, REST API, autentikasi JWT, dan integrasi database.',
    experiences: [
      {
        id: 'exp-301-1',
        studentName: 'Gilang Ramadhan',
        angkatan: '2023',
        rating: 5,
        comment: 'Fokus praktik langsung membangun aplikasi web fullstack dari nol.',
        tips: 'Pahami HTTP status code, CORS, dan alur token autentikasi.',
      },
    ],
  },
  {
    code: 'IF-405',
    name: 'Keamanan Informasi',
    semester: 6,
    credits: 3,
    lecturer: 'Dr. Wahyu Andhyka Kusuma, M.Kom.',
    count: 8,
    minPrice: 35000,
    level: 'Eksklusif',
    overview: 'Kriptografi simetris & asimetris (AES, RSA), TLS/HTTPS, digital signature, dan mitigasi OWASP Top 10.',
    experiences: [
      {
        id: 'exp-405-1',
        studentName: 'Kevin Saputra',
        angkatan: '2022',
        rating: 5,
        comment: 'Banyak studi kasus audit keamanan aplikasi nyata yang membuka wawasan.',
        tips: 'Pahami perbedaan hashing vs enkripsi serta simulasi serangan XSS/SQLi.',
      },
    ],
  },
  {
    code: 'IF-408',
    name: 'Komputasi Awan',
    semester: 6,
    credits: 3,
    lecturer: 'Hardianto Wibowo, S.Kom., M.T.',
    count: 7,
    minPrice: 25000,
    level: 'Sulit',
    overview: 'Virtualisasi, Docker container, orkestrasi Kubernetes, CI/CD pipeline, dan monitoring layanan cloud.',
    experiences: [
      {
        id: 'exp-408-1',
        studentName: 'Rizky Maulana',
        angkatan: '2022',
        rating: 5,
        comment: 'Seru karena langsung deploy layanan dengan Docker Compose dan CI/CD.',
        tips: 'Biasakan membaca log container dan menulis Dockerfile multi-stage yang ringan.',
      },
    ],
  },
  {
    code: 'IF-412',
    name: 'Metodologi Penelitian & Proposal',
    semester: 7,
    credits: 2,
    lecturer: 'Dr. Gita Indah Marthasari, S.Kom., M.Kom.',
    count: 6,
    minPrice: 10000,
    level: 'Dasar',
    overview: 'Perumusan masalah ilmiah, kajian pustaka terstruktur, desain eksperimen, dan penulisan proposal skripsi.',
    experiences: [
      {
        id: 'exp-412-1',
        studentName: 'Anisa Fitri',
        angkatan: '2021',
        rating: 5,
        comment: 'Sangat terbantu menentukan topik skripsi yang terukur sejak awal semester 7.',
        tips: 'Gunakan Zotero/Mendeley sejak awal mencari jurnal referensi.',
      },
    ],
  },
  {
    code: 'IF-499',
    name: 'Tugas Akhir / Skripsi',
    semester: 8,
    credits: 6,
    lecturer: 'Tim Dosen Pembimbing Informatika UMM',
    count: 5,
    minPrice: 15000,
    level: 'Menengah',
    overview: 'Panduan penyusunan laporan akhir, pengujian sistem, publikasi artikel ilmiah, dan persiapan sidang akhir.',
    experiences: [
      {
        id: 'exp-499-1',
        studentName: 'Dinda Permata',
        angkatan: '2021',
        rating: 5,
        comment: 'Template bab 1–5 dan checklist sidang sangat menghemat waktu revisi.',
        tips: 'Jadwalkan bimbingan rutin tiap minggu dan siapkan demo sistem cadangan.',
      },
    ],
  },
];
