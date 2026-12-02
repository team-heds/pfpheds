CREATE TABLE planning_teacher_corrections (
  id BIGSERIAL PRIMARY KEY,
  raw_variant TEXT NOT NULL UNIQUE,
  canonical_name TEXT NOT NULL,
  confidence TEXT CHECK (confidence IN ('high', 'medium', 'low', 'ambiguous')),
  occurrences INTEGER,
  notes TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);
