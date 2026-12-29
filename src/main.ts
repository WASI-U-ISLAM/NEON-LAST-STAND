import { LastStandGame } from './game/engine';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
if (!canvas) {
  throw new Error('Missing #game-canvas element');
}

const game = new LastStandGame(canvas);
game.start();
document.getElementById('boot')?.remove();
