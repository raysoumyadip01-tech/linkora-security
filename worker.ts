/// <reference types="@cloudflare/workers-types" />

import { createServer } from 'node:http';
import process from 'node:process';
import { httpServerHandler } from 'cloudflare:node';
import { createApp } from './server/app.ts';
import { initDatabase } from './server/db/client.ts';

interface WorkerEnvironment {
  [key: string]: unknown;
}

const port = 8787;
const server = createServer(createApp());
server.listen(port);
const expressHandler = httpServerHandler({ port });

let databaseInitialization: Promise<boolean> | undefined;

export default {
  async fetch(request, env, ctx) {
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
