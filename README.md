# ReserveRosas (Desktop App)

Aplicacion Electron + Vue para gestion de reservas y operativa interna.

## Scripts utiles

- `npm run dev`: entorno de desarrollo.
- `npm run build`: build completo de app.
- `npm run build:win`: build instalador Windows.
- `npm run build:win:publish`: build y publicacion en GitHub Releases.
- `npm run release:github`: bump de version + push de tag.
- `npm run api`: arranca backend separado en `..\\reserveRosas-server`.

## Pedidos de motos

En Otros > Pedidos Moto todos los usuarios pueden crear, editar y eliminar
pedidos, filtrar por fecha, estado, teléfono, moto, cliente o vendedor y
descargar las filas filtradas como CSV para Excel. La lista se actualiza cada
30 segundos mientras no se edita un pedido.
La actualización y los días transcurridos se calculan automáticamente. Para
pasar a «en taller» se debe vincular un apronte existente o crear uno nuevo
con su cliente y horario; crear aprontes sigue sujeto a los permisos existentes
de aprontes. El apronte no puede eliminarse mientras esté vinculado.
Esta sección requiere desplegar la versión correspondiente de `reserveRosas-server`
y la API remota debe poder crear la tabla `pedidos_motos`.

## Pedidos de repuestos

Todos los usuarios pueden acceder a la lista y gestionar pedidos. La lista admite
filtros por cliente o repuesto, teléfono y estado. Al marcar un
pedido como «Encargado», se debe ingresar manualmente la fecha correspondiente.
En el formulario, Tab o Enter avanzan entre los campos de los repuestos y crean
una nueva línea al terminar la última con descripción.
Los pedidos anteriores no reciben una fecha automática: deben completarse al
editarlos si siguen en ese estado. La API debe poder agregar la columna
`fecha_encargado` a la tabla existente.

## Actualizaciones automaticas (GitHub)

La app incluye auto-update con `electron-updater`.

Requisitos:

1. `electron-builder.json5` con `publish.provider = github`.
2. Publicar releases (assets NSIS + `latest.yml`) desde CI o local.
3. Repositorio GitHub accesible para los clientes de la app.
4. Workflow de release publicando assets en cada tag `v*`.

Comportamiento:

- En app empaquetada (`app.isPackaged = true`), se busca update al iniciar.
- Se vuelve a verificar cada 30 minutos (configurable).
- Si descarga una nueva version, muestra dialogo para reiniciar e instalar.

Variables opcionales:

- `AUTO_UPDATE_ENABLED=0` para desactivar.
- `AUTO_UPDATE_ALLOW_PRERELEASE=1` para prereleases.
- `AUTO_UPDATE_INTERVAL_MS=1800000` para intervalo personalizado.

## Release Desktop (GitHub)

Pasos recomendados:

1. Subir cambios a `main`.
2. Para esta rama 2.0, ejecutar localmente `npm run release:github -- major` o dejar la versión en `2.0.0` y crear el tag `v2.0.0`.
3. Ese script crea commit de version, crea tag `v*` y hace push.
4. El workflow `.github/workflows/release.yml` se dispara con el tag.
5. Confirmar en el release de GitHub que existan:
	- `App-RosasUy-Setup-<version>.exe`
	- `latest.yml`
	- `*.blockmap`
6. En clientes instalados, electron-updater detecta la nueva version automaticamente.

La referencia de esta rama es `2.0.0`.

Nota: `npm run build:win:publish` solo publica si existe `GH_TOKEN` en el entorno. Para releases locales sin token, usa `npm run build:win` y sube los artefactos desde GitHub Actions.

Si queres evitar cargar el token a mano en cada terminal, crea `.env.release.local` en la raiz del proyecto con `GH_TOKEN=...`. Ese archivo ya queda fuera del control de versiones por la regla `*.local`.

## Estructura separada de repositorios

Este repo queda solo para la app desktop.

- Backend Node: `..\\reserveRosas-server`
- Web publica (PHP): `..\\reserveRosas-web`

Si no existen esas carpetas hermanas, el script `npm run api` fallara hasta crearlas/moverlas.
