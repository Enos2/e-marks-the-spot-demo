
-- PROJECT: E Marks the Spot
-- FILE: server/db/migrations/014_trip_safety.sql
-- STATUS: NEW FILE
--
-- PURPOSE:
--   Persist private trip safety plans for authenticated users.
--
-- DETAILED EXPLANATION:
--   - One safety plan per user and itinerary.
--   - Stores the existing TripSafetyPlan structure as JSONB.
--   - Uses text IDs because the current browser implementation
--     generates string IDs rather than UUID-only identifiers.
--   - Cascades deletion when the account is deleted.
--   - Prevents one user from accessing another user's plans
--     through the API's owner-scoped queries.
--
-- SECURITY:
--   Never expose this table through public endpoints.
--   Do not store exact live locations or authentication secrets here.
--   Emergency contacts and medical notes are private user data.

CREATE TABLE trip_safety_plans (
  plan_id TEXT NOT NULL,
  user_id UUID NOT NULL
    REFERENCES users(id) ON DELETE CASCADE,

  itinerary_id TEXT NOT NULL,
  payload JSONB NOT NULL,

  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  PRIMARY KEY (user_id, plan_id),
  UNIQUE (user_id, itinerary_id),

  CONSTRAINT trip_safety_plan_id_length
    CHECK (char_length(plan_id) BETWEEN 1 AND 100),

  CONSTRAINT trip_safety_itinerary_id_length
    CHECK (char_length(itinerary_id) BETWEEN 1 AND 100),

  CONSTRAINT trip_safety_payload_object
    CHECK (jsonb_typeof(payload) = 'object')
);

CREATE INDEX idx_trip_safety_user_updated
  ON trip_safety_plans(user_id, updated_at DESC);

CREATE TRIGGER trg_trip_safety_plans_updated
  BEFORE UPDATE ON trip_safety_plans
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

-- File: server/db/migrations/014_trip_safety.sql
-- End of file
