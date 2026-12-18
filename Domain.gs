/**
 * ============================================================
 *  LOGIKA DOMAIN — Manajemen Pesanan Jasa (Laundry · Bengkel · Barbershop)
 *  - HANDLER_DOMAIN : aksi API tambahan (dashboard, pesanan, pembayaran, riwayat, laporan)
 *  - HOOK           : kait sebelum/sesudah simpan & hapus untuk MODUL generik
 *  - isiContoh()    : data contoh untuk wizard
 *  Semua handler menerima (p, s): p = parameter dari UI, s = sesi {u, n, r}.
 *  Tandai tulis:1 untuk aksi yang mengubah data (dikunci LockService).
 * ============================================================
 */

var HANDLER_DOMAIN = {
  dashboard:         { fn: aksiDashboard_ },
  pesanan_list:      { fn: aksiPesananList_ },
  pesanan_detail:    { fn: aksiPesananDetail_ },
  pesanan_baru:      { fn: aksiPesananBaru_, tulis: 1 },
  pesanan_status:    { fn: aksiPesananStatus_, tulis: 1 },
  pesanan_bayar:     { fn: aksiPesananBayar_, tulis: 1 },
  riwayat_pelanggan: { fn: aksiRiwayatPelanggan_ },
  laporan:           { fn: aksiLaporan_ }
};

var HOOK = {};

/** Alur status pengerjaan pesanan. antre → diproses → selesai (+batal kapan pun sebelum selesai). */
var ALUR_STATUS = {
  antre:    ['diproses', 'batal'],
  diproses: ['antre', 'selesai', 'batal'],
  selesai:  [],
  batal:    []
};
var LABEL_STATUS = { antre: 'Antre', diproses: 'Diproses', selesai: 'Selesai', batal: 'Batal' };
var LABEL_BAYAR = { belum: 'Belum bayar', dp: 'DP', lunas: 'Lunas' };
var METODE_BAYAR = ['tunai', 'qris', 'transfer', 'debit'];

/* ============================================================
 *  Util domain
 * ============================================================ */
function peta_(t, k) {
  var o = {};
  all_(t).forEach(function (r) { o[String(r[k])] = r; });
  return o;
}

function statusBayar_(total, dibayar) {
  total = num_(total); dibayar = num_(dibayar);
  return dibayar <= 0 ? 'belum' : dibayar < total ? 'dp' : 'lunas';
}

/** Catat satu perubahan status ke sheet riwayat_status. */
function catatStatus_(idPesanan, dari, ke, oleh, catatan) {
  insert_('riwayat_status', {
    id_riwayat: nextId_('riwayat_status', 'id_riwayat', 'RS', 7).make(1),
    id_pesanan: idPesanan, dari: String(dari || ''), ke: String(ke || ''),
    oleh: String(oleh || ''), waktu: sekarang_(), catatan: String(catatan || '').slice(0, 200)
  });
}

/**
 * Gabungkan kepala pesanan + detail + pelanggan + tenaga + pembayaran (+ riwayat status bila diminta).
 * Mengembalikan objek polos (tanpa Date).
 */
