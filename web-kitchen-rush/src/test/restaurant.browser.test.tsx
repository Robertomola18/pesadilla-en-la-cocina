import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import { vi } from 'vitest';
import { Toaster } from '@/components/ui/sonner';
import { restaurant } from '@/management/engine';
import ManagementGame from '@/management/ManagementGame';
import { money } from '@/management/format';
import type { Report } from '@/management/types';
import '@/index.css';

vi.mock('@/management/RestaurantScene', () => ({ default: ({ weatherMode, trafficAudio }: { weatherMode: string; trafficAudio: boolean }) => <div data-testid="mock-scene" data-weather={weatherMode} data-traffic={trafficAudio}>Mundo del restaurante</div> }));
beforeEach(async () => { restaurant.reset(); restaurant.welcome(); await page.viewport(1280, 800); });
afterEach(async () => { vi.restoreAllMocks(); await page.viewport(1280, 800); });

it('abre el gestión entrada, con ningún directo personaje controles', async () => {
  const screen = await render(<ManagementGame />);
  await expect.element(screen.getByRole('navigation', { name: 'Gestión del restaurante' })).toBeVisible();
  await expect.element(screen.getByRole('button', { name: /Abrir restaurante/ })).toBeVisible();
  await expect.element(screen.getByRole('button', { name: 'Mantén para trabajar' })).not.toBeInTheDocument();
  await screen.getByRole('button', { name: 'Equipo', exact: true }).click();
  await screen.getByRole('button', { name: /Hire chef/ }).click();
  expect(restaurant.state.staff).toHaveLength(3);
  await expect.element(screen.getByRole('heading', { name: 'Marta chef' })).toBeVisible();
});
it('cobra individual confirmado colocaciones y admite teclado cancelación', async () => {
  const screen = await render(<ManagementGame />);
  await screen.getByRole('button', { name: 'Construir', exact: true }).click();
  await screen.getByRole('button', { name: /Macetero de olivo/ }).click();
  expect(restaurant.state.cash).toBe(1250);
  await screen.getByRole('button', { name: 'Confirmar', exact: true }).click();
  expect(restaurant.state.cash).toBe(1185);
  await screen.getByRole('button', { name: 'Construir', exact: true }).click();
  await screen.getByRole('button', { name: /Macetero de olivo/ }).click();
  await userEvent.keyboard('{Escape}');
  await expect.element(screen.getByRole('region', { name: 'Colocación de muebles' })).not.toBeInTheDocument();
  expect(restaurant.state.cash).toBe(1185);
});
it('congela negocio cambios durante servicio, pero permite velocidad y pausa', async () => {
  const screen = await render(<ManagementGame />);
  await screen.getByRole('button', { name: /Abrir restaurante/ }).click();
  await screen.getByRole('button', { name: '3x speed' }).click(); expect(restaurant.speed).toBe(3);
  await screen.getByRole('button', { name: 'Pausar servicio' }).click(); expect(restaurant.paused).toBe(true);
  await screen.getByRole('button', { name: 'Carta', exact: true }).click();
  await expect.element(screen.getByRole('button', { name: 'Raise Ensalada de huerta price' })).toBeDisabled();
  await screen.getByRole('button', { name: 'Construir', exact: true }).click();
  await expect.element(screen.getByRole('button', { name: /Bistro tableó/ })).toBeDisabled();
});
it('ignora el global pausa atajo mientras recuperando sin conexión progreso', async () => {
  const screen = await render(<ManagementGame />); restaurant.open(); restaurant.catchingUp = true; restaurant.notify();
  await expect.element(screen.getByRole('progressbar', { name: 'Progreso sin conexión' })).toBeVisible();
  await userEvent.keyboard(' '); expect(restaurant.paused).toBe(false);
  restaurant.catchingUp = false; restaurant.notify();
});
it('ofrece todo ciudad distritos en un estrecho teléfono sin desbordante el página', async () => {
  await page.viewport(320, 740); const screen = await render(<ManagementGame />);
  await screen.getByRole('button', { name: 'Vista del barrio' }).click();
  for (const name of ['Toda la ciudad', 'Azotea', 'Mercado', 'Jardines']) { await screen.getByRole('button', { name, exact: true }).click(); await expect.element(screen.getByRole('button', { name, exact: true })).toHaveAttribute('aria-pressed', 'true'); }
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(320);
  await screen.getByRole('button', { name: 'Restablecer vista' }).click();
  await expect.element(screen.getByRole('navigation', { name: 'Distritos de la ciudad' })).not.toBeInTheDocument();
});
it('mantiene cada navegación control y todo arriba métricas dentro un 320px teléfono', async () => {
  await page.viewport(320, 740);
  const screen = await render(<ManagementGame />);
  await screen.getByRole('button', { name: 'Construir', exact: true }).click();
  for (const button of document.querySelectorAll('nav[aria-label="Gestión del restaurante"] button')) { const rect = button.getBoundingClientRect(); expect(rect.left).toBeGreaterThanOrEqual(0); expect(rect.right).toBeLessThanOrEqual(320); }
  const cash = screen.getByTestId('cash').element().getBoundingClientRect(); expect(cash.right).toBeLessThan(320);
  await expect.element(screen.getByRole('button', { name: /Bistro tableó/ })).toBeVisible();
});
it('renombra con validación y requiere explícito confirmación antes reinicio', async () => {
  const screen = await render(<><ManagementGame /><Toaster /></>);
  await screen.getByRole('button', { name: 'Ajustes del restaurante' }).click();
  await screen.getByLabelText('Nombre del restaurante').fill('Enebro & Friends');
  await screen.getByRole('button', { name: 'Guardar', exact: true }).click(); expect(restaurant.state.name).toBe('Enebro & Friends');
  await screen.getByRole('button', { name: 'Empezar un restaurante nuevo', exact: true }).click();
  expect(restaurant.state.name).toBe('Enebro & Friends');
  await screen.getByRole('button', { name: 'Conservar mi restaurante' }).click(); expect(restaurant.state.name).toBe('Enebro & Friends');
});
it('muestra real cierre números y paga hitos individual una vez', async () => {
  const screen = await render(<ManagementGame />);
  restaurant.open(); for (let i = 0; i < 2500 && restaurant.state.day === 1; i++) restaurant.update(.1);
  expect(restaurant.state.phase).toBe('service'); expect(restaurant.state.day).toBe(2);
  await expect.element(screen.getByRole('dialog')).not.toBeInTheDocument();
  await screen.getByRole('button', { name: 'Leer último informe: jornada 1' }).click();
  await expect.element(screen.getByRole('heading', { name: 'Resumen de la jornada 1' })).toBeVisible();
  const report = restaurant.state.history[0];
  await expect.element(screen.getByTestId('report-revenue')).toHaveTextContent(money(report.revenue + report.tips));
  await expect.element(screen.getByTestId('report-labor')).toHaveTextContent(money(report.wages));
  await expect.element(screen.getByTestId('report-profit')).toHaveTextContent(money(report.profit));
  await expect.element(screen.getByRole('table', { name: 'Ingresos y gastos de la jornada 1' })).toBeInTheDocument();
  const clock = restaurant.state.clock; restaurant.update(.1); expect(restaurant.state.clock).toBeGreaterThan(clock);
  await screen.getByRole('button', { name: 'Volver al Libro mayor' }).click();
  const before = restaurant.state.cash;
  await screen.getByRole('button', { name: 'Recoger recompensa', exact: false }).first().click();
  expect(restaurant.state.cash).toBe(before + 180);
  await expect.element(screen.getByRole('button', { name: 'Conseguido', exact: false }).first()).toBeDisabled();
});

