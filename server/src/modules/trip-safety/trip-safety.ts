
/**
 * PROJECT: E Marks the Spot
 * FILE: server/src/modules/trip-safety/trip-safety.ts
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   Authenticated API for storing and managing private trip safety plans.
 *
 * DETAILED EXPLANATION:
 *   GET    /                 List the signed-in user's safety plans.
 *   POST   /                 Create a safety plan.
 *   PUT    /:id              Replace an owned safety plan.
 *   DELETE /:id              Delete an owned safety plan.
 *
 *   Plans retain the TripSafetyPlan structure used by the web client.
 *   All database reads and writes are scoped to the authenticated user.
 *
 * SECURITY:
 *   - Authentication is mandatory for every endpoint.
 *   - Strict Zod schemas reject unknown properties.
 *   - Contact and check-in counts are limited.
 *   - User-supplied values are trimmed and length-limited.
 *   - No safety-plan contents are written to application logs.
 *   - A user cannot read, modify or delete another user's plan.
 */

import { Router, type Request } from "express";
import { z } from "zod";

import { query } from "../../db/database";
import {
  asyncHandler,
  HttpError,
  requireAuth,
  validate,
  writeLimiter,
} from "../../middleware/security-middleware";

export const tripSafetyRouter = Router();

const getBody = <T>(req: Request): T =>
  req.body as unknown as T;

const cleanText = (value: string): string =>
  value.trim();

const contactSchema = z.object({
  id: z.string().trim().min(1).max(100),
  name: z.string().trim().min(1).max(120),
  relationship: z.string().trim().max(80),
  phone: z.string().trim().max(50),
  email: z.string().trim().max(160),
  notes: z.string().trim().max(500),
  createdAt: z.string().trim().max(60).optional(),
}).strict();

const checkInSchema = z.object({
  id: z.string().trim().min(1).max(100),
  title: z.string().trim().min(1).max(120),
  scheduledAt: z.string().trim().min(1).max(40),
  method: z.enum([
    "call",
    "message",
    "app",
    "in-person",
  ]),
  contactId: z.string().trim().max(100).nullable(),
  completed: z.boolean(),
  notes: z.string().trim().max(500),
  createdAt: z.string().trim().max(60).optional(),
}).strict();

const planSchema = z.object({
  id: z.string().trim().min(1).max(100),
  itineraryId: z.string().trim().min(1).max(100),

  emergencyMeetingPoint:
    z.string().trim().max(300),

  accommodationAddress:
    z.string().trim().max(300),

  localEmergencyNumbers:
    z.string().trim().max(500),

  medicalNotes:
    z.string().trim().max(1000),

  safetyNotes:
    z.string().trim().max(3000),

  contacts: z.array(contactSchema).max(30),
  checkIns: z.array(checkInSchema).max(200),

  createdAt: z.string().trim().max(60).optional(),
  updatedAt: z.string().trim().max(60).optional(),
}).strict();

const createSchema = z.object({
  plan: planSchema,
}).strict();

const replaceSchema = z.object({
  plan: planSchema,
}).strict();

const idParamsSchema = z.object({
  id: z.string().trim().min(1).max(100),
}).strict();

type SafetyPlan = z.infer<typeof planSchema>;

interface SafetyPlanRow {
  plan_id: string;
  itinerary_id: string;
  payload: SafetyPlan;
  created_at: Date;
  updated_at: Date;
}

function normalizePlan(
  input: SafetyPlan,
  existingCreatedAt?: string,
): SafetyPlan {
  const now = new Date().toISOString();

  return {
    id: cleanText(input.id),
    itineraryId: cleanText(input.itineraryId),

    emergencyMeetingPoint:
      cleanText(input.emergencyMeetingPoint),

    accommodationAddress:
      cleanText(input.accommodationAddress),

    localEmergencyNumbers:
      cleanText(input.localEmergencyNumbers),

    medicalNotes:
      cleanText(input.medicalNotes),

    safetyNotes:
      cleanText(input.safetyNotes),

    contacts: input.contacts.map((contact) => ({
      id: cleanText(contact.id),
      name: cleanText(contact.name),
      relationship: cleanText(contact.relationship),
      phone: cleanText(contact.phone),
      email: cleanText(contact.email),
      notes: cleanText(contact.notes),
      createdAt: contact.createdAt || now,
    })),

    checkIns: input.checkIns.map((checkIn) => ({
      id: cleanText(checkIn.id),
      title: cleanText(checkIn.title),
      scheduledAt: cleanText(checkIn.scheduledAt),
      method: checkIn.method,
      contactId: checkIn.contactId
        ? cleanText(checkIn.contactId)
        : null,
      completed: checkIn.completed,
      notes: cleanText(checkIn.notes),
      createdAt: checkIn.createdAt || now,
    })),

    createdAt:
      existingCreatedAt ||
      input.createdAt ||
      now,

    updatedAt: now,
  };
}

