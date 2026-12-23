const FONT = 'Aptos'
const THIN = { style: 'thin', color: { argb: 'FFD5DEE6' } }
const CELL_BORDER = { top: THIN, bottom: THIN, left: THIN, right: THIN }

const HEADER_FILL = 'FF24577A'
// Teintes des cartes PFP de la page, foncées pour rester lisibles sous un texte blanc.
const PFP_COLORS = {
  PFP1A: { group: 'FF6D28D9', header: 'FFEDE9FE' },
  PFP1B: { group: 'FF0E7490', header: 'FFCFFAFE' },
  PFP2: { group: 'FF4338CA', header: 'FFE0E7FF' },
  PFP3: { group: 'FFBE185D', header: 'FFFCE7F3' },
  PFP4: { group: 'FFB45309', header: 'FFFEF3C7' }
}

const GROUP_ROW = 5
const HEADER_ROW = 6
const FIRST_DATA_ROW = 7
const FIRST_PFP_COLUMN = 3

const COUNT_FORMAT = '0;-0;"—"'
const DIFFERENCE_FORMAT = '+0;-0;0'

const solid = argb => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } })
const centered = { horizontal: 'center', vertical: 'middle' }

const highlight = (operator, formula, fill, text, priority) => ({
  type: 'cellIs',
  operator,
  formulae: [formula],
  priority,
  style: {
    // Excel lit la couleur de fond d'une mise en forme conditionnelle dans bgColor.
    fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: fill } },
    font: { bold: true, color: { argb: text } }
  }
})

/**
 * Classeur du récapitulatif des offres. Les écarts et les totaux sont des formules
 * et les couleurs des mises en forme conditionnelles : elles suivent les corrections
 * saisies dans Excel.
 *
 * @param {Array<{ institutionName: string, placeCount: number, metrics: Record<string, { offers: number, proposals: number }> }>} rows
 * @param {Array<{ pfp: string, targetClass: string }>} pfps PFP à exporter, dans l'ordre
 */
