import { createClient } from '@supabase/supabase-js';
import { writeFileSync } from 'fs';
import { join } from 'path';

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  console.error('❌ Missing VITE_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey);

async function extractTeacherNames() {
  console.log('🔍 Extracting teacher names from planning_time_slots...');

  // Fetch all planning_time_slots with teachers array
  const { data: slots, error } = await supabase
    .from('planning_time_slots')
    .select('teachers')
    .is('archived_at', null);

  if (error) {
    console.error('❌ Error fetching planning_time_slots:', error);
    process.exit(1);
  }

  // Collect all unique names from teachers array
  const namesSet = new Set();
  const namesFreq = {};

  slots.forEach(slot => {
    if (slot.teachers && Array.isArray(slot.teachers)) {
      slot.teachers.forEach(teacher => {
        if (teacher && typeof teacher === 'string') {
          const trimmed = teacher.trim();
          if (trimmed) {
            namesSet.add(trimmed);
            namesFreq[trimmed] = (namesFreq[trimmed] || 0) + 1;
          }
        }
      });
    }
  });

  const names = Array.from(namesSet).sort();

  console.log(`\n📊 Found ${names.length} unique teacher names`);
  console.log(`Total slots: ${slots.length}`);

  // Generate CSV
  const csv = generateCSV(names, namesFreq);
  
  const outputPath = join(process.cwd(), 'scripts', 'ticket-669', 'teacher-names-export.csv');
  writeFileSync(outputPath, csv);
  
  console.log(`\n✅ CSV exported to: ${outputPath}`);
  console.log(`\n📋 Sample (first 10 names):`);
  names.slice(0, 10).forEach((name, i) => {
    console.log(`  ${i + 1}. ${name} (${namesFreq[name]} occurrences)`);
  });
}

function generateCSV(names, freq) {
  let csv = 'raw_name,occurrences,status\n';
  
  names.forEach(name => {
    const escaped = `"${name.replace(/"/g, '""')}"`;
    csv += `${escaped},${freq[name] || 0},pending\n`;
  });

  return csv;
}

extractTeacherNames().catch(err => {
  console.error('❌ Fatal error:', err);
  process.exit(1);
});
