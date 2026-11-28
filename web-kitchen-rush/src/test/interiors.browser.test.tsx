import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import { vi } from 'vitest';
import ManagementGame from '@/management/ManagementGame';
import { restaurant } from '@/management/engine';
import { capacity, comfort, SAVE_KEY, type Furniture, type Point } from '@/management/types';
import { money } from '@/management/format';
import '@/index.css';

vi.mock('@/management/RestaurantScene', () => ({ default: ({ draft, onTile }: { draft: Furniture | null; onTile: (point: Point) => void }) => <div data-testid="interiors-scene" data-draft={draft?.kind ?? ''}><button onClick={() => onTile({ x: 5, z: 4 })}>Casilla ocupada</button><button onClick={() => onTile({ x: 0, z: 7 })}>Casilla libre</button></div> }));
beforeEach(async () => { restaurant.reset(); restaurant.welcome(); await page.viewport(1280, 800); });
afterEach(() => { vi.restoreAllMocks(); });

it('filtros el catálogo y muestra real precios, incluido sillas, huellas y colocado cuenta', async () => {
  const screen = await render(<ManagementGame />);
  await screen.getByRole('button', { name: 'Construir', exact: true }).click();
  await expect.element(screen.getByRole('heading', { name: 'Interiors', exact: true })).toBeVisible();
  await expect.element(screen.getByTestId('interiors-cash')).toHaveTextContent('$1,250');
  await screen.getByRole('button', { name: 'Comedor', exact: true }).click();
  const table = screen.getByRole('button', { name: 'Vista previa: Mesa bistró · $180' });
  await expect.element(table).toHaveTextContent('Incluye mesa + 2 sillas');
  await expect.element(table).toHaveTextContent('2 × 2 casillas · 3 colocadas');
  await expect.element(screen.getByRole('button', { name: /Vista previa: Macetero de olivo/ })).not.toBeInTheDocument();
  await screen.getByRole('button', { name: 'Decoración', exact: true }).click();
  await expect.element(screen.getByRole('button', { name: /Vista previa: Macetero de olivo/ })).toHaveTextContent('+6 de ambiente');
  await expect.element(screen.getByRole('button', { name: /Vista previa: Farolillo cálido/ })).toHaveTextContent('1 × 1 casillas · 1 colocadas');
  await expect.element(screen.getByRole('button', { name: /Vista previa: Biombo de jardín/ })).toHaveTextContent('$80');
  await screen.getByRole('button', { name: 'Cocina', exact: true }).click();
  await expect.element(screen.getByRole('button', { name: /Vista previa: Encimera de preparación/ })).toHaveTextContent('Prepara ensaladas de huerta');
  await expect.element(screen.getByRole('button', { name: /Vista previa: Parrilla de carbón/ })).toHaveTextContent('$360');
  expect(restaurant.state.cash).toBe(1250);
});

