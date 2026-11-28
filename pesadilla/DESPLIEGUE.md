# Despliegue

## Origen

- Repositorio GitHub: `git@github.com:Robertomola18/pesadilla-en-la-cocina.git`
- Aplicación: `web-kitchen-rush/`
- Servidor incluido: sirve la build estática, `/health`, `/api/me`, `/api/save` y `/login`.

## Orange Pi

- Contenedor: `rsilva_pesadilla`, puerto interno 3000.
- Ruta pública: `/pesadilla/`, acceso inicial `/go/pesadilla?to=/pesadilla/`.
- Datos en RAM: `/dev/shm/pesadilla_data/`.
- Copia local: `/home/orangepi/backups/pesadilla/`.
- Copia NAS: `/mnt/nas_backups/Pesadilla/` mediante `nas-control ensure drop`.
- Autoapagado: `/home/orangepi/pesadilla_idlestop.py`, añadido a `idlestop_all.sh`.
- Sin cambios en firewall, SANE, Nexo/C3 ni en `/usr/local/bin/hub_idlestop.py`.

## Verificación mínima

```bash
bun install --frozen-lockfile
bun run lint
bunx tsc -p tsconfig.app.json --noEmit
bun run test
bun run build
```

Después: abrir por Funnel, iniciar sesión, guardar, detener el contenedor, comprobar las copias local/NAS y volver a arrancar.
