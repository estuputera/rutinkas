# Deteksi Otomatis Notifikasi Bank & E-Wallet

Menambahkan pusat deteksi transaksi otomatis dari notifikasi bank dan e-wallet ke dalam SakuHarian, lengkap dengan mesin parser Bahasa Indonesia yang siap disambungkan ke layanan Android `NotificationListenerService`, simulator notifikasi real-time bergaya banner ponsel, serta antrean tinjauan transaksi sebelum masuk ke pembukuan utama.

## Keputusan Produk & Konfirmasi

> [!IMPORTANT]
> Seluruh preferensi utama Anda sudah dikunci ke dalam desain berikut sebelum implementasi dimulai:

- **Mode Pencatatan Default**: **Tanya Dulu (Masuk Antrean Review)** — notifikasi yang terdeteksi akan ditampung sementara agar pengguna bisa menyetujui, mengedit, atau mengabaikan sebelum saldo berubah. Pengguna tetap bisa beralih kapan saja ke mode **Simpan Otomatis**.
- **Akses Utama**: **Menu khusus di Sidebar** (*Deteksi Otomatis*) dan **Banner ringkas di Dashboard** (dengan indikator jumlah antrean menunggu review), ditambah kartu akses cepat di halaman **Pengaturan**.
- **Pemetaan Workspace**: **Deteksi otomatis berdasarkan kata kunci** (misalnya *klien*, *website*, *domain*, *hosting*, *proyek*, *invoice* otomatis masuk ke *Pekerjaan*; lainnya ke *Pribadi*), dan tetap bisa diubah manual sebelum disetujui.
- **Penyimpanan Data**: Seluruh pengaturan izin, daftar sumber aplikasi aktif, mode pencatatan, antrean review, dan log deteksi disimpan otomatis di penyimpanan lokal browser (`localStorage`) dan ikut dibersihkan saat reset data.

## 1. Gambaran Umum & Konsep Utama

- **Tujuan Utama**: Menghilangkan rasa malas mencatat transaksi harian dengan membaca teks notifikasi bank/e-wallet secara otomatis, lalu mengubahnya menjadi catatan keuangan rapi beserta pembaruan saldo dompet dan progres streak harian.
- **Pengguna Sasaran**: Individu dan freelancer Indonesia yang bertransaksi lintas banyak kanal (BCA, Mandiri, BRI, BNI, GoPay, OVO, DANA, ShopeePay, dan QRIS) sekaligus memisahkan keuangan pribadi dan proyek kerja.
- **Nilai Utama**: Menggabungkan kesiapan arsitektur untuk integrasi Android masa depan dengan **Simulator Notifikasi Real-Time** yang memungkinkan pengguna langsung merasakan pengalaman deteksi otomatis di versi web.

## 2. Pengalaman Pengguna & Desain Visual

### Alur Pengguna Utama
1. **Orientasi 3 Langkah**: Pengguna membuka halaman *Deteksi Otomatis* dari Sidebar, Banner Dashboard, atau Pengaturan, lalu melihat ringkasan 3 langkah (*Aktifkan Izin* → *Terdeteksi Otomatis* → *Tercatat Rapi*) disertai catatan privasi transparan bahwa hanya teks notifikasi di perangkat yang dibaca tanpa mengakses rekening bank.
2. **Pengaturan Sumber & Mode**: Pengguna menyalakan saklar utama *"Aktifkan Deteksi Otomatis"*, memilih kanal yang dipantau (**BCA, Mandiri, BRI, BNI, GoPay, OVO, DANA, ShopeePay, QRIS**), dan memilih mode pencatatan (*Tanya Dulu* sebagai bawaan atau *Simpan Otomatis*). Indikator status **Aktif Mendengarkan** berdenyut lembut saat fitur menyala.
3. **Uji Coba Real-Time (Simulator)**: Pengguna menekan salah satu dari 5 tombol preset realistis (Indomaret BCA, Kopi Kenangan GoPay QRIS, Transfer Masuk Klien Website Mandiri, PLN DANA, Bensin Pertamina OVO) atau menempel teks notifikasi kustom lalu menekan **Simulasikan Notifikasi Masuk**.
4. **Animasi Push Banner & Parsing (1–2 Detik)**: Banner notifikasi ala ponsel meluncur halus dari bagian atas layar menampilkan teks bank asli. Dalam 1–2 detik, parser mengekstrak sumber/dompet, tipe, nominal, merchant/keterangan, kategori, workspace, dan waktu:
   - Pada mode **Tanya Dulu**: masuk ke **Antrean Transaksi Terdeteksi** dengan tombol **Setujui**, **Edit**, dan **Abaikan**.
   - Pada mode **Simpan Otomatis**: langsung tercatat ke riwayat transaksi, memperbarui saldo dompet, menambah poin/streak harian, dan menampilkan notifikasi konfirmasi singkat.
