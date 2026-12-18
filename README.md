# Pesanan Jasa — Manajemen Pesanan (Laundry · Bengkel · Barbershop)

Aplikasi web untuk mencatat **data pelanggan**, **pesanan jasa** dengan **status pengerjaan**
(antre → diproses → selesai, plus batal), **pembayaran DP/lunas**, dan **riwayat servis** tiap pelanggan.
Berjalan di **Google Apps Script**, datanya disimpan di **Google Spreadsheet** milik Anda sendiri.
Tidak perlu server atau hosting, dan tidak ada biaya.

---

## 1. Gambaran aplikasi

| Menu | Fungsi |
|---|---|
| **Beranda** | Ringkasan: pesanan hari ini, antre, diproses, pendapatan bulan ini, layanan favorit 30 hari, grafik arus pesanan 14 hari, pesanan melewati estimasi, yang belum lunas, dan pesanan terbaru. |
| **Pesanan** | Dua tab: **Daftar** (filter status, rentang tanggal, pencarian) dan **Papan Status** (kanban Antre · Diproses · Selesai · Batal dengan tombol cepat "Mulai Diproses"/"Selesai"). Tombol **Pesanan Baru** membuka formulir multi-baris layanan. Klik **Detail** untuk melihat rincian, pembayaran, dan riwayat status. |
| **Pelanggan** | Data pelanggan: nama, nomor HP/WA, alamat, catatan. Tidak bisa dihapus bila sudah punya riwayat pesanan. |
| **Layanan** | Daftar jasa yang dijual (kartu bergambar): nama, jenis usaha (Laundry/Bengkel/Barbershop/Lainnya), harga, satuan hitung (per layanan / kg / item / jam), dan lama pengerjaan untuk estimasi. |
| **Riwayat Servis** | Pilih pelanggan → jumlah kunjungan, total belanja, terakhir servis, dan daftar pesanannya lengkap dengan status. |
| **Laporan** | Periode tanggal: jumlah pesanan, yang selesai, pemasukan, sisa tagihan, grafik pemasukan harian, rekap per layanan, pelanggan teratas, dan daftar belum lunas. Bisa diunduh sebagai **CSV** atau **Dicetak**. |

**Menu akun** (klik avatar inisial di pojok kanan atas):

| Item | Fungsi |
|---|---|
| **Profil saya** | Mengubah nama tampilan sendiri. |
| **Ganti kata sandi** | Mengganti sandi sendiri (minimal 8 karakter). |
| **Mode gelap / terang** | Tampilan gelap atau terang **khusus di perangkat ini**. |
| **Tenaga / teknisi** | Data teknisi, barber, operator, atau petugas counter yang menangani pesanan. |
| **Pengguna** *(admin)* | Akun admin dan petugas: tambah, ubah, nonaktifkan, atur ulang sandi. |
| **Pengaturan** *(admin)* | **Umum** (nama dan aturan), **Tampilan** (warna tema, mode gelap, logo, sampul), **Data & Backup**, dan **Log aktivitas**. |
| **Keluar** | Mengakhiri sesi di perangkat ini. |

**Di HP**: menu atas diringkas menjadi tombol **☰** (hamburger), papan status bisa digeser ke samping,
dan tabel tampil sebagai kartu per baris.

### Alur status pengerjaan

```
Antre ──▶ Diproses ──▶ Selesai
  │           │
  └─────▶ Batal ◀────┘        (Selesai & Batal tidak bisa diubah lagi)
```

- Setiap perpindahan status **tercatat otomatis** di riwayat status: dari → ke, jam, dan petugas.
- Bila **Pengaturan › Wajib lunas sebelum selesai = Ya**, pesanan hanya bisa ditandai selesai setelah pembayaran penuh.
- Pesanan yang melewati tanggal estimasi dan belum selesai ditandai **Terlambat** di beranda.

### Tabel di spreadsheet (dibuat otomatis)

