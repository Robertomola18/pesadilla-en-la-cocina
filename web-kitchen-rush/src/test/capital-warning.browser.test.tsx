import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import { vi } from 'vitest';
import ManagementGame from '@/management/ManagementGame';
import { restaurant } from '@/management/engine';
import '@/index.css';

vi.mock('@/management/RestaurantScene', () => ({ default: () => <div>Mundo del restaurante</div> }));
beforeEach(async () => { restaurant.reset(); restaurant.welcome(); await page.viewport(1280, 800); });
afterEach(() => vi.restoreAllMocks());
function lowFunds(cash = 110) { restaurant.open(); restaurant.state.cash = cash; restaurant.notify(); }
function reachable(element: Element) {
  const b = element.getBoundingClientRect();
  expect(b.width).toBeGreaterThanOrEqual(44); expect(b.height).toBeGreaterThanOrEqual(44);
  expect(element.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2))).toBe(true);
}

it.each([[320, 568], [390, 844], [768, 800], [1280, 800]])('keeps the red alert, controls and all management panels reachable at %s×%s', async (width, height) => {
  await page.viewport(width, height); lowFunds();
  const screen = await render(<ManagementGame />);
  const alert = screen.getByRole('region', { name: 'Aviso de efectivo' });
  await expect.element(alert).toBeVisible();
  const bounds = alert.element().getBoundingClientRect();
  expect(getComputedStyle(alert.element()).backgroundColor).toBe('rgb(220, 83, 60)');
  expect(bounds.top).toBeGreaterThan(screen.getByTestId('cash-register').element().getBoundingClientRect().bottom);
  expect(screen.getByTestId('restaurant-scene').element().getBoundingClientRect().top).toBeGreaterThanOrEqual(bounds.bottom);
  reachable(alert.getByRole('button', { name: 'Cerrar por obras' }).element());
  reachable(screen.getByRole('button', { name: 'Pausar servicio' }).element());
  for (const tab of ['Construir', 'Equipo', 'Carta', 'Libro mayor']) {
    await screen.getByRole('button', { name: tab, exact: true }).click();
    const panel = screen.getByRole('complementary').element(), box = panel.getBoundingClientRect();
    expect(box.top).toBeGreaterThanOrEqual(bounds.bottom);
    expect(box.bottom).toBeLessThanOrEqual(screen.getByRole('navigation', { name: 'Gestión del restaurante' }).element().getBoundingClientRect().top);
    reachable(screen.getByRole('button', { name: 'Cerrar panel', exact: true }).element());
    reachable(alert.getByRole('button', { name: 'Cerrar por obras' }).element());
    expect(panel.scrollWidth).toBeLessThanOrEqual(panel.clientWidth);
    await screen.getByRole('button', { name: 'Cerrar panel', exact: true }).click();
  }
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
  expect(restaurant.paused).toBe(false); expect(restaurant.state.cash).toBe(110);
});

it('aparece en un en vivo efectivo caída, actualiza real números sin repitiendo el en vivo anuncio y limpia en recuperación/reinicio', async () => {
  restaurant.open(); const screen = await render(<ManagementGame />);
  await expect.element(screen.getByTestId('capital-warning')).not.toBeInTheDocument();
  restaurant.state.cash = 110; restaurant.notify();
  await expect.element(screen.getByTestId('capital-warning-balance')).toHaveTextContent('Efectivo $110 · Gastos de cierre $90');
  const text = screen.getByRole('alert').element().textContent;
  restaurant.state.cash = 100; restaurant.notify();
  await expect.element(screen.getByTestId('capital-warning-balance')).toHaveTextContent('Efectivo $100');
  expect(screen.getByRole('alert').element().textContent).toBe(text);
  const clock = restaurant.state.clock; restaurant.update(.1); expect(restaurant.state.clock).toBeGreaterThan(clock);
  restaurant.state.cash = 121; restaurant.notify(); await expect.element(screen.getByTestId('capital-warning')).not.toBeInTheDocument();
  restaurant.state.cash = -10; restaurant.notify(); await expect.element(screen.getByRole('heading', { name: 'Gastos de cierre en riesgo' })).toBeVisible();
  restaurant.reset(); await expect.element(screen.getByTestId('capital-warning')).not.toBeInTheDocument();
});

it('cierra con uno teclado acción, hace ningún cobro inmediatamente o reanudar, y ofrece un explícito reanudar', async () => {
  lowFunds(); restaurant.pause(true); const screen = await render(<ManagementGame />);
  const button = screen.getByRole('button', { name: 'Cerrar por obras', exact: true }).element() as HTMLButtonElement;
  button.focus(); await userEvent.keyboard('{Entrar}');
  expect(restaurant.state.renovation).toBe(true); expect(restaurant.state.cash).toBe(110); expect(restaurant.paused).toBe(true);
  await expect.element(screen.getByRole('heading', { name: 'Cerrando por obras' })).toBeVisible();
  await screen.getByRole('button', { name: 'Reanudar para terminar el cierre' }).click();
  expect(restaurant.paused).toBe(false);
  restaurant.update(.1);
  await expect.element(screen.getByRole('heading', { name: 'Poco efectivo para reabrir' })).toBeVisible();
  expect(restaurant.state.phase).toBe('planning'); expect(restaurant.state.cash).toBe(20); expect(restaurant.state.history).toHaveLength(1);
  await screen.getByRole('button', { name: 'Revisar finanzas' }).click();
  await expect.element(screen.getByRole('complementary', { name: 'The owner’s ledger' })).toBeVisible();
  await screen.getByRole('button', { name: /Pedir préstamo de recuperación/ }).click();
  await expect.element(screen.getByTestId('capital-warning')).not.toBeInTheDocument();
  expect(restaurant.state.cash).toBe(620); expect(restaurant.state.debt).toBe(600);
});

it('mantiene el en cola estado si efectivo recovers mientras pendiente clientes terminar y hace ningún reabrir automáticamente', async () => {
  restaurant.open(); for (let i = 0; i < 200; i++) restaurant.update(.1);
  restaurant.state.cash = 110; const screen = await render(<ManagementGame />);
  const before = restaurant.state.guests.map(g => g.id);
  await screen.getByRole('button', { name: 'Cerrar por obras', exact: true }).click();
  expect(restaurant.state.guests.map(g => g.id)).toEqual(before);
  restaurant.state.cash = 500; restaurant.notify();
  await expect.element(screen.getByText('Obras en cola', { exact: true })).toBeVisible();
  for (let i = 0; i < 1000 && restaurant.state.phase === 'service'; i++) restaurant.update(.1);
  expect(restaurant.state.phase).toBe('planning');
  await expect.element(screen.getByTestId('capital-warning')).not.toBeInTheDocument();
});

it('muestra el real cerrado aviso tras sin conexión reproducción, en lugar de que intermedio equilibra', async () => {
  lowFunds(0); restaurant.catchingUp = true;
  const screen = await render(<ManagementGame />);
  await expect.element(screen.getByTestId('capital-warning')).not.toBeInTheDocument();
  restaurant.catchingUp = false; restaurant.closeEarly(); restaurant.update(.1);
  await expect.element(screen.getByTestId('capital-warning-balance')).toHaveTextContent('Efectivo -$90 · Gastos del día $90');
  expect(restaurant.state.phase).toBe('planning');
});
