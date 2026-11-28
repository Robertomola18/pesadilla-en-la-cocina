import { describe, expect, it } from 'vitest';
import { RestaurantEngine } from '@/management/engine';
import { SAVE_KEY, createRestaurant, restaurantSchema } from '@/management/types';

function harness() {
  let now = 1_800_000_000_000, raw = '';
  const storage = { getItem: () => raw || null, setItem: (_key: string, value: string) => { raw = value; } };
  return { storage, now: () => now, advance: (seconds: number) => { now += seconds * 1000; }, read: () => JSON.parse(raw) };
}
function advance(e: RestaurantEngine, seconds: number) { for (let i = 0; i < seconds * 10; i++) e.update(.1); }
function business(e: RestaurantEngine) { const { lastActiveAt: _, ...state } = e.state; return state; }

describe('continuo local restaurante', () => {
  it('rueda en consecutivo jornadas sin un informe fase, duplicado nóminas o objetivos', () => {
    const e = new RestaurantEngine(); e.open(); advance(e, 900);
    expect(e.state.day).toBeGreaterThan(3); expect(e.state.phase).toBe('service');
    expect(e.state.history.map(r => r.day)).toEqual(Array.from({ length: e.state.day - 1 }, (_, i) => i + 1));
    expect(e.state.cash).toBe(1250 + e.state.lifetimeChallengeBonus + e.state.history.reduce((sum, r) => sum + r.profit, 0) + e.state.totals.revenue + e.state.totals.tips - e.state.totals.ingredients);
    expect(e.state.claimed).toEqual([]); expect(restaurantSchema.safeParse(e.state).success).toBe(true);
  });
  it('sin conexión reproducción es idéntico un en vivo 1x servicio entre múltiples jornadas y recarga es idempotente', async () => {
    const h = harness(), offline = new RestaurantEngine(h.storage, h.now), online = new RestaurantEngine(undefined, h.now);
    offline.open(); online.open(); advance(offline, 21); advance(online, 21); offline.suspend();
    h.advance(900); advance(online, 900);
    const restored = new RestaurantEngine(h.storage, h.now); await restored.resume();
    expect(business(restored)).toEqual(business(online)); expect(restored.incomeReceipts).toEqual([]);
    expect(restored.awaySummary?.days).toBeGreaterThan(3); expect(restored.awaySummary?.served).toBeGreaterThan(0);
    const again = new RestaurantEngine(h.storage, h.now); await again.resume(); expect(again.state).toEqual(restored.state); expect(again.awaySummary).toBeNull();
  });
  it('usa 1x sin conexión incluso cuando el último visible velocidad fue 3x', async () => {
    const h = harness(), e = new RestaurantEngine(h.storage, h.now); e.open(); e.setSpeed(3); e.suspend(); h.advance(10); await e.resume(); expect(e.state.clock).toBeCloseTo(10);
  });
  it('mantiene un explícito pausa entre cierre, recarga y tiempo fuera', async () => {
    const h = harness(), e = new RestaurantEngine(h.storage, h.now); e.open(); advance(e, 10); e.pause(true); const clock = e.state.clock;
    e.suspend(); h.advance(10000); const restored = new RestaurantEngine(h.storage, h.now); await restored.resume();
    expect(restored.paused).toBe(true); expect(restored.state.clock).toBe(clock); restored.pause(false); advance(restored, 1); expect(restored.state.clock).toBeCloseTo(clock + 1);
  });
  it('hace ningún reinicio el salida punto de control en repetido pagehide eventos', async () => {
    const h = harness(), e = new RestaurantEngine(h.storage, h.now); e.open(); e.suspend(); h.advance(60); e.suspend(); e.save();
    expect(h.read().lastActiveAt).toBe(h.now() - 60000); await e.resume(); expect(e.state.clock).toBeCloseTo(60);
  });
  it('termina clientes para obras, luego permanece editable sin conexión sin cobrar inactivo jornadas', async () => {
    const h = harness(), e = new RestaurantEngine(h.storage, h.now); e.open(); advance(e, 40); e.closeEarly(); e.suspend(); h.advance(900); await e.resume();
    expect(e.state.phase).toBe('planning'); expect(e.state.day).toBe(2); expect(e.state.history).toHaveLength(1); expect(e.hire('chef')).toBeNull();
    const cash = e.state.cash; e.suspend(); h.advance(1000); await e.resume(); expect(e.state.cash).toBe(cash); expect(e.open()).toBeNull();
  });
  it('detiene cobrar futuro jornadas si el negocio carece inicio fondos', async () => {
    const h = harness(), e = new RestaurantEngine(h.storage, h.now); e.open(); e.state.cash = 0; e.suspend(); h.advance(900); await e.resume();
    expect(e.state.phase).toBe('planning'); expect(e.state.history).toHaveLength(1); expect(e.event).toContain('Waiting for the owner');
  });
  it('migra antiguo informe guarda una vez, preservando pagado resúmenes y ignorando desconocido sin conexión tiempo', async () => {
    const s = createRestaurant(); s.phase = 'report'; s.history = [{ ...s.totals, challenges: [], day: 1, wages: 60, rent: 30, debtPayment: 0, profit: -90, rating: 3 }]; s.cash = 1160;
    const { lastActiveAt: _, isPaused: _p, renovation: _r, ...legacy } = s;
    const h = harness(); h.storage.setItem(SAVE_KEY, JSON.stringify(legacy)); const e = new RestaurantEngine(h.storage, h.now); await e.resume();
    expect(e.state.day).toBe(2); expect(e.state.phase).toBe('service'); expect(e.state.cash).toBe(1160); expect(e.state.clock).toBe(0); expect(e.state.history).toHaveLength(1);
  });
  it('ignora hacia atrás relojes y hace ningún destruir un ilegible guardado', async () => {
    const h = harness(), e = new RestaurantEngine(h.storage, h.now); e.open(); e.suspend(); h.advance(-600); await e.resume(); expect(e.state.clock).toBe(0);
    let raw = '{broken'; const broken = new RestaurantEngine({ getItem: () => raw, setItem: (_k, value) => { raw = value; } }, h.now); await broken.resume(); expect(raw).toBe('{broken');
  });
  it('puede ocultar y muestra durante un reproducción sin salir el visible juego suspendido', async () => {
    const h = harness(), e = new RestaurantEngine(h.storage, h.now); e.open(); e.suspend(); h.advance(900);
    const task = e.resume(); e.suspend(); await e.resume(); await task;
    const clock = e.state.clock; e.update(.1); expect(e.state.clock).toBeCloseTo(clock + .1); expect(e.catchingUp).toBe(false);
  });
  it('difiere pausa hasta obtenido sin conexión progreso es contabilizado para', async () => {
    const h = harness(), e = new RestaurantEngine(h.storage, h.now); e.open(); e.suspend(); h.advance(900);
    const task = e.resume(); e.pause(true); await task;
    expect(e.state.clock).toBeCloseTo(900); expect(e.paused).toBe(true); expect(h.read().isPaused).toBe(true);
  });
  it('incluye pared tiempo gastado reproduciendo y hace ningún borrar ello en el siguiente guardado', async () => {
    const h = harness(), e = new RestaurantEngine(h.storage, h.now); e.open(); e.suspend(); h.advance(900);
    const task = e.resume(); h.advance(60); await task; e.suspend();
    expect(e.state.clock).toBeCloseTo(960); expect(h.read().lastActiveAt).toBe(h.now());
    const restored = new RestaurantEngine(h.storage, h.now); await restored.resume(); expect(restored.state.clock).toBeCloseTo(960);
  });
  it('reproduce un completo de ocho horas ausencia con limitado historial y válido puntos de control', async () => {
    const h = harness(), e = new RestaurantEngine(h.storage, h.now); e.open(); e.suspend(); h.advance(8 * 3600); await e.resume();
    expect(e.state.clock).toBeCloseTo(8 * 3600); expect(e.state.day).toBeGreaterThan(100); expect(e.state.history).toHaveLength(20);
    expect(restaurantSchema.safeParse(h.read()).success).toBe(true); expect(e.state.history[19].day).toBe(e.state.day - 1); expect(e.incomeReceipts).toEqual([]);
  });
  it('puntos de control largo catch-arriba y cede, con reinicio cancelar el antiguo sesión', async () => {
    const h = harness(), e = new RestaurantEngine(h.storage, h.now); e.open(); e.suspend(); h.advance(10000);
    const recovering = e.resume(); expect(e.catchingUp).toBe(true); expect(h.read().lastActiveAt).toBeLessThan(h.now());
    e.reset(); await recovering; expect(e.state.day).toBe(1); expect(e.state.cash).toBe(1250); expect(e.catchingUp).toBe(false);
  });
});
