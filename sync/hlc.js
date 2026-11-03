// @ts-nocheck: Phase 1 code, proven by its tests; typed as it is touched.
// Hybrid logical clock: "most recent change wins" without trusting device clocks.
//
// Each change is stamped with the device's wall-clock time in milliseconds, a counter
// and the device's id. Comparing two stamps as plain strings orders them by time, then
// counter, then device, so every device agrees on which of two changes is newer. When a
// device sees a stamp from the future (another device's clock runs fast), its own next
// stamp still comes after it, so a change made after seeing another always wins over it.

const MS_WIDTH = 9; // base 36: good until the year 5188
const COUNTER_WIDTH = 5; // base 36: 60 million changes in one millisecond
export const DEVICE_ID_LENGTH = 12;
const DEVICE_ALPHABET = 'abcdefghijklmnopqrstuvwxyz234567';

export function newDeviceId(random = crypto.getRandomValues.bind(crypto)) {
  const bytes = random(new Uint8Array(DEVICE_ID_LENGTH));
  return Array.from(bytes, (b) => DEVICE_ALPHABET[b & 31]).join('');
}

export function encode(ms, counter, deviceId) {
  return ms.toString(36).padStart(MS_WIDTH, '0') + counter.toString(36).padStart(COUNTER_WIDTH, '0') + deviceId;
}

export function decode(stamp) {
  return {
    ms: parseInt(stamp.slice(0, MS_WIDTH), 36),
    counter: parseInt(stamp.slice(MS_WIDTH, MS_WIDTH + COUNTER_WIDTH), 36),
    deviceId: stamp.slice(MS_WIDTH + COUNTER_WIDTH),
  };
}

// The smallest possible stamp, used for "never".
export const ZERO = '';

export class Clock {
  constructor(deviceId, { now = () => Date.now(), state = null } = {}) {
    if (deviceId.length !== DEVICE_ID_LENGTH) throw new Error('Bad device id');
    this.deviceId = deviceId;
    this.now = now;
    this.ms = state?.ms ?? 0; // restored so a clock set backwards can't reuse old stamps
    this.counter = state?.counter ?? 0;
    this.maxSkewSeen = 0;
  }

  // A stamp for a new local change, later than every stamp this device has made or seen.
  tick() {
    const now = Math.floor(this.now()); // whole milliseconds, or stamps wouldn't sort
    if (now > this.ms) {
      this.ms = now;
      this.counter = 0;
    } else {
      this.counter += 1;
    }
    return encode(this.ms, this.counter, this.deviceId);
  }

  // Take note of a stamp from another device.
  observe(stamp) {
    const remote = decode(stamp);
    const skew = remote.ms - Math.floor(this.now());
    if (skew > this.maxSkewSeen) this.maxSkewSeen = skew;
    if (remote.ms > this.ms) {
      this.ms = remote.ms;
      this.counter = remote.counter;
    } else if (remote.ms === this.ms && remote.counter > this.counter) {
      this.counter = remote.counter;
    }
  }

  state() {
    return { ms: this.ms, counter: this.counter };
  }
}