function gabungPesanan_(filter, denganRiwayat) {
  var P = peta_('pelanggan', 'id_pelanggan'), T = peta_('tenaga', 'id_tenaga');
  var byP = {}, byB = {}, byR = {};
  all_('detail_pesanan').forEach(function (d) { (byP[String(d.id_pesanan)] = byP[String(d.id_pesanan)] || []).push(d); });
  all_('pembayaran').forEach(function (b) { (byB[String(b.id_pesanan)] = byB[String(b.id_pesanan)] || []).push(b); });
  all_('riwayat_status').forEach(function (r) { (byR[String(r.id_pesanan)] = byR[String(r.id_pesanan)] || []).push(r); });
  var today = hariIni_();

  return all_('pesanan').filter(filter || function () { return true; }).map(function (o) {
    var id = String(o.id_pesanan), pel = P[String(o.id_pelanggan)] || {}, tn = T[String(o.id_tenaga)] || {};
    var out = {
      id_pesanan: id,
      no_pesanan: String(o.no_pesanan || id),
      tgl_masuk: String(o.tgl_masuk || ''),
      jam: String(o.jam || ''),
      estimasi: String(o.estimasi || ''),
      tgl_selesai: String(o.tgl_selesai || ''),
      status: String(o.status || 'antre'),
      keluhan: String(o.keluhan || ''),
      catatan: String(o.catatan || ''),
      petugas: String(o.petugas || ''),
      id_pelanggan: String(o.id_pelanggan || ''),
      nama_pelanggan: pel.nama || '(pelanggan dihapus)',
      telepon: pel.telepon || '',
      id_tenaga: String(o.id_tenaga || ''),
      nama_tenaga: tn.nama || '',
      total: num_(o.total),
      dibayar: num_(o.dibayar),
      items: (byP[id] || []).map(function (d) {
        return {
          id_layanan: String(d.id_layanan || ''), nama_layanan: String(d.nama_layanan || ''),
          satuan: String(d.satuan || ''), qty: num_(d.qty), harga: num_(d.harga), subtotal: num_(d.subtotal)
        };
      }),
      pembayaran: (byB[id] || []).map(function (b) {
        return {
          id_bayar: String(b.id_bayar || ''), tanggal: String(b.tanggal || ''), jumlah: num_(b.jumlah),
          metode: String(b.metode || ''), jenis: String(b.jenis || ''), petugas: String(b.petugas || '')
        };
      }).sort(function (a, b) { return a.id_bayar < b.id_bayar ? -1 : 1; })
    };
    out.label_status = LABEL_STATUS[out.status] || out.status;
    out.status_bayar = statusBayar_(out.total, out.dibayar);
    out.label_bayar = LABEL_BAYAR[out.status_bayar] || out.status_bayar;
    out.sisa = out.total - out.dibayar;
    out.jumlah_item = sum_(out.items, function (x) { return x.qty; });
    out.terlambat = !!out.estimasi && out.estimasi < today && out.status !== 'selesai' && out.status !== 'batal';
    if (denganRiwayat) {
      out.riwayat = (byR[id] || []).map(function (r) {
        return {
          id_riwayat: String(r.id_riwayat || ''), dari: String(r.dari || ''), ke: String(r.ke || ''),
          dari_label: LABEL_STATUS[String(r.dari)] || (r.dari ? String(r.dari) : 'Baru'),
          ke_label: LABEL_STATUS[String(r.ke)] || String(r.ke || ''),
          oleh: String(r.oleh || ''), waktu: String(r.waktu || ''), catatan: String(r.catatan || '')
        };
      }).sort(function (a, b) { return a.waktu < b.waktu ? 1 : a.waktu > b.waktu ? -1 : (a.id_riwayat < b.id_riwayat ? 1 : -1); });
    }
    return out;
  });
}

function urutPesanan_(rows) {
  return rows.sort(function (a, b) {
    if (a.tgl_masuk !== b.tgl_masuk) return a.tgl_masuk < b.tgl_masuk ? 1 : -1;
    return a.no_pesanan < b.no_pesanan ? 1 : -1;
  });
}

function cariPesanan_(id) {
  return all_('pesanan').filter(function (x) { return String(x.id_pesanan) === String(id); })[0] || null;
}

/* ============================================================
 *  Daftar & detail pesanan
 * ============================================================ */
function aksiPesananList_(p, s) {
  var dari = String(p.dari || ''), sampai = String(p.sampai || '');
  var rows = gabungPesanan_(function (o) {
    return (!dari || o.tgl_masuk >= dari) && (!sampai || o.tgl_masuk <= sampai);
  });
  return urutPesanan_(rows).slice(0, 500);
}

