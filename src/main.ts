import { Input } from './core/input';
import { startLoop } from './core/loop';
import { buildTestRoom } from './game/testRoom';
import { PlayScene } from './game/playScene';
import { Screen } from './render/screen';
import { showControlsHint } from './ui/hint';

const canvas = document.getElementById('game');
if (!(canvas instanceof HTMLCanvasElement)) throw new Error('Missing #game canvas');

const screen = new Screen(canvas);
const input = new Input();
const scene = new PlayScene(screen, input, buildTestRoom(), 'test-room');
canvas.focus();
void showControlsHint();

startLoop({
  update: () => scene.update(input.sample()),
  render: (alpha) => scene.render(alpha, performance.now()),
});
