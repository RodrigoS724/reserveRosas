import { getSession, normalizeRole } from '../auth'

function getActor() {
	const session = getSession()
	return {
		username: session?.username || '',
		role: normalizeRole(session?.role || '')
	}
}

function withActor<T extends Record<string, any>>(payload: T | null | undefined) {
	return {
		...(payload || {} as T),
		actor: getActor()
	}
}

export const api = {
	...window.api,
	crearReserva: (data: any) => window.api.crearReserva(withActor(data)),
	borrarReserva: (data: any) => window.api.borrarReserva(typeof data === 'object' ? { ...data, actor: getActor() } : { id: data, actor: getActor() }),
	moverReserva: (data: any) => window.api.moverReserva(withActor(data)),
	actualizarEstadoReserva: (id: number, estado: string) => window.api.actualizarEstadoReserva(withActor({ id, estado })),
	actualizarReserva: (data: any) => window.api.actualizarReserva(withActor(data)),
	actualizarNotasReserva: (idOrPayload: any, notas?: string) => {
		const payload = typeof idOrPayload === 'object' && idOrPayload !== null
			? { ...idOrPayload, actor: getActor() }
			: { id: idOrPayload, notas, actor: getActor() }
		return window.api.actualizarNotasReserva(payload)
	},
	crearApronte: (data: any) => window.api.crearApronte(withActor(data)),
	borrarApronte: (data: any) => window.api.borrarApronte(typeof data === 'object' ? { ...data, actor: getActor() } : { id: data, actor: getActor() }),
	actualizarApronte: (data: any) => window.api.actualizarApronte(withActor(data)),
	obtenerVehiculosPorCedula: (cedula: string) => window.api.obtenerVehiculosPorCedula(cedula),
	obtenerCatalogoVehiculos: () => window.api.obtenerCatalogoVehiculos(),
	actualizarVehiculoCliente: (data: any) => window.api.actualizarVehiculoCliente(withActor(data)),
	borrarVehiculoCliente: (data: any) => window.api.borrarVehiculoCliente(withActor(data)),
	listarIngresos: () => window.api.listarIngresos(),
	obtenerIngresosPorCliente: (cliente: number | string) => window.api.obtenerIngresosPorCliente(cliente),
	obtenerIngreso: (id: number) => window.api.obtenerIngreso(id),
	crearIngreso: (data: any) => window.api.crearIngreso(withActor(data)),
	actualizarIngreso: (data: any) => window.api.actualizarIngreso(withActor(data)),
	registrarEgreso: (data: any) => window.api.registrarEgreso(withActor(data)),
	listarPedidosRepuestos: () => window.api.listarPedidosRepuestos(),
	crearPedidoRepuestos: (data: any) => window.api.crearPedidoRepuestos(withActor(data)),
	actualizarPedidoRepuestos: (data: any) => window.api.actualizarPedidoRepuestos(withActor(data)),
	actualizarEstadoPedidoRepuestos: (data: { id: number; estado: string }) =>
		window.api.actualizarEstadoPedidoRepuestos(withActor(data)),
	borrarPedidoRepuestos: (id: number) => window.api.borrarPedidoRepuestos({ id, actor: getActor() }),
	listarPedidosMotos: () => window.api.listarPedidosMotos(),
	guardarPedidoMoto: (data: any) => window.api.guardarPedidoMoto(withActor(data)),
	borrarPedidoMoto: (id: number) => window.api.borrarPedidoMoto({ id, actor: getActor() }),

	// Clientes
	obtenerClientes: (filtro?: string) => window.api.obtenerClientes(filtro),
	obtenerClienteDetalle: (cliente: number | string) => window.api.obtenerClienteDetalle(cliente),
	guardarCliente: (data: any) => window.api.guardarCliente(data),
}

export const ipc = window.ipcRenderer