it.each([320, 1280])('offers session-only weather controls without changing the restaurant at %spx', async width => {
  await page.viewport(width, 800);
  const screen = await render(<ManagementGame />);
  const before = JSON.stringify(restaurant.state);
  await screen.getByRole('button', { name: 'Ajustes del restaurante' }).click();
  await expect.element(screen.getByRole('radio', { name: 'Ciclo automático' })).toBeChecked();
  for (const [label, value] of [['Lluvia ligera', 'rain'], ['Sol brillante', 'sun'], ['Hora dorada', 'sunset'], ['Ciclo automático', 'auto']]) {
    await screen.getByRole('radio', { name: label }).click();
    await expect.element(screen.getByRole('radio', { name: label })).toBeChecked();
    await expect.element(screen.getByTestId('mock-scene')).toHaveAttribute('data-weather', value);
  }
  const radios = document.querySelectorAll('input[name="city-weather"]');
  radios.forEach(radio => { const rect = radio.parentElement!.getBoundingClientRect(); expect(rect.left).toBeGreaterThanOrEqual(0); expect(rect.right).toBeLessThanOrEqual(width); expect(rect.height).toBeGreaterThanOrEqual(44); });
  expect(JSON.stringify(restaurant.state)).toBe(before);
  await userEvent.keyboard('{Escape}');
  const weather = screen.getByTestId('weather-readout').element().getBoundingClientRect();
  expect(weather.left).toBeGreaterThanOrEqual(0); expect(weather.right).toBeLessThanOrEqual(width);
});
it('mantiene servicio en marcha cuando manualmente eligiendo tiempo en ajustes', async () => {
  const screen = await render(<ManagementGame />);
  await screen.getByRole('button', { name: /Abrir restaurante/ }).click();
  await screen.getByRole('button', { name: 'Ajustes del restaurante' }).click();
  expect(restaurant.paused).toBe(false);
  await screen.getByRole('radio', { name: 'Lluvia ligera' }).click();
  await userEvent.keyboard('{Escape}');
  expect(restaurant.paused).toBe(false);
  await expect.element(screen.getByTestId('mock-scene')).toHaveAttribute('data-weather', 'rain');
});

