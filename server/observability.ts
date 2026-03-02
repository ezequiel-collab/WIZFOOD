import type { Request, Response, NextFunction } from "express";
import { randomUUID } from "crypto";

let sentryNode: any = null;

export async function initSentryBackend() {
  const dsn = process.env.SENTRY_DSN;
  if (!dsn) return;
  try {
    sentryNode = await import("@sentry/node");
    sentryNode.init({
      dsn,
      environment: process.env.NODE_ENV || "development",
      tracesSampleRate: 0.2,
      beforeSend(event: any) {
        if (event.request?.headers) {
          delete event.request.headers["authorization"];
          delete event.request.headers["cookie"];
        }
        return event;
      },
    });
    console.log("[observability] Sentry backend initialized");
  } catch (err: any) {
    console.warn("[observability] Sentry init failed:", err.message);
  }
}

export function captureBackendError(err: Error, extras?: Record<string, any>) {
  if (sentryNode) {
    sentryNode.captureException(err, { extra: extras });
  }
}

declare module "express-serve-static-core" {
  interface Request {
    requestId?: string;
    startTime?: number;
  }
}

export function requestIdMiddleware(req: Request, _res: Response, next: NextFunction) {
  req.requestId = randomUUID().slice(0, 8);
  req.startTime = Date.now();
  next();
}

interface StructuredLog {
  ts: string;
  requestId?: string;
  method?: string;
  path?: string;
  status?: number;
  durationMs?: number;
  userId?: string;
  role?: string;
  level: "info" | "warn" | "error";
  message: string;
  extra?: Record<string, any>;
}

const logBuffer: StructuredLog[] = [];
const MAX_BUFFER = 500;

export function structuredLog(entry: Partial<StructuredLog> & { message: string }) {
  const log: StructuredLog = {
    ts: new Date().toISOString(),
    level: entry.level || "info",
    message: entry.message,
    ...entry,
  };

  logBuffer.push(log);
  if (logBuffer.length > MAX_BUFFER) logBuffer.shift();

  const levelColors: Record<string, string> = { info: "\x1b[36m", warn: "\x1b[33m", error: "\x1b[31m" };
  const reset = "\x1b[0m";
  const color = levelColors[log.level] || "";
  const rid = log.requestId ? `[${log.requestId}]` : "";
  const timing = log.durationMs !== undefined ? ` ${log.durationMs}ms` : "";
  const userInfo = log.userId ? ` u=${log.userId.slice(0, 8)}` : "";

  console.log(`${color}${log.ts.slice(11, 19)} ${log.level.toUpperCase()} ${rid}${userInfo}${timing} ${log.message}${reset}`);
}

export function getRecentLogs(limit: number = 200, level?: string): StructuredLog[] {
  let logs = logBuffer.slice(-limit);
  if (level) logs = logs.filter(l => l.level === level);
  return logs;
}

export function requestLoggingMiddleware(req: Request, res: Response, next: NextFunction) {
  res.on("finish", () => {
    const duration = req.startTime ? Date.now() - req.startTime : undefined;
    if (req.path.startsWith("/api")) {
      const authReq = req as any;
      structuredLog({
        requestId: req.requestId,
        method: req.method,
        path: req.path,
        status: res.statusCode,
        durationMs: duration,
        userId: authReq.userId,
        role: authReq.userRole,
        level: res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info",
        message: `${req.method} ${req.path} ${res.statusCode}`,
      });
    }
  });
  next();
}

export function errorHandlerWithSentry(err: any, req: Request, res: Response, next: NextFunction) {
  const status = err.status || err.statusCode || 500;
  const message = err.message || "Internal Server Error";

  structuredLog({
    requestId: req.requestId,
    method: req.method,
    path: req.path,
    level: "error",
    message: `Unhandled: ${message}`,
    extra: { stack: err.stack?.slice(0, 500) },
  });

  captureBackendError(err, {
    requestId: req.requestId,
    path: req.path,
    method: req.method,
    userId: (req as any).userId,
  });

  if (res.headersSent) return next(err);
  return res.status(status).json({ message });
}
