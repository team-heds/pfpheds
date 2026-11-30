import { defineStore } from 'pinia'
import { ref } from 'vue'
import { supabase } from '@/supabase.js'

// La colonne s'appelle `title` ; ces écrans la lisent sous le nom `name`.
// Ces écrans sont publics : les visiteurs n'ont pas accès aux noms et e-mails des responsables.
const PUBLIC_MODULE_COLUMNS = 'id,code,short_code,number,name:title,color,description,year,credits,heures_contact,track_id,created_at,updated_at'

const toRow = ({ name, ...payload }) => (name === undefined ? payload : { ...payload, title: name })

export const useModulesStore = defineStore('modulesStore', () => {
  const items = ref([])
  const loading = ref(false)
  const error = ref(null)

  const fetchAll = async () => {
    loading.value = true
    error.value = null
    const { data, error: err } = await supabase
      .from('modules')
      .select(PUBLIC_MODULE_COLUMNS)
      .order('title', { ascending: true })
    if (err) error.value = err.message
    else items.value = data || []
    loading.value = false
    return items.value
  }

  const getById = async (id) => {
    const { data, error: err } = await supabase
      .from('modules')
      .select(PUBLIC_MODULE_COLUMNS)
      .eq('id', id)
      .single()
    if (err) throw err
    return data
  }

  const createOne = async (payload) => {
    const { data, error: err } = await supabase
      .from('modules')
      .insert(toRow(payload))
      .select(PUBLIC_MODULE_COLUMNS)
      .single()
    if (err) throw err
    items.value.push(data)
    return data
  }

  const updateOne = async (id, payload) => {
    const { data, error: err } = await supabase
      .from('modules')
      .update(toRow(payload))
      .eq('id', id)
      .select(PUBLIC_MODULE_COLUMNS)
      .single()
    if (err) throw err
    const idx = items.value.findIndex(s => s.id === id)
    if (idx !== -1) items.value[idx] = data
    return data
  }

  const removeOne = async (id) => {
    const { error: err } = await supabase
      .from('modules')
      .delete()
      .eq('id', id)
    if (err) throw err
    items.value = items.value.filter(s => s.id !== id)
    return true
  }

  return { items, loading, error, fetchAll, getById, createOne, updateOne, removeOne }
})
