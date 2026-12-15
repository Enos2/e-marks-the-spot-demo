-- PROJECT: E Marks the Spot
-- FILE: server/db/migrations/013_collection_activity.sql
-- STATUS: NEW FILE
--
-- PURPOSE:
--   Stores an auditable activity timeline for collaborative collections.
--
-- EVENTS:
--   collection_created
--   collection_updated
--   mark_added
--   mark_removed
--   collaborator_invited
--   invitation_accepted
--   invitation_declined
--   collaborator_removed
--
-- PRIVACY:
--   No coordinates, private mark descriptions, or hidden location data
--   are stored in this activity table.
--
-- RETENTION:
--   Collection activity is deleted when its collection is deleted.
--   Actor references become NULL if an account is deleted.

CREATE TABLE collection_activity (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  collection_id UUID NOT NULL
    REFERENCES collections(id) ON DELETE CASCADE,

  actor_id UUID
    REFERENCES users(id) ON DELETE SET NULL,

  event_type TEXT NOT NULL CHECK (
    event_type IN (
      'collection_created',
      'collection_updated',
      'mark_added',
      'mark_removed',
      'collaborator_invited',
      'invitation_accepted',
      'invitation_declined',
      'collaborator_removed'
    )
  ),

  details JSONB NOT NULL DEFAULT '{}'::jsonb,

  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_collection_activity_timeline
  ON collection_activity(collection_id, created_at DESC, id DESC);

CREATE INDEX idx_collection_activity_actor
  ON collection_activity(actor_id, created_at DESC);

-- File: server/db/migrations/013_collection_activity.sql
-- End of file