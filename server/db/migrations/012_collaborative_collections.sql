
-- PROJECT: E Marks the Spot
-- FILE: server/db/migrations/012_collaborative_collections.sql
-- STATUS: NEW FILE
--
-- PURPOSE:
--   Adds invitations and accepted collaborators to collections.
--
-- RULES:
--   Owners retain full collection control.
--   Collaborators can contribute marks after accepting an invitation.
--   Mark visibility is never changed by collection collaboration.

CREATE TABLE collection_collaborators (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  collection_id  UUID NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
  user_id        UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  invited_by     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status         TEXT NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending', 'accepted', 'declined')),
  invited_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  responded_at   TIMESTAMPTZ,

  CONSTRAINT uq_collection_collaborator
    UNIQUE (collection_id, user_id),

  CONSTRAINT chk_collection_collaborator_response
    CHECK (
      (status = 'pending' AND responded_at IS NULL)
      OR
      (status IN ('accepted', 'declined') AND responded_at IS NOT NULL)
    )
);

CREATE INDEX idx_collection_collaborators_collection
  ON collection_collaborators(collection_id, status, invited_at DESC);

CREATE INDEX idx_collection_collaborators_user
  ON collection_collaborators(user_id, status, invited_at DESC);

CREATE INDEX idx_collection_collaborators_accepted
  ON collection_collaborators(collection_id, user_id)
  WHERE status = 'accepted';

-- End of file
