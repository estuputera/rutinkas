import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import { createRateLimiter } from './server/rateLimit.ts';
import { getServerSupabaseEnv, testSupabaseEndpoint } from './server/supabase.ts';
import {
  ALLOWED_MIME_TYPES,
  MAX_BASE64_LENGTH,
  getTodayISO,
  isValidFinanceStateObject,
  isValidSupabaseUrl,
  sanitizeScanPayload,
} from './server/validation.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SERVER_START_MS = Date.now();

const RECEIPT_SCHEMA = {
  type: 'object',
  properties: {
    merchant: {
      type: 'string',
      description: 'Nama toko, restoran, atau vendor pada nota/struk.',
    },
    date: {
      type: 'string',
      description: 'Tanggal transaksi dalam format YYYY-MM-DD.',
    },
    totalAmount: {
      type: 'number',
      description: 'Total pembayaran akhir dalam Rupiah (bilangan bulat tanpa titik/koma).',
    },
    suggestedCategory: {
      type: 'string',
      description:
        'Salah satu kategori yang paling cocok: Makanan & Minuman, Transportasi, Tagihan & Utilitas, Belanja Kebutuhan, Hiburan & Gaya Hidup, Kesehatan, Software & Langganan, Server & Domain, Akomodasi & Meeting Klien, Subkontraktor & Freelancer.',
    },
    suggestedWorkspace: {
      type: 'string',
      description: 'pribadi atau pekerjaan',
    },
    items: {
      type: 'array',
      description: 'Daftar item yang terbaca di nota (opsional, maksimal 12 item).',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          qty: { type: 'number' },
          price: { type: 'number' },
        },
        required: ['name', 'price'],
      },
    },
    confidence: {
      type: 'string',
      description: 'tinggi, sedang, atau rendah',
    },
  },
  required: ['merchant', 'totalAmount', 'suggestedCategory', 'suggestedWorkspace'],
};

function getApiKey(): string | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY') return null;
  return key;
}

