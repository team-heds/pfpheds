const test = require('node:test')
const assert = require('node:assert/strict')
const { keepPublishedAssignments } = require('../domain/assignmentPublication')

const row = (user_id, assigned_place_id, extra = {}) => ({ user_id, pfp_type: 'PFP1A', year: '2027', assigned_place_id, ...extra })

test('une attribution déjà publiée sur la même place n’est pas réenregistrée', () => {
  const { rows, keptPublished } = keepPublishedAssignments(
    [row('kim', 'P1'), row('alex', 'P2')],
    [row('kim', 'P1', { status: 'published' })]
  )
  assert.deepEqual(rows.map((r) => r.user_id), ['alex'])
  assert.deepEqual(keptPublished.map((r) => r.user_id), ['kim'])
})

test('une attribution publiée qui change de place repasse par la validation', () => {
  const { rows } = keepPublishedAssignments(
    [row('kim', 'P2')],
    [row('kim', 'P1', { status: 'published' })]
  )
  assert.deepEqual(rows.map((r) => r.user_id), ['kim'])
})

test('un brouillon ou une attribution non publiée est réenregistré', () => {
  const { rows } = keepPublishedAssignments(
    [row('kim', 'P1'), row('alex', 'P2')],
    [row('kim', 'P1', { status: 'draft' }), row('alex', 'P2', { status: 'assigned' })]
  )
  assert.equal(rows.length, 2)
})

test('une autre année ou un autre PFP ne protège pas la ligne', () => {
  const { rows } = keepPublishedAssignments(
    [row('kim', 'P1')],
    [row('kim', 'P1', { status: 'published', year: '2026' }), row('kim', 'P1', { status: 'published', pfp_type: 'PFP1B' })]
  )
  assert.equal(rows.length, 1)
})

const { isStudentVisibleResult } = require('../domain/assignmentPublication')

test('le résultat d’un étudiant reste caché tant qu’il n’est pas publié', () => {
  assert.equal(isStudentVisibleResult({ user_id: 'kim', status: 'assigned' }), false)
  assert.equal(isStudentVisibleResult({ user_id: 'kim', status: 'draft' }), false)
  assert.equal(isStudentVisibleResult({ user_id: 'kim', status: 'published' }), true)
  assert.equal(isStudentVisibleResult({ user_id: 'kim', status: 'assigned', pfp_validee: true }), true)
  assert.equal(isStudentVisibleResult({ user_id: null, status: null }), false)
  assert.equal(isStudentVisibleResult(null), false)
})
