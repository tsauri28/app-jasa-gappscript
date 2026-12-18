/**
 * Uji domain — Manajemen Pesanan Jasa (Laundry · Bengkel · Barbershop).
 *   node uji_app.js <folder-aplikasi> uji_pesananjasa.js
 *
 * Mencakup: pesanan baru (kepala + detail + riwayat), alur status antre→diproses→selesai,
 * penolakan aturan bisnis (status melompat, jumlah nol, wajib lunas), pembayaran DP/pelunasan
 * beserta sisa tagihannya, pembatalan, riwayat servis per pelanggan, laporan, dan
 * penghapusan pelanggan yang punya riwayat.
 */
module.exports = async ({ api, tok, assert, langkah, ok, tolak }) => {
  const layanan = () => ok(api('data_list', tok, { modul: 'layanan' })).rows.filter(l => l.status !== 'nonaktif');
  const pelanggan = () => ok(api('data_list', tok, { modul: 'pelanggan' })).rows;
  const detail = id => ok(api('pesanan_detail', tok, { id_pesanan: id }));
  const buat = p => ok(api('pesanan_baru', tok, p));

  const LY = layanan(), PL = pelanggan();
  const cuci = LY.find(l => /cuci/i.test(l.nama)) || LY[0];      // layanan kiloan (harga per kg)
  const potong = LY.find(l => /potong/i.test(l.nama)) || LY[1];  // layanan sekali jadi

  await langkah('data contoh tersedia (pelanggan & layanan)', () => {
    assert(PL.length >= 3, 'pelanggan contoh kurang');
    assert(LY.length >= 4, 'layanan contoh kurang');
  });

  await langkah('dashboard: tren 14 hari, KPI, dan layanan favorit', () => {
    const d = ok(api('dashboard', tok, {}));
    assert.strictEqual(d.tren.length, 14, 'tren harus 14 hari');
    assert(d.stats.pelanggan >= 3 && d.stats.antre >= 1, 'stats tidak terisi');
    assert(d.unggulan.length > 0, 'carousel layanan favorit kosong');
    assert(Array.isArray(d.terbaru) && d.terbaru.length > 0, 'pesanan terbaru kosong');
  });

  /* ---------- pesanan baru ---------- */
  let pesanan, total;
  await langkah('pesanan baru: total = qty × harga, status antre, nomor & estimasi terisi', () => {
    const qty = 5;
    total = Math.round(cuci.harga) * qty;
    const r = buat({ id_pelanggan: PL[0].id_pelanggan, items: [{ id_layanan: cuci.id_layanan, qty }], keluhan: 'Baju kerja' });
    pesanan = r.id_pesanan;
    assert(/^PJ-\d{8}-\d{3}$/.test(r.no_pesanan), 'nomor pesanan: ' + r.no_pesanan);
    assert.strictEqual(r.status, 'antre');
    assert.strictEqual(r.total, total, 'total salah');
    assert(/^\d{4}-\d{2}-\d{2}$/.test(r.estimasi), 'estimasi tidak valid');
    const d = detail(r.id_pesanan);
    assert.strictEqual(d.items.length, 1);
    assert.strictEqual(d.items[0].nama_layanan, cuci.nama, 'nama layanan tidak ikut tersimpan');
    assert.strictEqual(d.items[0].subtotal, total);
    assert.strictEqual(d.nama_pelanggan, PL[0].nama, 'nama pelanggan tidak tergabung');
    assert(d.riwayat.length >= 1 && d.riwayat[0].ke === 'antre', 'riwayat status awal tidak tercatat');
  });

  await langkah('pesanan muncul di daftar dengan nama pelanggan & layanan', () => {
    const L = ok(api('pesanan_list', tok, { dari: '', sampai: '' }));
    const o = L.find(x => x.id_pesanan === pesanan);
    assert(o, 'pesanan tidak ada di daftar');
    assert.strictEqual(o.nama_pelanggan, PL[0].nama);
    assert.strictEqual(o.items[0].nama_layanan, cuci.nama);
    assert.strictEqual(o.status_bayar, 'belum');
    assert.strictEqual(o.sisa, total);
  });

  await langkah('pesanan tanpa layanan ditolak', () =>
    tolak(api('pesanan_baru', tok, { id_pelanggan: PL[0].id_pelanggan, items: [] }), /minimal satu layanan/));

  await langkah('jumlah layanan nol ditolak', () =>
    tolak(api('pesanan_baru', tok, { id_pelanggan: PL[0].id_pelanggan, items: [{ id_layanan: cuci.id_layanan, qty: 0 }] }), /lebih dari nol/));

  await langkah('pesanan tanpa pelanggan ditolak', () =>
    tolak(api('pesanan_baru', tok, { id_pelanggan: '', items: [{ id_layanan: cuci.id_layanan, qty: 1 }] }), /Pelanggan/));

  await langkah('tanggal pesanan di masa depan ditolak', () =>
    tolak(api('pesanan_baru', tok, { id_pelanggan: PL[0].id_pelanggan, tgl_masuk: '2999-01-01', items: [{ id_layanan: cuci.id_layanan, qty: 1 }] }), /masa depan/));

  await langkah('layanan nonaktif tidak bisa dipakai', () => {
    const n = ok(api('data_simpan', tok, { modul: 'layanan', data: { nama: 'Layanan Uji Nonaktif', kategori: 'lainnya', harga: 1000, satuan: 'layanan', durasi_hari: 1, status: 'nonaktif' } })).id;
    try {
      tolak(api('pesanan_baru', tok, { id_pelanggan: PL[0].id_pelanggan, items: [{ id_layanan: n, qty: 1 }] }), /nonaktif/);
    } finally {
      ok(api('data_hapus', tok, { modul: 'layanan', id: n }));
    }
  });

  /* ---------- alur status ---------- */
  await langkah('alur status: antre → diproses → selesai (tgl_selesai terisi)', () => {
    ok(api('pesanan_status', tok, { id_pesanan: pesanan, ke: 'diproses' }));
    assert.strictEqual(detail(pesanan).status, 'diproses');
    ok(api('pesanan_status', tok, { id_pesanan: pesanan, ke: 'selesai' }));
    const d = detail(pesanan);
    assert.strictEqual(d.status, 'selesai');
    assert(/^\d{4}-\d{2}-\d{2}$/.test(d.tgl_selesai), 'tgl_selesai tidak terisi');
    assert.strictEqual(d.riwayat.length, 3, 'riwayat status harus 3 baris (antre, diproses, selesai)');
    assert.strictEqual(d.riwayat[0].ke, 'selesai', 'riwayat terbaru di atas');
  });

  await langkah('melompat status ditolak (antre → selesai, selesai → diproses)', () => {
    const p2 = buat({ id_pelanggan: PL[1].id_pelanggan, items: [{ id_layanan: potong.id_layanan, qty: 1 }] }).id_pesanan;
    tolak(api('pesanan_status', tok, { id_pesanan: p2, ke: 'selesai' }), /tidak bisa berubah/);
    ok(api('pesanan_status', tok, { id_pesanan: p2, ke: 'diproses' }));
    ok(api('pesanan_status', tok, { id_pesanan: p2, ke: 'antre' }));          // boleh mundur untuk koreksi
    ok(api('pesanan_status', tok, { id_pesanan: p2, ke: 'batal' }));
    tolak(api('pesanan_status', tok, { id_pesanan: p2, ke: 'diproses' }), /tidak bisa berubah/);
  });

  await langkah('aturan "wajib lunas" menolak penyelesaian sebelum bayar', () => {
    ok(api('pengaturan_simpan', tok, { nilai: { wajib_lunas: 'ya' } }));
    try {
      const p3 = buat({ id_pelanggan: PL[2].id_pelanggan, items: [{ id_layanan: potong.id_layanan, qty: 1 }] });
      ok(api('pesanan_status', tok, { id_pesanan: p3.id_pesanan, ke: 'diproses' }));
      tolak(api('pesanan_status', tok, { id_pesanan: p3.id_pesanan, ke: 'selesai' }), /belum lunas/);
      ok(api('pesanan_bayar', tok, { id_pesanan: p3.id_pesanan, jumlah: p3.total, metode: 'tunai' }));
      ok(api('pesanan_status', tok, { id_pesanan: p3.id_pesanan, ke: 'selesai' }));
      assert.strictEqual(detail(p3.id_pesanan).status, 'selesai');
    } finally {
      ok(api('pengaturan_simpan', tok, { nilai: { wajib_lunas: 'tidak' } }));
    }
  });

  /* ---------- pembayaran ---------- */
  let dp;
  await langkah('bayar DP: status_bayar "dp" dan sisa tagihan benar', () => {
    dp = buat({ id_pelanggan: PL[3].id_pelanggan, items: [{ id_layanan: cuci.id_layanan, qty: 10 }] });
    const r = ok(api('pesanan_bayar', tok, { id_pesanan: dp.id_pesanan, jumlah: 20000, metode: 'transfer' }));
    assert.strictEqual(r.status_bayar, 'dp');
    assert.strictEqual(r.sisa, dp.total - 20000, 'sisa salah');
    assert.strictEqual(r.dibayar, 20000);
  });

  await langkah('bayar nol / melebihi sisa ditolak', () => {
    tolak(api('pesanan_bayar', tok, { id_pesanan: dp.id_pesanan, jumlah: 0 }), /tidak valid/);
    tolak(api('pesanan_bayar', tok, { id_pesanan: dp.id_pesanan, jumlah: dp.total }), /melebihi sisa/);
  });

  await langkah('pelunasan → status_bayar "lunas", sisa 0', () => {
    const r = ok(api('pesanan_bayar', tok, { id_pesanan: dp.id_pesanan, jumlah: dp.total - 20000, metode: 'tunai' }));
    assert.strictEqual(r.status_bayar, 'lunas');
    assert.strictEqual(r.sisa, 0);
    const d = detail(dp.id_pesanan);
    assert.strictEqual(d.pembayaran.length, 2, 'riwayat pembayaran harus 2 baris');
    assert.strictEqual(d.status_bayar, 'lunas');
  });

  await langkah('pesanan batal tidak bisa dibayar dan tidak bisa diubah statusnya', () => {
    const p4 = buat({ id_pelanggan: PL[0].id_pelanggan, items: [{ id_layanan: potong.id_layanan, qty: 1 }] });
    ok(api('pesanan_status', tok, { id_pesanan: p4.id_pesanan, ke: 'batal' }));
    tolak(api('pesanan_bayar', tok, { id_pesanan: p4.id_pesanan, jumlah: 1000 }), /dibatalkan/);
    tolak(api('pesanan_status', tok, { id_pesanan: p4.id_pesanan, ke: 'antre' }), /tidak bisa berubah/);
  });

  /* ---------- riwayat servis ---------- */
  await langkah('riwayat servis: daftar pelanggan + riwayat per pelanggan', () => {
    const daftar = ok(api('riwayat_pelanggan', tok, {})).daftar;
    assert(daftar.length >= 3, 'daftar pelanggan kosong');
    const s = daftar.find(x => x.id_pelanggan === PL[0].id_pelanggan);
    assert(s && s.kunjungan >= 2, 'jumlah kunjungan pelanggan 1 salah');
    assert(s.total > 0, 'total belanja pelanggan 1 nol');
    const r = ok(api('riwayat_pelanggan', tok, { id_pelanggan: PL[0].id_pelanggan }));
    assert.strictEqual(r.pelanggan.nama, PL[0].nama);
    assert(r.riwayat.length >= 2, 'riwayat servis kosong');
    assert(r.riwayat.every(x => Array.isArray(x.riwayat) && x.riwayat.length >= 1), 'riwayat status tiap pesanan kosong');
    assert(r.ringkas.kunjungan >= 2 && r.ringkas.terakhir, 'ringkasan riwayat tidak terisi');
  });

  await langkah('pelanggan dengan riwayat pesanan tidak bisa dihapus', () =>
    tolak(api('data_hapus', tok, { modul: 'pelanggan', id: PL[0].id_pelanggan }), /riwayat/));

  /* ---------- laporan ---------- */
  await langkah('laporan: pesanan, rekap layanan, pemasukan, dan belum lunas terhitung', () => {
    const l = ok(api('laporan', tok, { dari: '2000-01-01', sampai: '2999-12-31' }));
    assert(l.total.pesanan >= 4, 'jumlah pesanan laporan terlalu kecil: ' + l.total.pesanan);
    assert(l.layanan.length >= 2, 'rekap layanan kosong');
    assert(l.harian.length >= 1, 'grafik harian kosong');
    const rc = l.layanan.find(x => x.id_layanan === cuci.id_layanan);
    assert(rc && rc.qty > 0 && rc.omzet > 0, 'rekap layanan cuci tidak terhitung');
    assert.strictEqual(l.total.omzet, l.harian.reduce((a, h) => a + h.omzet, 0), 'pemasukan harian ≠ total');
    assert(Array.isArray(l.belum_lunas), 'daftar belum lunas tidak dikirim');
    const semua = ok(api('pesanan_list', tok, { dari: '', sampai: '' }));
    const belumBayar = semua.filter(o => o.status !== 'batal' && o.sisa > 0);
    assert.strictEqual(l.total.belum_lunas, belumBayar.length, 'hitungan belum lunas tidak konsisten');
    assert(l.belum_lunas.every(x => x.sisa > 0), 'daftar belum lunas berisi pesanan lunas');
  });

  await langkah('dashboard ikut terupdate setelah pesanan & pembayaran baru', () => {
    const d = ok(api('dashboard', tok, {}));
    assert(d.stats.pesanan_hari >= 1, 'pesanan hari ini nol');
    assert(d.stats.pendapatan_bulan > 0, 'pendapatan bulan ini nol');
    assert(d.tren.length === 14);
  });
};
