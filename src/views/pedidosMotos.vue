<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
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

const estados: Estado[] = ['pedido', 'pendiente de pedir', 'entrega a cuenta', 'en taller', 'listo para entregar']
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
const cargando = ref(false)
const guardando = ref(false)
const error = ref('')
const modal = ref(false)
const editando = ref<number | null>(null)
const formulario = ref(formularioVacio())
const modoApronte = ref<'existente' | 'nuevo'>('existente')
const nuevoApronte = ref(apronteVacio())

const filtrados = computed(() => {
  const texto = busqueda.value.trim().toLocaleLowerCase()
  return pedidos.value.filter((p) =>
    (!desde.value || p.fecha >= desde.value) && (!hasta.value || p.fecha <= hasta.value) &&
    (!estadoFiltro.value || p.estado === estadoFiltro.value) &&
    (!texto || [p.moto, p.cliente, p.vendedor].some((v) => String(v || '').toLocaleLowerCase().includes(texto)))
  )
})

const cargar = async () => {
  cargando.value = true
  error.value = ''
  try {
    pedidos.value = await api.listarPedidosMotos()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'No se pudieron cargar los pedidos.'
  } finally {
    cargando.value = false
  }
}

const abrir = async (pedido?: Pedido) => {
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
    await cargar()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'No se pudo guardar el pedido.'
  } finally {
    guardando.value = false
  }
}

const eliminar = async (pedido: Pedido) => {
  if (!window.confirm(`¿Eliminar el pedido de ${pedido.cliente}? El apronte vinculado no se eliminará.`)) return
  try {
    await api.borrarPedidoMoto(pedido.id)
    await cargar()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'No se pudo eliminar el pedido.'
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

onMounted(cargar)
</script>

<template>
  <div class="custom-scrollbar h-screen overflow-auto bg-gray-50 p-4 dark:bg-slate-900 sm:p-6">
    <div class="mx-auto max-w-[1900px]">
      <header class="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p class="text-xs font-black uppercase tracking-widest text-cyan-600 dark:text-cyan-400">Tablas · Motos</p>
          <h1 class="mt-1 text-3xl font-black text-gray-800 dark:text-gray-100">Pedidos de motos</h1>
          <p class="mt-1 text-sm text-gray-500 dark:text-gray-400">Seguimiento de pedidos y aprontes.</p>
        </div>
        <div class="flex gap-2">
          <button type="button" class="rounded-lg border border-gray-300 px-4 py-2 text-sm font-bold dark:border-gray-600 dark:text-gray-200" @click="exportar">Descargar CSV</button>
          <button type="button" class="rounded-lg bg-cyan-600 px-4 py-2 text-sm font-bold text-white" @click="abrir()">+ Nuevo pedido</button>
        </div>
      </header>
      <div class="mb-4 flex flex-wrap items-end gap-3 rounded-xl border border-gray-200 bg-white p-3 dark:border-gray-700 dark:bg-slate-800">
        <label class="text-xs font-bold text-gray-600 dark:text-gray-300">Desde<input v-model="desde" type="date" class="mt-1 block rounded border border-gray-300 bg-transparent p-2 dark:border-gray-600" /></label>
        <label class="text-xs font-bold text-gray-600 dark:text-gray-300">Hasta<input v-model="hasta" type="date" class="mt-1 block rounded border border-gray-300 bg-transparent p-2 dark:border-gray-600" /></label>
        <label class="text-xs font-bold text-gray-600 dark:text-gray-300">Estado<select v-model="estadoFiltro" class="mt-1 block rounded border border-gray-300 bg-white p-2 dark:border-gray-600 dark:bg-slate-800"><option value="">Todos</option><option v-for="estado in estados" :key="estado" :value="estado">{{ estado }}</option></select></label>
        <label class="text-xs font-bold text-gray-600 dark:text-gray-300">Buscar<input v-model="busqueda" type="search" placeholder="Moto, cliente o vendedor" class="mt-1 block rounded border border-gray-300 bg-transparent p-2 dark:border-gray-600" /></label>
        <button type="button" class="rounded border border-gray-300 px-3 py-2 text-sm dark:border-gray-600 dark:text-gray-200" @click="cargar">Actualizar</button>
      </div>
      <p v-if="error && !modal" role="alert" class="mb-4 rounded-lg bg-rose-100 p-3 text-sm text-rose-800 dark:bg-rose-900 dark:text-rose-100">{{ error }}</p>
      <div class="custom-scrollbar overflow-auto rounded-xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-slate-800">
        <table class="w-full min-w-[1450px] border-collapse text-left text-sm dark:text-gray-200">
          <thead class="bg-gray-100 text-xs uppercase text-gray-600 dark:bg-slate-700 dark:text-gray-200"><tr>
            <th v-for="header in ['Fecha', 'Moto', 'Cliente', 'Celular', 'Comentarios', 'Vendedor', 'Actualización', 'Estado', 'Días desde fecha', 'Fecha de entrega', 'Apronte', 'Acciones']" :key="header" class="border border-gray-200 px-3 py-2 dark:border-gray-600">{{ header }}</th>
          </tr></thead>
          <tbody>
            <tr v-for="p in filtrados" :key="p.id" class="hover:bg-gray-50 dark:hover:bg-slate-700">
              <td v-for="(valor, index) in [p.fecha, p.moto, p.cliente, p.celular, p.comentarios, p.vendedor, p.updated_at, p.estado, p.dias_desde_fecha, p.fecha_entrega, p.apronte_id ? `#${p.apronte_id}` : '—']" :key="index" class="max-w-64 whitespace-pre-wrap border border-gray-200 px-3 py-2 dark:border-gray-700">{{ valor ?? '—' }}</td>
              <td class="whitespace-nowrap border border-gray-200 px-3 py-2 dark:border-gray-700"><button type="button" class="mr-3 font-bold text-cyan-600 dark:text-cyan-400" @click="abrir(p)">Editar</button><button type="button" class="font-bold text-rose-600" @click="eliminar(p)">Eliminar</button></td>
            </tr>
            <tr v-if="!filtrados.length"><td colspan="12" class="p-6 text-center text-gray-500">{{ cargando ? 'Cargando...' : 'No hay pedidos para estos filtros.' }}</td></tr>
          </tbody>
        </table>
      </div>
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
          <label class="text-sm font-bold">Estado<select v-model="formulario.estado" class="field"><option v-for="estado in estados" :key="estado" :value="estado">{{ estado }}</option></select></label>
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