function aksiPesananDetail_(p, s) {
  var id = String(p.id_pesanan || '');
  if (!id) return null;
  var rows = gabungPesanan_(function (o) { return o.id_pesanan === id; }, true);
  return rows[0] || null;
}

/* ============================================================
 *  Pesanan baru (kepala + detail + riwayat status)
 * ============================================================ */
function aksiPesananBaru_(p, s) {
  var cfg = cfg_(), today = hariIni_();
  var tgl = String(p.tgl_masuk || today);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tgl)) throw new Error('Tanggal pesanan tidak valid.');
  if (tgl > today) throw new Error('Tanggal pesanan tidak boleh di masa depan.');

  var pel = all_('pelanggan').filter(function (r) { return String(r.id_pelanggan) === String(p.id_pelanggan); })[0];
  if (!pel) throw new Error('Pelanggan belum dipilih. Tambahkan pelanggan dulu lewat menu Pelanggan.');

  var items = (p.items || []).filter(function (x) { return x && x.id_layanan; });
  if (!items.length) throw new Error('Tambahkan minimal satu layanan.');

  // gabungkan layanan yang sama
  var qty = {};
  items.forEach(function (x) {
    var q = Number(x.qty);
    qty[String(x.id_layanan)] = (qty[String(x.id_layanan)] || 0) + (isFinite(q) ? q : 0);
  });

  var L = peta_('layanan', 'id_layanan'), detail = [], total = 0, durasi = 0;
  Object.keys(qty).forEach(function (id) {
    var ly = L[id];
    if (!ly) throw new Error('Layanan tidak ditemukan. Muat ulang halaman lalu coba lagi.');
    if (String(ly.status) === 'nonaktif') throw new Error('Layanan "' + ly.nama + '" sedang nonaktif.');
    var q = qty[id];
    if (!(q > 0)) throw new Error('Jumlah untuk "' + ly.nama + '" harus lebih dari nol.');
    var harga = Math.max(0, Math.round(num_(ly.harga))), sub = Math.round(harga * q);
    detail.push({
      id_layanan: id, nama_layanan: String(ly.nama), satuan: String(ly.satuan || 'layanan'),
      qty: q, harga: harga, subtotal: sub
    });
    total += sub;
    durasi = Math.max(durasi, num_(ly.durasi_hari));
  });
  if (!total) throw new Error('Total pesanan masih nol. Periksa harga layanan.');
  if (!(durasi > 0)) durasi = num_(cfg.estimasi_hari);

  var estimasi = String(p.estimasi || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(estimasi) || estimasi < tgl) estimasi = tambahHari_(tgl, durasi);

  // nomor pesanan tampilan: PJ-YYYYMMDD-001 (berurutan per hari)
  var adaNo = {};
  all_('pesanan').forEach(function (o) { adaNo[String(o.no_pesanan)] = 1; });
  var urut = all_('pesanan').filter(function (o) { return o.tgl_masuk === tgl; }).length + 1, no;
  do { no = 'PJ-' + tgl.replace(/-/g, '') + '-' + ('000' + urut).slice(-3); urut++; } while (adaNo[no]);

  var id = nextId_('pesanan', 'id_pesanan', 'PSN', 6).make(1);
  insert_('pesanan', {
    id_pesanan: id, no_pesanan: no, tgl_masuk: tgl, jam: Utilities.formatDate(new Date(), TZ, 'HH:mm'),
    id_pelanggan: String(p.id_pelanggan), id_tenaga: String(p.id_tenaga || ''),
    keluhan: String(p.keluhan || '').trim().slice(0, 500),
    estimasi: estimasi, total: total, dibayar: 0, status_bayar: 'belum', status: 'antre',
    tgl_selesai: '', petugas: s.u, catatan: String(p.catatan || '').trim().slice(0, 300),
    dibuat_pada: sekarang_()
  });
  var gen = nextId_('detail_pesanan', 'id_detail', 'DP', 7);
  insertMany_('detail_pesanan', detail.map(function (d, i) {
    d.id_detail = gen.make(i + 1); d.id_pesanan = id; return d;
  }));
  catatStatus_(id, '', 'antre', s.u, 'Pesanan diterima');
  log_(s.u, 'pesanan_baru', no + ' · ' + pel.nama + ' · ' + total);
  return { id_pesanan: id, no_pesanan: no, total: total, dibayar: 0, status: 'antre', estimasi: estimasi, items: detail };
}

