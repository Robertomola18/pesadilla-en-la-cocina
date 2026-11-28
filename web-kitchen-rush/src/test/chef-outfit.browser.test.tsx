import { useState } from 'react';
import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import { ChefWardrobe, OutfitPicker } from '@/components/ChefWardrobe';
import { engine } from '@/game/engine';
import { DEFAULT_OUTFIT, type ChefOutfit } from '@/game/chef-outfit';

// Real WebGL colors and resource lifetime are covered by the wardrobe scene verifier.
vi.mock('@/scene/ChefVista previa', () => ({ ChefVista previa: ({ id, outfit }: { id: number; outfit: ChefOutfit }) => <p>Vista previa {id + 1}: {outfit.hat} / {outfit.apron}</p> }));
beforeEach(() => { engine.setPhase('menu'); engine.resetOutfit(0); engine.resetOutfit(1); });
afterEach(() => { vi.restoreAllMocks(); localStorage.removeItem('kitchen-rush-outfits-v1'); });

function PickerHarness() {
  const [outfit, setOutfit] = useState<ChefOutfit>({ ...DEFAULT_OUTFIT });
  return <OutfitPicker outfit={outfit} onChange={(part, color) => setOutfit(prev => ({ ...prev, [part]: color }))} />;
}
test('gorro y delantal tienen con nombre independiente paletas con comprobado estados', async () => {
  const screen = await render(<PickerHarness />);
  const hat = screen.getByRole('radiogroup', { name: 'Color del gorro' }), apron = screen.getByRole('radiogroup', { name: 'Color del delantal' });
  expect(hat.getByRole('radio').all()).toHaveLength(6); expect(apron.getByRole('radio').all()).toHaveLength(6);
  await hat.getByRole('radio', { name: 'Teal', exact: true }).click();
  await apron.getByRole('radio', { name: 'Tomate', exact: true }).click();
  await expect.element(hat.getByRole('radio', { name: 'Teal', exact: true })).toBeChecked();
  await expect.element(apron.getByRole('radio', { name: 'Tomate', exact: true })).toBeChecked();
});
test('flecha teclas mover color selección sin afectar el otro prenda', async () => {
  const screen = await render(<PickerHarness />);
  const hat = screen.getByRole('radiogroup', { name: 'Color del gorro' });
  await hat.getByRole('radio', { name: 'Cream', exact: true }).click(); await userEvent.keyboard('{ArrowRight>}');
  await expect.element(hat.getByRole('radio', { name: 'Tomate', exact: true })).toBeChecked();
  await userEvent.keyboard('{/ArrowRight}');
  await expect.element(screen.getByRole('radiogroup', { name: 'Color del delantal' }).getByRole('radio', { name: 'Cream', exact: true })).toBeChecked();
});
test('jugador cambiar, inmediato vista previa, reinicio, cerrar/reabrir y foco restauración', async () => {
  const screen = await render(<ChefWardrobe />); const trigger = screen.getByRole('button', { name: 'Tus cocineros' }); await trigger.click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radiogroup', { name: 'Color del gorro' }).getByRole('radio', { name: 'Gold', exact: true }).click();
  await expect.element(dialog.getByText('Vista previa 1: gold / cream')).toBeVisible();
  await dialog.getByRole('radio', { name: 'Chef 2 Ratón' }).click();
  await dialog.getByRole('radiogroup', { name: 'Color del delantal' }).getByRole('radio', { name: 'Dusk', exact: true }).click();
  await expect.element(dialog.getByText('Vista previa 2: cream / dusk')).toBeVisible();
  await dialog.getByRole('button', { name: 'Restablecer colores del cocinero 2' }).click();
  expect(engine.state.outfits).toEqual([{ hat: 'gold', apron: 'cream' }, DEFAULT_OUTFIT]);
  await dialog.getByRole('button', { name: 'Hecho', exact: true }).click(); await expect.element(trigger).toHaveFocus();
  await trigger.click(); await dialog.getByRole('radio', { name: 'Cocinero 1 Cocodrilo' }).click();
  await expect.element(dialog.getByRole('radiogroup', { name: 'Color del gorro' }).getByRole('radio', { name: 'Gold', exact: true })).toBeChecked();
  await userEvent.keyboard('{Escape}'); await expect.element(trigger).toHaveFocus();
});
test('almacenamiento fallos mantener el selección y mostrar un veraz individual de sesión aviso', async () => {
  const screen = await render(<ChefWardrobe />); await screen.getByRole('button', { name: 'Tus cocineros' }).click();
  const save = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radiogroup', { name: 'Color del gorro' }).getByRole('radio', { name: 'Apricot', exact: true }).click();
  expect(engine.state.outfits[0].hat).toBe('apricot'); await expect.element(dialog.getByRole('status')).toHaveTextContent('El navegador no permite guardar');
  save.mockRestore(); await dialog.getByRole('button', { name: 'Restablecer colores del cocinero 1' }).click();
  await expect.element(dialog.getByRole('status')).toHaveTextContent('Los colores se guardan en este navegador.');
  await dialog.getByRole('button', { name: 'Hecho', exact: true }).click();
});
