// Ember Ridge GP — bootstrap. Wires the canvas + HUD to the game.
import { createGame } from './game.js';

const hud = {
  lap: document.getElementById('hud-lap'),
  speed: document.getElementById('hud-speed'),
  time: document.getElementById('hud-time'),
  best: document.getElementById('hud-best'),
  msg: document.getElementById('hud-msg'),
  menu: document.getElementById('menu'),
  end: document.getElementById('end'),
  banner: document.getElementById('banner'),
  startBtn: document.getElementById('btn-start'),
  againBtn: document.getElementById('btn-again'),
  endTitle: document.getElementById('end-title'),
  endStats: document.getElementById('end-stats'),
  map: document.getElementById('minimap'),
};

createGame(document.getElementById('game'), hud);
