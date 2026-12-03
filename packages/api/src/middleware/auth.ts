import type { Request, Response, NextFunction } from 'express';
import { createClient } from '@supabase/supabase-js';

// Extend Express Request to carry the verified user
declare global {
  namespace Express {
    interface Request {
      user?: { id: string; email: string };
    }
  }
}

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { autoRefreshToken: false, persistSession: false } }
);

export async function verifyToken(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const token = authHeader.slice(7);
  const { data, error } = await supabase.auth.getUser(token);

  if (error || !data.user) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  req.user = {
    id: data.user.id,
    email: data.user.email ?? '',
  };

  next();
}

/**
 * Like verifyToken, but never rejects: a valid Bearer token sets req.user,
 * anything else continues anonymously (public endpoints that show more to
 * signed-in users or the admin).
 */
export async function optionalAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    try {
      const { data, error } = await supabase.auth.getUser(authHeader.slice(7));
      if (!error && data.user) {
        req.user = { id: data.user.id, email: data.user.email ?? '' };
      }
    } catch {
      // anonymous
    }
  }
  next();
}