| Sheet | Isi |
|---|---|
| `pelanggan` | Data master pelanggan |
| `layanan` | Daftar jasa + harga + lama pengerjaan |
| `tenaga` | Teknisi / barber / operator / petugas counter |
| `pesanan` | Kepala pesanan: nomor, tanggal, pelanggan, estimasi, total, dibayar, status |
| `detail_pesanan` | Rincian layanan per pesanan (nama & harga disimpan sebagai salinan) |
| `riwayat_status` | Jejak setiap perubahan status pesanan |
| `pembayaran` | Riwayat pembayaran (DP / pelunasan) |
| `pengguna` | Akun. Sandi disimpan sebagai hash + salt, tidak pernah teks asli. |
| `pengaturan` | Nama, aturan, tema warna, dan id logo |
| `media` | Gambar (logo, foto layanan, sampul) dalam bentuk **base64**, dipotong per 45.000 karakter |
| `log` | Catatan aktivitas pengguna |

> Kelola data **lewat aplikasi**, jangan mengedit spreadsheet langsung. Jangan mengganti nama sheet
> atau judul kolom. Membuka spreadsheet hanya untuk melihat data tetap aman.

---

## 2. Instalasi di Google Apps Script (±5 menit)

### Langkah 1: Buat proyek
1. Buka **https://script.google.com** lalu klik **Proyek baru**.
2. Klik judul "Proyek tanpa judul" dan beri nama, misalnya `Pesanan Jasa`.

### Langkah 2: Salin file kode
Di panel **File** sebelah kiri, buat file-file berikut lalu tempel isinya (hapus dulu isi bawaannya):

| File di folder ini | Cara membuat di editor | Nama di editor |
|---|---|---|
| `Konfigurasi.gs` | Ganti nama `Code.gs` bawaan, atau klik **＋ › Skrip** | `Konfigurasi` |
| `Inti.gs` | **＋ › Skrip** | `Inti` |
| `Domain.gs` | **＋ › Skrip** | `Domain` |
| `Index.html` | **＋ › HTML** | `Index` |
| `Style.html` | **＋ › HTML** | `Style` |
| `JsInti.html` | **＋ › HTML** | `JsInti` |
| `JsHalaman.html` | **＋ › HTML** | `JsHalaman` |

> Saat membuat file, ketik namanya **tanpa ekstensi**. Editor menambahkan `.gs` / `.html` sendiri.
> Huruf besar-kecil harus sama persis.

### Langkah 3: Manifes (izin akses)
1. Klik ⚙️ **Setelan proyek**, lalu centang **"Tampilkan file manifes 'appsscript.json' di editor"**.
2. Kembali ke **Editor**, buka `appsscript.json`, lalu ganti seluruh isinya dengan file `appsscript.json` dari folder ini.
3. Klik 💾 **Simpan** (Ctrl+S).

Izin yang diminta aplikasi:
- **Spreadsheet**: membuat dan membaca database.
- **Drive**: backup (menyalin spreadsheet), mencari, dan mengganti database.
- **Pemicu skrip**: backup otomatis terjadwal.

### Langkah 4: Deploy sebagai aplikasi web
1. Klik **Terapkan › Deployment baru**.
2. Di ikon ⚙️ pilih jenis **Aplikasi web**.
3. Isi kolomnya:
   - **Jalankan sebagai:** *Saya (email Anda)*
   - **Yang memiliki akses:** *Siapa saja* (pengguna tetap harus login dengan akun aplikasi), atau *Siapa saja yang memiliki Akun Google*.
4. Klik **Terapkan**, lalu **Izinkan akses** dan pilih akun Google Anda.
   - Jika muncul *"Google belum memverifikasi aplikasi ini"*, klik **Lanjutan › Buka Pesanan Jasa (tidak aman)**. Ini normal untuk skrip buatan sendiri.
5. Salin **URL aplikasi web** (berakhiran `/exec`).

### Langkah 5: Wizard pemasangan
Buka URL `/exec` tadi. Wizard akan memandu Anda:
1. **Identitas**: nama usaha (mis. "Laundry Bersih Jaya"), lalu pilih *buat spreadsheet baru* (disarankan) atau *pakai spreadsheet kosong*.
2. **Tampilan**: pilih warna tema dan unggah logo (opsional).
3. **Akun admin**: nama, username, dan kata sandi (minimal 8 karakter).
4. **Aturan**: estimasi pengerjaan bawaan, aturan lunas sebelum selesai, nomor WhatsApp toko, awalan mata uang.
5. **Pasang**: centang *data contoh* bila ingin mencoba dulu (5 pelanggan, 6 layanan, 3 tenaga, 8 pesanan).

