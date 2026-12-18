/**
 * ============================================================
 *  KONFIGURASI APLIKASI — MANAJEMEN PESANAN JASA
 *  (Laundry · Bengkel · Barbershop)
 *
 *  ATURAN PENTING (Apps Script memuat file satu per satu):
 *  - Isi file ini HANYA literal (objek/array/string/angka).
 *  - Jangan memanggil fungsi dari file lain di tingkat atas file.
 * ============================================================
 */

var APP = {
  kode: 'pesananjasa',          // huruf kecil + angka saja. Penanda database & backup di Drive.
  nama: 'Pesanan Jasa',         // nama bawaan (bisa diganti di wizard / Pengaturan)
  tagline: 'Laundry · Bengkel · Barbershop',
  versi: '1.0.0',
  ikon: 'cart',                 // ikon bawaan bila logo belum diunggah (lihat ICON di JsInti)
  tema: { primer: '#3a86c8', latar: '#d6e6f5', mode: 'terang' },
  hero: {
    judul: 'Pesanan jasa mengalir, pelanggan puas',
    lead: 'Catat pesanan masuk, pantau status antre → diproses → selesai, dan buka riwayat servis tiap pelanggan — semua tersimpan rapi di spreadsheet Anda.'
  },
  // Kartu ringkasan di langkah pertama wizard
  fitur: [
    ['Pesanan & status', 'Alur antre, diproses, selesai, dan batal — lengkap dengan riwayat statusnya.'],
    ['Data pelanggan', 'Nama, nomor HP, alamat, plus riwayat servis tiap pelanggan.'],
    ['Bayar DP / lunas', 'Pembayaran bertahap tercatat, sisa tagihan selalu akurat.'],
    ['Siap pakai', 'Opsional: isi data contoh untuk mencoba.']
  ],
  contoh: 'Isi dengan data contoh (5 pelanggan, 6 layanan, 3 tenaga, 8 pesanan)'
};

/**
 * MODUL = tabel master yang otomatis punya halaman daftar + formulir (CRUD).
 * Tipe field: teks, paragraf, angka, uang, tanggal, pilihan, ref, gambar, email, telepon, ya_tidak
 * Opsi field: wajib, unik, maks, min, max, awal, opsi, ref, kunci (hanya diisi saat tambah),
 *             baca (tidak pernah diisi dari formulir), ket (petunjuk), penuh (lebar penuh)
 */
var MODUL = {
  pelanggan: {
    label: 'Pelanggan', tunggal: 'Pelanggan',
    idKolom: 'id_pelanggan', idPrefix: 'PEL', idPad: 4,
    judul: 'nama', tampilan: 'tabel',
    field: [
      { k: 'nama', l: 'Nama pelanggan', t: 'teks', wajib: 1, maks: 100 },
      { k: 'telepon', l: 'Nomor HP / WhatsApp', t: 'telepon', wajib: 1, maks: 20, ket: 'Format 0812… atau 62812… — dipakai untuk tombol Kirim WA.' },
      { k: 'alamat', l: 'Alamat', t: 'teks', maks: 150 },
      { k: 'catatan', l: 'Catatan', t: 'paragraf', penuh: 1, ket: 'Mis. langganan kiloan, bayar bulanan, dsb.' }
    ],
    kolomDaftar: ['nama', 'telepon', 'alamat'],
    cari: ['nama', 'telepon', 'alamat'],
    dipakai: [{ tabel: 'pesanan', kolom: 'id_pelanggan', pesan: 'Pelanggan ini sudah punya riwayat pesanan, jadi tidak bisa dihapus — riwayat servisnya harus tetap utuh. Ubah datanya saja bila perlu.' }]
  },

  layanan: {
    label: 'Layanan', tunggal: 'Layanan',
    idKolom: 'id_layanan', idPrefix: 'LYN', idPad: 3,
    judul: 'nama', sub: 'kategori', gambar: 'foto',
    tampilan: 'kartu',
    field: [
      { k: 'foto', l: 'Foto layanan', t: 'gambar', penuh: 1, ket: 'Opsional. Tampil di kartu dan beranda.' },
      { k: 'nama', l: 'Nama layanan', t: 'teks', wajib: 1, maks: 100, ket: 'Mis. Cuci Kering Setrika, Ganti Oli, Potong Rambut.' },
      { k: 'kategori', l: 'Jenis usaha', t: 'pilihan', opsi: [['laundry', 'Laundry'], ['bengkel', 'Bengkel'], ['barbershop', 'Barbershop'], ['lainnya', 'Lainnya']], awal: 'laundry' },
      { k: 'harga', l: 'Harga', t: 'uang', wajib: 1, min: 0, ket: 'Harga per satuan hitung di bawah.' },
      { k: 'satuan', l: 'Satuan hitung', t: 'pilihan', opsi: [['layanan', 'Per layanan (sekali jadi)'], ['kg', 'Per kilogram'], ['pcs', 'Per item'], ['jam', 'Per jam']], awal: 'layanan' },
      { k: 'durasi_hari', l: 'Lama pengerjaan (hari)', t: 'angka', awal: 1, min: 0, max: 60, ket: 'Dipakai menghitung estimasi selesai pesanan. 0 = hari yang sama.' },
      { k: 'status', l: 'Status', t: 'pilihan', opsi: [['aktif', 'Aktif'], ['nonaktif', 'Nonaktif']], awal: 'aktif', ket: 'Nonaktif = tidak muncul saat membuat pesanan baru.' }
    ],
    cari: ['nama', 'kategori'],
    filter: ['kategori', 'status'],
    dipakai: [{ tabel: 'detail_pesanan', kolom: 'id_layanan', pesan: 'Layanan ini sudah tercatat dalam pesanan. Nonaktifkan saja agar riwayat pesanan tetap utuh.' }]
  },

  tenaga: {
    label: 'Tenaga', tunggal: 'Tenaga',
    idKolom: 'id_tenaga', idPrefix: 'TNG', idPad: 3,
    judul: 'nama', tampilan: 'tabel',
    field: [
      { k: 'nama', l: 'Nama tenaga', t: 'teks', wajib: 1, maks: 80 },
      { k: 'peran', l: 'Peran', t: 'pilihan', opsi: [['teknisi', 'Teknisi'], ['barber', 'Barber'], ['operator', 'Operator (cuci/setrika)'], ['counter', 'Petugas counter']], awal: 'counter' },
      { k: 'telepon', l: 'Nomor HP', t: 'telepon', maks: 20 },
      { k: 'status', l: 'Status', t: 'pilihan', opsi: [['aktif', 'Aktif'], ['nonaktif', 'Nonaktif']], awal: 'aktif' }
    ],
    kolomDaftar: ['nama', 'peran', 'telepon', 'status'],
    cari: ['nama', 'telepon'],
    filter: ['peran', 'status'],
    dipakai: [{ tabel: 'pesanan', kolom: 'id_tenaga', pesan: 'Tenaga ini masih tercatat sebagai penanggung jawab pesanan. Ubah statusnya menjadi Nonaktif saja.' }]
  }
};

