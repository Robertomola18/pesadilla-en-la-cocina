# Usuarios

El acceso a `/pesadilla/` requiere usuario y contraseña. No hay registro público: los usuarios se crean desde la Orange Pi con la CLI del servidor.

- Archivo activo: `/dev/shm/pesadilla_data/users.json`.
- Copias: `/home/orangepi/backups/pesadilla/users.json` y `/mnt/nas_backups/Pesadilla/users.json`.
- Contraseñas: hashes `scrypt` con sal aleatoria; nunca se guardan en claro ni se escriben en logs.
- Sesión: cookie HttpOnly, Secure y SameSite=Lax firmada con HMAC; caduca a los 7 días.
- Partidas: `/dev/shm/pesadilla_data/saves/<usuario>.json`, una por usuario.
- Protección: límite de intentos por IP en el servidor; sin self-registro.

Para crear un usuario, ejecutar en el Pi:

```bash
sudo -u orangepi /home/orangepi/pesadilla_users.sh add NOMBRE
```

El comando pedirá la contraseña por stdin y guardará el hash. Para cambiarla:

```bash
sudo -u orangepi /home/orangepi/pesadilla_users.sh pass NOMBRE
```
