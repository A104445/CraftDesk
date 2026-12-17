import { defineStore } from 'pinia'
import { ref } from 'vue'
import { supabase } from '../lib/supabase'
import type {
  Client,
  Material,
  Project,
  DailyLog,
  MaterialUnit,
  ProjectBillingType,
  ProjectStatus
} from '../types/database'

export interface QuoteRecord {
  id: string
  client_id: string | null
  title: string
  status: 'rascunho' | 'enviado' | 'adjudicado' | 'recusado'
  margin_pct: number
  iva_pct: number
  subtotal: number
  iva_amount: number
  total: number
  labor_hours: number
  materials_budget: number
}

export const useCraftStore = defineStore('craft', () => {
  const clients = ref<Client[]>([])
  const materials = ref<Material[]>([])
  const projects = ref<Project[]>([])
  const dailyLogs = ref<DailyLog[]>([])
  const quotes = ref<QuoteRecord[]>([])
  const loading = ref(false)

  async function fetchAll() {
    loading.value = true
    try {
      const [clientsRes, materialsRes, projectsRes, logsRes, quotesRes] = await Promise.all([
        supabase.from('clients').select('*').order('created_at', { ascending: false }),
        supabase.from('materials').select('*').order('created_at', { ascending: false }),
        supabase.from('projects').select('*').order('created_at', { ascending: false }),
        supabase
          .from('daily_logs')
          .select('*, daily_log_materials(*)')
          .order('log_date', { ascending: false }),
        supabase
          .from('quotes')
          .select('*, quote_items(*)')
          .order('created_at', { ascending: false })
      ])

      for (const res of [clientsRes, materialsRes, projectsRes, logsRes, quotesRes]) {
        if (res.error) console.error('Erro Supabase:', res.error)
      }

      if (clientsRes.data) clients.value = clientsRes.data
      if (materialsRes.data) materials.value = materialsRes.data
      if (projectsRes.data) projects.value = projectsRes.data

      if (logsRes.data) {
        dailyLogs.value = logsRes.data.map((row: any) => ({
          ...row,
          materials_used: (row.daily_log_materials || []).map((m: any) => ({
            material_id: m.material_id || '',
            name: m.description,
            unit: m.unit,
            quantity: Number(m.quantity),
            unit_price: Number(m.unit_price_snapshot)
          }))
        }))
      }

      if (quotesRes.data) {
        quotes.value = quotesRes.data.map((q: any) => {
          const items = q.quote_items || []
          const marginFactor = 1 + Number(q.margin_pct) / 100

          const baseSale = items.reduce(
            (acc: number, i: any) => acc + Number(i.quantity) * Number(i.unit_price),
            0
          )
          const subtotal = baseSale * marginFactor
          const iva_amount = subtotal * (Number(q.iva_pct) / 100)

          const labor_hours = items
            .filter((i: any) => i.item_type === 'mao_obra' || i.unit === 'h')
            .reduce((acc: number, i: any) => acc + Number(i.quantity), 0)

          const materials_budget =
            items
              .filter((i: any) => i.item_type !== 'mao_obra' && i.unit !== 'h')
              .reduce((acc: number, i: any) => acc + Number(i.quantity) * Number(i.unit_price), 0) *
            marginFactor

          return {
            id: q.id,
            client_id: q.client_id,
            title: q.title,
            status: q.status,
            margin_pct: Number(q.margin_pct),
            iva_pct: Number(q.iva_pct),
            subtotal,
            iva_amount,
            total: subtotal + iva_amount,
            labor_hours,
            materials_budget
          }
        })
      }
    } finally {
      loading.value = false
    }
  }

  async function addClient(payload: { name: string; phone?: string; address?: string }) {
    const { data, error } = await supabase
      .from('clients')
      .insert({
        name: payload.name,
        phone: payload.phone || null,
        address: payload.address || null
      })
      .select()
      .single()

    if (error) throw error
    if (data) clients.value.unshift(data)
  }

  async function addMaterial(payload: {
    name: string
    unit: MaterialUnit
    cost_price: number
    sale_price: number
  }) {
    const { data, error } = await supabase
      .from('materials')
      .insert(payload)
      .select()
      .single()

    if (error) throw error
    if (data) materials.value.unshift(data)
  }

  async function updateMaterial(
    id: string,
    payload: {
      name: string
      unit: MaterialUnit
      cost_price: number
      sale_price: number
    }
  ) {
    const { data, error } = await supabase
      .from('materials')
      .update(payload)
      .eq('id', id)
      .select()
      .single()

    if (error) throw error
    if (data) {
      const idx = materials.value.findIndex(m => m.id === id)
      if (idx !== -1) materials.value[idx] = data
    }
  }

  async function deleteMaterial(id: string) {
    const { error } = await supabase.from('materials').delete().eq('id', id)
    if (error) throw error
    materials.value = materials.value.filter(m => m.id !== id)
  }

  async function addProject(payload: {
    name: string
    location?: string
    client_id: string | null
    quote_id?: string | null
    billing_type: ProjectBillingType
    notes?: string
  }) {
    const { data, error } = await supabase
      .from('projects')
      .insert({
        name: payload.name,
        location: payload.location || null,
        client_id: payload.client_id,
        quote_id: payload.quote_id || null,
        billing_type: payload.billing_type,
        status: 'ativa',
        notes: payload.notes || null
      })
      .select()
      .single()

    if (error) throw error
    if (data) projects.value.unshift(data)
    return data
  }

  async function updateProjectStatus(id: string, status: ProjectStatus) {
    const { error } = await supabase.from('projects').update({ status }).eq('id', id)
    if (error) throw error
    const proj = projects.value.find(p => p.id === id)
    if (proj) proj.status = status
  }

  async function addDailyLog(payload: {
    project_id: string
    log_date: string
    workers_count: number
    hours_worked: number
    hourly_cost_snapshot: number
    hourly_rate_snapshot: number
    tasks_description: string
    notes: string
    materials_used: {
      material_id: string
      name: string
      unit: string
      quantity: number
      unit_price: number
    }[]
  }) {
    const { data: logRow, error: logError } = await supabase
      .from('daily_logs')
      .insert({
        project_id: payload.project_id,
        log_date: payload.log_date,
        workers_count: payload.workers_count,
        hours_worked: payload.hours_worked,
        hourly_cost_snapshot: payload.hourly_cost_snapshot,
        hourly_rate_snapshot: payload.hourly_rate_snapshot,
        tasks_description: payload.tasks_description || null,
        notes: payload.notes || null
      })
      .select()
      .single()

    if (logError) throw logError

    if (logRow && payload.materials_used.length > 0) {
      const itemsToInsert = payload.materials_used.map(m => {
        const catMat = materials.value.find(item => item.id === m.material_id)
        return {
          daily_log_id: logRow.id,
          material_id: m.material_id || null,
          description: m.name,
          unit: m.unit,
          quantity: m.quantity,
          unit_cost_snapshot: catMat ? catMat.cost_price : 0,
          unit_price_snapshot: m.unit_price
        }
      })

      const { error: matError } = await supabase.from('daily_log_materials').insert(itemsToInsert)
      if (matError) throw matError
    }

    if (logRow) {
      dailyLogs.value.unshift({
        ...logRow,
        materials_used: [...payload.materials_used]
      })
    }
  }

  async function addQuote(payload: {
    client_id: string | null
    title: string
    margin_pct: number
    iva_pct: number
    items: {
      description: string
      unit: string
      quantity: number
      unit_cost: number
      unit_price: number
      is_labor?: boolean
    }[]
  }) {
    const { data: quoteRow, error: quoteErr } = await supabase
      .from('quotes')
      .insert({
        client_id: payload.client_id,
        title: payload.title,
        status: 'rascunho',
        margin_pct: payload.margin_pct,
        iva_pct: payload.iva_pct
      })
      .select()
      .single()

    if (quoteErr) throw quoteErr

    if (quoteRow && payload.items.length > 0) {
      const { error: itemsErr } = await supabase.from('quote_items').insert(
        payload.items.map(i => ({
          quote_id: quoteRow.id,
          description: i.description,
          item_type: i.is_labor ? 'mao_obra' : 'material',
          unit: i.unit,
          quantity: i.quantity,
          unit_cost: i.unit_cost,
          unit_price: i.unit_price
        }))
      )
      if (itemsErr) throw itemsErr
    }

    await fetchAll()
  }

  async function awardQuote(quoteId: string) {
    const q = quotes.value.find(item => item.id === quoteId)
    if (!q) return

    const { error } = await supabase.from('quotes').update({ status: 'adjudicado' }).eq('id', quoteId)
    if (error) throw error

    q.status = 'adjudicado'
    await addProject({
      name: q.title,
      client_id: q.client_id,
      quote_id: q.id,
      billing_type: 'orcamento_fechado',
      notes: `Adjudicado (${q.total.toFixed(2)} € c/ IVA) · ${q.labor_hours}h previstas`
    })
  }

  async function updateClient(
    id: string,
    payload: { name: string; phone?: string | null; address?: string | null; notes?: string | null }
  ) {
    const { data, error } = await supabase
      .from('clients')
      .update({
        name: payload.name,
        phone: payload.phone ?? null,
        address: payload.address ?? null,
        notes: payload.notes ?? null
      })
      .eq('id', id)
      .select()
      .single()
  
    if (error) throw error
    if (data) {
      const idx = clients.value.findIndex(c => c.id === id)
      if (idx !== -1) clients.value[idx] = data
    }
  }
  
  async function deleteClient(id: string) {
    const { error } = await supabase.from('clients').delete().eq('id', id)
    if (error) throw error
    clients.value = clients.value.filter(c => c.id !== id)
  }
  
  async function updateProject(
    id: string,
    payload: {
      name: string
      location?: string | null
      client_id: string | null
      billing_type: ProjectBillingType
      notes?: string | null
    }
  ) {
    const { data, error } = await supabase
      .from('projects')
      .update({
        name: payload.name,
        location: payload.location ?? null,
        client_id: payload.client_id,
        billing_type: payload.billing_type,
        notes: payload.notes ?? null
      })
      .eq('id', id)
      .select()
      .single()
  
    if (error) throw error
    if (data) {
      const idx = projects.value.findIndex(p => p.id === id)
      if (idx !== -1) projects.value[idx] = data
    }
  }
  
  async function deleteProject(id: string) {
    const { error } = await supabase.from('projects').delete().eq('id', id)
    if (error) throw error
    projects.value = projects.value.filter(p => p.id !== id)
    dailyLogs.value = dailyLogs.value.filter(l => l.project_id !== id)
  }
  
  async function updateDailyLog(
    id: string,
    payload: {
      project_id: string
      log_date: string
      workers_count: number
      hours_worked: number
      hourly_rate_snapshot: number
      tasks_description: string | null
      notes: string | null
    }
  ) {
    const { data, error } = await supabase
      .from('daily_logs')
      .update(payload)
      .eq('id', id)
      .select()
      .single()
  
    if (error) throw error
    if (data) {
      const idx = dailyLogs.value.findIndex(l => l.id === id)
      if (idx !== -1) {
        dailyLogs.value[idx] = {
          ...dailyLogs.value[idx],
          ...data
        }
      }
    }
  }
  
  async function deleteDailyLog(id: string) {
    await supabase.from('daily_log_materials').delete().eq('daily_log_id', id)
    const { error } = await supabase.from('daily_logs').delete().eq('id', id)
    if (error) throw error
    dailyLogs.value = dailyLogs.value.filter(l => l.id !== id)
  }
  
  async function deleteQuote(id: string) {
    await supabase.from('quote_items').delete().eq('quote_id', id)
    const { error } = await supabase.from('quotes').delete().eq('id', id)
    if (error) throw error
    quotes.value = quotes.value.filter(q => q.id !== id)
  }

  return {
    clients,
    materials,
    projects,
    dailyLogs,
    quotes,
    loading,
    fetchAll,
    addClient,
    addMaterial,
    updateMaterial,
    deleteMaterial,
    addProject,
    updateProjectStatus,
    addDailyLog,
    addQuote,
    awardQuote,
    updateClient,
    deleteClient,
    updateProject,
    deleteProject,
    updateDailyLog,
    deleteDailyLog,
    deleteQuote
  }
})