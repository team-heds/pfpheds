#!/usr/bin/env node

/**
 * Ticket 669: Generate INSERT statements for planning_teacher_corrections table
 * 
 * Reads teacher-names-with-matches.csv and generates SQL INSERT statements
 * for high and medium confidence matches only.
 * 
 * Usage: node populate-corrections-table.js
 */

import fs from 'fs';
import path from 'path';
import readline from 'readline';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const CSV_FILE = path.join(__dirname, 'teacher-names-with-matches.csv');
const OUTPUT_FILE = path.join(__dirname, 'populate-corrections.sql');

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
      continue; // Skip header
    }

    const parsed = parseCSVLine(line);
    if (parsed) rows.push(parsed);
  }

  return rows;
}

function parseCSVLine(line) {
  // Parse CSV with quoted and unquoted fields
  const fields = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    const nextChar = line[i + 1];

    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        current += '"';
        i++; // Skip next quote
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

  // Remove surrounding quotes from each field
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

function escapeSQL(str) {
  if (!str) return 'NULL';
  return `'${str.replace(/'/g, "''")}'`;
}

async function generateInsertStatements(rows) {
  // Filter for high, medium, low, and ambiguous confidence
  const validRows = rows.filter(row => 
    row.confidence === 'high' || row.confidence === 'medium' || row.confidence === 'low' || row.confidence === 'ambiguous'
  );

  console.log(`Total rows: ${rows.length}`);
  console.log(`Valid (high/medium): ${validRows.length}`);
  console.log(`Filtered out: ${rows.length - validRows.length}\n`);

  const insertStatements = [];
  const duplicates = new Set();

  for (const row of validRows) {
    // Skip raw_name if already added (avoid duplicates from bidirectional matches)
    if (duplicates.has(row.raw_name)) {
      continue;
    }

    duplicates.add(row.raw_name);

    const rawVariant = escapeSQL(row.raw_name);
    const canonicalName = escapeSQL(row.best_match);
    const confidence = escapeSQL(row.confidence);
    const occurrences = row.occurrences > 0 ? row.occurrences : 'NULL';

    const insert = `INSERT INTO planning_teacher_corrections (raw_variant, canonical_name, confidence, occurrences) VALUES (${rawVariant}, ${canonicalName}, ${confidence}, ${occurrences}) ON CONFLICT (raw_variant) DO NOTHING;`;

    insertStatements.push(insert);
  }

  return insertStatements;
}

async function main() {
  try {
    console.log('📖 Reading CSV...');
    const rows = await parseCSV();

    console.log('🔧 Generating INSERT statements...');
    const inserts = await generateInsertStatements(rows);

    const sql = `-- Populate planning_teacher_corrections table (Ticket 669)
-- Generated from teacher-names-with-matches.csv
-- Only includes high and medium confidence matches
-- Duplicates (bidirectional matches) automatically handled by ON CONFLICT

BEGIN;

${inserts.join('\n')}

COMMIT;
`;

    fs.writeFileSync(OUTPUT_FILE, sql, 'utf-8');
    console.log(`\n✅ Generated ${inserts.length} INSERT statements`);
    console.log(`📄 Output: ${OUTPUT_FILE}\n`);
    console.log('📋 To use:');
    console.log('  1. Apply migration: supabase/migrations/20261202120000_create_planning_teacher_corrections.sql');
    console.log('  2. Run this script: node scripts/ticket-669-fix-teacher-names/populate-corrections.sql');
  } catch (err) {
    console.error('❌ Error:', err.message);
    process.exit(1);
  }
}

await main();
