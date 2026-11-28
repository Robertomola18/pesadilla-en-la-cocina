import { DAY_LENGTH, DISHES, type Dish, type RestaurantState } from './types';

/** Cosmetic street furniture; outside the road, park paths and editable terrace. */
export const BULLETIN = { x: -3.1, z: 23.6, ground: -1.04, width: 3.8, pageSeconds: 8 } as const;
export interface BulletinNotice { id: string; label: string; title: string; detail: string; }
export interface BulletinReadout {
  name: string; day: number; guests: number; seated: number; status: string;
  notices: BulletinNotice[];
}

/** A read-only view of actual guests and achieved events. Never fabricates promotions or scheduled events. */
export function readBulletin(state: RestaurantState, paused: boolean): BulletinReadout {
  const closing = state.phase === 'service' && state.elapsed >= DAY_LENGTH;
  const status = state.phase === 'report' ? 'CERRADO' : state.phase === 'planning' ? 'ANTES DEL SERVICIO' : paused ? 'EN PAUSA' : closing ? 'ÚLTIMAS RONDAS' : 'ABIERTO AHORA';
  const notices: BulletinNotice[] = [];
  if (closing) notices.push({ id: 'closing', label: 'SERVICIO UPDATE', title: 'Últimas rondas', detail: 'Terminando los platos de los clientes que quedan.' });
  else if (state.phase === 'report') notices.push({ id: 'closed', label: `JORNADA ${state.day} COMPLETADA`, title: 'Hasta la próxima', detail: `${state.totals.served} clientes servidos en este servicio.` });
  else if (state.day === 1) notices.push({ id: 'opening', label: 'OCASIÓN ESPECIAL', title: 'Gran apertura', detail: state.phase === 'planning' ? 'Nuestro primer servicio abre cuando quieras.' : 'Nuestro primer servicio. ¡Bienvenidos, vecinos!' });
  else notices.push({ id: 'service', label: `JORNADA ${state.day}`, title: state.phase === 'planning' ? 'Hasta las 17:00' : 'Bienvenidos, vecinos', detail: state.phase === 'planning' ? 'Preparando la azotea para un nuevo servicio.' : 'Buena comida. Gran compañía.' });
  if (state.expanded) notices.push({ id: 'expanded', label: 'ROOFTOP NEWS', title: 'Más espacio para ti', detail: 'Nuestra terraza ampliada ya es parte del barrio.' });
  if (state.lifetimeServed >= 5) notices.push({ id: 'milestone', label: 'CELEBRATING TOGETHER', title: `${state.lifetimeServed} clientes servidos`, detail: 'A little rooftop. So many good meals.' });
  for (const dish of Object.keys(DISHES) as Dish[]) {
    if (state.menu[dish].enabled) notices.push({ id: dish, label: 'EN LA CARTA', title: DISHES[dish].name, detail: `$${state.menu[dish].price} · Hecho con cariño en la azotea.` });
  }
  return {
    name: state.name, day: state.day, guests: state.guests.length,
    seated: state.guests.filter(guest => guest.stage !== 'arriving' && guest.stage !== 'leaving').length,
    status, notices,
  };
}

/** Slow, bounded page rotation. The caller supplies the shared lifecycle-aware city clock. */
export function bulletinPage(seconds: number, count: number): number {
  return count > 0 && Number.isFinite(seconds) ? Math.floor(Math.max(0, seconds) / BULLETIN.pageSeconds) % count : 0;
}
