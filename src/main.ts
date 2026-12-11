import { startLoop } from './core/loop';
import { PlaceholderScene } from './game/placeholderScene';
import { Screen } from './render/screen';

const canvas = document.getElementById('game');
if (!(canvas instanceof HTMLCanvasElement)) throw new Error('Missing #game canvas');

const screen = new Screen(canvas);
const scene = new PlaceholderScene(screen);

startLoop({
  update: () => scene.update(),
  render: (alpha) => scene.render(alpha),
});