it.each([320, 390, 1280])('previews, cancels and buys a table without overflow or overlapping the scene at %spx', async width => {
  await page.viewport(width, 740); const screen = await render(<ManagementGame />);
  await screen.getByRole('button', { name: 'Construir', exact: true }).click();
  const store = screen.getByRole('region', { name: 'Tienda de interiores' }).element();
  expect(store.scrollWidth).toBeLessThanOrEqual(store.clientWidth);
  const firstCard = screen.getByRole('button', { name: /Vista previa: Mesa bistró/ }).element().getBoundingClientRect();
  const panel = screen.getByRole('complementary', { name: 'Interiors' }).element().getBoundingClientRect();
  expect(firstCard.top).toBeGreaterThan(panel.top); expect(firstCard.bottom).toBeLessThanOrEqual(panel.bottom);
  for (const button of store.querySelectorAll('button')) { const rect = button.getBoundingClientRect(); expect(rect.left).toBeGreaterThanOrEqual(0); expect(rect.right).toBeLessThanOrEqual(width); expect(rect.height).toBeGreaterThanOrEqual(44); }
  await screen.getByRole('button', { name: /Vista previa: Mesa bistró/ }).click();
  expect(restaurant.state.cash).toBe(1250);
  await expect.element(screen.getByTestId('purchase-budget')).toHaveTextContent('After purchase: $1,070');
  await expect.element(screen.getByTestId('purchase-budget')).toHaveTextContent('Keep $120 to reopen');
  const inspector = screen.getByRole('region', { name: 'Colocación de muebles' }).element();
  expect(inspector.scrollWidth).toBeLessThanOrEqual(inspector.clientWidth);
  expect(screen.getByTestId('restaurant-scene').element().getBoundingClientRect().bottom).toBeLessThanOrEqual(inspector.getBoundingClientRect().top);
  for (const button of inspector.querySelectorAll('button')) { const rect = button.getBoundingClientRect(); expect(rect.right).toBeLessThanOrEqual(width); expect(rect.height).toBeGreaterThanOrEqual(44); expect(rect.width).toBeGreaterThanOrEqual(44); }
  await screen.getByRole('button', { name: 'Cancelar colocación' }).click();
  expect(restaurant.state.cash).toBe(1250);
  await screen.getByRole('button', { name: 'Construir', exact: true }).click();
  await screen.getByRole('button', { name: /Vista previa: Mesa bistró/ }).click();
  await screen.getByRole('button', { name: 'Confirmar', exact: true }).click();
  expect(restaurant.state.cash).toBe(1070); expect(capacity(restaurant.state)).toBe(8);
  expect(JSON.parse(localStorage.getItem(SAVE_KEY)!).furniture).toHaveLength(9);
  expect(JSON.parse(localStorage.getItem(SAVE_KEY)!).cash).toBe(1070);
  await screen.getByRole('button', { name: 'Construir', exact: true }).click();
  await expect.element(screen.getByRole('button', { name: /Vista previa: Mesa bistró/ })).toHaveTextContent('4 colocadas');
  await expect.element(screen.getByTestId('interiors-cash')).toHaveTextContent('$1,070');
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
});

it('usa real efectivo déficits y avisa antes gastar el apertura reserva sin silenciosamente bloqueo el compra', async () => {
  restaurant.state.cash = 200;
  const screen = await render(<ManagementGame />);
  await screen.getByRole('button', { name: 'Construir', exact: true }).click();
  const grill = screen.getByRole('button', { name: /Vista previa: Parrilla de carbón/ });
  await expect.element(grill).toBeDisabled(); await expect.element(grill).toHaveTextContent('Faltan $160');
  await screen.getByRole('button', { name: /Vista previa: Mesa bistró/ }).click();
  await expect.element(screen.getByTestId('purchase-budget')).toHaveTextContent('After purchase: $20');
  await expect.element(screen.getByTestId('purchase-budget')).toHaveTextContent('Below opening reserve');
  await screen.getByRole('button', { name: 'Confirmar', exact: true }).click();
  expect(restaurant.state.cash).toBe(20); expect(restaurant.open()).toContain('Keep $120');
});

it('nunca cobra para ningún válido colocación o escape, y desactiva confirmar si el saldo cambios', async () => {
  const screen = await render(<ManagementGame />);
  await screen.getByRole('button', { name: 'Construir', exact: true }).click();
  await screen.getByRole('button', { name: /Vista previa: Macetero de olivo/ }).click();
  await screen.getByRole('button', { name: 'Casilla ocupada' }).click();
  await expect.element(screen.getByRole('button', { name: 'Confirmar', exact: true })).toBeDisabled();
  expect(restaurant.state.cash).toBe(1250);
  await screen.getByRole('button', { name: 'Casilla libre' }).click();
  restaurant.state.cash = 30; restaurant.notify();
  await expect.element(screen.getByRole('button', { name: 'Confirmar', exact: true })).toBeDisabled();
  await userEvent.keyboard('{Escape}'); expect(restaurant.state.cash).toBe(30); expect(restaurant.state.furniture).toHaveLength(8);
});

