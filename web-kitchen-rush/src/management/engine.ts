import { accessPoints, findPath, layoutError, placementError, seatPoint } from './layout';
import { CATALOG, DAY_LENGTH, DISHES, SAVE_KEY, capacity, comfort, createRestaurant, entrance, freshTotals, guestPatienceSeconds, restaurantSchema, staffWage, width, type Dish, type Furniture, type Guest, type Point, type RestaurantState, type Role, type Staff } from './types';

import { advanceDailyChallenges, createDailyChallenges, isSpecialGuest, challengeTitles } from './daily-challenges';
import type { CashReceipt } from './cash-feedback';

export const GOALS = [
  { id: 'primera-service', title: 'Una bienvenida cálida', text: 'Sirve a tus 5 primeros clientes', target: 5, reward: 180, value: (s: RestaurantState) => s.lifetimeServed },
  { id: 'atmosphere', title: 'Hazlo tuyo', text: 'Alcanza 50 de ambiente', target: 50, reward: 150, value: comfort },
  { id: 'more-tables', title: 'Hueco para todos', text: 'Contruye 5 mesas bistró', target: 5, reward: 250, value: (s: RestaurantState) => capacity(s) / 2 },
  { id: 'three-days', title: 'El favorito del barrio', text: 'Completa 3 jornadas de servicio', target: 3, reward: 300, value: (s: RestaurantState) => s.history.length },
];
/** Exact business results computed while the owner was away, not an idle-income estimate. */
export interface AwaySummary { seconds: number; days: number; served: number; cashChange: number; challengeBonus: number; }
export interface StorageAdapter { getItem(key: string): string | null; setItem(key: string, value: string): void; }
const resetStaff = (staff: Staff): void => { staff.task = 'idle'; staff.guestId = null; staff.stationId = null; staff.timer = 0; staff.route = []; };
const seatKey = (g: Pick<Guest, 'tableId' | 'seat'>): string => `${g.tableId}:${g.seat}`;
function walk(agent: Point & { route: Point[]; yaw: number }, dt: number, speed: number): boolean {
  let remaining = dt * speed;
  while (agent.route.length && remaining > 0) {
    const next = agent.route[0], dx = next.x - agent.x, dz = next.z - agent.z, length = Math.hypot(dx, dz);
    if (length > .001) agent.yaw = Math.atan2(dx, dz);
    if (length <= remaining) { agent.x = next.x; agent.z = next.z; agent.route.shift(); remaining -= length; }
    else { agent.x += dx / length * remaining; agent.z += dz / length * remaining; remaining = 0; }
  }
  return agent.route.length === 0;
}

