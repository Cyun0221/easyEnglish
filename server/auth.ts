import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a, 'utf8');
  const right = Buffer.from(b, 'utf8');
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

export function requireAuthConfig() {
  if (process.env.NODE_ENV === 'production' && !process.env.APP_PASSWORD?.trim()) {
    console.error(
      '[LingoLoop] APP_PASSWORD is required when NODE_ENV=production. Set it in /etc/lingo-loop.env or your deployment environment.',
    );
    process.exit(1);
  }
}

/**
 * Optional single-user HTTP Basic Auth for public deployments.
 * Enabled only when APP_PASSWORD is set. APP_USER defaults to "lingo".
 */
export function basicAuth() {
  const password = process.env.APP_PASSWORD?.trim() ?? '';
  const username = process.env.APP_USER?.trim() || 'lingo';

  if (!password) {
    return (_req: Request, _res: Response, next: NextFunction) => next();
  }

  return (req: Request, res: Response, next: NextFunction) => {
    const header = req.headers.authorization;
    if (header?.startsWith('Basic ')) {
      try {
        const decoded = Buffer.from(header.slice(6).trim(), 'base64').toString('utf8');
        const separator = decoded.indexOf(':');
        if (separator >= 0) {
          const user = decoded.slice(0, separator);
          const pass = decoded.slice(separator + 1);
          if (safeEqual(user, username) && safeEqual(pass, password)) {
            next();
            return;
          }
        }
      } catch {
        // fall through to challenge
      }
    }
    res.setHeader('WWW-Authenticate', 'Basic realm="LingoLoop", charset="UTF-8"');
    res.status(401).type('text/plain').send('Authentication required.');
  };
}