it('selecciona real en propiedad piezas, mueve para libre y reembolsos exactamente 70% en venta', async () => {
  const screen = await render(<ManagementGame />);
  await screen.getByRole('button', { name: 'Construir', exact: true }).click();
  await screen.getByRole('button', { name: /En tu local/ }).click();
  await screen.getByRole('button', { name: 'Decoración', exact: true }).click();
  await screen.getByRole('button', { name: 'Editar Macetero de olivo en la columna 1, fila 1' }).click();
  await screen.getByRole('button', { name: 'Move', exact: true }).click();
  await expect.element(screen.getByTestId('purchase-budget')).not.toBeInTheDocument();
  await screen.getByRole('button', { name: 'Casilla libre' }).click();
  await screen.getByRole('button', { name: 'Confirmar', exact: true }).click();
  expect(restaurant.state.cash).toBe(1250); expect(restaurant.state.furniture.find(f => f.id === 6)).toMatchObject({ x: 0, z: 7 });
  await screen.getByRole('button', { name: 'Construir', exact: true }).click();
  await screen.getByRole('button', { name: /En tu local/ }).click();
  await screen.getByRole('button', { name: 'Editar Macetero de olivo en la columna 1, fila 8' }).click();
  await screen.getByRole('button', { name: 'Sell Macetero de olivo for $45' }).click();
  expect(restaurant.state.cash).toBe(1295); expect(restaurant.state.furniture.some(f => f.id === 6)).toBe(false);
  expect(restaurant.incomeReceipts[restaurant.incomeReceipts.length - 1].source).toBe('sale');
});

it('explora sin pausar, luego drena real clientes antes editar y gastar ingresos', async () => {
  const screen = await render(<ManagementGame />); restaurant.open();
  for (let i = 0; i < 700; i++) restaurant.update(.1);
  expect(restaurant.state.guests.length).toBeGreaterThan(0);
  await screen.getByRole('button', { name: 'Construir', exact: true }).click();
  await screen.getByRole('button', { name: 'Decoración', exact: true }).click();
  await expect.element(screen.getByRole('button', { name: /Vista previa: Farolillo cálido/ })).toBeDisabled();
  const clock = restaurant.state.clock; restaurant.update(.1); expect(restaurant.state.clock).toBeGreaterThan(clock); expect(restaurant.paused).toBe(false);
  await screen.getByRole('button', { name: 'Cerrar por obras' }).click();
  expect(restaurant.state.guests.length).toBeGreaterThan(0); expect(restaurant.state.phase).toBe('service');
  await expect.element(screen.getByRole('button', { name: 'Obras en cola' })).toBeDisabled();
  for (let i = 0; i < 2000 && restaurant.state.phase === 'service'; i++) restaurant.update(.1);
  expect(restaurant.state.phase).toBe('planning'); expect(restaurant.state.guests).toHaveLength(0);
  const before = restaurant.state.cash, cozy = comfort(restaurant.state);
  await screen.getByRole('button', { name: /Vista previa: Farolillo cálido/ }).click();
  await screen.getByRole('button', { name: 'Confirmar', exact: true }).click();
  expect(restaurant.state.cash).toBe(before - 110); expect(comfort(restaurant.state)).toBe(cozy + 8);
});

it('abre interiores desde un real diario resumen sin cierre, gastar o reescribiendo beneficio', async () => {
  const screen = await render(<ManagementGame />); restaurant.open();
  for (let i = 0; i < 2600 && restaurant.state.day === 1; i++) restaurant.update(.1);
  await screen.getByRole('button', { name: 'Leer último informe: jornada 1' }).click();
  const before = JSON.stringify(restaurant.state);
  await screen.getByRole('button', { name: 'Comprar interiores', exact: true }).click();
  await expect.element(screen.getByRole('heading', { name: 'Interiors', exact: true })).toBeVisible();
  await expect.element(screen.getByRole('dialog')).not.toBeInTheDocument();
  await expect.element(screen.getByTestId('interiors-cash')).toHaveTextContent(money(restaurant.state.cash));
  expect(JSON.stringify(restaurant.state)).toBe(before); expect(restaurant.paused).toBe(false); expect(restaurant.state.renovation).toBe(false);
});