it.each([320, 1280])('offers independent traffic audio without changing saves or resuming service at %spx', async width => {
  await page.viewport(width, 800);
  const screen = await render(<ManagementGame />);
  await screen.getByRole('button', { name: /Abrir restaurante/ }).click();
  await screen.getByRole('button', { name: 'Ajustes del restaurante' }).click();
  const soundtrack = restaurant.state.music, before = JSON.stringify(restaurant.state), toggle = screen.getByRole('switch', { name: 'Tráfico de la ciudad', exact: true });
  await expect.element(toggle).toBeChecked(); await toggle.click();
  await expect.element(toggle).not.toBeChecked();
  await expect.element(screen.getByTestId('mock-scene')).toHaveAttribute('data-traffic', 'false');
  expect(JSON.stringify(restaurant.state)).toBe(before);
  await expect.element(screen.getByRole('switch', { name: 'Banda sonora de la azotea' })).toHaveAttribute('aria-checked', String(soundtrack));
  const rect = toggle.element().getBoundingClientRect(); expect(rect.left).toBeGreaterThanOrEqual(0); expect(rect.right).toBeLessThanOrEqual(width);
  await toggle.click(); await userEvent.keyboard('{Escape}');
  await expect.element(screen.getByTestId('mock-scene')).toHaveAttribute('data-traffic', 'true');
  expect(restaurant.paused).toBe(false);
});

