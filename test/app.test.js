const fs = require('fs');
const path = require('path');

test('app.js draft handler normalizes Enter and \\n in a single condition without isPlatform', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'www', 'js', 'app.js'), 'utf8');
  const conditionCount = (src.match(/e\.key\s*===\s*'Enter'\s*\|\|\s*e\.key\s*===\s*'\\n'/g) || []).length;
  expect(conditionCount).toBe(1);
  expect(src).not.toMatch(/isPlatform/);
  expect(src).toMatch(/document\.addEventListener\('keydown'/);
});