function getAllowedOrigins(): Set<string> {
  const raw = process.env.CORS_ORIGIN?.trim() || '';
  if (!raw) return new Set();
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';
  const allowedOrigins = getAllowedOrigins();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Security headers ringan
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

    const origin = req.headers.origin;
    if (origin && allowedOrigins.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
    }

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(express.json({ limit: '10mb' }));

  // Tangani error JSON malformed / body terlalu besar dengan pesan Bahasa Indonesia
  app.use((err: Error & { type?: string; status?: number }, _req: Request, res: Response, next: NextFunction) => {
    if (err?.type === 'entity.too.large') {
      res.status(413).json({ error: 'Ukuran data terlalu besar (maksimal 10 MB).' });
      return;
    }
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'Format JSON tidak valid.' });
      return;
    }
    next(err);
  });

  const scanLimiter = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 15,
    message: 'Batas scan nota tercapai (15/menit). Tunggu sebentar lalu coba lagi.',
  });

  const supabaseTestLimiter = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 10,
    message: 'Terlalu banyak percobaan tes koneksi Supabase. Tunggu sebentar.',
  });

  // Health Check
  app.get('/api/health', (_req: Request, res: Response) => {
    const sb = getServerSupabaseEnv();
    res.json({
      ok: true,
      service: 'sakuharian-backend',
      uptimeSeconds: Math.floor((Date.now() - SERVER_START_MS) / 1000),
      ocrConfigured: Boolean(getApiKey()),
      supabaseConfigured: sb.configured,
      timestamp: new Date().toISOString(),
    });
  });

  // Status konfigurasi Supabase di sisi server (tanpa membocorkan anon key)
  app.get('/api/supabase/status', (_req: Request, res: Response) => {
    const sb = getServerSupabaseEnv();
    let urlHost: string | null = null;
    let urlValid = false;
    if (sb.url && isValidSupabaseUrl(sb.url)) {
      try {
        urlHost = new URL(sb.url).host;
        urlValid = true;
      } catch {
        urlHost = null;
        urlValid = false;
      }
    }
    res.json({
      configured: sb.configured,
      hasUrl: Boolean(sb.url),
      hasAnonKey: Boolean(sb.anonKey),
      urlValid,
      urlHost,
    });
  });

  // Tes koneksi Supabase (bisa pakai env server atau kredensial dari UI Pengaturan)
  app.post('/api/supabase/test', supabaseTestLimiter, async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as { url?: unknown; anonKey?: unknown };
    const sb = getServerSupabaseEnv();

    const targetUrl =
      typeof body.url === 'string' && body.url.trim() ? body.url.trim() : sb.url ?? '';
    const targetKey =
      typeof body.anonKey === 'string' && body.anonKey.trim()
        ? body.anonKey.trim()
        : sb.anonKey ?? '';

    if (!targetUrl || !targetKey) {
      res.status(400).json({
        ok: false,
        reachable: false,
        schemaReady: false,
        message: 'URL Supabase dan Anon Key wajib diisi.',
      });
      return;
    }

    const result = await testSupabaseEndpoint(targetUrl, targetKey);
    res.status(result.ok ? 200 : 502).json(result);
  });

  // Validasi struktur file backup JSON sebelum di-import
  app.post('/api/validate-backup', (req: Request, res: Response) => {
    const payload = req.body as { state?: unknown } | undefined;
    const candidate = payload?.state ?? req.body;
    if (!isValidFinanceStateObject(candidate)) {
      res.status(400).json({
        ok: false,
        error: 'Struktur backup tidak valid. Wajib memiliki wallets, categories, dan transactions.',
      });
      return;
    }
    const wallets = candidate.wallets as unknown[];
    const categories = candidate.categories as unknown[];
    const transactions = candidate.transactions as unknown[];
    res.json({
      ok: true,
      summary: {
        wallets: wallets.length,
        categories: categories.length,
        transactions: transactions.length,
      },
    });
  });

  // Scan Nota / Struk OCR via Gemini
  app.post('/api/scan-receipt', scanLimiter, async (req: Request, res: Response) => {
    const body = req.body as { imageBase64?: unknown; mimeType?: unknown } | undefined;
    if (!body || typeof body.imageBase64 !== 'string' || typeof body.mimeType !== 'string') {
      res.status(400).json({ error: 'Format permintaan tidak valid.' });
      return;
    }

    const rawMime = body.mimeType.toLowerCase().trim();
    const mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
    if (!ALLOWED_MIME_TYPES.has(rawMime)) {
      res.status(400).json({ error: 'Tipe gambar belum didukung. Gunakan JPG, PNG, atau WEBP.' });
      return;
    }

    const cleanedBase64 = body.imageBase64
      .replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '')
      .replace(/\s+/g, '')
      .trim();
    if (!cleanedBase64 || cleanedBase64.length > MAX_BASE64_LENGTH) {
      res.status(400).json({ error: 'Ukuran gambar terlalu besar atau kosong (maksimal ~7 MB).' });
      return;
    }

    if (!/^[A-Za-z0-9+/=]+$/.test(cleanedBase64)) {
      res.status(400).json({ error: 'Data gambar base64 tidak valid.' });
      return;
    }

    const apiKey = getApiKey();
    if (!apiKey) {
      res.status(200).json({
        mode: 'fallback',
        reason: 'missing_key',
      });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const prompt = `Analisis foto nota/struk belanja berikut (bahasa Indonesia/Inggris).
Ekstrak nama toko/merchant, tanggal transaksi (YYYY-MM-DD, gunakan ${getTodayISO()} jika tidak terlihat), total akhir dalam Rupiah bulat, daftar item singkat beserta harga per baris bila terbaca, serta sarankan kategori dan ruang kerja ('pribadi' atau 'pekerjaan').
Jika nota berupa hosting/domain/software/meeting klien/alat kerja maka pilih 'pekerjaan', selain itu 'pribadi'.`;

      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('OCR_TIMEOUT')), 25_000),
      );

      const interaction = await Promise.race([
        ai.interactions.create({
          model: 'gemini-helium',
          input: [
            {
              type: 'image',
              mime_type: mimeType,
              data: cleanedBase64,
            },
            {
              type: 'text',
              text: prompt,
            },
          ],
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: RECEIPT_SCHEMA,
          },
          generation_config: {
            thinking_level: 'low',
          },
          store: false,
        }),
        timeoutPromise,
      ]);

      const textOutput = interaction.output_text;
      if (!textOutput) {
        res.status(200).json({
          mode: 'fallback',
          reason: 'empty_output',
        });
        return;
      }

      const parsed = JSON.parse(textOutput) as Record<string, unknown>;
      res.status(200).json({
        mode: 'ai',
        data: sanitizeScanPayload(parsed),
      });
    } catch (err) {
      const isTimeout = err instanceof Error && err.message === 'OCR_TIMEOUT';
      const status =
        typeof (err as { status?: unknown })?.status === 'number'
          ? (err as { status: number }).status
          : 500;
      const message = err instanceof Error ? err.message : 'Gagal memproses nota.';
      console.error('[scan-receipt] OCR failed:', status, message);
      res.status(200).json({
        mode: 'fallback',
        reason: isTimeout ? 'timeout' : 'api_error',
        error: isTimeout
          ? 'Proses OCR melebihi batas waktu.'
          : status === 429
            ? 'Kuota OCR sedang padat.'
            : 'Layanan OCR sementara tidak tersedia.',
      });
    }
  });

  // Fallback 404 untuk route /api yang tidak dikenal
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
  });

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.use((_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`SakuHarian server running on http://0.0.0.0:${port}`);
  });

  const shutdown = () => {
    server.close(() => {
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
