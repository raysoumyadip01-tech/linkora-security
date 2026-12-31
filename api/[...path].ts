import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Request, Response } from 'express';
import { createApp } from '../server/app.ts';
import { initDatabase } from '../server/db/client.ts';

const app = createApp();
let databaseInitialization: Promise<boolean> | undefined;

async function initializeVercelDatabase(): Promise<boolean> {
  const previousFallbackSetting = process.env.DISABLE_LOCAL_DB_FALLBACK;
  process.env.DISABLE_LOCAL_DB_FALLBACK = 'true';
  try {
    return await initDatabase();
  } finally {
    if (previousFallbackSetting === undefined) {
      delete process.env.DISABLE_LOCAL_DB_FALLBACK;
    } else {
      process.env.DISABLE_LOCAL_DB_FALLBACK = previousFallbackSetting;
    }
  }
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  databaseInitialization ??= initializeVercelDatabase();
  await databaseInitialization;
  app(req as Request, res as Response);
}
