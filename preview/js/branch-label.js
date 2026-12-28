import { BRANCHES } from './constants.js';

const ICONS = {
  rabota: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M8 7V4h8v3M2 12q10 4 20 0M12 13v3"/>',
  byt: '<path d="M2 11 12 3l10 8M5 9v12h5v-7h4v7h5V9"/>',
  ljudi: '<circle cx="8" cy="8" r="4"/><path d="M1 21a7 7 0 0 1 14 0M15 4a4 4 0 0 1 0 8m2 3q5 1 5 6"/>',
  zdorovie: '<path d="M12 21 4 13C-3 5 7 0 12 7c5-7 15-2 8 6Z"/>',
  ucheba: '<path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/>'
};

export function branchLabel(note) {
  let html = '';
  const key = note && note.branch;
  if (typeof key === 'string' && Object.hasOwn(BRANCHES, key)) {
    const name = BRANCHES[key].name;
    const cap = name.charAt(0).toUpperCase() + name.slice(1);
    html += `<span class="branch-label branch-label-${key}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[key]??'<path d="M4 3h16v18l-8-5-8 5Z"/>'}</svg>${cap}</span>`;
  }
  if (note && note.importance > 0) {
    html += '<span class="priority-star" aria-label="Важно">★</span>';
  }
  return html;
}