const sampleReport: Report = { challenges: [], day: 1, revenue: 300, tips: 20, ingredients: 90, wages: 60, rent: 30, debtPayment: 0, profit: 140, served: 10, missed: 2, rating: 4 };
it('reabre un guardado diario resumen sin cambiar dinero, nóminas o el real jornada', async () => {
  restaurant.state.history = [{ ...sampleReport }]; restaurant.state.day = 2;
  restaurant.train(10);
  const screen = await render(<ManagementGame />);
  await screen.getByRole('button', { name: 'Libro mayor', exact: true }).click();
  const summary = screen.getByRole('button', { name: 'Ver resumen de la jornada 1' });
  await expect.element(summary).toHaveTextContent('Ingresos totales$320');
  await expect.element(summary).toHaveTextContent('Costes de personal$60');
  const before = JSON.stringify(restaurant.state);
  await summary.click();
  await expect.element(screen.getByRole('heading', { name: 'Resumen de la jornada 1' })).toBeVisible();
  await expect.element(screen.getByTestId('report-labor')).toHaveTextContent('$60');
  await screen.getByRole('button', { name: 'Volver al Libro mayor' }).click();
  expect(JSON.stringify(restaurant.state)).toBe(before);
  await summary.click();
  await userEvent.keyboard('{Escape}');
  await expect.element(screen.getByRole('dialog')).not.toBeInTheDocument();
  expect(restaurant.state.day).toBe(2);
});
it('mantiene en curso servicio en marcha mientras revisando historial', async () => {
  restaurant.state.history = [{ ...sampleReport }]; restaurant.state.day = 2;
  const screen = await render(<ManagementGame />);
  await screen.getByRole('button', { name: /Abrir restaurante/ }).click();
  await screen.getByRole('button', { name: 'Libro mayor', exact: true }).click();
  await screen.getByRole('button', { name: 'Ver resumen de la jornada 1' }).click();
  expect(restaurant.paused).toBe(false);
  await screen.getByRole('button', { name: 'Volver al Libro mayor' }).click();
  expect(restaurant.paused).toBe(false);
  const clock = restaurant.state.clock; restaurant.update(.1); expect(restaurant.state.clock).toBeGreaterThan(clock);
});
it.each([[240, 'más alto'], [40, 'más bajo'], [140, 'sin cambios']])('compara un beneficio de %s con la jornada anterior como %s', async (profit, direction) => {
  restaurant.state.history = [{ ...sampleReport }, { ...sampleReport, day: 2, profit: Number(profit) }];
  restaurant.state.day = 3;
  const screen = await render(<ManagementGame />);
  await screen.getByRole('button', { name: 'Leer último informe: jornada 2' }).click();
  await expect.element(screen.getByTestId('report-comparison')).toHaveTextContent(String(direction));
  await expect.element(screen.getByTestId('report-comparison')).toHaveTextContent('jornada 1');
  if (direction !== 'sin cambios') await expect.element(screen.getByTestId('report-comparison')).toHaveTextContent('$100');
});
it('muestra un pérdida y ningún inventado margen para antes cierre sin ventas', async () => {
  restaurant.open(); restaurant.closeEarly(); restaurant.update(.1);
  const screen = await render(<ManagementGame />);
  await screen.getByRole('button', { name: 'Leer último informe: jornada 1' }).click();
  await expect.element(screen.getByTestId('report-revenue')).toHaveTextContent('$0');
  await expect.element(screen.getByTestId('report-profit')).toHaveTextContent('-$90');
  await expect.element(screen.getByText('Pérdida', { exact: true })).toBeVisible();
  await expect.element(screen.getByText('No sales today · margin unavailable')).toBeVisible();
  await expect.element(screen.getByTestId('report-comparison')).toHaveTextContent('Tu primera jornada');
});
it.each([320, 390, 768])('keeps the report and next-day action usable at %spx, with scrollable details', async width => {
  await page.viewport(width, 740);
  restaurant.state.history = [{ ...sampleReport, debtPayment: 30, profit: 110 }]; restaurant.state.day = 2;
  const screen = await render(<ManagementGame />);
  await screen.getByRole('button', { name: 'Leer último informe: jornada 1' }).click();
  const dialog = screen.getByRole('dialog');
  await expect.element(dialog).toBeVisible();
  const bounds = dialog.element().getBoundingClientRect();
  expect(bounds.left).toBeGreaterThanOrEqual(0); expect(bounds.right).toBeLessThanOrEqual(width);
  expect(bounds.top).toBeGreaterThanOrEqual(0); expect(bounds.bottom).toBeLessThanOrEqual(740);
  const scroll = screen.getByTestId('report-scroll').element();
  expect(scroll.scrollWidth).toBeLessThanOrEqual(scroll.clientWidth);
  expect(scroll.scrollHeight).toBeGreaterThan(scroll.clientHeight);
  const button = screen.getByRole('button', { name: 'Volver al Libro mayor' }).element().getBoundingClientRect();
  expect(button.bottom).toBeLessThan(740); expect(button.height).toBeGreaterThanOrEqual(44);
  scroll.scrollTop = scroll.scrollHeight;
  await expect.element(screen.getByRole('rowheader', { name: 'Devolución del préstamo' })).toBeVisible();
  await screen.getByRole('button', { name: 'Volver al Libro mayor' }).click();
  expect(restaurant.state.day).toBe(2);
  await screen.getByRole('button', { name: 'Ver resumen de la jornada 1' }).click();
  await expect.element(screen.getByTestId('report-profit')).toHaveTextContent('$110');
});
