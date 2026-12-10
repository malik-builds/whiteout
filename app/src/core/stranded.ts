// Stuck in a car during a blizzard: the engine cycle and the help text.
// Guidance: Ready.gov winter weather and NWS Cleveland. Stay with the car, run the
// engine about 10 minutes each hour for heat, clear the tailpipe first, crack a window.

export const RUN_MIN = 10;
export const CYCLE_MIN = 60;

export type EnginePhase = {phase: 'run' | 'off'; minutesLeft: number; cycle: number};

/** Where we are in the 10-minutes-on, 50-minutes-off cycle, given minutes since starting. */
export function engineCycle(minutesSinceStart: number): EnginePhase {
  const m = Math.max(0, minutesSinceStart);
  const cycle = Math.floor(m / CYCLE_MIN) + 1;
  const into = m % CYCLE_MIN;
  return into < RUN_MIN
    ? {phase: 'run', minutesLeft: Math.ceil(RUN_MIN - into), cycle}
    : {phase: 'off', minutesLeft: Math.ceil(CYCLE_MIN - into), cycle};
}

/** The text a stranded driver sends. Coordinates work even when map links do not load. */
export function strandedMessage(pos: {lat: number; lon: number} | null, people: number): string {
  const where = pos
    ? `I'm at ${pos.lat.toFixed(5)}, ${pos.lon.toFixed(5)} (https://www.openstreetmap.org/?mlat=${pos.lat.toFixed(5)}&mlon=${pos.lon.toFixed(5)}#map=16/${pos.lat.toFixed(5)}/${pos.lon.toFixed(5)})`
    : 'I could not get my location';
  return `STUCK IN MY CAR in the snow. ${where}. ${people} ${people === 1 ? 'person' : 'people'} with me. Staying with the car, running the engine 10 min each hour. Please call 911 for me if you can't reach me.`;
}
