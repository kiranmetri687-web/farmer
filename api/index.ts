import type { IncomingMessage, ServerResponse } from 'http';
import { getApp } from '../server/app';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    const app = await getApp();
    return app(req as any, res as any);
  } catch (err: any) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        error: err?.message || 'Server initialization failed.',
      })
    );
  }
}