5. **Penanda Riwayat & Log**: Transaksi hasil deteksi menampilkan penanda elegan **Auto-Detect** (ikon radar/petir) di tabel Riwayat Transaksi, sementara kartu **Notifikasi Terakhir Terdeteksi** mencatat teks asli, hasil ekstraksi, waktu, dan status (*Tercatat / Menunggu / Diabaikan*).

### Bahasa Visual & Animasi
- **Gaya & Warna**: Tetap konsisten dengan Bento Grid (`rounded-2xl` / `rounded-3xl`), dukungan penuh **Light & Dark Mode**, angka uang dan nominal sejajar (`tabular-nums`), aksen **Emerald/Teal** untuk pemasukan dan status aktif, **Rose/Coral** untuk pengeluaran, serta **Indigo/Violet** untuk elemen deteksi cerdas dan pekerjaan.
- **Keterbacaan & Tata Letak**: Metadata tetap ringkas dengan pemisah tipografi halus tanpa tumpukan lencana berlebihan; kontrol antrean dirancang satu baris dengan area sentuh nyaman di desktop maupun mobile.
- **Gerakan 60fps**: Memanfaatkan indikator radar berdenyut halus (*status mendengarkan*), animasi banner notifikasi meluncur dari atas dengan pegas lembut, transisi mulus saat item berpindah dari antrean ke riwayat utama, dan dukungan penuh `prefers-reduced-motion`.

## 3. Keputusan Produk Utama & Pertimbangan

- **Arsitektur Parser Siap-Integrasi Android**
  - *Pendekatan*: Memisahkan logika pembacaan teks notifikasi menjadi modul antarmuka standar (menerima nama paket/sumber aplikasi, isi teks, dan stempel waktu) sehingga nanti dapat langsung dihubungkan ke jembatan data `NotificationListenerService` di Android tanpa mengubah alur transaksi maupun tampilan.
  - *Alasan*: Menjaga versi web tetap fungsional penuh hari ini sekaligus memudahkan transisi ke aplikasi mobile di masa depan.
- **Mode Default "Tanya Dulu" (Antrean Review)**
  - *Pendekatan*: Menyimpan hasil deteksi pertama ke daftar tunggu sebelum memengaruhi saldo dompet.
  - *Alasan*: Lebih aman untuk mencegah salah kategori atau notifikasi duplikat masuk diam-diam ke laporan keuangan.
- **Pemetaan Dompet & Workspace Pintar**
  - *Pendekatan*: Mencocokkan nama sumber notifikasi ke dompet yang paling relevan (misalnya `Mandiri` ke Rekening Operasional, `BCA` ke Rekening Utama, `GoPay/OVO/DANA/ShopeePay` ke E-Wallet), serta mendeteksi kata kunci pekerjaan (*klien, website, domain, hosting, proyek, invoice, retainer*) untuk menentukan workspace dan proyek terkait.
  - *Alasan*: Memastikan arus kas pribadi dan operasional bisnis langsung terpisah rapi sejak detik notifikasi masuk.

