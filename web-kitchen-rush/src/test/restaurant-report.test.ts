import { describe, expect, it } from 'vitest';
import { RestaurantEngine } from '@/management/engine';
import { summarizeReport } from '@/management/report';
import type { Report } from '@/management/types';

const receipt: Report = { challenges: [], day: 1, revenue: 300, tips: 20, ingredients: 90, wages: 60, rent: 30, debtPayment: 0, profit: 140, served: 10, missed: 2, rating: 4 };
function finishDay(engine: RestaurantEngine): void {
  expect(engine.open()).toBeNull();
  engine.state.renovation = true;
  for (let i = 0; i < 2600 && engine.state.phase === 'service'; i++) engine.update(.1);
  expect(engine.state.phase).toBe('planning');
}

describe('diario negocio resúmenes', () => {
  it('totales ventas y propinas una vez y incluye cada servicio gasto', () => {
    const result = summarizeReport(receipt);
    expect(result).toEqual({ totalRevenue: 320, totalCosts: 180, margin: 43.75, profitChange: null });
    expect(result.totalRevenue - result.totalCosts).toBe(receipt.profit);
  });
  it('muestra préstamo devoluciones en el existentes diario efectivo resultado sin restando dos veces', () => {
    const report = { ...receipt, debtPayment: 30, profit: 110 };
    const result = summarizeReport(report);
    expect(result.totalCosts).toBe(210);
    expect(result.totalRevenue - result.totalCosts).toBe(report.profit);
  });
  it('hace ningún fabricar un margen en un jornada con ningún ingresos', () => {
    const result = summarizeReport({ ...receipt, revenue: 0, tips: 0, ingredients: 0, profit: -90 });
    expect(result.totalRevenue).toBe(0); expect(result.margin).toBeNull();
  });
  it.each([[140, -50, 190], [-20, -50, 30], [-90, 140, -230], [0, 0, 0]])('compares profit %s against %s as an absolute change of %s', (current, previous, expected) => {
    expect(summarizeReport({ ...receipt, profit: current }, { ...receipt, profit: previous }).profitChange).toBe(expected);
  });
  it('conserva completado informes entre recarga, díun siguiente contratación y recompensas sin extra cobra', () => {
    let saved = '';
    const storage = { getItem: () => saved || null, setItem: (_key: string, value: string) => { saved = value; } };
    const engine = new RestaurantEngine(storage);
    finishDay(engine);
    const original = structuredClone(engine.state.history[0]);
    const cash = engine.state.cash;
    const restored = new RestaurantEngine(storage);
    expect(restored.state.phase).toBe('planning');
    expect(restored.state.history[0]).toEqual(original);
    restored.update(.25); expect(restored.state.cash).toBe(cash);
    restored.nextDay(); expect(restored.hire('chef')).toBeNull();
    expect(restored.claim('primera-service')).toBeNull();
    finishDay(restored);
    expect(restored.state.history[0]).toEqual(original);
    expect(restored.state.history[1].wages).toBe(94);
    expect(restored.state.history[0].wages).toBe(60);
    expect(new RestaurantEngine(storage).state.history).toEqual(restored.state.history);
  });
});
