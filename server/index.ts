import express, { type Request, Response, NextFunction } from "express";
import path from "path";
import { registerRoutes } from "./routes";
import { serveStatic } from "./static";
import { createServer } from "http";
import {
  initSentryBackend,
  requestIdMiddleware,
  requestLoggingMiddleware,
  errorHandlerWithSentry,
  structuredLog,
} from "./observability";
import { registerObjectStorageRoutes } from "./replit_integrations/object_storage";

const app = express();

app.use('/uploads', express.static(path.resolve(process.cwd(), 'public/uploads')));

const httpServer = createServer(app);

declare module "http" {
  interface IncomingMessage {
    rawBody: unknown;
  }
}

app.use(requestIdMiddleware);

app.use(
  express.json({
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  }),
);

app.use(express.urlencoded({ extended: false }));

registerObjectStorageRoutes(app);

export function log(message: string, source = "express") {
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  console.log(`${formattedTime} [${source}] ${message}`);
}

app.use(requestLoggingMiddleware);

(async () => {
  await initSentryBackend();

  const { seedDatabase } = await import("./seed");
  try {
    await seedDatabase();
  } catch (err: any) {
    log(`Seed error (may be normal on first run): ${err.message}`, "seed");
  }

  await registerRoutes(httpServer, app);

  app.use(errorHandlerWithSentry);

  // importantly only setup vite in development and after
  // setting up all the other routes so the catch-all route
  // doesn't interfere with the other routes
  if (process.env.NODE_ENV === "production") {
    serveStatic(app);
  } else {
    const { setupVite } = await import("./vite");
    await setupVite(httpServer, app);
  }

  // ALWAYS serve the app on the port specified in the environment variable PORT
  // Other ports are firewalled. Default to 5000 if not specified.
  // this serves both the API and the client.
  // It is the only port that is not firewalled.
  const port = parseInt(process.env.PORT || "5000", 10);
  httpServer.listen(
    {
      port,
      host: "0.0.0.0",
      reusePort: true,
    },
    async () => {
      log(`serving on port ${port}`);
      try {
        const { verifySmtpConnection } = await import('./email');
        const smtp = await verifySmtpConnection();
        if (smtp.ok) {
          log(`SMTP ready (${process.env.SMTP_HOST}:${process.env.SMTP_PORT})`, "email");
        } else {
          log(`SMTP not available: ${smtp.error}`, "email");
        }
      } catch {}
    },
  );
})();
