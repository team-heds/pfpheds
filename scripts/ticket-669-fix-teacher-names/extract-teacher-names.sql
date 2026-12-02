-- Extract distinct teacher names from planning_time_slots
-- Run in Supabase SQL editor
-- Export result as CSV

WITH teacher_names AS (
  SELECT 
    DISTINCT teacher,
    COUNT(*) OVER (PARTITION BY teacher) as occurrences
  FROM planning_time_slots,
    LATERAL unnest(teachers) AS teacher
  WHERE archived_at IS NULL
    AND teacher IS NOT NULL
    AND teacher != ''
)
SELECT 
  teacher as raw_name,
  occurrences,
  'pending' as status
FROM teacher_names
ORDER BY teacher ASC;