> ⚠️ **Selesaikan wizard segera setelah deploy** agar tidak didahului orang lain. Setelah selesai,
> wizard terkunci otomatis.

---

## 3. Penggunaan sehari-hari

- **Pesanan baru**: menu Pesanan › *Pesanan Baru* › pilih pelanggan › ketik nama layanan (otomatis muncul saran) › isi jumlah (kg/item) › *Simpan Pesanan*. Nomor pesanan `PJ-YYYYMMDD-001` dan estimasi selesai dihitung otomatis dari lama pengerjaan layanan.
- **Majukan status**: tab *Papan Status* › tombol **Mulai Diproses** / **Selesai** pada kartu pesanan — atau buka detail pesanan untuk pilihan status lengkap (termasuk *Kembali ke Antre* dan *Batalkan*).
- **Mencatat pembayaran**: buka detail pesanan › *Bayar* › isi jumlah (DP atau pelunasan) › pilih metode. Sisa tagihan dan status bayar (Belum/DP/Lunas) berubah otomatis.
- **Riwayat servis pelanggan**: menu *Riwayat Servis* › pilih pelanggan › lihat jumlah kunjungan, total belanja, dan tiap pesanannya (klik *Detail* untuk riwayat status lengkap).
- **Kirim kabar ke pelanggan**: di detail pesanan, tombol *Kirim WA* membuka WhatsApp dengan pesan status siap (nomor pelanggan dari menu Pelanggan).
- **Laporan akhir bulan**: menu *Laporan* › atur tanggal › *Tampilkan* › *CSV* untuk Excel atau *Cetak* untuk arsip.

## 4. Tampilan: warna, mode gelap, logo

Buka **Pengaturan › Tampilan**:
- Pilih salah satu dari 8 tema siap pakai (Kopi, Laut, Hutan, Senja, Anggur, Grafit, Mawar, Emas), atau atur **warna utama** dan **warna latar** sendiri.
- **Mode tampilan**: Terang, Gelap, atau Ikuti perangkat.
- **Logo**: PNG/SVG transparan paling bagus. Tampil di menu atas dan halaman login.
- **Gambar sampul beranda**: menggantikan ilustrasi bawaan. **Judul** dan **teks sampul** juga bisa diganti.
  Cara cepat: buka **Beranda** sebagai admin, lalu klik **Ubah sampul** di pojok gambar.
- **Foto layanan**: diunggah lewat menu *Layanan* (field "Foto layanan"), tampil di kartu dan carousel beranda.

## 5. Backup & ganti spreadsheet

Buka **Pengaturan › Data & Backup**:

| Fitur | Penjelasan |
|---|---|
| **Backup sekarang** | Menyalin utuh spreadsheet database (semua tabel, akun, logo, dan gambar) ke folder **"<Nama> — Backup"** di Google Drive Anda. |
| **Backup otomatis** | Harian (±01.00) atau setiap Senin. Backup otomatis lama yang melewati batas *simpan N terakhir* dipindah ke Sampah. |
| **Ganti / pulihkan database** | Daftar database dan backup di Drive. Anda juga bisa mencari spreadsheet berdasarkan nama atau menempel tautannya. Klik **Gunakan** untuk memakai file itu sebagai database aktif. Struktur dicek lebih dulu, sheet atau kolom yang kurang bisa dilengkapi otomatis, dan akun Anda bisa ikut disalin. |
| **Buat database baru** | Spreadsheet kosong baru, misalnya untuk tutup buku tahunan. Akun dan tampilan ikut disalin, dan data lama tetap aman di file lama. |

Catatan:
- Spreadsheet lama **tidak pernah dihapus** saat Anda mengganti database.
- Setelah database diganti, **semua pengguna lain diminta masuk ulang**.
- Untuk memulihkan dari backup, pilih file backup › *Gunakan*. Centang *Backup database aktif terlebih dahulu* supaya kondisi sekarang tersimpan.

### Darurat: spreadsheet database terhapus
1. Buka editor Apps Script, lalu file `Inti`.
2. Cari baris `var DARURAT_URL = '';` dan isi dengan URL spreadsheet backup.
3. Pilih fungsi **`daruratGantiDatabase`** di toolbar, lalu klik **Jalankan**.
4. Kosongkan lagi `DARURAT_URL`, lalu simpan.

