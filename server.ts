import express from 'express';
import type { Request, Response } from 'express';
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  normalizeClientIp,
  getNetworkSubnet,
  verifySameWifiNetwork,
  type WifiMatchMode,
} from './src/utils/networkVerification.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolvePort(): number {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--port' && args[i + 1]) {
      const parsed = Number(args[i + 1]);
      if (Number.isInteger(parsed) && parsed > 0) return parsed;
    } else if (args[i].startsWith('--port=')) {
      const parsed = Number(args[i].slice('--port='.length));
      if (Number.isInteger(parsed) && parsed > 0) return parsed;
    }
  }
  if (process.env.NODE_ENV !== 'production' || process.env.NGINX_PORT) {
    return Number(process.env.DEFAULT_APP_PORT) || 3000;
  }
  return Number(process.env.PORT) || 3000;
}

const PORT = resolvePort();
const NETWORK_HMAC_SECRET =
  process.env.NETWORK_VERIFY_SECRET || crypto.randomBytes(32).toString('hex');

function extractServerObservedIp(req: Request): string {
  const candidates: Array<string | string[] | undefined> = [
    req.headers['x-forwarded-for'],
    req.headers['x-real-ip'],
    req.ip,
    req.socket?.remoteAddress,
  ];

  for (const raw of candidates) {
    const normalized = normalizeClientIp(raw);
    if (normalized) return normalized;
  }

  return '';
}

function computeNetworkFingerprint(subnetOrIp: string): string {
  if (!subnetOrIp) return '';
  return crypto
    .createHmac('sha256', NETWORK_HMAC_SECRET)
    .update(subnetOrIp)
    .digest('hex')
    .slice(0, 12)
    .toUpperCase();
}

async function startServer() {
  const app = express();

  app.set('trust proxy', true);
  app.use(express.json({ limit: '16kb' }));

  /**
   * Returns the caller's server-observed network IP & subnet so Faculty can lock
   * a session to their Wi-Fi network and Students can see live Wi-Fi status.
   */
  app.get('/api/network-context', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    const ip = extractServerObservedIp(req);
    const subnet = getNetworkSubnet(ip);
    const networkFingerprint = computeNetworkFingerprint(subnet || ip);

    res.json({
      ip,
      subnet,
      networkFingerprint,
      detectedAt: Date.now(),
    });
  });

  /**
   * Authoritative server-side Wi-Fi verification endpoint.
   * Always reads the student's real IP directly from the incoming HTTP request
   * (never trusting any client-supplied student IP).
   */
  app.post('/api/attendance/verify-wifi', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');

    const body = req.body;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Invalid request payload.' });
      return;
    }

    const requiredEnabled = body.wifiRestrictionEnabled !== false;
    const facultyIp =
      typeof body.facultyIp === 'string' && body.facultyIp.length <= 64
        ? body.facultyIp.trim()
        : '';
    const facultySubnet =
      typeof body.facultySubnet === 'string' && body.facultySubnet.length <= 64
        ? body.facultySubnet.trim()
        : '';
    const matchMode: WifiMatchMode =
      body.matchMode === 'subnet_24' ? 'subnet_24' : 'exact_ip';
    const wifiNetworkLabel =
      typeof body.wifiNetworkLabel === 'string'
        ? body.wifiNetworkLabel.trim().slice(0, 80)
        : undefined;

    const allowedCidrs: string[] = Array.isArray(body.allowedCidrs)
      ? body.allowedCidrs
          .filter((item: unknown): item is string => typeof item === 'string' && item.length <= 64)
          .slice(0, 25)
      : [];

    const observedStudentIp = extractServerObservedIp(req);
    const result = verifySameWifiNetwork({
      requiredEnabled,
      facultyIp,
      facultySubnet,
      studentIp: observedStudentIp,
      matchMode,
      allowedCidrs,
      wifiNetworkLabel,
    });

    res.json({
      ...result,
      networkFingerprint: computeNetworkFingerprint(result.studentSubnet || result.studentIp),
      checkedAt: Date.now(),
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
      },
      appType: 'mpa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Attendly AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
