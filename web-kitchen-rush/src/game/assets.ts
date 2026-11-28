/** Generated assets are stored locally under public/assets. */
export interface ModelAsset { url: string; front?: 'positiveZ' | 'negativeZ' | 'positiveX' | 'negativeX'; up?: 'positiveY' | 'negativeY' | 'positiveZ' | 'negativeZ'; thumbnail?: string; }
const asset = (name: string) => `${import.meta.env.BASE_URL}assets/${name}`;
export const MODELS: Record<string, ModelAsset> = {
  bulletin: { url: asset('bulletin.glb'), front: 'positiveZ', up: 'positiveY' },
  parkBench: { url: asset('park-bench.glb'), front: 'positiveZ', up: 'positiveY' },
  knife: { url: asset('knife.glb'), front: 'negativeX', up: 'positiveY' },
  burger: { url: asset('burger.glb') },
  salad: { url: asset('salad.glb') },
  tomato: { url: asset('tomato.glb') },
  lettuce: { url: asset('lettuce.glb') },
  grill: { url: asset('grill.glb') },
};
export const AUDIO = {
  cityEngine: asset('city-engine.mp3'),
  cityHorn: asset('city-horn.mp3'),
  chop: asset('chop.mp3'),
  music: asset('music.mp3'),
  served: asset('served.mp3'),
};
