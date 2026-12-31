import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import handler from '../api/[...path].ts';

const originalDatabaseUrl = process.env.DATABASE_URL;
const server = createServer((req, res) => {
  void handler(req, res);
});

let baseUrl: string;

beforeAll(async () => {
  delete process.env.DATABASE_URL;
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
  if (originalDatabaseUrl === undefined) {
    delete process.env.DATABASE_URL;
  } else {
    process.env.DATABASE_URL = originalDatabaseUrl;
  }
});

describe('Vercel Express function adapter', () => {
  it('initializes the existing health route with the security headers and no permissive CORS', async () => {
    const response = await fetch(`${baseUrl}/api/health`);
    const body = (await response.json()) as { service?: string };

    expect(response.status).toBe(200);
    expect(body.service).toBe('Linkora');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('x-frame-options')).toBe('SAMEORIGIN');
    expect(response.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('routes authentication requests through Express and returns a guest session', async () => {
    const response = await fetch(`${baseUrl}/api/auth/me`);
    const body = (await response.json()) as { isGuest?: boolean; user?: unknown };

    expect(response.status).toBe(200);
    expect(body.isGuest).toBe(true);
    expect(body.user).toBeNull();
  });

  it('routes scanner endpoints through the existing API handlers', async () => {
    const urlResponse = await fetch(`${baseUrl}/api/scan/url`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'javascript:alert(1)' }),
    });
    const urlResult = (await urlResponse.json()) as { verdict?: string };
    expect(urlResponse.status).toBe(200);
    expect(urlResult.verdict).toBe('UNABLE TO VERIFY');

    const qrResponse = await fetch(`${baseUrl}/api/scan/qr-target`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decodedText: 'WIFI:T:WPA;S:Test;P:password;;', payloadType: 'wifi' }),
    });
    const qrResult = (await qrResponse.json()) as { scanType?: string };
    expect(qrResponse.status).toBe(200);
    expect(qrResult.scanType).toBe('qr');
  });

  it('keeps unknown API paths out of the frontend SPA fallback', async () => {
    const response = await fetch(`${baseUrl}/api/__vercel_missing_route__`);
    const body = await response.text();

    expect(response.status).toBe(404);
    expect(body).not.toContain('<div id="root"></div>');
  });

  it('does not route the API root to the frontend', async () => {
    const response = await fetch(`${baseUrl}/api`);
    const body = await response.text();

    expect(response.status).toBe(404);
    expect(body).not.toContain('<div id="root"></div>');
  });
});
