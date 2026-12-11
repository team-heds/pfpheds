const COLUMNS = [
  ['Module', 24],
  ['Cours', 34],
  ['Jour', 16],
  ['Horaire', 18],
  ['Volontaires', 42],
  ['Enseignant affecté', 36],
  ['Statut', 18]
]

const cleanText = value => String(value ?? '').replace(/\s+/g, ' ').trim()

export function buildSIPostulationExportRows({ rows = [], votesBySlotId = {}, assignmentsBySlotId = {} } = {}) {
  return rows.map(row => {
    const slotKey = String(row?.slotId ?? row?.id ?? '')
    const assignments = assignmentsBySlotId[slotKey] || []
    const currentAssignment = assignments.find(assignment => assignment.status === 'assigned')
    const volunteers = votesBySlotId[slotKey] || []

    return {
      Module: [cleanText(row.moduleNumber), cleanText(row.moduleTitle)].filter(Boolean).join(' — '),
      Cours: cleanText(row.courseTitle),
      Jour: cleanText(row.dayLabel),
      Horaire: cleanText(row.timeRange),
      Volontaires: volunteers.map(cleanText).filter(Boolean).join(', '),
      'Enseignant affecté': (currentAssignment?.assigned_teacher_labels || []).map(cleanText).filter(Boolean).join(', '),
      Statut: currentAssignment ? 'Affecté' : volunteers.length ? 'En attente d’affectation' : 'Sans volontaire'
    }
  })
}

export function createSIPostulationWorkbook(ExcelJS, { rows, yearLabel, generatedAt = new Date() }) {
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'Plateforme HEdS'
  workbook.created = generatedAt
  workbook.modified = generatedAt

  const worksheet = workbook.addWorksheet(`Postulations ${yearLabel}`.slice(0, 31), {
    views: [{ state: 'frozen', xSplit: 2, ySplit: 5, topLeftCell: 'C6', showGridLines: false }],
    properties: { defaultRowHeight: 20 }
  })
  worksheet.columns = COLUMNS.map(([key, width]) => ({ key, width }))

  const title = worksheet.getCell('A2')
  title.value = `Postulations Soins infirmiers — ${yearLabel}`
  title.font = { name: 'Aptos', size: 16, bold: true, color: { argb: 'FF17324D' } }
  title.alignment = { vertical: 'middle' }
  worksheet.getRow(2).height = 28

  const subtitle = worksheet.getCell('A3')
  subtitle.value = `Export du ${generatedAt.toLocaleDateString('fr-CH')} · ${rows.length} créneau${rows.length > 1 ? 'x' : ''}`
  subtitle.font = { name: 'Aptos', size: 10, italic: true, color: { argb: 'FF526579' } }
  worksheet.mergeCells(3, 1, 3, COLUMNS.length)
  worksheet.getRow(3).height = 22

  const dataRows = rows.length ? rows.map(row => COLUMNS.map(([key]) => row[key] ?? '')) : [COLUMNS.map(() => '')]
  worksheet.addTable({
    name: `Postulations_${String(yearLabel).replace(/[^A-Za-z0-9]/g, '_')}`,
    ref: 'A5',
    headerRow: true,
    totalsRow: false,
    style: { theme: 'TableStyleMedium2', showRowStripes: true },
    columns: COLUMNS.map(([name]) => ({ name })),
    rows: dataRows
  })

  const headerRow = worksheet.getRow(5)
  headerRow.height = 30
  headerRow.eachCell(cell => {
    cell.font = { name: 'Aptos', size: 10, bold: true, color: { argb: 'FFFFFFFF' } }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF24577A' } }
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
  })

  for (let rowIndex = 6; rowIndex <= 5 + dataRows.length; rowIndex += 1) {
    const row = worksheet.getRow(rowIndex)
    row.alignment = { vertical: 'top', wrapText: true }
    row.height = 34
  }

  worksheet.autoFilter = { from: 'A5', to: `G${5 + dataRows.length}` }
  worksheet.pageSetup = {
    orientation: 'landscape',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    paperSize: 9,
    margins: { left: 0.25, right: 0.25, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 }
  }
  worksheet.headerFooter.oddFooter = `&LPlateforme HEdS&C${yearLabel}&RPage &P / &N`

  return workbook
}
