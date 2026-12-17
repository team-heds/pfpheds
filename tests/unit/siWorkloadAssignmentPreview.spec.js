import { describe, expect, it } from 'vitest'
import { calculateAssignmentPreview } from '@/service/workloadService'

describe('siWorkloadAssignmentPreview', () => {
  describe('calculateAssignmentPreview', () => {
    it('calculates with 1 enseignant: coefficient 4.0', () => {
      const slot = { startTime: '08:00', endTime: '08:45', activity_type: 'Cours' }
      const selectedTeacherIds = ['teacher-1']
      const currentTeacherWorkloads = new Map([
        ['teacher-1', { id: 'teacher-1', name: 'John Doe', currentWeighted: 20 }]
      ])

      const result = calculateAssignmentPreview(slot, selectedTeacherIds, currentTeacherWorkloads)

      expect(result).toHaveLength(1)
      expect(result[0].addedPeriods).toBe(4)
      expect(result[0].newWeighted).toBe(24)
      expect(result[0].isOverloaded).toBe(false)
    })

    it('calculates with 2 enseignants: coefficient 2.5', () => {
      const slot = { startTime: '08:00', endTime: '08:45', activity_type: 'Cours' }
      const selectedTeacherIds = ['teacher-1', 'teacher-2']
      const currentTeacherWorkloads = new Map([
        ['teacher-1', { id: 'teacher-1', name: 'John Doe', currentWeighted: 50 }],
        ['teacher-2', { id: 'teacher-2', name: 'Jane Smith', currentWeighted: 60 }]
      ])

      const result = calculateAssignmentPreview(slot, selectedTeacherIds, currentTeacherWorkloads)

      expect(result[0].addedPeriods).toBe(2.5)
      expect(result[0].newWeighted).toBe(52.5)
      expect(result[1].newWeighted).toBe(62.5)
    })

    it('applies coefficient 1.6 for Atelier', () => {
      const slot = { startTime: '08:00', endTime: '08:45', activity_type: 'Atelier' }
      const selectedTeacherIds = ['teacher-1']
      const currentTeacherWorkloads = new Map([
        ['teacher-1', { id: 'teacher-1', name: 'John Doe', currentWeighted: 30 }]
      ])

      const result = calculateAssignmentPreview(slot, selectedTeacherIds, currentTeacherWorkloads)

      expect(result[0].addedPeriods).toBe(1.6)
      expect(result[0].newWeighted).toBe(31.6)
    })

    it('detects overload when > 100%', () => {
      const slot = { startTime: '08:00', endTime: '08:45', activity_type: 'Cours' }
      const selectedTeacherIds = ['teacher-1']
      const currentTeacherWorkloads = new Map([
        ['teacher-1', { id: 'teacher-1', name: 'John Doe', currentWeighted: 98 }]
      ])

      const result = calculateAssignmentPreview(slot, selectedTeacherIds, currentTeacherWorkloads)

      expect(result[0].isOverloaded).toBe(true)
      expect(result[0].newWeighted).toBe(102)
    })

    it('returns empty array when no teachers selected', () => {
      const slot = { startTime: '08:00', endTime: '08:45', activity_type: 'Cours' }
      const result = calculateAssignmentPreview(slot, [], new Map())
      expect(result).toEqual([])
    })
  })
})