/* ============================================================
 *  Ubah status pengerjaan (pola workflow)
 * ============================================================ */
function aksiPesananStatus_(p, s) {
  var o = cariPesanan_(p.id_pesanan);
  if (!o) throw new Error('Pesanan tidak ditemukan.');
  var ke = String(p.ke || ''), boleh = ALUR_STATUS[String(o.status)] || [];
  if (boleh.indexOf(ke) < 0) {
    throw new Error('Status "' + (LABEL_STATUS[o.status] || o.status) + '" tidak bisa berubah menjadi "' + (LABEL_STATUS[ke] || ke) + '".');
  }
  if (ke === 'selesai' && cfg_().wajib_lunas === 'ya' && num_(o.total) > num_(o.dibayar)) {
    throw new Error('Pesanan belum lunas (sisa ' + (num_(o.total) - num_(o.dibayar)) + '). Catat pembayaran dulu sebelum menandai selesai.');
  }
  var patch = { status: ke, tgl_selesai: ke === 'selesai' ? hariIni_() : '' };
  update_('pesanan', 'id_pesanan', String(o.id_pesanan), patch);
  catatStatus_(String(o.id_pesanan), o.status, ke, s.u, p.catatan || (ke === 'batal' ? 'Dibatalkan' : ''));
  log_(s.u, 'pesanan_status', String(o.no_pesanan) + ' → ' + ke);
  return { id_pesanan: String(o.id_pesanan), status: ke, tgl_selesai: patch.tgl_selesai };
}

/* ============================================================
 *  Pembayaran (DP / pelunasan)
 * ============================================================ */
function aksiPesananBayar_(p, s) {
  var o = cariPesanan_(p.id_pesanan);
  if (!o) throw new Error('Pesanan tidak ditemukan.');
  if (String(o.status) === 'batal') throw new Error('Pesanan yang dibatalkan tidak bisa dibayar.');
  var id = String(o.id_pesanan);
  var sudah = sum_(all_('pembayaran').filter(function (b) { return String(b.id_pesanan) === id; }), function (b) { return num_(b.jumlah); });
  var total = num_(o.total), sisa = total - sudah;
  var j = Math.round(num_(p.jumlah));
  if (!(j > 0)) throw new Error('Jumlah pembayaran tidak valid.');
  if (j > sisa) throw new Error('Jumlah melebihi sisa tagihan (' + sisa + ').');
  var metode = METODE_BAYAR.indexOf(String(p.metode)) >= 0 ? String(p.metode) : 'tunai';

  insert_('pembayaran', {
    id_bayar: nextId_('pembayaran', 'id_bayar', 'BYR', 6).make(1),
    id_pesanan: id, tanggal: hariIni_(), jumlah: j, metode: metode,
    jenis: sudah ? 'pelunasan' : 'dp', petugas: s.u
  });
  var baru = sudah + j, sb = statusBayar_(total, baru);
  update_('pesanan', 'id_pesanan', id, { dibayar: baru, status_bayar: sb });
  log_(s.u, 'pesanan_bayar', String(o.no_pesanan) + ' · ' + j + ' (' + sb + ')');
  return { id_pesanan: id, dibayar: baru, sisa: total - baru, status_bayar: sb };
}

/* ============================================================
 *  Riwayat servis per pelanggan
 * ============================================================ */
