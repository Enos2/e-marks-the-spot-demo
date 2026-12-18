
/**
 * PROJECT: E Marks the Spot
 * FILE: server/src/app.ts
 * STATUS: UPDATED - mounts collection activity capture and the collection activity timeline endpoint.
 *
 * PURPOSE:
 *   Builds the Express application for E Marks the Spot: security layer, body parsing, request logging, health check, all module routes,
 *   404 handling and error handling. Contains NO listen() call (see server.ts).
 *
 * DETAILED EXPLANATION:
 *   ORDER MATTERS (top to bottom):
 *     1. applySecurity()     request ids, helmet security headers, CORS allow-list, origin guard
 *     2. globalLimiter       rate limit per IP for everything
 *     3. JSON parsing        /api/v1/marks accepts up to 1 MB (a recorded trail can hold thousands of points); everything else 100 KB.
 *     4. cookies and request logging
 *     5. collection activity capture, then the collection activity endpoint and collection routes
 *     6. all remaining module routers
 *     7. notFoundHandler, errorCapture, and errorHandler LAST
 *
 * COLLECTION ACTIVITY:
 *   - Captures successful collection and collaboration operations.
 *   - Exposes GET /api/v1/collections/:id/activity.
 *   - The capture middleware must run before both collection routers.
 *
 * AI NOTE:
 *   Keep applySecurity() first and errorHandler last.
 *   Keep the collection activity capture before the collection routers.
 *   Keep /admin/jobs, /admin/payments and /admin/ops before /admin.
 *   Keep callback-secret redaction in requestLogger.
 */
import express, { type Application, type RequestHandler } from "express";
import cookieParser from "cookie-parser";
import { logger } from "./config/config";
import { pingDatabase } from "./db/database";
import { errorCapture } from "./lib/error-capture";
import {
  applySecurity,
  asyncHandler,
  errorHandler,
  globalLimiter,
  notFoundHandler,
} from "./middleware/security-middleware";
import { adminRouter, publicMetaRouter } from "./modules/admin/admin";
import { adminJobsRouter } from "./modules/admin/admin-jobs";
import { adminOpsRouter } from "./modules/admin/admin-ops";
import { adminPaymentsRouter } from "./modules/admin/admin-payments";
import { aiRouter } from "./modules/ai/ai";
import { authRouter } from "./modules/auth/auth";
import { collectionActivityRouter } from "./modules/collections/collection-activity";
import { collectionActivityCapture } from "./modules/collections/collection-activity-capture";
import { collectionsRouter } from "./modules/collections/collections";
import { digestRouter } from "./modules/digest/digest";
import { feedRouter } from "./modules/feed/feed";
import { helpRouter } from "./modules/help/help";
import { huntsRouter } from "./modules/hunts/hunts";
import { insightsRouter } from "./modules/insights/insights";
import { marksRouter } from "./modules/marks/marks";
import { mediaRouter } from "./modules/media/media";
import { paymentsRouter } from "./modules/payments/payments";
import { plusRouter } from "./modules/plus/plus";
import { preferencesRouter } from "./modules/preferences/preferences";
import { recommendationsRouter } from "./modules/recommendations/recommendations";
import { socialRouter } from "./modules/social/social";
import { suggestRouter } from "./modules/suggest/suggest";
import { usersRouter } from "./modules/users/users";

/** Hides the secret part of the M-Pesa callback address before it is written to the log. */
const redactPath = (path: string): string =>
  path.replace(
    /(\/payments\/mpesa\/callback\/)[^/]+/,
    "$1[redacted]",
  );

const requestLogger: RequestHandler = (req, res, next) => {
  const started = process.hrtime.bigint();

  res.on("finish", () => {
    const ms =
      Number(process.hrtime.bigint() - started) / 1e6;

    logger.info(
      {
        requestId: req.requestId,
        method: req.method,
        path: redactPath(req.path),
        status: res.statusCode,
        ms: Math.round(ms),
        userId: req.auth?.userId,
      },
      "request",
    );
  });

  next();
};

export function createApp(): Application {
  const app = express();

  applySecurity(app);
  app.use(globalLimiter);

  // Bigger JSON limit ONLY for marks (footstep trails).
  app.use(
    "/api/v1/marks",
    express.json({ limit: "1mb", strict: true }),
  );

  app.use(express.json({ limit: "100kb", strict: true }));
  app.use(cookieParser());
  app.use(requestLogger);

  app.get(
    "/health",
    asyncHandler(async (_req, res) => {
      const database = await pingDatabase();

      res.status(database ? 200 : 503).json({
        status: database ? "ok" : "degraded",
        database,
      });
    }),
  );

  app.get("/api/v1", (_req, res) => {
    res.json({
      name: "E Marks the Spot API",
      version: "1.0.0",
      status: "ok",
    });
  });

  // ---------------------------------------------------------------------
  // ROUTE MOUNTS
  // ---------------------------------------------------------------------

  app.use("/api/v1/auth", authRouter);
  app.use("/api/v1/users", usersRouter);
  app.use("/api/v1/marks", marksRouter);
  app.use("/api/v1/media", mediaRouter);
  app.use("/api/v1/social", socialRouter);

  // Capture successful collection operations before their routers respond.
  app.use(
    "/api/v1/collections",
    collectionActivityCapture,
  );

  // GET /api/v1/collections/:id/activity
  // The router uses mergeParams so it can validate and read :id.
  app.use(
    "/api/v1/collections/:id/activity",
    collectionActivityRouter,
  );

  app.use("/api/v1/collections", collectionsRouter);

  app.use("/api/v1/preferences", preferencesRouter);
  app.use("/api/v1/feed", feedRouter);
  app.use("/api/v1/insights", insightsRouter);
  app.use("/api/v1/suggest", suggestRouter);
  app.use("/api/v1/digest", digestRouter);
  app.use("/api/v1/payments", paymentsRouter);
  app.use("/api/v1/plus", plusRouter);
  app.use("/api/v1/hunts", huntsRouter);
  app.use("/api/v1/help", helpRouter);
  app.use("/api/v1/ai", aiRouter);
  app.use("/api/v1/recommendations", recommendationsRouter);

  app.use("/api/v1/admin/jobs", adminJobsRouter);
  app.use("/api/v1/admin/payments", adminPaymentsRouter);
  app.use("/api/v1/admin/ops", adminOpsRouter);
  app.use("/api/v1/admin", adminRouter);
  app.use("/api/v1/meta", publicMetaRouter);

  app.use(notFoundHandler);
  app.use(errorCapture);
  app.use(errorHandler);

  return app;
}

// File: server/src/app.ts
// End of file