export function createOffersRecapWorkbook(ExcelJS, {
  rows,
  pfps,
  yearLabel,
  filterLabels = [],
  anomalies = [],
  generatedAt = new Date()
}) {
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'Plateforme HEdS'
  workbook.created = generatedAt
  workbook.modified = generatedAt
  workbook.calcProperties.fullCalcOnLoad = true

  const sheet = workbook.addWorksheet(`Offres ${yearLabel}`, {
    views: [{ state: 'frozen', xSplit: 1, ySplit: HEADER_ROW, showGridLines: false }]
  })

  const totalColumn = FIRST_PFP_COLUMN + pfps.length * 3
  const letter = index => sheet.getColumn(index).letter

  sheet.getColumn(1).width = 44
  sheet.getColumn(2).width = 14
  for (let index = FIRST_PFP_COLUMN; index < totalColumn; index += 1) sheet.getColumn(index).width = 14
  sheet.getColumn(totalColumn).width = 13

  const title = sheet.getCell('A1')
  title.value = `Récapitulatif des offres — ${yearLabel}`
  title.font = { name: FONT, size: 16, bold: true, color: { argb: 'FF17324D' } }
  sheet.getRow(1).height = 28

  const count = `${rows.length} institution${rows.length > 1 ? 's' : ''}`
  sheet.getCell('A2').value = `Export du ${generatedAt.toLocaleDateString('fr-CH')} · ${count}`
  sheet.getCell('A3').value = `Filtres : ${filterLabels.length ? filterLabels.join(' · ') : 'aucun'}`
  for (const address of ['A2', 'A3']) {
    sheet.getCell(address).font = { name: FONT, size: 10, color: { argb: 'FF526579' } }
  }

  const paintHeader = (cell, value, fill, color) => {
    cell.value = value
    cell.font = { name: FONT, size: 10, bold: true, color: { argb: color } }
    cell.fill = solid(fill)
    cell.alignment = { ...centered, wrapText: true }
    cell.border = CELL_BORDER
  }

  // La première ligne d'en-tête groupe les colonnes, la seconde porte les filtres Excel.
  for (const index of [1, 2, totalColumn]) {
    paintHeader(sheet.getCell(GROUP_ROW, index), null, HEADER_FILL, 'FFFFFFFF')
  }
  paintHeader(sheet.getCell(HEADER_ROW, 1), 'Institution', HEADER_FILL, 'FFFFFFFF')
  paintHeader(sheet.getCell(HEADER_ROW, 2), 'Sites / places', HEADER_FILL, 'FFFFFFFF')
  paintHeader(sheet.getCell(HEADER_ROW, totalColumn), 'Écart total', HEADER_FILL, 'FFFFFFFF')

  pfps.forEach(({ pfp, targetClass }, position) => {
    const start = FIRST_PFP_COLUMN + position * 3
    const colors = PFP_COLORS[pfp]
    sheet.mergeCells(GROUP_ROW, start, GROUP_ROW, start + 2)
    paintHeader(sheet.getCell(GROUP_ROW, start), `${pfp} · ${targetClass}`, colors.group, 'FFFFFFFF')
    ;['Offre', 'Proposition', 'Écart'].forEach((label, offset) => {
      paintHeader(sheet.getCell(HEADER_ROW, start + offset), label, colors.header, 'FF17324D')
    })
  })
  sheet.getRow(GROUP_ROW).height = 22
  sheet.getRow(HEADER_ROW).height = 24

  const differenceFormula = (rowNumber, start) =>
    `${letter(start + 1)}${rowNumber}-${letter(start)}${rowNumber}`
  const totalFormula = rowNumber =>
    pfps.map((_, position) => `${letter(FIRST_PFP_COLUMN + position * 3 + 2)}${rowNumber}`).join('+')

  const styleRow = (row, { bold = false, fill } = {}) => {
    row.height = 20
    for (let index = 1; index <= totalColumn; index += 1) {
      const cell = row.getCell(index)
      const isDifference = index === totalColumn || (index >= FIRST_PFP_COLUMN && (index - FIRST_PFP_COLUMN) % 3 === 2)
      cell.font = { name: FONT, size: 10, bold: bold || index === totalColumn }
      cell.border = CELL_BORDER
      cell.alignment = index === 1 ? { vertical: 'middle' } : centered
      if (index > 1) cell.numFmt = isDifference ? DIFFERENCE_FORMAT : COUNT_FORMAT
      if (fill) cell.fill = solid(fill)
    }
  }

  const sums = { places: 0, pfps: pfps.map(() => ({ offers: 0, proposals: 0 })) }
  rows.forEach((source, rowIndex) => {
    const rowNumber = FIRST_DATA_ROW + rowIndex
    const row = sheet.getRow(rowNumber)
    row.getCell(1).value = source.institutionName
    row.getCell(2).value = source.placeCount
    sums.places += source.placeCount

    let totalDifference = 0
    pfps.forEach(({ pfp }, position) => {
      const start = FIRST_PFP_COLUMN + position * 3
      const { offers, proposals } = source.metrics[pfp]
      row.getCell(start).value = offers
      row.getCell(start + 1).value = proposals
      row.getCell(start + 2).value = { formula: differenceFormula(rowNumber, start), result: proposals - offers }
      totalDifference += proposals - offers
      sums.pfps[position].offers += offers
      sums.pfps[position].proposals += proposals
    })
    row.getCell(totalColumn).value = { formula: totalFormula(rowNumber), result: totalDifference }
    styleRow(row, { fill: rowIndex % 2 ? 'FFF6F9FB' : undefined })
  })

  if (rows.length) {
    const lastDataRow = FIRST_DATA_ROW + rows.length - 1
    const totalRowNumber = lastDataRow + 1
    const totalRow = sheet.getRow(totalRowNumber)
    // SUBTOTAL(109) ne compte que les lignes visibles quand on filtre dans Excel.
    const subtotal = (index, result) => ({
      formula: `SUBTOTAL(109,${letter(index)}${FIRST_DATA_ROW}:${letter(index)}${lastDataRow})`,
      result
    })

    totalRow.getCell(1).value = 'Total'
    totalRow.getCell(2).value = subtotal(2, sums.places)
    let totalDifference = 0
    sums.pfps.forEach(({ offers, proposals }, position) => {
      const start = FIRST_PFP_COLUMN + position * 3
      totalRow.getCell(start).value = subtotal(start, offers)
      totalRow.getCell(start + 1).value = subtotal(start + 1, proposals)
      totalRow.getCell(start + 2).value = { formula: differenceFormula(totalRowNumber, start), result: proposals - offers }
      totalDifference += proposals - offers
    })
    totalRow.getCell(totalColumn).value = { formula: totalFormula(totalRowNumber), result: totalDifference }
    styleRow(totalRow, { bold: true, fill: 'FFDCE7EE' })
    totalRow.height = 24

    let priority = 1
    const columnRange = (index, lastRow) => `${letter(index)}${FIRST_DATA_ROW}:${letter(index)}${lastRow}`
    const differenceRules = () => [
      highlight('equal', '0', 'FFDCFCE7', 'FF166534', priority++),
      highlight('greaterThan', '0', 'FFFFEDD5', 'FF9A3412', priority++),
      highlight('lessThan', '0', 'FFFEE2E2', 'FF991B1B', priority++)
    ]
    pfps.forEach((_, position) => {
      const start = FIRST_PFP_COLUMN + position * 3
      sheet.addConditionalFormatting({
        ref: columnRange(start, lastDataRow),
        rules: [highlight('greaterThan', '0', 'FFDCFCE7', 'FF166534', priority++)]
      })
      sheet.addConditionalFormatting({
        ref: columnRange(start + 1, lastDataRow),
        rules: [highlight('greaterThan', '0', 'FFDBEAFE', 'FF1E40AF', priority++)]
      })
      sheet.addConditionalFormatting({ ref: columnRange(start + 2, totalRowNumber), rules: differenceRules() })
    })
    sheet.addConditionalFormatting({ ref: columnRange(totalColumn, totalRowNumber), rules: differenceRules() })

    sheet.autoFilter = `A${HEADER_ROW}:${letter(totalColumn)}${lastDataRow}`
  }

  sheet.pageSetup = {
    orientation: pfps.length > 1 ? 'landscape' : 'portrait',
    paperSize: 9,
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    printTitlesRow: `${GROUP_ROW}:${HEADER_ROW}`,
    margins: { left: 0.3, right: 0.3, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 }
  }
  sheet.headerFooter.oddFooter = `&LPlateforme HEdS&C${yearLabel}&RPage &P / &N`

  if (anomalies.length) addAnomaliesSheet(workbook, anomalies)

  return workbook
}

function addAnomaliesSheet(workbook, anomalies) {
  const sheet = workbook.addWorksheet('Anomalies', { views: [{ state: 'frozen', ySplit: 1 }] })
  sheet.columns = [
    { header: 'Type', key: 'type', width: 34 },
    { header: 'Institution (id)', key: 'institutionId', width: 20 },
    { header: 'Place (id)', key: 'placeId', width: 20 },
    { header: 'Champ', key: 'field', width: 24 }
  ]
  anomalies.forEach(({ type, institutionId, placeId, field }) => {
    sheet.addRow({ type, institutionId: institutionId || '', placeId: placeId || '', field: field || '' })
  })
  sheet.getRow(1).eachCell(cell => {
    cell.font = { name: FONT, size: 10, bold: true, color: { argb: 'FFFFFFFF' } }
    cell.fill = solid('FFB45309')
  })
}