function aksiRiwayatPelanggan_(p, s) {
  var P = all_('pelanggan');

  if (p.id_pelanggan) {
    var id = String(p.id_pelanggan);
    var pel = P.filter(function (r) { return String(r.id_pelanggan) === id; })[0];
    if (!pel) throw new Error('Pelanggan tidak ditemukan.');
    var rows = urutPesanan_(gabungPesanan_(function (o) { return o.id_pelanggan === id; }, true));
    var aktif = rows.filter(function (r) { return r.status !== 'batal'; });
    return {
      pelanggan: { id_pelanggan: id, nama: pel.nama, telepon: pel.telepon || '', alamat: pel.alamat || '', catatan: pel.catatan || '' },
      ringkas: {
        kunjungan: aktif.length,
        total: sum_(aktif, function (r) { return r.total; }),
        dibayar: sum_(aktif, function (r) { return r.dibayar; }),
        terakhir: aktif.length ? aktif[0].tgl_masuk : ''
      },
      riwayat: rows
    };
  }

  // tanpa pilihan: daftar semua pelanggan + ringkas riwayatnya
  var byP = {};
  gabungPesanan_(function (o) { return o.status !== 'batal'; }).forEach(function (o) {
    var r = byP[o.id_pelanggan] = byP[o.id_pelanggan] || { kunjungan: 0, total: 0, terakhir: '' };
    r.kunjungan++; r.total += o.total;
    if (o.tgl_masuk > r.terakhir) r.terakhir = o.tgl_masuk;
  });
  return {
    daftar: P.map(function (r) {
      var k = byP[String(r.id_pelanggan)] || {};
      return {
        id_pelanggan: String(r.id_pelanggan), nama: r.nama, telepon: r.telepon || '', alamat: r.alamat || '',
        kunjungan: k.kunjungan || 0, total: k.total || 0, terakhir: k.terakhir || ''
      };
    }).sort(function (a, b) {
      if (a.terakhir !== b.terakhir) return a.terakhir < b.terakhir ? 1 : -1;
      return b.kunjungan - a.kunjungan || (a.nama < b.nama ? -1 : 1);
    })
  };
}

/* ============================================================
 *  Dashboard beranda
 * ============================================================ */
