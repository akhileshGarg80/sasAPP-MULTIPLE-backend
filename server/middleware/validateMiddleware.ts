import type { NextFunction, Request, Response } from 'express';
import type { ZodSchema } from 'zod';

function containsNoSqlOperator(value: unknown): boolean {
  if (value === null || typeof value !== 'object') return false;
  if (Array.isArray(value)) return value.some((item) => containsNoSqlOperator(item));

  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    if (key.startsWith('$') || key.includes('.')) {
      return true;
    }
    if (containsNoSqlOperator(val)) {
      return true;
    }
  }
  return false;
}

export function sanitizeNoSqlPayload(req: Request, res: Response, next: NextFunction): void {
  if (req.body && containsNoSqlOperator(req.body)) {
    res.status(400).json({
      error: 'Invalid payload keys detected.',
      code: 'invalid_payload_keys',
    });
    return;
  }
  next();
}

export function validateBody<T>(schema: ZodSchema<T>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Validation failed.',
        code: 'validation_error',
        issues: parsed.error.issues.map((i) => ({
          path: i.path.join('.'),
          message: i.message,
        })),
      });
      return;
    }
    req.body = parsed.data;
    next();
  };
}