/**
 * Tabel tambahan TANPA halaman CRUD otomatis (transaksi, detail, riwayat).
 * Tanda '*' = kolom teks (ID, tanggal, nomor) agar tidak diubah format oleh Sheets.
 */
var SKEMA_EXTRA = {
  pesanan: ['id_pesanan*', 'no_pesanan*', 'tgl_masuk*', 'jam*', 'id_pelanggan*', 'id_tenaga*', 'keluhan', 'estimasi*', 'total', 'dibayar', 'status_bayar', 'status', 'tgl_selesai*', 'petugas', 'catatan', 'dibuat_pada*'],
  detail_pesanan: ['id_detail*', 'id_pesanan*', 'id_layanan*', 'nama_layanan', 'satuan', 'qty', 'harga', 'subtotal'],
  riwayat_status: ['id_riwayat*', 'id_pesanan*', 'dari', 'ke', 'oleh', 'waktu*', 'catatan'],
  pembayaran: ['id_bayar*', 'id_pesanan*', 'tanggal*', 'jumlah', 'metode', 'jenis', 'petugas']
};

/**
 * Pengaturan khusus aplikasi. Tampil di wizard (langkah "Aturan") dan menu Pengaturan > Umum.
 * Tipe: teks, angka, uang, pilihan, ya_tidak
 */
var PENGATURAN_APP = [
  { k: 'estimasi_hari', l: 'Estimasi pengerjaan (hari)', t: 'angka', awal: '2', min: 0, max: 90, ket: 'Dipakai bila layanan tidak punya lama pengerjaan.' },
  { k: 'wajib_lunas', l: 'Wajib lunas sebelum selesai', t: 'pilihan', awal: 'tidak', opsi: [['tidak', 'Tidak — boleh ditandai selesai meski belum lunas'], ['ya', 'Ya — wajib lunas dulu']], ket: 'Bila Ya, pesanan hanya bisa ditandai Selesai setelah pembayaran penuh.' },
  { k: 'nomor_wa', l: 'Nomor WhatsApp toko', t: 'teks', awal: '', maks: 20, ket: 'Format 62812…. Kosongkan bila tidak memakai tombol Kirim WA.' },
  { k: 'satuan_uang', l: 'Awalan mata uang', t: 'teks', awal: 'Rp', maks: 6 }
];

/**
 * Menu atas. [kunci, label, ikon, 'admin' (opsional)]
 * kunci = nama MODUL (halaman CRUD otomatis) atau nama halaman kustom di JsHalaman (App.halaman.<kunci>).
 * 'pengguna' dan 'pengaturan' sudah disediakan inti.
 */
var MENU = [
  ['beranda', 'Beranda', 'home'],
  ['pesanan', 'Pesanan', 'cart'],
  ['pelanggan', 'Pelanggan', 'users'],
  ['layanan', 'Layanan', 'tag'],
  ['riwayat', 'Riwayat Servis', 'book'],
  ['laporan', 'Laporan', 'chart']
];

/**
 * Menu akun: dropdown saat avatar di pojok kanan atas diklik. [kunci, label, ikon, 'admin' (opsional)]
 * Kunci bawaan: 'profil', 'sandi', 'mode', 'keluar'.
 * Halaman yang jarang dibuka (pengguna, pengaturan, tenaga) ditaruh di sini agar menu atas tetap lega.
 */
var MENU_AKUN = [
  ['profil', 'Profil saya', 'user'],
  ['sandi', 'Ganti kata sandi', 'key'],
  ['mode', 'Mode gelap', 'moon'],
  ['-'],
  ['tenaga', 'Tenaga / teknisi', 'shirt'],
  ['pengguna', 'Pengguna', 'users', 'admin'],
  ['pengaturan', 'Pengaturan', 'gear', 'admin'],
  ['-'],
  ['keluar', 'Keluar', 'out']
];
