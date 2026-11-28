# Ideas

- Mantener el juego como simulación determinista: la economía y el progreso nacen del motor, nunca de textos decorativos.
- Nombre definitivo: **Pesadilla en la Cocina**; interfaz y documentación 100 % en español.
- Cada jugador tiene una partida propia identificada por su usuario; el acceso es compartido a nivel de hub, pero las partidas no se mezclan.
- Guardado activo en RAM (`/dev/shm`) y copias al apagar en la Orange Pi y en el NAS.
- Arrancar el contenedor solo cuando se abre `/pesadilla/` desde el hub y apagarlo tras 15 minutos de inactividad.
- Mantener los modelos, animaciones y sonidos generados por código; los asset IA externos se guardan dentro del repositorio.
- La documentación operativa vive en esta carpeta para separarla del README público.
