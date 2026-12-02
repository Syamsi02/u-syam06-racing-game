// Ember Ridge GP — car physics. Pure, no DOM, testable in Node.
// Units: px, seconds. Top speed ~ 420 px/s (~150 km/h on the HUD scale).

export const CAR_LENGTH = 34;
export const CAR_WIDTH = 18;

export function makeCar(x, y, angle) {
  return { x, y, angle, speed: 0, steer: 0 };
}

// One fixed step (dt seconds). input: { up, down, left, right } booleans.
// onTrack: whether the car is on asphalt — off-track kills grip and speed.
export function stepCar(car, input, dt, onTrack) {
  const ACCEL = 340;
  const BRAKE = 520;
  const REVERSE_MAX = 120;
  const DRAG = 0.55; // per-second proportional drag
  const OFF_DRAG = 1.9; // extra drag on grass
  const MAX_SPEED = onTrack ? 430 : 165;
  const GRIP = onTrack ? 1 : 0.45;

  if (input.up) car.speed += ACCEL * dt;
  if (input.down) {
    car.speed -= (car.speed > 5 ? BRAKE : ACCEL * 0.55) * dt;
  }
  // Drag
  const drag = DRAG + (onTrack ? 0 : OFF_DRAG);
  car.speed -= car.speed * drag * dt;
  if (car.speed > MAX_SPEED) car.speed = MAX_SPEED;
  if (car.speed < -REVERSE_MAX) car.speed = -REVERSE_MAX;
  if (Math.abs(car.speed) < 1.5 && !input.up && !input.down) car.speed = 0;

  // Steering: sharper at low speed, scaled by grip; no steering when still.
  const steerTarget = (input.left ? -1 : 0) + (input.right ? 1 : 0);
  car.steer += (steerTarget - car.steer) * Math.min(1, dt * 10);
  const speedFactor = Math.min(1, Math.abs(car.speed) / 140);
  const turnRate = 2.9 * speedFactor * GRIP;
  car.angle += car.steer * turnRate * dt * (car.speed >= 0 ? 1 : -1);

  car.x += Math.cos(car.angle) * car.speed * dt;
  car.y += Math.sin(car.angle) * car.speed * dt;
  return car;
}

// HUD speed in km/h: 430 px/s reads as 155 km/h.
export function kmh(speed) {
  return Math.round(Math.abs(speed) * 0.36);
}
