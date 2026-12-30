/// <reference types="@cloudflare/workers-types" />

import { createServer } from 'node:http';
import process from 'node:process';
import { httpServerHandler } from 'cloudflare:node';
import { createApp } from './server/app.ts';
import { initDatabase } from './server/db/client.ts';

interface WorkerEnvironment {
  ASSETS: {
    fetch(request: Request): Promise<Response>;
  };
  [key: string]: unknown;
}

const port = 8787;
const server = createServer(createApp());
server.listen(port);
const expressHandler = httpServerHandler({ port });

let databaseInitialization: Promise<boolean> | undefined;

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/' || url.pathname === '/index.html') {
      const assetResponse = await env.ASSETS.fetch(request);
      if (assetResponse.headers.get('Content-Type')?.toLowerCase().startsWith('text/html')) {
        const headers = new Headers(assetResponse.headers);
        headers.set('Content-Type', 'text/html; charset=utf-8');
        return new Response(assetResponse.body, {
          status: assetResponse.status,
          statusText: assetResponse.statusText,
          headers,
        });
      }
      return assetResponse;
    }

    for (const [key, value] of Object.entries(env)) {
      if (typeof value === 'string') {
        process.env[key] = value;
      }
    }

    databaseInitialization ??= initDatabase();
    await databaseInitialization;
    if (!expressHandler.fetch) {
      throw new Error('Cloudflare Node HTTP server handler is unavailable.');
    }
    return expressHandler.fetch(request, env, ctx);
  },
} satisfies ExportedHandler<WorkerEnvironment>;
