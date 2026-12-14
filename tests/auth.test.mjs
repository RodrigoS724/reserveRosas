import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'

const source = await readFile(new URL('../src/auth.ts', import.meta.url), 'utf8')
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText
const { canAccessRoute } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`)

test('todos los roles pueden acceder a ambas tablas sin permisos adicionales', () => {
  for (const role of ['superadmin', 'administrador', 'ventas', 'caja', 'taller', 'mecanico']) {
    const session = { id: 1, nombre: role, username: role, role, permissions: [] }
    assert.equal(canAccessRoute(session, '/pedidos-moto'), true, role)
    assert.equal(canAccessRoute(session, '/pedidos-repuestos'), true, role)
  }
  assert.equal(canAccessRoute(null, '/pedidos-moto'), false)
  assert.equal(canAccessRoute(null, '/pedidos-repuestos'), false)
})

test('las demás rutas siguen sujetas a sus permisos', () => {
  const session = { id: 1, nombre: 'Taller', username: 'taller', role: 'taller', permissions: [] }
  assert.equal(canAccessRoute(session, '/registros'), false)
  assert.equal(canAccessRoute(session, '/mensajes'), false)
  assert.equal(canAccessRoute({ ...session, permissions: ['registros'] }, '/registros'), true)
})
