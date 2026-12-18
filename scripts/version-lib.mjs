// Чистый модуль версии: без побочных эффектов (импорт не пишет файлы).
export function displayForm(version) {
  const parts = String(version).trim().split('.');
  if (parts.length !== 3 || parts.some(p => !/^\d+$/.test(p))) {
    throw new Error(`Неверная semver-версия: ${version}`);
  }
  const [maj, min, pat] = parts;
  if (pat.length > 1) {
    throw new Error(`display-форма неоднозначна для патча «${pat}» (0.5.10 столкнётся с 0.51.0) — используйте однозначный патч`);
  }
  return `v${maj}.${min}${pat}`;
}