function aksiDashboard_(p, s) {
  var today = hariIni_(), bulan = today.slice(0, 7);
  var semua = gabungPesanan_(function (o) { return o.status !== 'batal'; });

  // tren 14 hari: pesanan masuk vs selesai
  var tren = [], peta = {};
  for (var i = 13; i >= 0; i--) { var d = tambahHari_(today, -i); peta[d] = { tgl: d, masuk: 0, selesai: 0 }; tren.push(peta[d]); }
  semua.forEach(function (o) {
    if (peta[o.tgl_masuk]) peta[o.tgl_masuk].masuk++;
    if (o.tgl_selesai && peta[o.tgl_selesai]) peta[o.tgl_selesai].selesai++;
  });

  // pendapatan bulan ini (dari pembayaran, pesanan batal diabaikan)
  var idAktif = {}; semua.forEach(function (o) { idAktif[o.id_pesanan] = 1; });
  var pendapatanBulan = 0;
  all_('pembayaran').forEach(function (b) {
    if (idAktif[String(b.id_pesanan)] && String(b.tanggal).slice(0, 7) === bulan) pendapatanBulan += num_(b.jumlah);
  });

  var belumLunas = semua.filter(function (o) { return o.sisa > 0; });
  var terlambat = semua.filter(function (o) { return o.terlambat; })
    .sort(function (a, b) { return a.estimasi < b.estimasi ? -1 : a.estimasi > b.estimasi ? 1 : 0; });

  // layanan favorit 30 hari (untuk carousel)
  var batas = tambahHari_(today, -30), idFav = {}, per = {};
  semua.forEach(function (o) { if (o.tgl_masuk >= batas) idFav[o.id_pesanan] = 1; });
  all_('detail_pesanan').forEach(function (d) {
    if (!idFav[String(d.id_pesanan)]) return;
    var r = per[String(d.id_layanan)] = per[String(d.id_layanan)] || { qty: 0, omzet: 0 };
    r.qty += num_(d.qty); r.omzet += num_(d.subtotal);
  });
  var L = peta_('layanan', 'id_layanan');
  var unggulan = Object.keys(per).map(function (id) {
    var ly = L[id] || {};
    return Object.assign({}, ly, { id_layanan: id, fav_qty: per[id].qty, fav_omzet: per[id].omzet });
  }).sort(function (a, b) { return b.fav_omzet - a.fav_omzet; }).slice(0, 10);
  if (!unggulan.length) {
    unggulan = all_('layanan').filter(function (ly) { return String(ly.status) !== 'nonaktif'; }).slice(0, 8);
  }

  var terbaru = urutPesanan_(gabungPesanan_(function () { return true; })).slice(0, 6);

  return {
    stats: {
      pesanan_hari: semua.filter(function (o) { return o.tgl_masuk === today; }).length,
      antre: semua.filter(function (o) { return o.status === 'antre'; }).length,
      diproses: semua.filter(function (o) { return o.status === 'diproses'; }).length,
      selesai_bulan: semua.filter(function (o) { return o.status === 'selesai' && o.tgl_selesai.slice(0, 7) === bulan; }).length,
      pendapatan_bulan: pendapatanBulan,
      belum_lunas: belumLunas.length,
      belum_lunas_nilai: sum_(belumLunas, function (o) { return o.sisa; }),
      terlambat: terlambat.length,
      pelanggan: all_('pelanggan').length
    },
    tren: tren,
    terlambat: terlambat.slice(0, 6).map(ringkasPerhatian_),
    belum_lunas: belumLunas.sort(function (a, b) { return b.sisa - a.sisa; }).slice(0, 6).map(ringkasPerhatian_),
    unggulan: unggulan,
    terbaru: terbaru
  };
}

function ringkasPerhatian_(o) {
  return {
    id_pesanan: o.id_pesanan, no_pesanan: o.no_pesanan, nama_pelanggan: o.nama_pelanggan,
    layanan: o.items.map(function (x) { return x.nama_layanan; }).join(', '),
    tgl_masuk: o.tgl_masuk, estimasi: o.estimasi, status: o.status, label_status: o.label_status,
    total: o.total, sisa: o.sisa
  };
}

/* ============================================================
 *  Laporan periode
 * ============================================================ */
