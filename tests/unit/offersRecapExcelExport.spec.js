import ExcelJS from 'exceljs'
import { describe, expect, it } from 'vitest'
import { createOffersRecapWorkbook } from '@/utils/offersRecapExcelExport'

const metric = (offers, proposals) => ({ offers, proposals })

const options = {
  rows: [
    { institutionName: 'Clinique A', placeCount: 2, metrics: { PFP1A: metric(3, 1), PFP1B: metric(2, 2) } },
    { institutionName: 'Hôpital B', placeCount: 1, metrics: { PFP1A: metric(0, 0), PFP1B: metric(1, 4) } }
  ],
  pfps: [{ pfp: 'PFP1A', targetClass: 'BA26' }, { pfp: 'PFP1B', targetClass: 'BA26' }],
  yearLabel: '2026-2027',
  filterLabels: ['classe BA26'],
  generatedAt: new Date('2026-12-23T08:00:00Z')
}

const exportAndRead = async overrides => {
  const buffer = await createOffersRecapWorkbook(ExcelJS, { ...options, ...overrides }).xlsx.writeBuffer()
  const parsed = new ExcelJS.Workbook()
  await parsed.xlsx.load(buffer)
  return parsed
}

describe('export Excel du récapitulatif des offres', () => {
  it('n’écrit que les PFP demandés, avec leur classe', async () => {
    const sheet = (await exportAndRead()).getWorksheet('Offres 2026-2027')

    expect(sheet.getCell('A3').value).toBe('Filtres : classe BA26')
    expect(sheet.getCell('C5').value).toBe('PFP1A · BA26')
    expect(sheet.getCell('F5').value).toBe('PFP1B · BA26')
    expect(sheet.getRow(6).values.slice(1)).toEqual([
      'Institution', 'Sites / places',
      'Offre', 'Proposition', 'Écart',
      'Offre', 'Proposition', 'Écart',
      'Écart total'
    ])
    expect(sheet.autoFilter).toBe('A6:I8')
  })

  it('écrit des nombres et des formules modifiables, avec les totaux', async () => {
    const sheet = (await exportAndRead()).getWorksheet('Offres 2026-2027')

    expect(sheet.getCell('C7').value).toBe(3)
    expect(sheet.getCell('E7').value).toEqual({ formula: 'D7-C7', result: -2 })
    expect(sheet.getCell('I8').value).toEqual({ formula: 'E8+H8', result: 3 })
    expect(sheet.getCell('A9').value).toBe('Total')
    expect(sheet.getCell('G9').value).toEqual({ formula: 'SUBTOTAL(109,G7:G8)', result: 6 })
    expect(sheet.getCell('I9').value).toEqual({ formula: 'E9+H9', result: 1 })
  })

  it('colore les en-têtes et les valeurs', async () => {
    const sheet = (await exportAndRead()).getWorksheet('Offres 2026-2027')

    expect(sheet.getCell('C5').fill.fgColor.argb).toBe('FF6D28D9')
    const difference = sheet.conditionalFormattings.find(({ ref }) => ref === 'E7:E9')
    expect(difference.rules.map(rule => rule.operator)).toEqual(['equal', 'greaterThan', 'lessThan'])
  })

  it('isole les anomalies dans une feuille présente seulement s’il y en a', async () => {
    expect((await exportAndRead()).worksheets).toHaveLength(1)

    const workbook = await exportAndRead({ anomalies: [{ type: 'missing_place_id', institutionId: '7' }] })
    expect(workbook.getWorksheet('Anomalies').getRow(2).values.slice(1, 3)).toEqual(['missing_place_id', '7'])
  })
})
