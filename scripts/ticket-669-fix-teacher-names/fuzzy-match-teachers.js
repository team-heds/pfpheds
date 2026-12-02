import { readFileSync, writeFileSync } from 'fs';
import { join } from 'path';

// Simple fuzzy matching functions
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

function stringSimilarity(str1, str2) {
  const s1 = normalizeForMatching(str1);
  const s2 = normalizeForMatching(str2);

  if (s1 === s2) return 1;
  if (s1.length === 0 || s2.length === 0) return 0;

  // Levenshtein distance
  const longer = s1.length > s2.length ? s1 : s2;
  const shorter = s1.length > s2.length ? s2 : s1;

  if (longer.length === 0) return 1;

  const costs = [];
  for (let i = 0; i <= longer.length; i++) {
    let lastValue = i;
    for (let j = 0; j <= shorter.length; j++) {
      if (i === 0) {
        costs[j] = j;
      } else if (j > 0) {
        let newValue = costs[j - 1];
        if (longer.charAt(i - 1) !== shorter.charAt(j - 1)) {
          newValue = Math.min(Math.min(newValue, lastValue), costs[j]) + 1;
        }
        costs[j - 1] = lastValue;
        lastValue = newValue;
      }
    }
    if (i > 0) costs[shorter.length] = lastValue;
  }

  return 1 - costs[shorter.length] / longer.length;
}

function findBestMatches(names, name) {
  const scores = names
    .filter(n => n !== name)
    .map(n => ({
      name: n,
      score: stringSimilarity(name, n),
    }))
    .sort((a, b) => b.score - a.score);

  return scores.slice(0, 3);
}

function determineConfidence(bestMatch) {
  if (!bestMatch || bestMatch.score === 0) return 'no_match';
  if (bestMatch.score >= 0.95) return 'high';
  if (bestMatch.score >= 0.85) return 'medium';
  if (bestMatch.score >= 0.7) return 'low';
  return 'ambiguous';
}

function isJunkName(name) {
  const junk = [
    '?',
    'enseigant',
    'enseignant',
    'intervenants',
    'à définir',
    'àdéfinir',
    'à repourvoir',
    'a repourvoir',
    'a réattribuer',
    'réattribuer',
    'nouveau',
    'prof',
    'rm',
    "pas d'enseignant",
    'd\'enseignant',
    'vacataire',
    'postulation',
    'queer',
    'sipe',
    'arfec',
    'bibliothèque',
    'médiation',
    'infirmière',
    'diététicienne',
    'physio',
  ];

  const normalized = normalizeForMatching(name).toLowerCase();
  return junk.some(j => normalized.includes(j.toLowerCase()));
}

function processCSV(inputPath, outputPath) {
  const content = readFileSync(inputPath, 'utf-8');
  const lines = content.split('\n').filter(l => l.trim());
  
  // Parse CSV
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    let name = '';
    let occurrences = '';
    
    // Handle quoted fields
    if (line.startsWith('"')) {
      const closeQuote = line.indexOf('"', 1);
      name = line.substring(1, closeQuote);
      const rest = line.substring(closeQuote + 1).split(',');
      occurrences = rest[1] || '';
    } else {
      const parts = line.split(',');
      name = parts[0];
      occurrences = parts[1] || '';
    }

    rows.push({
      raw_name: name.trim(),
      occurrences: parseInt(occurrences) || 0,
    });
  }

  console.log(`📊 Processing ${rows.length} names...`);

  // Filter actual teacher names (non-junk)
  const validNames = rows.filter(r => !isJunkName(r.raw_name));
  const validNameList = validNames.map(r => r.raw_name);

  console.log(`✅ ${validNames.length} valid teacher names`);
  console.log(`⚠️  ${rows.length - validNames.length} junk/placeholder names\n`);

  // Generate enriched CSV
  let csv = 'raw_name,occurrences,match_score,best_match,confidence,status\n';

  rows.forEach(row => {
    const isJunk = isJunkName(row.raw_name);
    
    if (isJunk) {
      csv += `"${escape(row.raw_name)}",${row.occurrences},,,"junk"\n`;
    } else {
      const matches = findBestMatches(validNameList, row.raw_name);
      const bestMatch = matches[0] || null;
      const score = bestMatch ? Math.round(bestMatch.score * 100) / 100 : 0;
      const confidence = determineConfidence(bestMatch);
      const bestMatchName = bestMatch?.name || '';

      csv += `"${escape(row.raw_name)}",${row.occurrences},${score},"${escape(bestMatchName)}","${confidence}",pending\n`;
    }
  });

  writeFileSync(outputPath, csv);
  console.log(`✅ CSV enrichi généré: ${outputPath}\n`);

  // Print summary
  const highConfidence = rows.filter(r => !isJunkName(r.raw_name)).filter(r => {
    const matches = findBestMatches(validNameList, r.raw_name);
    return matches[0] && matches[0].score >= 0.95;
  }).length;

  const noMatch = rows.filter(r => !isJunkName(r.raw_name)).filter(r => {
    const matches = findBestMatches(validNameList, r.raw_name);
    return !matches[0] || matches[0].score < 0.7;
  }).length;

  console.log(`📈 Statistiques:`);
  console.log(`  - High confidence (≥0.95): ${highConfidence}`);
  console.log(`  - No match (<0.7): ${noMatch}`);
  console.log(`  - Junk/placeholder: ${rows.length - validNames.length}`);
}

function escape(str) {
  return str.replace(/"/g, '""');
}

const inputPath = join(process.cwd(), 'scripts', 'ticket-669-fix-teacher-names', 'teacher-names-export.csv');
const outputPath = join(process.cwd(), 'scripts', 'ticket-669-fix-teacher-names', 'teacher-names-with-matches.csv');

processCSV(inputPath, outputPath);
