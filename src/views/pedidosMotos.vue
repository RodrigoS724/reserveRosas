<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { api } from '../api'
import { getSession } from '../auth'
import ApronteSchedulePicker from '../components/ApronteSchedulePicker.vue'

type Estado = 'pedido' | 'pendiente de pedir' | 'entrega a cuenta' | 'en taller' | 'listo para entregar'
type Pedido = {
  id: number
  fecha: string
  moto: string
  cliente: string
  celular: string
  comentarios: string
  vendedor: string
  estado: Estado
  fecha_entrega: string | null
  apronte_id: number | null
  cliente_id: number | null
  updated_at: string
  dias_desde_fecha: number
}
type Apronte = {
  id: number
  cliente_id?: number | null
  nombre: string
  telefono: string
  marca: string
  modelo: string
  fecha: string
  hora: string
}

const estados: Array<{ key: Estado; label: string; tone: string }> = [
  { key: 'pendiente de pedir', label: 'Pendiente de pedir', tone: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200' },
  { key: 'pedido', label: 'Pedido', tone: 'bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-200' },
  { key: 'entrega a cuenta', label: 'Entrega a cuenta', tone: 'bg-violet-100 text-violet-800 dark:bg-violet-500/20 dark:text-violet-200' },
  { key: 'en taller', label: 'En taller', tone: 'bg-orange-100 text-orange-800 dark:bg-orange-500/20 dark:text-orange-200' },
  { key: 'listo para entregar', label: 'Listo para entregar', tone: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200' }
]
const hoy = () => {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}
const formularioVacio = () => ({
  fecha: hoy(), moto: '', cliente: '', celular: '', comentarios: '', vendedor: getSession()?.nombre || '',
  estado: 'pendiente de pedir' as Estado, fecha_entrega: '', apronte_id: null as number | null
})
const apronteVacio = () => ({
  cedula: '', nombre: '', telefono: '', localidad: '', marca: '', modelo: '', numero_motor: '',
  factura: '', observaciones: '', fecha: hoy(), hora: ''
})
const pedidos = ref<Pedido[]>([])
const aprontes = ref<Apronte[]>([])
const desde = ref('')
const hasta = ref('')
const estadoFiltro = ref('')
const busqueda = ref('')
const telefonoFiltro = ref('')
const cargando = ref(false)
const guardando = ref(false)
const error = ref('')
const modal = ref(false)
const editando = ref<number | null>(null)
const formulario = ref(formularioVacio())
const modoApronte = ref<'existente' | 'nuevo'>('existente')
const nuevoApronte = ref(apronteVacio())
let versionCarga = 0

const filtrados = computed(() => {
  const texto = busqueda.value.trim().toLocaleLowerCase()
  const telefono = telefonoFiltro.value.replace(/\D/g, '')
  return pedidos.value.filter((p) =>
    (!desde.value || p.fecha >= desde.value) && (!hasta.value || p.fecha <= hasta.value) &&
    (!estadoFiltro.value || p.estado === estadoFiltro.value) &&
    (!texto || [p.moto, p.cliente, p.vendedor].some((v) => String(v || '').toLocaleLowerCase().includes(texto))) &&
    (!telefonoFiltro.value.trim() || (telefono && (p.celular || '').replace(/\D/g, '').includes(telefono)))
  )
})

const notificar = (message: string) => {
  window.dispatchEvent(new CustomEvent('ui:notify', { detail: { message, variant: 'success' } }))
}

const cargar = async (silencioso = false) => {
  const version = ++versionCarga
  if (!silencioso) {
    cargando.value = true
    error.value = ''
  }
  try {
    const data = await api.listarPedidosMotos()
    if (version === versionCarga) pedidos.value = data
  } catch (e) {
    if (version === versionCarga) error.value = e instanceof Error ? e.message : 'No se pudieron cargar los pedidos.'
  } finally {
    if (!silencioso) cargando.value = false
  }
}

const abrir = async (pedido?: Pedido) => {
  versionCarga++
  error.value = ''
  editando.value = pedido?.id ?? null
  formulario.value = pedido ? {
    fecha: pedido.fecha, moto: pedido.moto, cliente: pedido.cliente, celular: pedido.celular || '',
    comentarios: pedido.comentarios || '', vendedor: pedido.vendedor || '', estado: pedido.estado,
    fecha_entrega: pedido.fecha_entrega || '', apronte_id: pedido.apronte_id
  } : formularioVacio()
  nuevoApronte.value = { ...apronteVacio(), nombre: formulario.value.cliente, telefono: formulario.value.celular }
  modoApronte.value = 'existente'
  modal.value = true
  try {
    aprontes.value = await api.obtenerAprontes()
  } catch (e) {
    aprontes.value = []
    error.value = e instanceof Error ? e.message : 'No se pudieron cargar los aprontes.'
  }
}

const seleccionarApronte = () => {
  const apronte = aprontes.value.find((a) => Number(a.id) === Number(formulario.value.apronte_id))
  if (apronte) {
    formulario.value.cliente = apronte.nombre
    formulario.value.celular = apronte.telefono || ''
  }
}

const cambiarModoApronte = () => {
  if (modoApronte.value === 'nuevo') {
    if (!nuevoApronte.value.nombre) nuevoApronte.value.nombre = formulario.value.cliente
    if (!nuevoApronte.value.telefono) nuevoApronte.value.telefono = formulario.value.celular
  }
}

const guardar = async () => {
  if (guardando.value) return
  guardando.value = true
  error.value = ''
  try {
    const crearApronte = formulario.value.estado === 'en taller' && modoApronte.value === 'nuevo'
    const datos = {
      ...formulario.value,
      id: editando.value,
      apronte_id: crearApronte ? null : formulario.value.apronte_id,
      nuevo_apronte: crearApronte ? { ...nuevoApronte.value, estado: 'APRONTE' } : null
    }
    if (crearApronte && (!nuevoApronte.value.cedula.trim() || !nuevoApronte.value.hora)) {
      throw new Error('Ingresá la cédula y seleccioná una fecha y hora para el apronte.')
    }
    await api.guardarPedidoMoto(datos)
    modal.value = false
    notificar(editando.value ? 'Pedido de moto actualizado' : 'Pedido de moto creado')
    await cargar()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'No se pudo guardar el pedido.'
  } finally {
    guardando.value = false
  }
}

const eliminar = async (pedido: Pedido) => {
  if (guardando.value) return
  if (!window.confirm(`¿Eliminar el pedido de ${pedido.cliente}? El apronte vinculado no se eliminará.`)) return
  guardando.value = true
  versionCarga++
  error.value = ''
  try {
    await api.borrarPedidoMoto(pedido.id)
    notificar('Pedido eliminado')
    await cargar()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'No se pudo eliminar el pedido.'
  } finally {
    guardando.value = false
  }
}

const cambiarEstado = async (pedido: Pedido, event: Event) => {
  const select = event.target as HTMLSelectElement
  const estado = select.value as Estado
  if (estado === pedido.estado || guardando.value) {
    select.value = pedido.estado
    return
  }
  if (estado === 'en taller') {
    select.value = pedido.estado
    void abrir(pedido)
    formulario.value.estado = estado
    return
  }
  guardando.value = true
  versionCarga++
  error.value = ''
  try {
    await api.guardarPedidoMoto({
      id: pedido.id, fecha: pedido.fecha, moto: pedido.moto, cliente: pedido.cliente,
      celular: pedido.celular, comentarios: pedido.comentarios, vendedor: pedido.vendedor,
      estado, fecha_entrega: pedido.fecha_entrega, apronte_id: pedido.apronte_id
    })
    notificar('Estado del pedido actualizado')
    await cargar()
  } catch (e) {
    select.value = pedido.estado
    error.value = e instanceof Error ? e.message : 'No se pudo actualizar el estado.'
  } finally {
    guardando.value = false
  }
}

const exportar = () => {
  const filas = [
    ['FECHA', 'MOTO', 'CLIENTE', 'CELULAR', 'COMENTARIOS', 'VENDEDOR', 'ACTUALIZACIÓN', 'ESTADO', 'DÍAS DESDE FECHA', 'FECHA DE ENTREGA'],
    ...filtrados.value.map((p) => [p.fecha, p.moto, p.cliente, p.celular, p.comentarios, p.vendedor, p.updated_at, p.estado, p.dias_desde_fecha, p.fecha_entrega])
  ]
  const csv = filas.map((fila) => fila.map((valor) => {
    let texto = String(valor ?? '')
    if (/^[\s]*[=+\-@\t\r]/.test(texto)) texto = `'${texto}`
    return `"${texto.replace(/"/g, '""')}"`
  }).join(';')).join('\r\n')
  const url = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `pedidos-motos-${hoy()}.csv`
  link.click()
  URL.revokeObjectURL(url)
}

let temporizador: ReturnType<typeof setInterval> | null = null
onMounted(() => {
  void cargar()
  temporizador = setInterval(() => {
    if (!modal.value && !guardando.value && !cargando.value) void cargar(true)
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
          <p class="text-xs font-black uppercase tracking-[0.22em] text-cyan-600 dark:text-cyan-400">Tablas · Motos</p>
          <h1 class="mt-1 text-3xl font-black tracking-tight text-gray-800 dark:text-gray-100 sm:text-4xl">Pedidos de motos</h1>
          <p class="mt-2 text-sm text-gray-500 dark:text-gray-400">Organiza cada pedido por estado, cliente, moto y apronte.</p>
        </div>
        <div class="flex flex-wrap gap-2">
          <input v-model="busqueda" type="search" aria-label="Buscar por moto, cliente o vendedor" placeholder="Buscar moto, cliente o vendedor" class="rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 dark:border-gray-700 dark:bg-slate-800 dark:text-gray-100" />
          <input v-model="telefonoFiltro" type="search" inputmode="tel" aria-label="Buscar por teléfono" placeholder="Buscar teléfono" class="rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 dark:border-gray-700 dark:bg-slate-800 dark:text-gray-100" />
          <select v-model="estadoFiltro" aria-label="Filtrar por estado" class="rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm font-bold text-gray-700 dark:border-gray-700 dark:bg-slate-800 dark:text-gray-100"><option value="">Todos los estados</option><option v-for="estado in estados" :key="estado.key" :value="estado.key">{{ estado.label }}</option></select>
          <button type="button" class="rounded-xl border border-gray-200 px-4 py-2 text-sm font-bold text-gray-600 hover:bg-gray-100 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-slate-800" @click="cargar()">Actualizar</button>
          <button type="button" class="rounded-xl border border-gray-200 px-4 py-2 text-sm font-bold text-gray-600 hover:bg-gray-100 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-slate-800" @click="exportar">Descargar CSV</button>
          <button type="button" :disabled="guardando" class="rounded-xl bg-cyan-600 px-4 py-2 text-sm font-black text-white shadow-lg shadow-cyan-600/25 transition hover:bg-cyan-500 disabled:opacity-50" @click="abrir()">+ Nuevo pedido</button>
        </div>
      </header>
      <div class="mb-5 flex flex-wrap items-end gap-3">
        <label class="text-xs font-bold text-gray-600 dark:text-gray-300">Desde<input v-model="desde" type="date" class="mt-1 block rounded-xl border border-gray-200 bg-white p-2 dark:border-gray-700 dark:bg-slate-800" /></label>
        <label class="text-xs font-bold text-gray-600 dark:text-gray-300">Hasta<input v-model="hasta" type="date" class="mt-1 block rounded-xl border border-gray-200 bg-white p-2 dark:border-gray-700 dark:bg-slate-800" /></label>
      </div>
      <p v-if="error && !modal" role="alert" class="mb-5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">{{ error }}</p>
      <div v-if="cargando" class="rounded-2xl border border-gray-200 bg-white p-8 text-center text-sm font-bold text-gray-500 dark:border-gray-800 dark:bg-slate-800 dark:text-gray-400">Cargando pedidos de motos...</div>
      <section v-else class="overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-slate-800">
        <div class="flex items-center justify-between border-b border-gray-200 px-4 py-3 dark:border-gray-700">
          <h2 class="font-black text-gray-700 dark:text-gray-100">Lista de pedidos</h2>
          <span class="text-xs font-bold text-gray-500 dark:text-gray-400">{{ filtrados.length }} pedidos</span>
        </div>
        <div class="custom-scrollbar overflow-x-auto">
          <table class="w-full min-w-[1050px] text-left text-sm">
            <thead class="bg-gray-100 text-xs uppercase text-gray-600 dark:bg-slate-900 dark:text-gray-300"><tr><th class="px-4 py-3">Cliente</th><th class="px-4 py-3">Moto</th><th class="px-4 py-3">Vendedor y fechas</th><th class="px-4 py-3">Estado</th><th class="px-4 py-3">Acciones</th></tr></thead>
            <tbody class="divide-y divide-gray-200 dark:divide-gray-700">
              <tr v-for="(p, index) in filtrados" :key="p.id" :class="index % 2 === 0 ? 'bg-white dark:bg-slate-800' : 'bg-slate-50 dark:bg-slate-900/50'">
                <td class="px-4 py-4 align-top">
                  <div class="font-black text-gray-800 dark:text-gray-100">{{ p.cliente }}</div>
                  <div class="mt-1 text-xs text-gray-500 dark:text-gray-400">{{ p.celular || 'Sin teléfono' }} · #{{ p.id }}</div>
                  <div v-if="p.comentarios" class="mt-2 max-w-52 whitespace-pre-wrap text-xs text-gray-500 dark:text-gray-400">{{ p.comentarios }}</div>
                </td>
                <td class="px-4 py-4 align-top">
                  <div class="font-bold text-gray-700 dark:text-gray-200">{{ p.moto }}</div>
                  <div class="mt-1 text-xs text-gray-500 dark:text-gray-400">Apronte: {{ p.apronte_id ? `#${p.apronte_id}` : 'Sin asignar' }}</div>
                </td>
                <td class="space-y-1 px-4 py-4 align-top text-xs text-gray-600 dark:text-gray-300">
                  <div><strong>Vendedor:</strong> {{ p.vendedor || 'Sin asignar' }}</div>
                  <div><strong>Pedido:</strong> {{ p.fecha }}</div>
                  <div><strong>Actualización:</strong> {{ p.updated_at }}</div>
                  <div><strong>Días desde fecha:</strong> {{ p.dias_desde_fecha }}</div>
                  <div v-if="p.fecha_entrega"><strong>Entrega:</strong> {{ p.fecha_entrega }}</div>
                </td>
                <td class="px-4 py-4 align-top">
                  <span :class="['inline-block rounded-full px-2 py-1 text-xs font-bold', estados.find((estado) => estado.key === p.estado)?.tone]">{{ estados.find((estado) => estado.key === p.estado)?.label || p.estado }}</span>
                  <select :value="p.estado" :disabled="guardando" :aria-label="`Cambiar estado del pedido ${p.id}`" class="mt-2 block w-full rounded-lg border border-gray-200 bg-white px-2 py-2 text-xs font-bold text-gray-700 dark:border-gray-600 dark:bg-slate-700 dark:text-gray-100" @change="cambiarEstado(p, $event)"><option v-for="estado in estados" :key="estado.key" :value="estado.key">{{ estado.label }}</option></select>
                </td>
                <td class="whitespace-nowrap px-4 py-4 align-top">
                  <button type="button" :disabled="guardando" class="mr-3 text-xs font-black text-cyan-700 disabled:opacity-50 dark:text-cyan-400" @click="abrir(p)">Editar</button>
                  <button type="button" :disabled="guardando" class="text-xs font-bold text-rose-600 disabled:opacity-50 dark:text-rose-400" @click="eliminar(p)">Eliminar</button>
                </td>
              </tr>
              <tr v-if="!filtrados.length"><td colspan="5" class="px-4 py-8 text-center text-sm text-gray-500 dark:text-gray-400">No hay pedidos para estos filtros.</td></tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
    <div v-if="modal" class="custom-scrollbar fixed inset-0 z-50 overflow-y-auto bg-black/70 p-4">
      <form class="mx-auto my-6 max-w-3xl rounded-xl bg-white p-5 dark:bg-slate-800 dark:text-gray-100" @submit.prevent="guardar">
        <h2 class="text-xl font-black">{{ editando ? 'Editar pedido' : 'Nuevo pedido' }}</h2>
        <p v-if="error" role="alert" class="mt-3 rounded bg-rose-100 p-3 text-sm text-rose-800">{{ error }}</p>
        <div class="mt-4 grid gap-3 sm:grid-cols-2">
          <label class="text-sm font-bold">Fecha<input v-model="formulario.fecha" required type="date" class="field" /></label>
          <label class="text-sm font-bold">Moto<input v-model.trim="formulario.moto" required class="field" /></label>
          <label class="text-sm font-bold">Cliente<input v-model.trim="formulario.cliente" required class="field" /></label>
          <label class="text-sm font-bold">Celular<input v-model.trim="formulario.celular" class="field" /></label>
          <label class="text-sm font-bold">Vendedor<input v-model.trim="formulario.vendedor" class="field" /></label>
          <label class="text-sm font-bold">Fecha de entrega<input v-model="formulario.fecha_entrega" type="date" class="field" /></label>
          <label class="text-sm font-bold">Estado<select v-model="formulario.estado" class="field"><option v-for="estado in estados" :key="estado.key" :value="estado.key">{{ estado.label }}</option></select></label>
          <label class="text-sm font-bold sm:col-span-2">Comentarios<textarea v-model.trim="formulario.comentarios" rows="2" class="field"></textarea></label>
        </div>
        <section v-if="formulario.estado === 'en taller'" class="mt-5 rounded-xl border border-cyan-300 p-4 dark:border-cyan-800">
          <h3 class="font-black">Apronte y cliente obligatorio</h3>
          <label class="mt-3 block text-sm font-bold">Asignación<select v-model="modoApronte" class="field" @change="cambiarModoApronte"><option value="existente">Elegir apronte existente</option><option value="nuevo">Crear apronte nuevo</option></select></label>
          <label v-if="modoApronte === 'existente'" class="mt-3 block text-sm font-bold">Apronte<select v-model.number="formulario.apronte_id" required class="field" @change="seleccionarApronte"><option :value="null">Seleccionar apronte</option><option v-for="a in aprontes" :key="a.id" :value="a.id">#{{ a.id }} · {{ a.nombre }} · {{ a.marca }} {{ a.modelo }} · {{ a.fecha }} {{ a.hora }}</option></select></label>
          <div v-else class="mt-3 grid gap-3 sm:grid-cols-2">
            <label class="text-sm font-bold">Cédula / RUT<input v-model.trim="nuevoApronte.cedula" required class="field" /></label>
            <label class="text-sm font-bold">Nombre<input v-model.trim="nuevoApronte.nombre" required class="field" /></label>
            <label class="text-sm font-bold">Teléfono<input v-model.trim="nuevoApronte.telefono" required class="field" /></label>
            <label class="text-sm font-bold">Localidad<input v-model.trim="nuevoApronte.localidad" required class="field" /></label>
            <label class="text-sm font-bold">Marca<input v-model.trim="nuevoApronte.marca" required class="field" /></label>
            <label class="text-sm font-bold">Modelo<input v-model.trim="nuevoApronte.modelo" required class="field" /></label>
            <label class="text-sm font-bold">Número de motor<input v-model.trim="nuevoApronte.numero_motor" class="field" /></label>
            <label class="text-sm font-bold">Factura<input v-model.trim="nuevoApronte.factura" required class="field" /></label>
            <label class="text-sm font-bold sm:col-span-2">Observaciones<input v-model.trim="nuevoApronte.observaciones" class="field" /></label>
            <ApronteSchedulePicker v-model:fecha="nuevoApronte.fecha" v-model:hora="nuevoApronte.hora" label="Agenda de apronte" />
          </div>
        </section>
        <div v-else-if="formulario.apronte_id" class="mt-4 text-sm">Apronte vinculado: #{{ formulario.apronte_id }}</div>
        <div class="mt-5 flex justify-end gap-2"><button type="button" class="rounded border px-4 py-2" @click="modal = false">Cancelar</button><button :disabled="guardando" type="submit" class="rounded bg-cyan-600 px-4 py-2 font-bold text-white disabled:opacity-50">{{ guardando ? 'Guardando...' : 'Guardar' }}</button></div>
      </form>
    </div>
  </div>
</template>

<style scoped>
.field {
  display: block;
  width: 100%;
  margin-top: 0.25rem;
  padding: 0.5rem;
  border: 1px solid #94a3b8;
  border-radius: 0.375rem;
  background: transparent;
  font-weight: normal;
}
.dark select.field {
  background: #1e293b;
}
</style>
