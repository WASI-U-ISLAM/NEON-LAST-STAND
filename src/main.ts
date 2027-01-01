import { LastStandGame } from './game/engine';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
if (!canvas) {
  throw new Error('Missing #game-canvas element');
}

const game = new LastStandGame(canvas);
const fonts = Promise.all(['400', '700', '900'].map((w) => document.fonts.load(`${w} 16px NeonStand`))).catch(() => {});
void Promise.race([fonts, new Promise((done) => setTimeout(done, 1500))]).then(() => {
  game.start();
  document.getElementById('boot')?.remove();
});
