import { render } from 'vitest-browser-react';
import { RecipeIngredients } from '@/components/RecipeIngredients';
import { Briefing, GameHUD } from '@/components/KitchenUI';
import { KitchenEngine } from '@/game/engine';
import { RECIPES } from '@/game/config';
import type { Recipe } from '@/game/types';

const expected: Record<Recipe, string[]> = {
  salad: ['Lechuga picada', 'Tomate picado'],
  burger: ['Lechuga picada', 'Tomate picado', 'Carne a la parrilla', 'Bun'],
};

test.each(['salad', 'burger'] as const)('%s shows precisely its required ingredients as accessible icons', async recipe => {
  const screen = await render(<RecipeIngredients recipe={recipe} compact />);
  const list = screen.getByRole('list', { name: `${RECIPES[recipe].name} ingredients` });
  expect(list.getByRole('listitem').all()).toHaveLength(RECIPES[recipe].parts.length);
  expect(list.getByRole('img').all().map(icon => icon.element().getAttribute('aria-label'))).toEqual(expected[recipe]);
  for (const name of expected[recipe]) await expect.element(list.getByRole('img', { name, exact: true })).toBeVisible();
  expect(list.element().querySelector('p')).toBeNull();
  expect(list.element().querySelectorAll('svg title')).toHaveLength(expected[recipe].length);
});

test('en vivo pedidos reemplazar texto recetas mientras preservando plato arte y paciencia', async () => {
  const game = new KitchenEngine(); game.start(false);
  game.state.orders = [
    { id: 1, recipe: 'salad', remaining: 40, duration: 60 },
    { id: 2, recipe: 'burger', remaining: 12, duration: 60 },
  ];
  const screen = await render(<GameHUD state={game.state} />);
  const orders = screen.getByRole('region', { name: 'Pedidos activos' });
  expect(orders.getByRole('article').all()).toHaveLength(2);
  for (const recipe of ['salad', 'burger'] as const) {
    await expect.element(orders.getByRole('img', { name: RECIPES[recipe].name, exact: true })).toBeVisible();
    expect(orders.getByRole('list', { name: `${RECIPES[recipe].name} ingredients` }).getByRole('img').all()).toHaveLength(expected[recipe].length);
  }
  await expect.element(orders.getByRole('progressbar', { name: 'Hamburguesa de la azotea patience' })).toHaveAttribute('value', '12');
  expect(orders.element().textContent).not.toContain('Lechuga · Tomate');
  expect(orders.element().textContent).not.toContain('Bun · Patty');
});

test('preparación usa el mismo ingrediente iconos sin quitar cocción instrucciones', async () => {
  const game = new KitchenEngine();
  const screen = await render(<Briefing state={game.state} go={() => {}} start={() => {}} />);
  const recipes = screen.getByRole('region', { name: 'Recipes' });
  for (const recipe of ['salad', 'burger'] as const) {
    expect(recipes.getByRole('list', { name: `${RECIPES[recipe].name} ingredients` }).getByRole('img').all()).toHaveLength(expected[recipe].length);
  }
  expect(recipes.element().textContent).toContain('Cortar');
  expect(recipes.element().textContent).toContain('Parrilla');
  expect(recipes.element().textContent).toContain('Servir');
  await expect.element(screen.getByRole('button', { name: 'Empezar turno', exact: true })).toBeVisible();
});
