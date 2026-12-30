export function checkScope(paths) {
  if (!Array.isArray(paths) || paths.length === 0) {
    throw new Error('paths must be a non-empty array');
  }
  const allowed = /^(?:preview\/index\.html|preview\/manifest\.webmanifest|preview\/sw\.js|preview\/js\/[a-z0-9-]+\.js|preview\/css\/[a-z0-9-]+\.css|preview\/icons\/[a-z0-9-]+\.png)$/;
  for (const p of paths) {
    if (typeof p !== 'string') {
      throw new Error('path must be a string: ' + String(p));
    }
    if (p.includes('\\')) {
      throw new Error('backslash not allowed: ' + p);
    }
    if (p.includes('//')) {
      throw new Error('double slash not allowed: ' + p);
    }
    if (p.split('/').some(seg => seg === '.' || seg === '..')) {
      throw new Error('dot segment not allowed: ' + p);
    }
    if (p.startsWith('.')) {
      throw new Error('hidden file not allowed: ' + p);
    }
    const base = p.split('/').pop();
    if (base.startsWith('.')) {
      throw new Error('hidden file not allowed: ' + p);
    }
    if (!p.startsWith('preview/')) {
      throw new Error('path outside preview/ not allowed: ' + p);
    }
    if (p !== 'preview/js/guardian-key.js' && /(?:^|-)(?:secrets?|tokens?|credentials?|keys?|passwords?)(?:-|\.)/i.test(base)) {
      throw new Error('sensitive filename: ' + p);
    }
    if (!allowed.test(p)) {
      throw new Error('file not in allowed preview set: ' + p);
    }
  }
  return true;
}