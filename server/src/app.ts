
/**
 * PROJECT: E Marks the Spot
 * FILE: server/src/app.ts
 * STATUS: UPDATED - mounts collection entitlement enforcement.
 *
 * PURPOSE:
 *   Builds the Express application for E Marks the Spot: security layer,
 *   body parsing, request logging, health check, module routes,
 *   404 handling and error handling. Contains NO listen() call.
 *
 * DETAILED EXPLANATION:
 *   ORDER MATTERS:
 *     1. applySecurity() and global rate limiting.
 *     2. JSON parsing, cookies and request logging.
 *     3. Collection activity capture.
 *     4. Collection entitlement guard.
 *     5. Collection activity endpoint and collection routes.
 *     6. Remaining module routers.
 *     7. 404 and error handlers LAST.
 *
 * COLLECTION FEATURES:
 *   - Captures successful collection operations.
 *   - Exposes the collection activity timeline endpoint.
 *   - Enforces Free and Plus collection capacity limits before writes.
 *
 * AI NOTE:
 *   Keep applySecurity() first and errorHandler last.
 *   Keep collection capture and entitlement enforcement before
 *   the collection routes.
 *   Keep privileged admin mounts before /api/v1/admin.
 *   Keep callback-secret redaction in requestLogger.
 */

import express, {
  type Application,
  type RequestHandler,
} from "express";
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
import { collectionEntitlementGuard } from "./modules/collections/collection-entitlement-guard";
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

  // Enforce the collection owner's Free or Plus limits before writes.
  // This runs before the collection router's route handlers.
  app.use(
    "/api/v1/collections",
    collectionEntitlementGuard,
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
