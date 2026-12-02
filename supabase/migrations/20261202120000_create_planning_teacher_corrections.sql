-- Create planning_teacher_corrections table for ticket 669
-- Maps raw name variants to canonical teacher names
-- Purpose: Provide a reference table for correcting teacher names in planning_time_slots

CREATE TABLE IF NOT EXISTS planning_teacher_corrections (
  id BIGSERIAL PRIMARY KEY,
  raw_variant TEXT NOT NULL UNIQUE,
  canonical_name TEXT NOT NULL,
  confidence TEXT CHECK (confidence IN ('high', 'medium')),
  occurrences INTEGER,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Index on raw_variant for fast lookup during name correction
CREATE INDEX IF NOT EXISTS idx_planning_teacher_corrections_raw_variant 
  ON planning_teacher_corrections(raw_variant);

-- Index on canonical_name to group variants of same teacher
CREATE INDEX IF NOT EXISTS idx_planning_teacher_corrections_canonical_name 
  ON planning_teacher_corrections(canonical_name);

-- Enable RLS if needed in the future
ALTER TABLE planning_teacher_corrections ENABLE ROW LEVEL SECURITY;

-- Policy: Admins can read and modify; others cannot access
CREATE POLICY "admin_access_teacher_corrections" 
  ON planning_teacher_corrections
  FOR ALL
  USING (auth.jwt() ->> 'role' = 'admin' OR auth.jwt() ->> 'role' = 'admin_si')
  WITH CHECK (auth.jwt() ->> 'role' = 'admin' OR auth.jwt() ->> 'role' = 'admin_si');

COMMENT ON TABLE planning_teacher_corrections IS 'Ticket 669: Maps raw name variants to canonical teacher names for workload calculation fix';
