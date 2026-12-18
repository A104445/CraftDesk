import { defineStore } from 'pinia'
import { ref } from 'vue'
import { supabase } from '../lib/supabase'
import type {
  Client,
  Material,
  Project,
  DailyLog,
  StockMovement,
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
  const stockMovements = ref<StockMovement[]>([])
  const loading = ref(false)

  async function fetchAll() {
    loading.value = true
    try {
      const [clientsRes, materialsRes, projectsRes, logsRes, quotesRes, movementsRes] =
        await Promise.all([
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
            .order('created_at', { ascending: false }),
          supabase
            .from('stock_movements')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(100)
        ])

      for (const res of [clientsRes, materialsRes, projectsRes, logsRes, quotesRes, movementsRes]) {
        if (res.error) console.error('Erro Supabase:', res.error)
      }

      if (clientsRes.data) clients.value = clientsRes.data
      if (materialsRes.data) {
        materials.value = materialsRes.data.map((m: any) => ({
          ...m,
          cost_price: Number(m.cost_price ?? 0),
          sale_price: Number(m.sale_price ?? 0),
          stock_qty: Number(m.stock_qty ?? 0),
          min_stock_qty: Number(m.min_stock_qty ?? 0)
        }))
      }
      if (projectsRes.data) projects.value = projectsRes.data
      if (movementsRes.data) stockMovements.value = movementsRes.data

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

  async function addMaterial(payload: {
    name: string
    unit: MaterialUnit
    cost_price: number
    sale_price: number
    stock_qty?: number
    min_stock_qty?: number
  }) {
    const { data, error } = await supabase
      .from('materials')
      .insert({
        name: payload.name,
        unit: payload.unit,
        cost_price: payload.cost_price,
        sale_price: payload.sale_price,
        stock_qty: payload.stock_qty ?? 0,
        min_stock_qty: payload.min_stock_qty ?? 0
      })
      .select()
      .single()

    if (error) throw error
    if (data) {
      const normalized = {
        ...data,
        cost_price: Number(data.cost_price ?? 0),
        sale_price: Number(data.sale_price ?? 0),
        stock_qty: Number(data.stock_qty ?? 0),
        min_stock_qty: Number(data.min_stock_qty ?? 0)
      }
      materials.value.unshift(normalized)

      if (normalized.stock_qty > 0) {
        const { data: mov } = await supabase
          .from('stock_movements')
          .insert({
            material_id: normalized.id,
            movement_type: 'reposicao',
            quantity_delta: normalized.stock_qty,
            unit_cost_snapshot: normalized.cost_price,
            notes: 'Stock inicial'
          })
          .select()
          .single()
        if (mov) stockMovements.value.unshift(mov)
      }
    }
  }

  async function updateMaterial(
    id: string,
    payload: {
      name: string
      unit: MaterialUnit
      cost_price: number
      sale_price: number
      min_stock_qty?: number
    }
  ) {
    const updateData: Record<string, unknown> = {
      name: payload.name,
      unit: payload.unit,
      cost_price: payload.cost_price,
      sale_price: payload.sale_price
    }
    if (typeof payload.min_stock_qty === 'number') {
      updateData.min_stock_qty = payload.min_stock_qty
    }

    const { data, error } = await supabase
      .from('materials')
      .update(updateData)
      .eq('id', id)
      .select()
      .single()

    if (error) throw error
    if (data) {
      const idx = materials.value.findIndex(m => m.id === id)
      if (idx !== -1) {
        materials.value[idx] = {
          ...data,
          cost_price: Number(data.cost_price ?? 0),
          sale_price: Number(data.sale_price ?? 0),
          stock_qty: Number(data.stock_qty ?? 0),
          min_stock_qty: Number(data.min_stock_qty ?? 0)
        }
      }
    }
  }

  async function deleteMaterial(id: string) {
    const { error } = await supabase.from('materials').delete().eq('id', id)
    if (error) throw error
    materials.value = materials.value.filter(m => m.id !== id)
  }

  async function restockMaterial(payload: {
    material_id: string
    quantity: number
    unit_cost?: number
    notes?: string
  }) {
    const mat = materials.value.find(m => m.id === payload.material_id)
    if (!mat || payload.quantity <= 0) return

    const newQty = Number(mat.stock_qty || 0) + Number(payload.quantity)
    const updatePayload: Record<string, unknown> = { stock_qty: newQty }
    if (typeof payload.unit_cost === 'number' && payload.unit_cost >= 0) {
      updatePayload.cost_price = payload.unit_cost
    }

    const { data: updated, error: upErr } = await supabase
      .from('materials')
      .update(updatePayload)
      .eq('id', mat.id)
      .select()
      .single()
    if (upErr) throw upErr

    const { data: mov, error: movErr } = await supabase
      .from('stock_movements')
      .insert({
        material_id: mat.id,
        movement_type: 'reposicao',
        quantity_delta: Number(payload.quantity),
        unit_cost_snapshot: payload.unit_cost ?? Number(mat.cost_price),
        notes: payload.notes?.trim() || 'Reposição de stock'
      })
      .select()
      .single()
    if (movErr) throw movErr

    if (updated) {
      const idx = materials.value.findIndex(m => m.id === mat.id)
      if (idx !== -1) {
        materials.value[idx] = {
          ...updated,
          cost_price: Number(updated.cost_price ?? 0),
          sale_price: Number(updated.sale_price ?? 0),
          stock_qty: Number(updated.stock_qty ?? 0),
          min_stock_qty: Number(updated.min_stock_qty ?? 0)
        }
      }
    }
    if (mov) stockMovements.value.unshift(mov)
  }

  async function setMaterialStock(materialId: string, newQty: number, notes?: string) {
    const mat = materials.value.find(m => m.id === materialId)
    if (!mat) return
    const safeQty = Math.max(0, Number(newQty))
    const delta = safeQty - Number(mat.stock_qty || 0)

    const { data: updated, error } = await supabase
      .from('materials')
      .update({ stock_qty: safeQty })
      .eq('id', materialId)
      .select()
      .single()
    if (error) throw error

    if (delta !== 0) {
      const { data: mov } = await supabase
        .from('stock_movements')
        .insert({
          material_id: materialId,
          movement_type: 'ajuste',
          quantity_delta: delta,
          unit_cost_snapshot: Number(mat.cost_price),
          notes: notes?.trim() || 'Ajuste manual de inventário'
        })
        .select()
        .single()
      if (mov) stockMovements.value.unshift(mov)
    }

    if (updated) {
      const idx = materials.value.findIndex(m => m.id === materialId)
      if (idx !== -1) {
        materials.value[idx] = {
          ...updated,
          cost_price: Number(updated.cost_price ?? 0),
          sale_price: Number(updated.sale_price ?? 0),
          stock_qty: Number(updated.stock_qty ?? 0),
          min_stock_qty: Number(updated.min_stock_qty ?? 0)
        }
      }
    }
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

      for (const m of payload.materials_used) {
        if (!m.material_id) continue
        const catMat = materials.value.find(item => item.id === m.material_id)
        const currentStock = Number(catMat?.stock_qty ?? 0)
        const nextStock = currentStock - Number(m.quantity)

        await supabase.from('materials').update({ stock_qty: nextStock }).eq('id', m.material_id)
        if (catMat) catMat.stock_qty = nextStock

        const { data: mov } = await supabase
          .from('stock_movements')
          .insert({
            material_id: m.material_id,
            project_id: payload.project_id,
            daily_log_id: logRow.id,
            movement_type: 'consumo_obra',
            quantity_delta: -Number(m.quantity),
            unit_cost_snapshot: catMat ? Number(catMat.cost_price) : 0,
            notes: payload.tasks_description?.trim() || 'Consumo em diário de obra'
          })
          .select()
          .single()
        if (mov) stockMovements.value.unshift(mov)
      }
    }

    if (logRow) {
      dailyLogs.value.unshift({
        ...logRow,
        materials_used: [...payload.materials_used]
      })
    }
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
    const existing = dailyLogs.value.find(l => l.id === id)
    if (existing?.materials_used?.length) {
      for (const m of existing.materials_used) {
        if (!m.material_id) continue
        const catMat = materials.value.find(item => item.id === m.material_id)
        if (!catMat) continue
        const restored = Number(catMat.stock_qty || 0) + Number(m.quantity)
        await supabase.from('materials').update({ stock_qty: restored }).eq('id', m.material_id)
        catMat.stock_qty = restored
      }
    }

    await supabase.from('stock_movements').delete().eq('daily_log_id', id)
    stockMovements.value = stockMovements.value.filter(m => m.daily_log_id !== id)

    const { error } = await supabase.from('daily_logs').delete().eq('id', id)
    if (error) throw error
    dailyLogs.value = dailyLogs.value.filter(l => l.id !== id)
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
    stockMovements,
    loading,
    fetchAll,
    addClient,
    updateClient,
    deleteClient,
    addMaterial,
    updateMaterial,
    deleteMaterial,
    restockMaterial,
    setMaterialStock,
    addProject,
    updateProjectStatus,
    addDailyLog,
    updateDailyLog,
    deleteDailyLog,
    addQuote,
    awardQuote,
    deleteQuote
  }
})