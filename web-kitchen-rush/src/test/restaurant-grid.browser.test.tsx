import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import { vi } from 'vitest';
import ManagementGame from '@/management/ManagementGame';
import { restaurant } from '@/management/engine';
import type { Furniture, Point } from '@/management/types';
import '@/index.css';

vi.mock('@/management/RestaurantScene', () => ({ default: ({ building, draft, onTile, onSelect }: { building: boolean; draft: Furniture | null; onTile: (point: Point) => void; onSelect: (id: number) => void }) => <div data-testid="grid-scene" data-building={building} data-rotation={draft?.rotation}>
  <button onClick={() => onTile({ x: 5, z: 4 })}>Celda ocupada</button><button onClick={() => onTile({ x: 0, z: 7 })}>Celda libre</button><button onClick={() => onSelect(3)}>Seleccionar mesa existente</button>
</div> }));
beforeEach(async () => { restaurant.reset(); restaurant.welcome(); await page.viewport(1280, 800); });
afterEach(async () => { await page.viewport(1280, 800); });

it('muestra cuadrícula individual mientras construcción, seleccionar o mover y nunca durante servicio', async () => {
  const screen = await render(<ManagementGame />), scene = screen.getByTestId('grid-scene');
  await expect.element(scene).toHaveAttribute('data-building', 'false');
  await screen.getByRole('button', { name: 'Construir', exact: true }).click();
  await expect.element(scene).toHaveAttribute('data-building', 'true');
  await screen.getByRole('button', { name: 'Cerrar panel' }).click();
  await expect.element(scene).toHaveAttribute('data-building', 'false');
  await screen.getByRole('button', { name: 'Seleccionar mesa existente' }).click();
  await expect.element(scene).toHaveAttribute('data-building', 'true');
  await screen.getByRole('button', { name: 'Move', exact: true }).click();
  await expect.element(screen.getByTestId('placement-grid-readout')).toHaveTextContent('Grid snap · 2 × 2');
  await expect.element(screen.getByTestId('placement-grid-readout')).toHaveTextContent('Columna 2 · Fila 5');
  await screen.getByRole('button', { name: 'Cancelar colocación' }).click();
  await expect.element(scene).toHaveAttribute('data-building', 'false');
  await screen.getByRole('button', { name: /Abrir restaurante/ }).click();
  await screen.getByRole('button', { name: 'Construir', exact: true }).click();
  await expect.element(scene).toHaveAttribute('data-building', 'false');
});

it('actualiza coordenadas, rotación y ningún cromático validez sin cobrar hasta confirmar', async () => {
  const screen = await render(<ManagementGame />);
  await screen.getByRole('button', { name: 'Construir', exact: true }).click();
  await screen.getByRole('button', { name: /Bistro tableó/ }).click();
  const readout = screen.getByTestId('placement-grid-readout');
  await expect.element(readout).toHaveTextContent('Columna 1 · Fila 8');
  await expect.element(readout).toHaveTextContent('Cabe aquí');
  await screen.getByRole('button', { name: 'Celda ocupada' }).click();
  await expect.element(readout).toHaveTextContent('Columna 6 · Fila 5');
  await expect.element(readout).toHaveTextContent('Bloqueado');
  await expect.element(screen.getByRole('button', { name: 'Confirmar', exact: true })).toBeDisabled();
  expect(restaurant.state.cash).toBe(1250);
  await screen.getByRole('button', { name: 'Celda libre' }).click();
  await screen.getByRole('button', { name: 'Mover mueble derecha' }).click();
  await expect.element(readout).toHaveTextContent('Columna 2 · Fila 8');
  await userEvent.keyboard('{ArrowLeft}r');
  await expect.element(readout).toHaveTextContent('Columna 1 · Fila 8');
  await expect.element(screen.getByTestId('grid-scene')).toHaveAttribute('data-rotation', '1');
  await userEvent.keyboard('rrr');
  await screen.getByRole('button', { name: 'Confirmar', exact: true }).click();
  expect(restaurant.state.cash).toBe(1070);
  expect(restaurant.state.furniture[restaurant.state.furniture.length - 1]).toMatchObject({ kind: 'table', x: 0, z: 7, rotation: 0 });
  await expect.element(readout).not.toBeInTheDocument();
  await expect.element(screen.getByTestId('grid-scene')).toHaveAttribute('data-building', 'false');
});

it.each([320, 390, 768])('keeps the grid readout, preview area and placement controls separate at %spx', async width => {
  await page.viewport(width, 740);
  const screen = await render(<ManagementGame />);
  await screen.getByRole('button', { name: 'Construir', exact: true }).click();
  await screen.getByRole('button', { name: /Bistro tableó/ }).click();
  const region = screen.getByRole('region', { name: 'Colocación de muebles' }).element();
  const rect = region.getBoundingClientRect(), scene = screen.getByTestId('restaurant-scene').element().getBoundingClientRect();
  expect(rect.left).toBeGreaterThanOrEqual(0); expect(rect.right).toBeLessThanOrEqual(width);
  expect(region.scrollWidth).toBeLessThanOrEqual(region.clientWidth);
  expect(scene.bottom).toBeLessThanOrEqual(rect.top); expect(scene.height).toBeGreaterThan(160);
  if (width < 640) expect(rect.bottom).toBeLessThan(screen.getByText('Guardado en este dispositivo').element().getBoundingClientRect().top);
  for (const button of region.querySelectorAll('button')) {
    const bounds = button.getBoundingClientRect();
    expect(bounds.width).toBeGreaterThanOrEqual(44); expect(bounds.height).toBeGreaterThanOrEqual(44);
    expect(bounds.right).toBeLessThanOrEqual(width); expect(bounds.bottom).toBeLessThan(740);
  }
});
