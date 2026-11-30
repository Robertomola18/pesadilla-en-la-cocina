# Despliegue

## Origen

- Repositorio GitHub: `git@github.com:Robertomola18/pesadilla-en-la-cocina.git`
- Aplicación: `web-kitchen-rush/`
- Servidor incluido: sirve la build estática, `/health`, `/api/me`, `/api/save` y `/login`.

## Servidor

- Contenedor: `rsilva_pesadilla`, puerto interno 3000.
- Ruta pública: `/pesadilla/`, acceso inicial `/go/pesadilla?to=/pesadilla/`.
- Datos en RAM: `/dev/shm/pesadilla_data/`.
- Copia local: directorio indicado en `PESADILLA_BACKUP_DIR` (por defecto `./backups`).
- Copia NAS: directorio indicado en `PESADILLA_NAS_DIR` (por defecto `./nas`).
- Autoapagado: script del servidor `pesadilla_idlestop.py`, añadido a `idlestop_all.sh`.
- Sin cambios en firewall, SANE, Nexo/C3 ni en el `hub_idlestop` del sistema.

## Verificación mínima

```bash
bun install --frozen-lockfile
bun run lint
bunx tsc -p tsconfig.app.json --noEmit
bun run test
bun run build
```

Después: abrir por Funnel, iniciar sesión, guardar, detener el contenedor, comprobar las copias local/NAS y volver a arrancar.
