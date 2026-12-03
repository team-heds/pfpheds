#!/usr/bin/env node

/**
 * Ticket 669: Generate corrections validation CSV and junk slots export
 *
 * Reads teacher-names-with-matches.csv, enriches with emails from Supabase,
 * deduplicates bidirectional pairs, and generates:
 * - corrections-a-valider.csv: for secretariat review
 * - creneaux-sans-enseignant.csv: slots with junk/missing teacher names
 *
 * Usage: node populate-corrections-table.js
 */

import fs from 'fs';
import path from 'path';
import readline from 'readline';
import { fileURLToPath } from 'url';
import { createClient } from '@supabase/supabase-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const CSV_FILE = path.join(__dirname, 'teacher-names-with-matches.csv');
const CORRECTIONS_OUTPUT = path.join(__dirname, 'corrections-a-valider.csv');
const JUNK_SLOTS_OUTPUT = path.join(__dirname, 'creneaux-sans-enseignant.csv');

// Supabase client
const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('❌ Missing environment variables:');
  console.error('   VITE_SUPABASE_URL:', supabaseUrl ? '✓' : '✗');
  console.error('   SUPABASE_SERVICE_ROLE_KEY:', supabaseServiceKey ? '✓' : '✗');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: { autoRefreshToken: false, persistSession: false }
});

async function parseCSV() {
  const fileStream = fs.createReadStream(CSV_FILE);
  const rl = readline.createInterface({
    input: fileStream,
    crlfDelay: Infinity,
  });

  const rows = [];
  let isFirstLine = true;

  for await (const line of rl) {
    if (isFirstLine) {
      isFirstLine = false;
      continue;
    }

    const parsed = parseCSVLine(line);
    if (parsed) rows.push(parsed);
  }

  return rows;
}

function parseCSVLine(line) {
  const fields = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    const nextChar = line[i + 1];

    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      fields.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  fields.push(current.trim());

  if (fields.length < 6) return null;

  const clean = (val) => val.startsWith('"') && val.endsWith('"') ? val.slice(1, -1) : val;
  const [rawName, occurrences, matchScore, bestMatch, confidence, status] = fields.map(clean);

  return {
    raw_name: rawName,
    occurrences: occurrences ? parseInt(occurrences, 10) : 0,
    match_score: matchScore ? parseFloat(matchScore) : null,
    best_match: bestMatch,
    confidence: confidence,
    status: status,
  };
}