## 6. Memperbarui kode tanpa kehilangan data

1. Tempel kode baru di editor, lalu simpan.
2. Klik **Terapkan › Kelola deployment › ✏️ Edit › Versi: Versi baru › Terapkan**.
3. URL tetap sama dan data aman. Bila versi baru menambah tabel atau kolom (misalnya menambah field di Pelanggan), sheet dan kolom yang kurang **ditambahkan otomatis** saat aplikasi dipakai pertama kali setelah update. Data lama tidak diubah.
4. Sebelum update besar, buat **Backup sekarang** dulu.

## 7. Batasan & tips

- Cocok untuk usaha kecil atau menengah: beberapa ribu pesanan, 1–10 pengguna bersamaan.
- Foto maksimal ±1 MB setelah dikompres (sisi terpanjang 900 px). Foto disimpan sebagai base64 di sheet `media`.
- Batas Google: 10 juta sel per spreadsheet, 50.000 karakter per sel, waktu eksekusi 6 menit per permintaan.
- Setiap aksi tulis dikunci (`LockService`) agar dua petugas tidak saling menimpa.
- Sesi login berlaku 6 jam. Setelah 5 kali gagal login, akun dikunci selama 5 menit.
- Pesanan tidak pernah dihapus — batalkan saja agar riwayat servis tetap utuh.

## 8. Pemecahan masalah

| Gejala | Solusi |
|---|---|
| Halaman putih / "Gagal memuat" | Pastikan semua file HTML ada dan namanya persis `Index`, `Style`, `JsInti`, `JsHalaman`. |
| "Sheet … tidak ditemukan" | Sheet di spreadsheet terhapus atau berganti nama. Pakai *Ganti database* dengan opsi *Lengkapi struktur* pada file yang sama, atau pulihkan dari backup. |
| "Tidak bisa login setelah ganti database" | Akun yang berlaku adalah akun di spreadsheet baru. Gunakan opsi *Salin akun saya* saat mengganti database. |
| Tombol "Selesai" menolak dengan pesan "belum lunas" | Aturan **Wajib lunas sebelum selesai** aktif. Catat pembayaran dulu, atau nonaktifkan aturan di Pengaturan › Umum. |
| Pesanan tidak muncul di daftar | Periksa rentang tanggal di baris filter (default 30 hari terakhir) atau pilih chip status **Semua**. |
| Backup otomatis tidak jalan | Simpan ulang jadwal di Pengaturan › Data & Backup, lalu cek menu **Pemicu** (⏰) di editor. |
| "Izin ditolak" ketika backup | Deploy ulang dengan manifes terbaru, lalu buka URL dan izinkan akses Drive. |
| **Izin / permission bermasalah** (galat `access_blocked`, `unauthorized_client`, 403, "Google hasn't verified this app", atau aplikasi berhenti meminta izin) | Lihat langkah **Hapus akses & pasang ulang** di bawah tabel ini. |

### Izin / permission bermasalah — hapus & pasang ulang

Gejala: galat `access_blocked`, `unauthorized_client`, kode **403**, "Google hasn't verified this app", backup/ganti database ditolak, atau aplikasi berhenti meminta izin sama sekali. Biasanya terjadi setelah izin dicabut dari halaman Google, akun berganti, atau deployment lama.

1. Buka **https://myaccount.google.com/connections** dan login dengan **akun Google yang sama** saat deploy.
2. Cari aplikasi/skrip ini (nama project Apps Script Anda) di daftar, lalu klik **Hapus akses** (*Remove access*).
3. Buka lagi URL `/exec` aplikasi dan login. Wizard/deploy akan **meminta izin baru dari awal** (Spreadsheet, Drive, Pemicu skrip) — klik **Izinkan akses** dan pilih akun Anda.
4. Bila muncul halaman "Google belum memverifikasi aplikasi ini", klik **Lanjutan › Buka \<nama aplikasi\> (tidak aman)** — ini normal untuk skrip buatan sendiri.
5. Masih gagal? **Terapkan › Kelola deployment › ✏️ Edit › Versi: Versi baru › Terapkan**, lalu ulangi langkah 3.

> Menghapus akses di myaccount.google.com **tidak menghapus data**: database tetap di Google Spreadsheet Anda. Yang hilang hanya izin skrip, dan izinnya dipasang kembali pada langkah 3.
