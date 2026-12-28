const MODEL_RE = /^[A-Za-z0-9._/-]{1,120}$/;

export function profile(input) {
  const model = input?.model;
  if (
    typeof model !== 'string' ||
    !MODEL_RE.test(model) ||
    model.includes('..') ||
    model.startsWith('/')
  ) {
    throw new TypeError('invalid model');
  }
  const temperature = input?.temperature;
  if (
    typeof temperature !== 'number' ||
    !Number.isFinite(temperature) ||
    temperature < 0 ||
    temperature > 2
  ) {
    throw new TypeError('invalid temperature');
  }
  return { model, temperature };
}

export function scopeCache(storage, profileInput, role) {
  const { model, temperature } = profile(profileInput);
  const ns = `cloud:${model}:${temperature}:${role}:`;
  return {
    getItem: (key) => storage.getItem(ns + key),
    setItem: (key, value) => storage.setItem(ns + key, value),
    removeItem: (key) => storage.removeItem(ns + key),
  };
}