function getPlanId(req: Request): string {
  return (req.params as { id: string }).id;
}

/**
 * Return only plans belonging to the authenticated account.
 */
tripSafetyRouter.get(
  "/",
  requireAuth,
  asyncHandler(async (req, res) => {
    const result = await query<SafetyPlanRow>(
      `SELECT plan_id, itinerary_id, payload,
              created_at, updated_at
         FROM trip_safety_plans
        WHERE user_id = $1
        ORDER BY updated_at DESC`,
      [req.auth!.userId],
    );

    res.json({
      plans: result.rows.map((row) => row.payload),
    });
  }),
);

/**
 * Create a plan.
 * The database enforces one plan per itinerary per user.
 */
tripSafetyRouter.post(
  "/",
  requireAuth,
  writeLimiter,
  validate(createSchema),
  asyncHandler(async (req, res) => {
    const userId = req.auth!.userId;
    const body = getBody<z.infer<typeof createSchema>>(req);
    const plan = normalizePlan(body.plan);

    const count = await query<{ count: string }>(
      `SELECT COUNT(*)::text AS count
         FROM trip_safety_plans
        WHERE user_id = $1`,
      [userId],
    );

    if (Number(count.rows[0]?.count ?? 0) >= 100) {
      throw new HttpError(
        409,
        "You have reached the maximum of 100 trip safety plans.",
        "trip_safety_limit",
      );
    }

    const result = await query<SafetyPlanRow>(
      `INSERT INTO trip_safety_plans
         (plan_id, user_id, itinerary_id, payload)
       VALUES ($1, $2, $3, $4::jsonb)
       ON CONFLICT (user_id, itinerary_id) DO NOTHING
       RETURNING plan_id, itinerary_id, payload,
                 created_at, updated_at`,
      [
        plan.id,
        userId,
        plan.itineraryId,
        JSON.stringify(plan),
      ],
    );

    if (!result.rowCount) {
      throw new HttpError(
        409,
        "A safety plan already exists for this itinerary.",
        "trip_safety_exists",
      );
    }

    res.status(201).json({
      plan: result.rows[0].payload,
    });
  }),
);

/**
 * Replace an existing plan owned by the authenticated user.
 */
tripSafetyRouter.put(
  "/:id",
  requireAuth,
  writeLimiter,
  validate(idParamsSchema, "params"),
  validate(replaceSchema),
  asyncHandler(async (req, res) => {
    const userId = req.auth!.userId;
    const planId = getPlanId(req);
    const body = getBody<z.infer<typeof replaceSchema>>(req);

    if (body.plan.id !== planId) {
      throw new HttpError(
        400,
        "The plan ID in the URL and request body must match.",
        "trip_safety_id_mismatch",
      );
    }

    const existing = await query<SafetyPlanRow>(
      `SELECT plan_id, itinerary_id, payload,
              created_at, updated_at
         FROM trip_safety_plans
        WHERE user_id = $1
          AND plan_id = $2
        LIMIT 1`,
      [userId, planId],
    );

    if (!existing.rowCount) {
      throw new HttpError(
        404,
        "Trip safety plan not found.",
        "trip_safety_not_found",
      );
    }

    const previous = existing.rows[0];
    const plan = normalizePlan(
      body.plan,
      previous.payload.createdAt ||
        previous.created_at.toISOString(),
    );

    const result = await query<SafetyPlanRow>(
      `UPDATE trip_safety_plans
          SET itinerary_id = $3,
              payload = $4::jsonb
        WHERE user_id = $1
          AND plan_id = $2
        RETURNING plan_id, itinerary_id, payload,
                  created_at, updated_at`,
      [
        userId,
        planId,
        plan.itineraryId,
        JSON.stringify(plan),
      ],
    );

    res.json({
      plan: result.rows[0].payload,
    });
  }),
);

/**
 * Delete only a plan owned by the authenticated user.
 */
tripSafetyRouter.delete(
  "/:id",
  requireAuth,
  writeLimiter,
  validate(idParamsSchema, "params"),
  asyncHandler(async (req, res) => {
    const result = await query(
      `DELETE FROM trip_safety_plans
        WHERE user_id = $1
          AND plan_id = $2`,
      [
        req.auth!.userId,
        getPlanId(req),
      ],
    );

    if (!result.rowCount) {
      throw new HttpError(
        404,
        "Trip safety plan not found.",
        "trip_safety_not_found",
      );
    }

    res.status(204).send();
  }),
);

// File: server/src/modules/trip-safety/trip-safety.ts
// End of file
