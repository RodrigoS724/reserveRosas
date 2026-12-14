<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import { api } from '../api'

type EstadoPedido = 'pendiente' | 'consultado' | 'encargado' | 'avisado' | 'sin_respuesta'

type ItemPedido = {
  descripcion: string
  disponibilidad: string
  precio_proveedor: number | '' | null
  precio_publico: number | '' | null
  estado: string
}

type Pedido = {
  id: number
  cliente: string
  proveedor: string
  telefono_cliente: string
  fecha_consulta: string
  fecha_aviso: string
  fecha_pedido: string
  fecha_encargado: string
  estado: EstadoPedido
  notas: string
  items: ItemPedido[]
}

const estados: Array<{ key: EstadoPedido; label: string; tone: string }> = [
  { key: 'pendiente', label: 'Pendiente', tone: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200' },
  { key: 'consultado', label: 'Consultado', tone: 'bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-200' },
  { key: 'sin_respuesta', label: 'Sin respuesta', tone: 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200' },
  { key: 'encargado', label: 'Encargado', tone: 'bg-violet-100 text-violet-800 dark:bg-violet-500/20 dark:text-violet-200' },
  { key: 'avisado', label: 'Avisado', tone: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200' }
]

const pedidos = ref<Pedido[]>([])
const cargando = ref(false)
const guardando = ref(false)
const error = ref('')
const servidorDesactualizado = ref(false)
const filtro = ref<'todos' | EstadoPedido>('todos')
const busqueda = ref('')
const telefonoFiltro = ref('')
const modalAbierto = ref(false)
const editandoId = ref<number | null>(null)
const listaRepuestos = ref<HTMLElement | null>(null)

const nuevoItem = (): ItemPedido => ({
  descripcion: '',
  disponibilidad: '',
  precio_proveedor: null,
  precio_publico: null,
  estado: 'en espera'
})

const itemVacio = (item: ItemPedido) =>
  !item.descripcion.trim() && !item.disponibilidad.trim() &&
  (item.precio_proveedor === null || item.precio_proveedor === '') &&
  (item.precio_publico === null || item.precio_publico === '')

const enfocarItem = async (fila: number, campo: number) => {
  await nextTick()
  listaRepuestos.value?.querySelector<HTMLInputElement>(`input[data-fila="${fila}"][data-campo="${campo}"]`)?.focus()
}

const agregarItem = () => {
  formulario.value.items.push(nuevoItem())
  void enfocarItem(formulario.value.items.length - 1, 0)
}

const avanzarItem = (event: KeyboardEvent, fila: number, campo: number) => {
  const esTab = event.key === 'Tab'
  if (esTab && (event.shiftKey || campo !== 3)) return
  if (!esTab && event.key !== 'Enter') return

  if (campo < 3) {
    event.preventDefault()
    void enfocarItem(fila, campo + 1)
    return
  }
  if (fila === formulario.value.items.length - 1) {
    if (!formulario.value.items[fila].descripcion.trim()) {
      if (!esTab) {
        event.preventDefault()
        void enfocarItem(fila, 0)
      }
      return
    }
    event.preventDefault()
    agregarItem()
    return
  }
  event.preventDefault()
  void enfocarItem(fila + 1, 0)
}

const formulario = ref<Omit<Pedido, 'id'>>({
  cliente: '',
  proveedor: '',
  telefono_cliente: '',
  fecha_consulta: '',
  fecha_aviso: '',
  fecha_pedido: new Date().toISOString().slice(0, 10),
  fecha_encargado: '',
  estado: 'pendiente',
  notas: '',
  items: [nuevoItem()]
})

const pedidosFiltrados = computed(() => {
  const nombre = busqueda.value.trim().toLocaleLowerCase()
  const telefono = telefonoFiltro.value.replace(/\D/g, '')
  return pedidos.value.filter((pedido) =>
    (filtro.value === 'todos' || pedido.estado === filtro.value) &&
    (!nombre || (pedido.cliente || '').toLocaleLowerCase().includes(nombre) ||
      pedido.items.some((item) => item.descripcion.toLocaleLowerCase().includes(nombre))) &&
    (!telefonoFiltro.value.trim() || (telefono && (pedido.telefono_cliente || '').replace(/\D/g, '').includes(telefono)))
  )
})

const notificar = (message: string, variant: 'success' | 'info' = 'success') => {
  window.dispatchEvent(new CustomEvent('ui:notify', { detail: { message, variant } }))
}

const cargarPedidos = async (silencioso = false) => {
  if (!silencioso) cargando.value = true
  if (!silencioso) error.value = ''
  servidorDesactualizado.value = false
  try {
    const data = await api.listarPedidosRepuestos()
    pedidos.value = Array.isArray(data) ? data : []
  } catch (cause: any) {
    console.error('[PedidosRepuestos] Error cargando pedidos:', cause)
    const message = String(cause?.message || '')
    if (message.includes('Canal no soportado')) {
      servidorDesactualizado.value = true
    } else {
      error.value = message || 'No se pudieron cargar los pedidos de repuestos.'
    }
  } finally {
    cargando.value = false
  }
}

const reiniciarFormulario = () => {
  editandoId.value = null
  formulario.value = {
    cliente: '',
    proveedor: '',
    telefono_cliente: '',
    fecha_consulta: '',
    fecha_aviso: '',
    fecha_pedido: new Date().toISOString().slice(0, 10),
    fecha_encargado: '',
    estado: 'pendiente',
    notas: '',
    items: [nuevoItem()]
  }
}

const abrirNuevo = () => {
  error.value = ''
  reiniciarFormulario()
  modalAbierto.value = true
}

const abrirEdicion = (pedido: Pedido) => {
  error.value = ''
  editandoId.value = pedido.id
  formulario.value = {
    cliente: pedido.cliente,
    proveedor: pedido.proveedor,
    telefono_cliente: pedido.telefono_cliente,
    fecha_consulta: pedido.fecha_consulta,
    fecha_aviso: pedido.fecha_aviso,
    fecha_pedido: pedido.fecha_pedido,
    fecha_encargado: pedido.fecha_encargado || '',
    estado: pedido.estado,
    notas: pedido.notas,
    items: pedido.items.map((item) => ({ ...item }))
  }
  modalAbierto.value = true
}

const guardarPedido = async () => {
  if (guardando.value) return
  if (formulario.value.estado === 'encargado' && !formulario.value.fecha_encargado) {
    error.value = 'Ingresá la fecha en que se encargó el pedido.'
    return
  }
  guardando.value = true
  error.value = ''
  try {
    // Los proxies reactivos de Vue no se pueden clonar por IPC
    const datos = JSON.parse(JSON.stringify(formulario.value))
    if (datos.items.length > 1 && itemVacio(datos.items[datos.items.length - 1])) {
      datos.items.pop()
    }
    if (editandoId.value) {
      await api.actualizarPedidoRepuestos({ id: editandoId.value, ...datos })
      notificar('Pedido de repuestos actualizado')
    } else {
      await api.crearPedidoRepuestos(datos)
      notificar('Pedido de repuestos creado')
    }
    modalAbierto.value = false
    await cargarPedidos(true)
  } catch (cause: any) {
    console.error('[PedidosRepuestos] Error guardando pedido:', cause)
    error.value = cause?.message || 'No se pudo guardar el pedido.'
  } finally {
    guardando.value = false
  }
}

const moverPedido = async (pedido: Pedido, estado: EstadoPedido) => {
  if (pedido.estado === estado) return
  const estadoAnterior = pedido.estado
  const avisoAnterior = pedido.fecha_aviso
  pedido.estado = estado
  if (estado === 'avisado' && !pedido.fecha_aviso) {
    pedido.fecha_aviso = new Date().toISOString().slice(0, 10)
  }
  error.value = ''
  try {
    await api.actualizarEstadoPedidoRepuestos({ id: pedido.id, estado })
    notificar(`Pedido marcado como ${estados.find((item) => item.key === estado)?.label.toLowerCase()}`)
  } catch (cause: any) {
    console.error('[PedidosRepuestos] Error actualizando estado:', cause)
    pedido.estado = estadoAnterior
    pedido.fecha_aviso = avisoAnterior
    error.value = cause?.message || 'No se pudo actualizar el estado.'
  } finally {
    await cargarPedidos(true)
  }
}

const cambiarEstado = (pedido: Pedido, event: Event) => {
  const select = event.target as HTMLSelectElement
  const estado = select.value as EstadoPedido
  if (estado === 'encargado' && pedido.estado !== estado) {
    select.value = pedido.estado
    abrirEdicion(pedido)
    formulario.value.estado = estado
    return
  }
  void moverPedido(pedido, estado)
}

const eliminarPedido = async (pedido: Pedido) => {
  if (!window.confirm(`Eliminar el pedido #${pedido.id}?`)) return
  try {
    await api.borrarPedidoRepuestos(pedido.id)
    pedidos.value = pedidos.value.filter((item) => item.id !== pedido.id)
    notificar('Pedido eliminado')
  } catch (cause: any) {
    console.error('[PedidosRepuestos] Error eliminando pedido:', cause)
    error.value = cause?.message || 'No se pudo eliminar el pedido.'
    await cargarPedidos(true)
  }
}

const formatMonto = (monto: number | '' | null) => monto == null || monto === ''
  ? '-'
  : new Intl.NumberFormat('es-UY', { style: 'currency', currency: 'UYU', maximumFractionDigits: 0 }).format(monto)

let temporizador: ReturnType<typeof setInterval> | null = null

onMounted(() => {
  cargarPedidos()
  temporizador = setInterval(() => {
    if (!modalAbierto.value && !guardando.value && !servidorDesactualizado.value) {
      cargarPedidos(true)
    }
  }, 30000)
})

onUnmounted(() => {
  if (temporizador) clearInterval(temporizador)
})
</script>

<template>
  <div class="custom-scrollbar h-screen w-full overflow-auto bg-gray-50 px-4 py-6 dark:bg-[#0f172a] sm:px-6 lg:px-10">
    <div class="mx-auto max-w-[1600px]">
      <header class="mb-6 flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <p class="text-xs font-black uppercase tracking-[0.22em] text-cyan-600 dark:text-cyan-400">Tablas · Repuestos</p>
          <h1 class="mt-1 text-3xl font-black tracking-tight text-gray-800 dark:text-gray-100 sm:text-4xl">Pedidos de repuestos</h1>
          <p class="mt-2 text-sm text-gray-500 dark:text-gray-400">Organiza cada pedido por estado, proveedor, cliente y los repuestos solicitados.</p>
        </div>
        <div class="flex flex-wrap gap-2">
          <input v-model="busqueda" type="search" aria-label="Buscar por cliente o repuesto" placeholder="Buscar cliente o repuesto" class="rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 dark:border-gray-700 dark:bg-slate-800 dark:text-gray-100" />
          <input v-model="telefonoFiltro" type="search" inputmode="tel" aria-label="Buscar por teléfono" placeholder="Buscar teléfono" class="rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 dark:border-gray-700 dark:bg-slate-800 dark:text-gray-100" />
          <select v-model="filtro" aria-label="Filtrar por estado" class="rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm font-bold text-gray-700 dark:border-gray-700 dark:bg-slate-800 dark:text-gray-100">
            <option value="todos">Todos los estados</option>
            <option v-for="estado in estados" :key="estado.key" :value="estado.key">{{ estado.label }}</option>
          </select>
          <button type="button" class="rounded-xl border border-gray-200 px-4 py-2 text-sm font-bold text-gray-600 hover:bg-gray-100 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-slate-800" @click="cargarPedidos()">
            Actualizar
          </button>
          <button type="button" :disabled="servidorDesactualizado" class="rounded-xl bg-cyan-600 px-4 py-2 text-sm font-black text-white shadow-lg shadow-cyan-600/25 transition hover:bg-cyan-500 disabled:cursor-not-allowed disabled:opacity-50" @click="abrirNuevo">
            + Nuevo pedido
          </button>
        </div>
      </header>

      <p v-if="error" class="mb-5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
        {{ error }}
      </p>

      <div v-if="servidorDesactualizado" class="rounded-2xl border border-amber-300 bg-amber-50 p-6 dark:border-amber-500/30 dark:bg-amber-500/10">
        <h2 class="text-lg font-black text-amber-800 dark:text-amber-200">El servidor todavía no tiene habilitados los pedidos de repuestos</h2>
        <p class="mt-2 text-sm text-amber-700 dark:text-amber-100/80">
          La API remota está ejecutando una versión anterior. Despliega la última versión de <strong>reserveRosas-server</strong>
          (incluye <code>pedidos-repuestos.js</code>) y reinicia la aplicación del servidor. Luego presiona “Actualizar”.
        </p>
      </div>

      <div v-else-if="cargando" class="rounded-2xl border border-gray-200 bg-white p-8 text-center text-sm font-bold text-gray-500 dark:border-gray-800 dark:bg-slate-800 dark:text-gray-400">
        Cargando pedidos de repuestos...
      </div>

      <section v-else class="overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-slate-800">
        <div class="flex items-center justify-between border-b border-gray-200 px-4 py-3 dark:border-gray-700">
          <h2 class="font-black text-gray-700 dark:text-gray-100">Lista de pedidos</h2>
          <span class="text-xs font-bold text-gray-500 dark:text-gray-400">{{ pedidosFiltrados.length }} pedidos</span>
        </div>
        <div class="custom-scrollbar overflow-x-auto">
          <table class="w-full min-w-[1050px] text-left text-sm">
            <thead class="bg-gray-100 text-xs uppercase text-gray-600 dark:bg-slate-900 dark:text-gray-300">
              <tr><th class="px-4 py-3">Cliente</th><th class="px-4 py-3">Repuestos</th><th class="px-4 py-3">Proveedor y fechas</th><th class="px-4 py-3">Estado</th><th class="px-4 py-3">Acciones</th></tr>
            </thead>
            <tbody class="divide-y divide-gray-200 dark:divide-gray-700">
              <tr v-for="(pedido, index) in pedidosFiltrados" :key="pedido.id" :class="index % 2 === 0 ? 'bg-white dark:bg-slate-800' : 'bg-slate-50 dark:bg-slate-900/50'">
                <td class="px-4 py-4 align-top">
                  <div class="font-black text-gray-800 dark:text-gray-100">{{ pedido.cliente || 'Cliente sin asignar' }}</div>
                  <div class="mt-1 text-xs text-gray-500 dark:text-gray-400">{{ pedido.telefono_cliente || 'Sin teléfono' }} · #{{ pedido.id }}</div>
                  <div v-if="pedido.notas" class="mt-2 max-w-52 whitespace-pre-wrap text-xs text-gray-500 dark:text-gray-400">{{ pedido.notas }}</div>
                </td>
                <td class="px-4 py-4 align-top">
                  <ul class="space-y-2">
                    <li v-for="(item, itemIndex) in pedido.items" :key="`${pedido.id}-${itemIndex}`">
                      <div class="font-bold text-gray-700 dark:text-gray-200">{{ item.descripcion }}</div>
                      <div class="text-xs text-gray-500 dark:text-gray-400">{{ item.disponibilidad || 'Sin disponibilidad' }} · Prov. {{ formatMonto(item.precio_proveedor) }} · Público {{ formatMonto(item.precio_publico) }}</div>
                    </li>
                  </ul>
                </td>
                <td class="space-y-1 px-4 py-4 align-top text-xs text-gray-600 dark:text-gray-300">
                  <div><strong>Proveedor:</strong> {{ pedido.proveedor || 'Sin asignar' }}</div>
                  <div><strong>Pedido:</strong> {{ pedido.fecha_pedido || '-' }}</div>
                  <div v-if="pedido.fecha_consulta"><strong>Consulta:</strong> {{ pedido.fecha_consulta }}</div>
                  <div v-if="pedido.fecha_encargado"><strong>Encargado:</strong> {{ pedido.fecha_encargado }}</div>
                  <div v-if="pedido.fecha_aviso"><strong>Aviso:</strong> {{ pedido.fecha_aviso }}</div>
                </td>
                <td class="px-4 py-4 align-top">
                  <span :class="['inline-block rounded-full px-2 py-1 text-xs font-bold', estados.find((estado) => estado.key === pedido.estado)?.tone]">{{ estados.find((estado) => estado.key === pedido.estado)?.label || pedido.estado }}</span>
                  <select :value="pedido.estado" :aria-label="`Cambiar estado del pedido ${pedido.id}`" class="mt-2 block w-full rounded-lg border border-gray-200 bg-white px-2 py-2 text-xs font-bold text-gray-700 dark:border-gray-600 dark:bg-slate-700 dark:text-gray-100" @change="cambiarEstado(pedido, $event)">
                    <option v-for="destino in estados" :key="destino.key" :value="destino.key">{{ destino.label }}</option>
                  </select>
                </td>
                <td class="whitespace-nowrap px-4 py-4 align-top">
                  <button type="button" class="mr-3 text-xs font-black text-cyan-700 dark:text-cyan-400" @click="abrirEdicion(pedido)">Editar</button>
                  <button type="button" class="text-xs font-bold text-rose-600 dark:text-rose-400" @click="eliminarPedido(pedido)">Eliminar</button>
                </td>
              </tr>
              <tr v-if="pedidosFiltrados.length === 0"><td colspan="5" class="px-4 py-8 text-center text-sm text-gray-500 dark:text-gray-400">No hay pedidos para estos filtros.</td></tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>

    <div v-if="modalAbierto" class="custom-scrollbar fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/70 p-4 sm:items-center">
      <form class="my-4 w-full max-w-3xl rounded-2xl bg-white p-5 shadow-2xl dark:bg-slate-800 sm:p-6" @submit.prevent="guardarPedido">
        <div class="flex items-start justify-between gap-4">
          <div>
            <h2 class="text-xl font-black text-gray-800 dark:text-white">{{ editandoId ? 'Editar pedido' : 'Nuevo pedido de repuestos' }}</h2>
            <p class="mt-1 text-sm text-gray-500 dark:text-gray-400">Carga el cliente, proveedor y los repuestos que se deben pedir.</p>
          </div>
          <button type="button" class="text-xl text-gray-400 hover:text-gray-700 dark:hover:text-white" @click="modalAbierto = false">×</button>
        </div>

        <div class="mt-5 grid gap-3 sm:grid-cols-2">
          <p v-if="error" role="alert" class="sm:col-span-2 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-200">{{ error }}</p>
          <label class="text-xs font-bold text-gray-600 dark:text-gray-300">Cliente<input v-model.trim="formulario.cliente" class="mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-slate-700 dark:text-white" /></label>
          <label class="text-xs font-bold text-gray-600 dark:text-gray-300">Teléfono<input v-model.trim="formulario.telefono_cliente" class="mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-slate-700 dark:text-white" /></label>
          <label class="text-xs font-bold text-gray-600 dark:text-gray-300">Proveedor<input v-model.trim="formulario.proveedor" class="mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-slate-700 dark:text-white" /></label>
          <label class="text-xs font-bold text-gray-600 dark:text-gray-300">Estado<select v-model="formulario.estado" class="mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-slate-700 dark:text-white"><option v-for="estado in estados" :key="estado.key" :value="estado.key">{{ estado.label }}</option></select></label>
          <label class="text-xs font-bold text-gray-600 dark:text-gray-300">Fecha de pedido<input v-model="formulario.fecha_pedido" type="date" class="mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-slate-700 dark:text-white" /></label>
          <label class="text-xs font-bold text-gray-600 dark:text-gray-300">Fecha de consulta<input v-model="formulario.fecha_consulta" type="date" class="mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-slate-700 dark:text-white" /></label>
          <label class="text-xs font-bold text-gray-600 dark:text-gray-300">Fecha de encargado{{ formulario.estado === 'encargado' ? ' (obligatoria)' : '' }}<input v-model="formulario.fecha_encargado" type="date" :required="formulario.estado === 'encargado'" class="mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-slate-700 dark:text-white" /></label>
          <label class="text-xs font-bold text-gray-600 dark:text-gray-300">Fecha de aviso<input v-model="formulario.fecha_aviso" type="date" class="mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-slate-700 dark:text-white" /></label>
        </div>

        <div class="mt-5">
          <div class="flex items-center justify-between">
            <div>
              <h3 class="text-sm font-black text-gray-700 dark:text-gray-100">Lista de repuestos</h3>
              <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">Usá Tab o Enter para avanzar entre campos y agregar líneas.</p>
            </div>
            <button type="button" class="text-xs font-black text-cyan-600 dark:text-cyan-400" @click="agregarItem">+ Agregar repuesto</button>
          </div>
          <div ref="listaRepuestos" class="custom-scrollbar mt-2 overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-700">
            <table class="w-full min-w-[630px] text-left text-xs">
              <thead class="bg-gray-100 text-gray-600 dark:bg-slate-900 dark:text-gray-300"><tr><th class="px-2 py-2">Descripción</th><th class="px-2 py-2">Disponibilidad</th><th class="px-2 py-2">Precio prov.</th><th class="px-2 py-2">Precio público</th><th class="px-2 py-2"><span class="sr-only">Acciones</span></th></tr></thead>
              <tbody>
                <tr v-for="(item, index) in formulario.items" :key="index" class="border-t border-gray-200 odd:bg-white even:bg-slate-50 dark:border-gray-700 dark:odd:bg-slate-800 dark:even:bg-slate-900/50">
                  <td class="p-1"><input v-model.trim="item.descripcion" :required="index !== formulario.items.length - 1 || formulario.items.length === 1 || !itemVacio(item)" :data-fila="index" data-campo="0" :aria-label="`Descripción del repuesto ${index + 1}`" placeholder="Descripción" class="w-full min-w-32 rounded border border-gray-200 bg-white px-2 py-2 text-sm dark:border-gray-600 dark:bg-slate-700 dark:text-white" @keydown.enter="avanzarItem($event, index, 0)" /></td>
                  <td class="p-1"><input v-model.trim="item.disponibilidad" :data-fila="index" data-campo="1" :aria-label="`Disponibilidad del repuesto ${index + 1}`" placeholder="Disponibilidad" class="w-full min-w-28 rounded border border-gray-200 bg-white px-2 py-2 text-sm dark:border-gray-600 dark:bg-slate-700 dark:text-white" @keydown.enter="avanzarItem($event, index, 1)" /></td>
                  <td class="p-1"><input v-model.number="item.precio_proveedor" :data-fila="index" data-campo="2" :aria-label="`Precio proveedor del repuesto ${index + 1}`" min="0" step="0.01" type="number" placeholder="Precio prov." class="w-full min-w-24 rounded border border-gray-200 bg-white px-2 py-2 text-sm dark:border-gray-600 dark:bg-slate-700 dark:text-white" @keydown.enter="avanzarItem($event, index, 2)" /></td>
                  <td class="p-1"><input v-model.number="item.precio_publico" :data-fila="index" data-campo="3" :aria-label="`Precio público del repuesto ${index + 1}`" min="0" step="0.01" type="number" placeholder="Precio público" class="w-full min-w-24 rounded border border-gray-200 bg-white px-2 py-2 text-sm dark:border-gray-600 dark:bg-slate-700 dark:text-white" @keydown.enter="avanzarItem($event, index, 3)" @keydown.tab="avanzarItem($event, index, 3)" /></td>
                  <td class="p-1"><button v-if="formulario.items.length > 1" type="button" :aria-label="`Quitar repuesto ${index + 1}`" class="px-2 text-xs font-black text-rose-500" @click="formulario.items.splice(index, 1)">Quitar</button></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <label class="mt-5 block text-xs font-bold text-gray-600 dark:text-gray-300">Notas<textarea v-model.trim="formulario.notas" rows="3" class="mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-slate-700 dark:text-white"></textarea></label>
        <div class="mt-6 flex justify-end gap-3">
          <button type="button" class="rounded-xl px-4 py-2 text-sm font-bold text-gray-500 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-slate-700" @click="modalAbierto = false">Cancelar</button>
          <button :disabled="guardando" type="submit" class="rounded-xl bg-cyan-600 px-5 py-2 text-sm font-black text-white disabled:opacity-60">{{ guardando ? 'Guardando...' : 'Guardar pedido' }}</button>
        </div>
      </form>
    </div>
  </div>
</template>