function aksiLaporan_(p, s) {
  var dari = String(p.dari || hariIni_().slice(0, 8) + '01'), sampai = String(p.sampai || hariIni_());
  if (dari > sampai) throw new Error('Tanggal awal harus sebelum tanggal akhir.');

  var pesanan = gabungPesanan_(function (o) { return o.status !== 'batal' && o.tgl_masuk >= dari && o.tgl_masuk <= sampai; });
  var ids = {}, idBatal = {};
  pesanan.forEach(function (o) { ids[o.id_pesanan] = 1; });
  all_('pesanan').forEach(function (o) { if (String(o.status) === 'batal') idBatal[String(o.id_pesanan)] = 1; });

  // harian: jumlah pesanan masuk + pendapatan (dari pembayaran pada periode)
  var harian = {}, har = function (t) { return harian[t] = harian[t] || { tanggal: t, pesanan: 0, omzet: 0 }; };
  pesanan.forEach(function (o) { har(o.tgl_masuk).pesanan++; });
  var omzetTotal = 0;
  all_('pembayaran').forEach(function (b) {
    var t = String(b.tanggal);
    if (t < dari || t > sampai || idBatal[String(b.id_pesanan)]) return;
    var j = num_(b.jumlah);
    har(t).omzet += j; omzetTotal += j;
  });

  // rekap per layanan & per pelanggan
  var perLayanan = {}, perPelanggan = {};
  pesanan.forEach(function (o) {
    var pk = perPelanggan[o.id_pelanggan] = perPelanggan[o.id_pelanggan] || {
      id_pelanggan: o.id_pelanggan, nama: o.nama_pelanggan, telepon: o.telepon, pesanan: 0, total: 0
    };
    pk.pesanan++; pk.total += o.total;
    o.items.forEach(function (it) {
      var k = perLayanan[it.id_layanan] = perLayanan[it.id_layanan] || {
        id_layanan: it.id_layanan, nama: it.nama_layanan, satuan: it.satuan, qty: 0, pesanan: 0, omzet: 0
      };
      k.qty += it.qty; k.pesanan++; k.omzet += it.subtotal;
    });
  });

  var rowsLayanan = Object.keys(perLayanan).map(function (k) { return perLayanan[k]; })
    .sort(function (a, b) { return b.omzet - a.omzet || (a.nama < b.nama ? -1 : 1); });
  var rowsPelanggan = Object.keys(perPelanggan).map(function (k) { return perPelanggan[k]; })
    .sort(function (a, b) { return b.total - a.total; });
  var belumLunas = pesanan.filter(function (o) { return o.sisa > 0; })
    .sort(function (a, b) { return b.sisa - a.sisa; }).map(ringkasPerhatian_);

  return {
    dari: dari, sampai: sampai,
    harian: Object.keys(harian).sort().map(function (k) { return harian[k]; }),
    layanan: rowsLayanan,
    pelanggan: rowsPelanggan.slice(0, 10),
    belum_lunas: belumLunas,
    total: {
      pesanan: pesanan.length,
      selesai: pesanan.filter(function (o) { return o.status === 'selesai'; }).length,
      omzet: omzetTotal,
      nilai: sum_(pesanan, function (o) { return o.total; }),
      belum_lunas: belumLunas.length,
      belum_lunas_nilai: sum_(belumLunas, function (o) { return o.sisa; })
    }
  };
}

/* ============================================================
 *  Data contoh (dipanggil wizard bila dicentang)
 * ============================================================ */
