# Decisiones

| Tema | Decisión |
| --- | --- |
| Nombre de la app | Pesadilla en la Cocina |
| Slug del repositorio | `pesadilla-en-la-cocina` |
| Idioma | Español al 100 %, sin selector ES/EN |
| Licencia | MIT con créditos al proyecto original y a los cambios propios |
| Ejecución | Contenedor `rsilva_pesadilla` bajo el hub RSILVA, bajo demanda |
| Guardado | JSON por usuario en RAM, con copia local y al NAS al apagar |
| Acceso | Login con usuario/contraseña; cookie de sesión firmada; sin cifrado de partida |
| Autoapagado | 15 minutos (`TIMEOUT=900`) con `docker stop --time 20` |
| Red | Sin puertos WAN nuevos; solo el Funnel existente del hub |

El proyecto original no tiene `LICENSE`. La licencia MIT de este fork incluye el crédito correspondiente, pero no debe interpretarse como una renuncia a los derechos del autor upstream.