/** Independent, deterministic owner simulation. Rendering never owns money or service outcomes. */
export class RestaurantEngine {
  state: RestaurantState = createRestaurant();
  get paused(): boolean { return this.state.isPaused; }
  set paused(value: boolean) { this.state.isPaused = value; }
  catchingUp = false;
  catchUpProgress = 0;
  awaySummary: AwaySummary | null = null;
  private backgrounded = false;
  private pauseAfterCatchUp: boolean | null = null;
  private routeCache = new Map<string, Point[]>();
  private routeLayout = '';
  speed: 1 | 2 | 3 = 1;
  saveFailed = false;
  loadWarning = '';
  event = 'Tu pequeña azotea está lista para su primer capítulo.';
  /** Bounded, session-only receipts. Money is credited before an event is recorded. */
  incomeReceipts: CashReceipt[] = [];
  private incomeSequence = 0;
  private revision = 0;
  private accumulator = 0;
  private savedAt = 0;
  private rewardSavePending = false;
  private readonly listeners = new Set<() => void>();
  constructor(private readonly storage?: StorageAdapter, private readonly now: () => number = Date.now) {
    try {
      const raw = storage?.getItem(SAVE_KEY);
      if (raw) {
        const result = restaurantSchema.safeParse(JSON.parse(raw));
        if (!result.success) throw new Error('Guardado no válido');
        const restored = result.data as RestaurantState;
        if (layoutError(restored.furniture, width(restored))) throw new Error('Distribución no válida');
        if (restored.dailyChallenges.some(c => c.day !== restored.day)) throw new Error('Día de desafío no válido');
        this.state = restored;
        // Legacy receipts were already charged: migrate without charging or completing that day twice.
        if (this.state.phase === 'report') { this.beginNextDay(); this.state.lastActiveAt = 0; }
        // Legacy service starts challenges next day, never assigns full-day goals near closing.
        if (this.state.phase === 'service' && this.state.elapsed === 0 && !this.state.dailyChallenges.length) this.startChallenges();
        this.event = 'Bienvenido de nuevo. Tu historia continúa.';
      }
    } catch { this.loadWarning = 'No se pudo leer el guardado anterior. Se muestra un restaurante nuevo; vuelve a guardar solo cuando quieras reemplazarlo.'; this.saveFailed = true; }
  }
  subscribe = (listener: () => void): (() => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  getSnapshot = (): number => this.revision;
  notify = (): void => { this.revision++; this.listeners.forEach(listener => listener()); };
  save = (replaceUnreadable = false): boolean => {
    if (this.loadWarning && !replaceUnreadable) return false;
    if (!this.backgrounded && !this.catchingUp) this.state.lastActiveAt = Math.max(this.state.lastActiveAt, this.now());
    try { this.storage?.setItem(SAVE_KEY, JSON.stringify(this.state)); this.saveFailed = false; this.loadWarning = ''; return true; }
    catch { this.saveFailed = true; return false; }
  };
  private recordIncome(amount: number, source: CashReceipt['source'], guestId: number | null = null, tip = 0): void {
    if (this.catchingUp) return;
    this.incomeReceipts = [...this.incomeReceipts.slice(-11), { id: ++this.incomeSequence, amount, source, guestId, tip, clock: this.state.clock }];
  }
  private changed(message?: string): void { if (message) this.event = message; if (this.catchingUp) return; if (!this.loadWarning) this.save(); this.notify(); }
  pause(value: boolean): void { if (this.catchingUp) { this.pauseAfterCatchUp = value; return; } this.paused = value; this.accumulator = 0; this.changed(); }
  hydrate = (raw: string | null): boolean => {
    if (!raw) return false;
    try {
      const result = restaurantSchema.safeParse(JSON.parse(raw));
      if (!result.success) throw new Error('Guardado no válido');
      const restored = result.data as RestaurantState;
      if (layoutError(restored.furniture, width(restored))) throw new Error('Distribución no válida');
      if (restored.dailyChallenges.some(c => c.day !== restored.day)) throw new Error('Día de desafío no válido');
      this.state = restored;
      if (this.state.phase === 'report') { this.beginNextDay(); this.state.lastActiveAt = 0; }
      if (this.state.phase === 'service' && this.state.elapsed === 0 && !this.state.dailyChallenges.length) this.startChallenges();
      this.event = 'Bienvenido de nuevo. Tu historia continúa.';
      this.loadWarning = '';
      this.saveFailed = false;
      this.notify();
      return true;
    } catch {
      this.loadWarning = 'No se pudo leer el guardado anterior. Se muestra un restaurante nuevo; vuelve a guardar solo cuando quieras reemplazarlo.';
      this.saveFailed = true;
      this.notify();
      return false;
    }
  };
  setSpeed(value: 1 | 2 | 3): void { if (this.catchingUp) return; this.speed = value; this.paused = false; this.changed(); }
  /** Save once when leaving; subsequent pagehide/unmount events must not move the offline checkpoint. */
  suspend(): void { if (!this.backgrounded) this.save(); this.backgrounded = true; this.accumulator = 0; }
  dismissAway(): void { this.awaySummary = null; this.notify(); }
  /** Replay all elapsed wall time at 1× using the same fixed simulation step, yielding between chunks. */
  async resume(): Promise<void> {
    this.backgrounded = false;
    if (this.catchingUp) return;
    const s = this.state, start = s.lastActiveAt;
    let target = this.now();
    if (!start || target <= start || this.paused || s.phase !== 'service') { this.save(); this.notify(); return; }
    let steps = Math.floor((target - start) / 100);
    if (!steps) return;
    const before = { day: s.day, cash: s.cash, served: s.lifetimeServed, clock: s.clock, challengeBonus: s.lifetimeChallengeBonus };
    this.catchingUp = true; this.catchUpProgress = 0; this.incomeReceipts = []; this.notify();
    let done = 0;
    // Save partial checkpoints so closing the page during recovery never duplicates completed business.
    while (this.state === s && !this.paused && s.phase === 'service') {
      // Include time spent replaying/throttled in the background instead of silently discarding it.
      target = Math.max(target, this.now()); steps = Math.floor((target - start) / 100);
      if (done >= steps) break;
      const end = Math.min(steps, done + 1000);
      for (; done < end && s.phase === 'service' && !this.paused; done++) this.step(.1);
      s.lastActiveAt = start + done * 100;
      this.catchUpProgress = done / steps;
      this.save(); this.notify();
      if (done < steps && s.phase === 'service' && !this.paused) await new Promise<void>(resolve => setTimeout(resolve, 0));
    }
    if (this.state !== s) return;
    s.lastActiveAt = Math.max(s.lastActiveAt, target);
    this.awaySummary = s.clock - before.clock >= 1 ? { seconds: Math.round(s.clock - before.clock), days: s.day - before.day, served: s.lifetimeServed - before.served, cashChange: s.cash - before.cash, challengeBonus: s.lifetimeChallengeBonus - before.challengeBonus } : null;
    if (this.pauseAfterCatchUp !== null) { this.paused = this.pauseAfterCatchUp; this.pauseAfterCatchUp = null; }
    this.catchUpProgress = 1; this.save(); this.catchingUp = false; this.savedAt = s.clock; this.notify();
  }
  update(dt: number): void {
    if (this.backgrounded || this.catchingUp || this.state.phase !== 'service' || this.paused || !Number.isFinite(dt) || dt <= 0) return;
    this.accumulator += Math.min(dt, .25) * this.speed;
    let changed = false;
    while (this.accumulator >= .1 && this.state.phase === 'service') { this.step(.1); this.accumulator -= .1; changed = true; }
    if (changed) {
      if (this.rewardSavePending || this.state.clock - this.savedAt > 5) { this.savedAt = this.state.clock; this.rewardSavePending = false; if (!this.loadWarning) this.save(); }
      this.notify();
    }
  }
  private random(): number { this.state.seed = (Math.imul(this.state.seed, 1664525) + 1013904223) >>> 0; return this.state.seed / 4294967296; }
  private route(from: Point, to: Point): Point[] | null {
    const layout = `${width(this.state)}:${JSON.stringify(this.state.furniture)}`;
    if (layout !== this.routeLayout) { this.routeLayout = layout; this.routeCache.clear(); }
    const key = `${from.x},${from.z}:${to.x},${to.z}`;
    let path = this.routeCache.get(key);
    if (!path) { const found = findPath(this.state.furniture, width(this.state), from, to); if (!found) return null; path = found; if (this.routeCache.size < 256) this.routeCache.set(key, path); }
    return path.map(point => ({ ...point }));
  }
  private relocateStaff(): void {
    this.state.staff.forEach((staff, i) => {
      resetStaff(staff);
      const candidate = { x: entrance.x + (i % 3) - 1, z: entrance.z - Math.floor(i / 3) };
      const safe = this.route(entrance, candidate) !== null ? candidate : entrance;
      staff.x = safe.x; staff.z = safe.z;
    });
  }
  place(item: Furniture): string | null {
    if (this.state.phase !== 'planning') return 'Reorganiza el restaurante entre jornadas.';
    const existing = this.state.furniture.find(f => f.id === item.id);
    if (existing && existing.kind !== item.kind) return 'Mueve el mueble seleccionado sin cambiar su tipo.';
    if (!existing && this.state.cash < CATALOG[item.kind].price) return 'No hay efectivo suficiente. Sirve una jornada o vende algo que ya no necesites.';
    const error = placementError(this.state, item); if (error) return error;
    if (existing) Object.assign(existing, item);
    else { this.state.cash -= CATALOG[item.kind].price; this.state.furniture.push({ ...item, id: this.state.nextId++ }); }
    this.relocateStaff(); this.changed(`${CATALOG[item.kind].name} ${existing ? 'moved' : 'built'}. Un poco más tuyo.`); return null;
  }
  sell(id: number): string | null {
    if (this.state.phase !== 'planning') return 'Espera al cierre para vender muebles.';
    const item = this.state.furniture.find(f => f.id === id); if (!item) return 'Selecciona primero un mueble.';
    if (this.state.furniture.length === 1) return 'Conserva al menos un mueble.';
    this.state.furniture = this.state.furniture.filter(f => f.id !== id); this.state.cash += Math.floor(CATALOG[item.kind].price * .7);
    this.recordIncome(Math.floor(CATALOG[item.kind].price * .7), 'sale');
    this.relocateStaff(); this.changed('Vendido por el 70 % del precio original.'); return null;
  }
  hire(role: Role): string | null {
    if (this.state.phase !== 'planning') return 'Contrata antes de abrir la jornada.';
    if (this.state.staff.length >= 6) return 'Tu brigada de la azotea está limitada a 6 personas.';
    if (this.state.cash < 150) return 'Contratar cuesta 150 $. ';
    const names = role === 'chef' ? ['Basilio', 'Marta', 'Clara', 'Pimienta', 'Salvia', 'Oliva'] : ['Pipo', 'Avellana', 'Arce', 'Coco', 'Helecho', 'Enebro'];
    const name = names.find(n => !this.state.staff.some(s => s.name === n)) ?? names[0];
    this.state.cash -= 150; this.state.staff.push({ id: this.state.nextId++, name, role, level: 1, ...entrance, yaw: 0, route: [], task: 'idle', guestId: null, stationId: null, timer: 0 });
    this.changed(`${name} se ha unido a tu brigada. ¡Bienvenido a bordo!`); return null;
  }
  train(id: number): string | null {
    const staff = this.state.staff.find(s => s.id === id);
    if (this.state.phase !== 'planning' || !staff) return 'Forma al personal entre jornadas.';
    if (staff.level === 3) return 'Ya está totalmente formado.';
    const cost = 180 * staff.level; if (this.state.cash < cost) return `Training costs $${cost}.`;
    this.state.cash -= cost; staff.level++; this.changed(`${staff.name} is now level ${staff.level}. Servicio más rápido, clientes más contentos.`); return null;
  }
  dismiss(id: number): string | null {
    const member = this.state.staff.find(s => s.id === id);
    if (!member || this.state.phase !== 'planning') return 'Gestiona tu equipo antes de abrir.';
    if (this.state.staff.filter(s => s.role === member.role).length <= 1) return 'Conserva al menos un cocinero y un camarero.';
    this.state.staff = this.state.staff.filter(s => s.id !== id); this.changed(`${member.name} ha dejado el equipo.`); return null;
  }
  setDish(dish: Dish, enabled: boolean, price: number): string | null {
    if (this.state.phase !== 'planning') return 'Prepara la carta de mañana después del cierre.';
    if (!enabled && !Object.entries(this.state.menu).some(([key, value]) => key !== dish && value.enabled)) return 'Deja al menos un plato en la carta.';
    this.state.menu[dish] = { enabled, price: Math.max(10, Math.min(60, Math.round(price))) }; this.changed(); return null;
  }
  expand(): string | null {
    if (this.state.phase !== 'planning') return 'Construye la ampliación antes de abrir.';
    if (this.state.expanded) return 'Tu azotea ya está ampliada.';
    if (this.state.history.length < 3) return 'Completa 3 jornadas para desbloquear la terraza este.';
    if (this.state.cash < 900) return 'La terraza este cuesta 900 $. ';
    this.state.cash -= 900; this.state.expanded = true; this.changed('La terraza este es tuya. Cuarenta casillas nuevas y posibilidades infinitas.'); return null;
  }
  claim(id: string): string | null {
    const goal = GOALS.find(g => g.id === id);
    if (!goal || this.state.claimed.includes(id) || goal.value(this.state) < goal.target) return 'Completa primero este hito.';
    this.state.claimed.push(id); this.state.cash += goal.reward; this.recordIncome(goal.reward, 'milestone'); this.changed(`Hito complete: ${goal.title}. +$${goal.reward}`); return null;
  }
  loan(): string | null {
    if (this.state.phase !== 'planning' || this.state.cash >= 200 || this.state.debt > 0) return 'Hay un préstamo de recuperación de 600 $ cuando tienes menos de 200 $ y no hay otro préstamo pendiente.';
    this.state.cash += 600; this.state.debt = 600; this.recordIncome(600, 'loan'); this.changed('Préstamo de recuperación recibido. Se devuelven 30 $ tras cada jornada, sin intereses.'); return null;
  }
  rename(name: string): void { this.state.name = name.trim().slice(0, 28) || 'Pequeña azotea'; this.changed(); }
  setMusic(value: boolean): void { this.state.music = value; this.changed(); }
  welcome(): void { this.state.welcomed = true; this.changed(); }
  reset(): void { this.rewardSavePending = false; this.pauseAfterCatchUp = null; this.catchingUp = false; this.backgrounded = false; this.awaySummary = null; this.speed = 1; this.incomeReceipts = []; this.state = createRestaurant(); this.paused = false; this.accumulator = 0; this.savedAt = 0; this.loadWarning = ''; this.changed('Un comienzo nuevo. Haz tuya esta azotea.'); }
  readiness(): string[] {
    const errors: string[] = [];
    if (!capacity(this.state)) errors.push('Construye al menos una mesa bistró.');
    for (const dish of ['salad', 'burger'] as const) if (this.state.menu[dish].enabled && !this.state.furniture.some(f => f.kind === DISHES[dish].station)) errors.push(`Add a ${DISHES[dish].station === 'prep' ? 'encimera de preparación' : 'grill'} for ${DISHES[dish].name.toLowerCase()}, or remove it from the menu.`);
    if (this.state.cash < this.operatingCost() + 30) errors.push(`Keep $${this.operatingCost() + 30} para nóminas, alquiler e ingredientes iniciales.`);
    const layout = layoutError(this.state.furniture, width(this.state)); if (layout) errors.push(layout);
    return errors;
  }
  operatingCost(): number { return this.state.staff.reduce((sum, staff) => sum + staffWage(staff), 0) + (this.state.expanded ? 50 : 30); }
  open(): string | null {
    if (this.state.phase !== 'planning') return 'El restaurante ya está abierto.';
    const errors = this.readiness(); if (errors.length) return errors[0];
    Object.assign(this.state, { phase: 'service', renovation: false, elapsed: 0, nextArrival: 1, totals: freshTotals(), guests: [], dirty: [] });
    this.startChallenges(); this.relocateStaff(); this.paused = false; this.accumulator = 0; this.changed('Puertas abiertas. Tu equipo se encarga.'); return null;
  }
  private startChallenges(): void {
    if (this.state.dailyChallenges.length) return;
    this.state.dailyChallenges = createDailyChallenges(this.state);
  }
  private beginNextDay(): void {
    const renovate = this.state.renovation;
    this.state.day++; this.state.phase = 'planning'; this.state.guests = []; this.state.dirty = []; this.state.elapsed = 0; this.state.nextArrival = 1; this.state.totals = freshTotals(); this.relocateStaff();
    this.state.renovation = false; this.incomeReceipts = []; this.state.dailyChallenges = [];
    const errors = this.readiness();
    if (!renovate && !errors.length) { this.state.phase = 'service'; this.startChallenges(); this.event = `Jornada ${this.state.day}. Volvemos a abrir: el resumen de ayer está en el Libro mayor.`; }
    else this.event = renovate ? 'Cerrado por obras. Vuelve a abrir cuando quieras.' : `Waiting for the owner: ${errors[0]}`;
  }
  /** Compatibility for older receipts; normal service rolls forward automatically. */
  nextDay(): void { if (this.state.phase === 'report') { this.beginNextDay(); this.changed(); } }
  closeEarly(): void { if (this.state.phase === 'service') { this.state.renovation = true; this.state.elapsed = Math.max(DAY_LENGTH, this.state.elapsed); this.changed('Últimas rondas y después obras. Tu equipo terminará de servir antes de cerrar.'); } }
  private arrive(): void {
    const s = this.state;
    if (s.guests.length >= 20) return;
    let selected: { table: Furniture; seat: number } | undefined;
    for (const table of s.furniture.filter(f => f.kind === 'table')) for (let seat = 0; seat < 2; seat++) {
      if (!selected && !s.dirty.includes(`${table.id}:${seat}`) && !s.guests.some(g => g.tableId === table.id && g.seat === seat && g.stage !== 'leaving')) selected = { table, seat };
    }
    if (!selected) { s.totals.missed++; this.event = 'Un cliente no ha encontrado sitio. Más mesas o recoger más rápido ayudaría.'; return; }
    const dishes = (['salad', 'burger'] as const).filter(dish => s.menu[dish].enabled);
    const dish = dishes[Math.floor(this.random() * dishes.length)]; if (!dish) return;
    const price = s.menu[dish].price;
    if (this.random() < Math.max(0, (price / DISHES[dish].fair - 1) * .7)) { s.totals.missed++; this.event = 'A un cliente le ha parecido cara la carta.'; return; }
    const route = this.route(entrance, accessPoints(selected.table)[selected.seat]); if (!route) return;
    route.push(seatPoint(selected.table, selected.seat));
    const special = isSpecialGuest(s.day, s.nextId);
    s.guests.push({ id: s.nextId++, special, ...entrance, yaw: Math.PI, route, species: (['mouse', 'rabbit', 'bear', 'crocodile'] as const)[Math.floor(this.random() * 4)], tableId: selected.table.id, seat: selected.seat, dish, price, stage: 'arriving', waiting: 0, timer: 0, happy: false, stationId: null, paid: false });
  }
  private leave(guest: Guest, happy: boolean): void {
    const table = this.state.furniture.find(f => f.id === guest.tableId); if (!table) return;
    const access = accessPoints(table)[guest.seat];
    guest.stage = 'leaving'; guest.happy = happy; guest.timer = Math.max(0, guest.timer);
    guest.route = [access, ...(this.route(access, entrance) ?? []), { x: entrance.x, z: entrance.z + 1 }];
    if (!happy) {
      this.state.totals.missed++; this.event = 'Un cliente ha esperado demasiado. Otro cocinero o camarero podría ayudar.';
      this.state.staff.filter(s => s.guestId === guest.id).forEach(resetStaff);
    }
  }
  private assignJobs(): void {
    const s = this.state;
    for (const member of s.staff) {
      if (member.task !== 'idle') continue;
      if (member.role === 'chef') {
        for (const guest of s.guests.filter(g => g.stage === 'waiting')) {
          const station = s.furniture.find(f => f.kind === DISHES[guest.dish].station && !s.staff.some(worker => worker.stationId === f.id && worker.role === 'chef' && worker.task !== 'idle'));
          if (!station || s.cash < DISHES[guest.dish].cost) continue;
          const route = this.route(member, accessPoints(station)[0]); if (!route) continue;
          guest.stage = 'cooking'; guest.stationId = station.id; member.guestId = guest.id; member.stationId = station.id; member.task = 'toKitchen'; member.route = route;
          s.cash -= DISHES[guest.dish].cost; s.totals.ingredients += DISHES[guest.dish].cost; break;
        }
      } else {
        const guest = s.guests.find(g => g.stage === 'ready');
        if (guest) {
          const station = s.furniture.find(f => f.id === guest.stationId);
          const route = station ? this.route(member, accessPoints(station)[0]) : null;
          if (route) { guest.stage = 'delivering'; member.guestId = guest.id; member.stationId = station?.id ?? null; member.task = 'collect'; member.route = route; continue; }
        }
        const dirty = s.dirty.find(key => !s.staff.some(worker => worker.task === 'clean' && `${worker.stationId}:${worker.guestId}` === key));
        if (dirty) {
          const [id, seat] = dirty.split(':').map(Number), table = s.furniture.find(f => f.id === id);
          const route = table ? this.route(member, accessPoints(table)[seat]) : null;
          if (route) { member.task = 'clean'; member.stationId = id; member.guestId = seat; member.route = route; member.timer = 2.5; }
        }
      }
    }
  }
  private step(dt: number): void {
    const s = this.state; s.clock += dt; s.elapsed += dt;
    if (s.elapsed < DAY_LENGTH && s.elapsed >= s.nextArrival) { this.arrive(); s.nextArrival = s.elapsed + Math.max(5.5, 9.5 - s.reputation * .6 - Math.min(s.day, 10) * .12) + this.random() * 2; }
    for (const guest of s.guests) {
      if (guest.stage === 'arriving' && walk(guest, dt, 1.7)) {
        guest.stage = 'waiting'; const table = s.furniture.find(f => f.id === guest.tableId); guest.yaw = Math.PI - (table?.rotation ?? 0) * Math.PI / 2;
      } else if (guest.stage === 'leaving') walk(guest, dt, 1.8);
      else if (guest.stage === 'eating') {
        guest.timer -= dt;
        if (guest.timer <= 0) { s.dirty.push(seatKey(guest)); this.leave(guest, true); }
      } else if (['waiting', 'cooking', 'ready', 'delivering'].includes(guest.stage)) {
        guest.waiting += dt; if (guest.waiting > guestPatienceSeconds(s)) this.leave(guest, false);
      }
    }
    s.guests = s.guests.filter(g => g.stage !== 'leaving' || g.route.length > 0);
    this.assignJobs();
    for (const staff of s.staff) {
      if (staff.task === 'idle') continue;
      if (!walk(staff, dt, 2 + (staff.level - 1) * .4)) continue;
      if (staff.task === 'clean') {
        staff.timer -= dt / (1 - (staff.level - 1) * .17);
        if (staff.timer <= 0) { s.dirty = s.dirty.filter(key => key !== `${staff.stationId}:${staff.guestId}`); resetStaff(staff); }
        continue;
      }
      const guest = s.guests.find(g => g.id === staff.guestId);
      if (!guest || guest.stage === 'leaving') { resetStaff(staff); continue; }
      if (staff.task === 'toKitchen') {
        staff.task = 'cooking'; staff.timer = DISHES[guest.dish].seconds * (1 - (staff.level - 1) * .2);
        const station = s.furniture.find(f => f.id === staff.stationId); staff.yaw = Math.PI - (station?.rotation ?? 0) * Math.PI / 2;
      } else if (staff.task === 'cooking') { staff.timer -= dt; if (staff.timer <= 0) { guest.stage = 'ready'; resetStaff(staff); } }
      else if (staff.task === 'collect') {
        const table = s.furniture.find(f => f.id === guest.tableId), route = table ? this.route(staff, accessPoints(table)[guest.seat]) : null;
        if (route) { staff.route = route; staff.task = 'deliver'; }
      } else if (staff.task === 'deliver') {
        guest.stage = 'eating'; guest.timer = 10; guest.happy = true;
        if (!guest.paid) {
          const tip = Math.max(0, Math.round(guest.price * (.04 + comfort(s) * .001) * Math.max(.15, 1 - guest.waiting / 60)));
          const earned = guest.price + tip; s.cash += earned; s.totals.revenue += guest.price; s.totals.tips += tip; s.totals.served++; s.lifetimeServed++; guest.paid = true;
          this.recordIncome(earned, 'service', guest.id, tip);
          this.event = `${DISHES[guest.dish].name} served. +$${earned}${tip ? ` including $${tip} tip` : ''}`;
          for (const challenge of advanceDailyChallenges(s.dailyChallenges, guest, tip)) {
            s.cash += challenge.reward; s.lifetimeChallengeBonus += challenge.reward;
            this.recordIncome(challenge.reward, 'challenge');
            this.event = `Desafío diario complete: ${challengeTitles[challenge.kind]}. +$${challenge.reward} añadido automáticamente.`;
            if (!this.catchingUp) this.rewardSavePending = true;
          }
        }
        resetStaff(staff);
      }
    }
    if (s.elapsed >= DAY_LENGTH && (s.guests.length === 0 && s.dirty.length === 0 || s.elapsed >= DAY_LENGTH + 90)) this.finish();
  }
  private finish(): void {
    const s = this.state;
    for (const guest of s.guests) if (!guest.paid && guest.stage !== 'leaving') s.totals.missed++;
    const wages = s.staff.reduce((sum, staff) => sum + staffWage(staff), 0), rent = s.expanded ? 50 : 30, debtPayment = Math.min(30, s.debt);
    s.cash -= wages + rent + debtPayment; s.debt -= debtPayment;
    const rating = Math.max(1, Math.min(5, 3 + (s.totals.served / Math.max(1, s.totals.served + s.totals.missed)) * 1.5 + comfort(s) * .005 - s.totals.missed * .06));
    s.reputation = Math.round((s.reputation * .65 + rating * .35) * 100) / 100;
    s.history.push({ ...s.totals, challenges: s.dailyChallenges.map(c => ({ ...c })), day: s.day, wages, rent, debtPayment, profit: s.totals.revenue + s.totals.tips - s.totals.ingredients - wages - rent - debtPayment, rating }); s.history = s.history.slice(-20);
    this.beginNextDay(); this.changed();
  }
}
function browserStorage(): StorageAdapter | undefined {
  if (typeof window === 'undefined') return undefined;
  const serverMode = window.location.pathname.startsWith('/pesadilla');
  const saveUrl = `${import.meta.env.BASE_URL}api/save`;
  let serverReady = false;
  const adapter: StorageAdapter = {
    getItem: key => window.localStorage.getItem(key),
    setItem: (key, value) => {
      window.localStorage.setItem(key, value);
      if (serverReady) void fetch(saveUrl, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: value, keepalive: true }).catch(() => {});
    },
  };
  if (serverMode) {
    void fetch(saveUrl)
      .then(response => {
        if (response.status === 401) { window.location.href = `${import.meta.env.BASE_URL}login`; throw new Error('unauthorized'); }
        return response.ok ? response.text() : '';
      })
      .then(raw => {
        const applied = restaurant.hydrate(raw || null);
        serverReady = true;
        if (!applied) restaurant.save();
      })
      .catch(() => { serverReady = false; });
    window.addEventListener('pagehide', () => {
      if (serverReady) void fetch(saveUrl, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(restaurant.state), keepalive: true }).catch(() => {});
    });
  }
  return adapter;
}
export const restaurant = new RestaurantEngine(browserStorage());
export const restaurant = new RestaurantEngine(browserStorage());