function isiContoh() {
  var t = sekarang_(), today = hariIni_(), sesi = { u: 'sistem', n: 'Data contoh', r: 'admin' };

  var pel = [
    ['Bu Sari Wulandari', '081234567890', 'Jl. Melati No. 12', 'Langganan kiloan tiap Sabtu'],
    ['Pak Budi Santoso', '081298765431', 'Jl. Kenanga No. 4', 'Motor Honda Beat'],
    ['Rizky Pratama', '081312345678', 'Perum Griya Asri B2/9', ''],
    ['Toko Barokah Jaya', '081398761234', 'Jl. Raya Pasar No. 21', 'Kirim jas & seragam mingguan'],
    ['Nadia Putri', '085711223344', 'Jl. Anggrek No. 7', '']
  ];
  var gp = nextId_('pelanggan', 'id_pelanggan', 'PEL', 4);
  insertMany_('pelanggan', pel.map(function (d, i) {
    return { id_pelanggan: gp.make(i + 1), nama: d[0], telepon: d[1], alamat: d[2], catatan: d[3], dibuat_pada: t, diubah_pada: '' };
  }));

  var lay = [
    ['Cuci Kering Setrika', 'laundry', 8000, 'kg', 1, ''],
    ['Setrika Saja', 'laundry', 5000, 'kg', 1, ''],
    ['Ganti Oli + Servis Ringan', 'bengkel', 120000, 'layanan', 1, ''],
    ['Ganti Kampas Rem', 'bengkel', 95000, 'layanan', 2, ''],
    ['Potong Rambut', 'barbershop', 45000, 'layanan', 0, ''],
    ['Cukur Jenggot + Hair Wash', 'barbershop', 35000, 'layanan', 0, '']
  ];
  var gl = nextId_('layanan', 'id_layanan', 'LYN', 3);
  insertMany_('layanan', lay.map(function (d, i) {
    return {
      id_layanan: gl.make(i + 1), foto: '', nama: d[0], kategori: d[1], harga: d[2], satuan: d[3],
      durasi_hari: d[4], status: 'aktif', catatan: d[5] || '', dibuat_pada: t, diubah_pada: ''
    };
  }));

  var tn = [['Andi Wijaya', 'teknisi', '081200011122'], ['Mas Bowo', 'barber', '081200033344'], ['Siti Rahma', 'operator', '081200055566']];
  var gt = nextId_('tenaga', 'id_tenaga', 'TNG', 3);
  insertMany_('tenaga', tn.map(function (d, i) {
    return { id_tenaga: gt.make(i + 1), nama: d[0], peran: d[1], telepon: d[2], status: 'aktif', dibuat_pada: t, diubah_pada: '' };
  }));

  function buat(tglMasuk, idPel, items, tenaga, keluhan) {
    return aksiPesananBaru_({
      tgl_masuk: tglMasuk, id_pelanggan: gp.make(idPel), id_tenaga: tenaga ? gt.make(tenaga) : '',
      keluhan: keluhan, items: items
    }, sesi).id_pesanan;
  }
  function bayar(id, jumlah, metode) { aksiPesananBayar_({ id_pesanan: id, jumlah: jumlah, metode: metode }, sesi); }
  function status(id, ke) { aksiPesananStatus_({ id_pesanan: id, ke: ke }, sesi); }

  // 1) laundry selesai & lunas (6 hari lalu)
  var o1 = buat(tambahHari_(today, -6), 1, [{ id_layanan: gl.make(1), qty: 5 }, { id_layanan: gl.make(2), qty: 3 }], 3, 'Kaos & celana kerja, minta dipisah');
  status(o1, 'diproses'); status(o1, 'selesai'); bayar(o1, 55000, 'tunai');

  // 2) servis bengkel selesai & lunas (5 hari lalu)
  var o2 = buat(tambahHari_(today, -5), 2, [{ id_layanan: gl.make(3), qty: 1 }], 1, 'Servis berkala, oli sudah dibawa sendiri');
  status(o2, 'diproses'); status(o2, 'selesai'); bayar(o2, 120000, 'qris');

  // 3) barbershop selesai & lunas (3 hari lalu)
  var o3 = buat(tambahHari_(today, -3), 5, [{ id_layanan: gl.make(5), qty: 1 }, { id_layanan: gl.make(6), qty: 1 }], 2, '');
  status(o3, 'diproses'); status(o3, 'selesai'); bayar(o3, 80000, 'tunai');

  // 4) laundry sedang diproses + DP, estimasi sudah lewat (terlambat)
  var o4 = buat(tambahHari_(today, -2), 4, [{ id_layanan: gl.make(1), qty: 8 }], 3, 'Jas 3 potong & kemeja putih');
  status(o4, 'diproses'); bayar(o4, 30000, 'transfer');

  // 5) bengkel sedang dikerjakan, belum bayar
  var o5 = buat(tambahHari_(today, -1), 2, [{ id_layanan: gl.make(4), qty: 1 }], 1, 'Rem depan bunyi saat di rem');
  status(o5, 'diproses');

  // 6) pesanan hari ini masih antre
  buat(today, 5, [{ id_layanan: gl.make(6), qty: 1 }], 2, '');

  // 7) pesanan hari ini masih antre (laundry kiloan)
  buat(today, 1, [{ id_layanan: gl.make(1), qty: 3 }], 3, 'Baju sekolah anak');

  // 8) pesanan dibatalkan (4 hari lalu)
  var o8 = buat(tambahHari_(today, -4), 3, [{ id_layanan: gl.make(5), qty: 1 }], 2, 'Batal — pelanggan berangkat luar kota');
  status(o8, 'batal');
}
