import { safeHandle } from './safeHandle'

function remoteOnly() {
  throw new Error('Los pedidos requieren la API remota configurada')
}

export function registrarHandlersPedidosRepuestos() {
  safeHandle('pedidos-repuestos:list', remoteOnly)
  safeHandle('pedidos-repuestos:create', remoteOnly)
  safeHandle('pedidos-repuestos:update', remoteOnly)
  safeHandle('pedidos-repuestos:update-estado', remoteOnly)
  safeHandle('pedidos-repuestos:delete', remoteOnly)
  safeHandle('pedidos-motos:list', remoteOnly)
  safeHandle('pedidos-motos:save', remoteOnly)
  safeHandle('pedidos-motos:delete', remoteOnly)
}
