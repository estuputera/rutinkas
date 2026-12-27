<div align="center">

# RutinKas (SakuHarian)

**Manajemen Keuangan Pribadi & Pekerjaan (Freelance / Proyek)**  
Pisahkan arus kas pribadi dan operasional proyek dalam satu dashboard modern berbahasa Indonesia dengan format Rupiah.

[![Live Demo](https://img.shields.io/badge/Live%20Demo-rutinkas.vercel.app-059669?style=for-the-badge&logo=vercel&logoColor=white)](https://rutinkas.vercel.app/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=0f172a)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vite.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Supabase](https://img.shields.io/badge/Supabase-Sync-3ECF8E?style=for-the-badge&logo=supabase&logoColor=0f172a)](https://supabase.com/)

🌐 **[Buka Aplikasi Live → https://rutinkas.vercel.app/](https://rutinkas.vercel.app/)**

</div>

---

## Fitur Utama

- **Pemisahan Arus Kas Pribadi & Proyek** — Kelola transaksi harian pribadi terpisah dari operasional kerjaan/freelance tanpa tercampur.
- **Multi-Dompet & Visual Kartu Bank** — Pantau saldo per dompet/rekening dengan tampilan kartu visual yang dapat dikustomisasi.
- **Transfer Talangan Anti Hitung Ganda** — Catat transfer antar-dompet dan dana talangan proyek secara akurat tanpa menggandakan pemasukan/pengeluaran.
- **Pelacakan Proyek & Invoice** — Pantau nilai proyek, status pembayaran, dan tagihan klien dari satu tampilan.
- **Anggaran & Target Tabungan** — Atur limit budget per kategori serta progres target tabungan.
- **Scan Nota AI (OCR) & Voice Note** — Input transaksi lebih cepat menggunakan pemindaian nota berbasis **Gemini AI** dan pencatatan suara.
- **Grafik Arus Kas, Introspeksi & Misi** — Visualisasi tren keuangan (Recharts), evaluasi kebiasaan finansial, serta gamifikasi misi & reward.
- **Sinkronisasi Cloud Supabase** — Autentikasi dan sinkronisasi data lintas perangkat via Supabase.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS 4, Framer Motion, Recharts, Lucide React
- **Backend & AI:** Express, Google Gemini API (`@google/genai`) untuk Scan Nota (OCR)
- **Database & Auth:** Supabase (`@supabase/supabase-js`)
- **Deployment:** Vercel

---

## Menjalankan di Lokal

### 1. Clone & Install

```bash
git clone https://github.com/estuputera/rutinkas.git
cd rutinkas
npm install
```

### 2. Konfigurasi Environment Variables

Salin `.env.example` menjadi `.env.local` lalu isi sesuai kebutuhan:

```env
# Opsional — untuk fitur Scan Nota (OCR AI)
GEMINI_API_KEY="YOUR_GEMINI_API_KEY"

# Supabase (Client-side / Vite)
VITE_SUPABASE_URL="https://YOUR_PROJECT_ID.supabase.co"
VITE_SUPABASE_ANON_KEY="YOUR_SUPABASE_ANON_KEY"
```

### 3. Jalankan Development Server

```bash
npm run dev
```

Aplikasi akan berjalan di `http://localhost:3000`.

### Build Produksi

```bash
npm run lint
npm run build
```

---

<div align="center">

Live di **[rutinkas.vercel.app](https://rutinkas.vercel.app/)** · Bagian dari ekosistem **EstuBuilds**

</div>