## 4. Arsitektur Teknis & Strategi Data

```text
┌──────────────────────────────────────────────────────────────────────┐
│                     Alur Deteksi Notifikasi                          │
│                                                                      │
│  [Simulator UI / Preset]   atau   [Bridge NotificationListener*]     │
│             │                                │                       │
│             └──────────────┬─────────────────┘                       │
│                            ▼                                         │
│              ┌───────────────────────────┐                           │
│              │ Smart Notification Parser │                           │
│              │ (Sumber, Tipe, Rp, Toko,  │                           │
│              │  Kategori, Workspace)     │                           │
│              └─────────────┬─────────────┘                           │
│                            │                                         │
│               Cek Mode Pencatatan & Sumber Aktif                     │
│                ┌───────────┴───────────┐                             │
│                ▼                       ▼                             │
│        [Simpan Otomatis]         [Tanya Dulu]                        │
│                │                       │                             │
│                │                       ▼                             │
│                │            [Antrean Review Pending]                 │
│                │            (Setujui / Edit / Abaikan)               │
│                │                       │                             │
│                └───────────┬───────────┘                             │
│                            ▼                                         │
│  ┌────────────────────────────────────────────────────────────────┐  │
│  │ State Keuangan Utama (localStorage)                            │  │
│  │ • Riwayat Transaksi (+ penanda sumber "Auto-Detect")           │  │
│  │ • Saldo Multi-Dompet & Workspace (Pribadi / Pekerjaan)         │  │
│  │ • Progres Streak Harian & Poin Misi                            │  │
│  │ • Log Notifikasi Terdeteksi (teks asli, hasil, waktu, status)  │  │
│  └────────────────────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────────────┘
* Siap dihubungkan ke layanan Android NotificationListenerService.
```

### Model Data & State
- **Pengaturan Deteksi Otomatis**: Status aktif utama, mode pencatatan (*tanya_dulu* atau *otomatis*), dan daftar sumber aplikasi yang dipantau (BCA, Mandiri, BRI, BNI, GoPay, OVO, DANA, ShopeePay, QRIS) beserta status aktif/nonaktif masing-masing.
- **Item Log & Antrean Notifikasi**: Menyimpan ID unik, teks notifikasi asli, waktu diterima, sumber terdeteksi, hasil parsing lengkap (nominal, tipe, merchant/keterangan, rekomendasi dompet, kategori, workspace, proyek), serta status (*menunggu*, *tercatat*, *diabaikan*).
- **Penanda Sumber Transaksi**: Transaksi yang tersimpan melalui fitur ini memiliki penanda asal (*auto_detect*) beserta referensi teks/sumber notifikasi agar riwayat transaksi dapat menampilkan label **Auto-Detect** tanpa mengganggu data transaksi lama.

### Pemetaan Interaksi ke Perubahan State
- **Banner Push Simulasi Global**: Muncul di atas layar pada halaman mana pun ketika simulasi dijalankan, lengkap dengan transisi pegas dan status pemindaian sebelum hasil diteruskan ke antrean atau riwayat.
- **Tindakan Antrean Review**: Tombol **Setujui** memindahkan item ke transaksi utama, memperbarui saldo, menambah streak/poin, dan mengubah status log menjadi *tercatat*. Tombol **Edit** membuka modal transaksi dengan seluruh hasil parsing terisi siap ubah. Tombol **Abaikan** mengubah status log menjadi *diabaikan* tanpa mengubah saldo.
- **Akses Cepat Lintas Halaman**: Banner ringkas di Dashboard menampilkan status pendeteksi atau jumlah transaksi menunggu review menuju halaman *Deteksi Otomatis*, sedangkan menu Sidebar menampilkan lencana jumlah antrean pending agar tidak terlewat.
- **Pengaturan**: Menyediakan pintasan langsung untuk menyalakan/mematikan deteksi otomatis dan membuka pusat pengelolaan kanal serta simulator.