function escapeCSVField(value) {
  if (!value) return '';
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function normalizeForMatching(str) {
  return str
    .toLowerCase()
    .trim()
    .replace(/[àâä]/g, 'a')
    .replace(/[éèêë]/g, 'e')
    .replace(/[îï]/g, 'i')
    .replace(/[ôö]/g, 'o')
    .replace(/[ûü]/g, 'u')
    .replace(/[ç]/g, 'c')
    .replace(/[-.\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isBidirectionalPair(row1, row2) {
  if (!row1.best_match || !row2.best_match) return false;
  const norm1 = normalizeForMatching(row1.raw_name);
  const norm2 = normalizeForMatching(row1.best_match);
  const norm3 = normalizeForMatching(row2.raw_name);
  const norm4 = normalizeForMatching(row2.best_match);

  return (norm1 === norm4 && norm2 === norm3);
}

function getCanonicalForm(raw, bestMatch) {
  // Prefer "Prénom Nom" (title case with capital letters)
  // Then "Nom Prénom"
  const forms = [raw, bestMatch].filter(Boolean);

  return forms.sort((a, b) => {
    // Count uppercase letters (prefer more capitals = proper names)
    const countCaps = (s) => (s.match(/[A-Z]/g) || []).length;
    return countCaps(b) - countCaps(a);
  })[0] || bestMatch || raw;
}

async function fetchTeacherEmail(teacherName) {
  if (!teacherName || teacherName === '') return null;

  // Normalize for matching
  const normalized = normalizeForMatching(teacherName);

  // Query user_profiles for matching names
  const { data: profiles, error } = await supabase
    .from('user_profiles')
    .select('email, forname, family_name, display_name')
    .limit(100);

  if (error || !profiles) return null;

  for (const profile of profiles) {
    const displayNorm = normalizeForMatching(profile.display_name || '');
    const fullNameNorm = normalizeForMatching(`${profile.forname || ''} ${profile.family_name || ''}`.trim());

    if (displayNorm === normalized || fullNameNorm === normalized) {
      return profile.email;
    }
  }

  return null;
}

async function fetchJunkSlots(junkNames) {
  if (junkNames.length === 0) return [];

  const slots = [];

  // Query planning_time_slots for each junk name
  for (const junkName of junkNames) {
    const { data, error } = await supabase
      .from('planning_time_slots')
      .select('week_number, day, class_code, module_code')
      .contains('teachers', [junkName])
      .is('archived_at', null)
      .limit(500);

    if (!error && data) {
      slots.push(...data.map(slot => ({ junk_name: junkName, ...slot })));
    }
  }

  return slots;
}

async function generateCorrectionsCsv(rows) {
  console.log('🔧 Processing corrections...');

  const processed = new Map(); // Track processed raw_names
  const bidirectionalPairs = new Set(); // Track pairs to skip

  // Identify bidirectional pairs
  for (let i = 0; i < rows.length; i++) {
    for (let j = i + 1; j < rows.length; j++) {
      if (isBidirectionalPair(rows[i], rows[j])) {
        bidirectionalPairs.add(i);
        bidirectionalPairs.add(j);
      }
    }
  }

  const csvLines = [];
  csvLines.push('raw_variant,occurrences,email_enseignant,confidence,decision,notes');

  // Fetch all emails in parallel to avoid repeated queries
  const emailCache = new Map();

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];

    // Skip junk entries (they go to separate file)
    if (row.confidence === 'junk') continue;

    // Handle bidirectional pairs: keep only canonical form
    if (bidirectionalPairs.has(i)) {
      const pairIndex = Array.from(bidirectionalPairs).find((j) => {
        if (j === i) return false;
        return isBidirectionalPair(row, rows[j]);
      });

      if (pairIndex !== undefined && pairIndex < i) {
        // Skip if we already processed the reverse pair
        const reverseRow = rows[pairIndex];
        const canonical = getCanonicalForm(row.raw_name, row.best_match);
        const reverseCanonical = getCanonicalForm(reverseRow.raw_name, reverseRow.best_match);
        if (canonical === reverseCanonical && i > pairIndex) {
          continue; // Skip duplicate
        }
      }
    }

    if (processed.has(row.raw_name)) continue;
    processed.set(row.raw_name, true);

    let email = '';
    let notes = '';

    // Fetch email for best_match
    if (row.best_match) {
      if (!emailCache.has(row.best_match)) {
        emailCache.set(row.best_match, await fetchTeacherEmail(row.best_match));
      }
      email = emailCache.get(row.best_match) || '';

      if (row.confidence === 'high' && !email) {
        notes = `Suggested match: ${row.best_match}`;
      } else if (row.confidence !== 'high') {
        notes = `Suggested match: ${row.best_match} (${row.match_score || 0})`;
      }
    }

    const fields = [
      escapeCSVField(row.raw_name),
      row.occurrences,
      row.confidence === 'high' ? email : '', // Pre-fill only for high confidence
      row.confidence,
      '', // decision (empty, to be filled by secretariat)
      row.confidence === 'high' ? '' : notes // notes with suggestion for non-high
    ];

    csvLines.push(fields.join(','));
  }

  return csvLines.join('\n');
}

async function generateJunkSlotsCsv(rows) {
  console.log('📍 Processing junk slots...');

  const junkNames = rows
    .filter(r => r.confidence === 'junk')
    .map(r => r.raw_name);

  if (junkNames.length === 0) {
    console.log('No junk entries found.');
    return 'week_number,day,class_code,module_code\n';
  }

  const slots = await fetchJunkSlots(junkNames);

  const csvLines = [];
  csvLines.push('week_number,day,class_code,module_code');

  const seenSlots = new Set();
  for (const slot of slots) {
    const key = `${slot.week_number}-${slot.day}-${slot.class_code}-${slot.module_code}`;
    if (!seenSlots.has(key)) {
      seenSlots.add(key);
      csvLines.push([
        slot.week_number || '',
        escapeCSVField(slot.day || ''),
        escapeCSVField(slot.class_code || ''),
        escapeCSVField(slot.module_code || '')
      ].join(','));
    }
  }

  return csvLines.join('\n');
}

async function main() {
  try {
    console.log('📖 Reading CSV...');
    const rows = await parseCSV();

    console.log(`✅ Loaded ${rows.length} rows`);

    const validRows = rows.filter(r =>
      r.confidence === 'high' || r.confidence === 'medium' ||
      r.confidence === 'low' || r.confidence === 'ambiguous' ||
      r.confidence === 'junk'
    );

    console.log(`Valid rows: ${validRows.length}`);
    console.log(`Filtered out: ${rows.length - validRows.length}\n`);

    // Generate corrections CSV
    const correctionsCsv = await generateCorrectionsCsv(validRows);
    fs.writeFileSync(CORRECTIONS_OUTPUT, correctionsCsv, 'utf-8');
    console.log(`✅ Generated ${CORRECTIONS_OUTPUT}`);

    // Generate junk slots CSV
    const junkSlotsCsv = await generateJunkSlotsCsv(validRows);
    fs.writeFileSync(JUNK_SLOTS_OUTPUT, junkSlotsCsv, 'utf-8');
    console.log(`✅ Generated ${JUNK_SLOTS_OUTPUT}\n`);

    console.log('📋 Columns:');
    console.log('  corrections-a-valider.csv:');
    console.log('    - raw_variant: teacher name from planning_time_slots');
    console.log('    - occurrences: number of times this name appears');
    console.log('    - email_enseignant: pre-filled for high confidence');
    console.log('    - confidence: match confidence level');
    console.log('    - decision: (empty) to be filled by secretariat');
    console.log('    - notes: suggestions for non-high confidence\n');
    console.log('  creneaux-sans-enseignant.csv:');
    console.log('    - week_number, day, class_code, module_code for junk slots\n');
  } catch (err) {
    console.error('❌ Error:', err.message);
    process.exit(1);
  }
}

await main();
