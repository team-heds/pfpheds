import ExcelJS from 'exceljs'
import { describe, expect, it } from 'vitest'
import { filterPostulationRowsForExport } from '@/domain/si/moduleOwnership'
import {
  buildSIPostulationExportRows,
  createSIPostulationWorkbook
} from '@/utils/siPostulationExcelExport'

describe('export Excel des postulations SI', () => {
  const rows = [
    {
      id: '10', slotId: 10, moduleCode: 'SI-A', moduleNumber: 'A1', moduleTitle: 'Soins',
      courseTitle: 'Communication', dayLabel: 'Lundi', timeRange: '09:00 - 10:00'
    },
    {
      id: '11', slotId: 11, moduleCode: 'SI-B', moduleNumber: 'B1', moduleTitle: 'Pratique',
      courseTitle: 'Évaluation', dayLabel: 'Mardi', timeRange: '10:00 - 11:00'
    }
  ]
  const modules = [
    { code: 'SI-A', responsable_email: 'rm.a@hevs.ch' },
    { code: 'SI-B', responsable_email: 'rm.b@hevs.ch' }
  ]

  it('limite les lignes d’export d’un RM à ses modules et laisse le secrétariat tout exporter', () => {
    expect(filterPostulationRowsForExport({ rows, modules, userEmail: 'rm.a@hevs.ch' }))
      .toEqual([rows[0]])
    expect(filterPostulationRowsForExport({ rows, modules, userEmail: 'secretariat@hevs.ch', canExportAll: true }))
      .toEqual(rows)
  })

  it('sépare volontaires, affectation active et créneau en attente', () => {
    const exportRows = buildSIPostulationExportRows({
      rows,
      votesBySlotId: { 10: ['Enseignante A'], 11: ['Enseignant B'] },
      assignmentsBySlotId: {
        10: [{ status: 'undone', assigned_teacher_labels: ['Ancien enseignant'] }],
        11: [{ status: 'assigned', assigned_teacher_labels: ['Enseignant B'] }]
      }
    })

    expect(exportRows[0]).toMatchObject({
      Volontaires: 'Enseignante A',
      'Enseignant affecté': '',
      Statut: 'En attente d’affectation'
    })
    expect(exportRows[1]).toMatchObject({
      Volontaires: 'Enseignant B',
      'Enseignant affecté': 'Enseignant B',
      Statut: 'Affecté'
    })
  })

  it('produit un classeur Excel avec les colonnes métier et l’année', async () => {
    const data = buildSIPostulationExportRows({ rows: [rows[0]] })
    const workbook = createSIPostulationWorkbook(ExcelJS, {
      rows: data,
      yearLabel: '2026-2027',
      generatedAt: new Date('2026-09-10T08:00:00Z')
    })
    const output = await workbook.xlsx.writeBuffer()
    const parsed = new ExcelJS.Workbook()
    await parsed.xlsx.load(output)
    const worksheet = parsed.getWorksheet('Postulations 2026-2027')

    expect(worksheet.getCell('A2').value).toBe('Postulations Soins infirmiers — 2026-2027')
    expect(worksheet.getCell('A5').value).toBe('Module')
    expect(worksheet.getCell('E5').value).toBe('Volontaires')
    expect(worksheet.getCell('G5').value).toBe('Statut')
    expect(worksheet.getCell('B6').value).toBe('Communication')
  })
})
