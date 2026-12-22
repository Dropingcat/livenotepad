// M3-LEARN: пользовательские overrides для классификации.
// override() вызывается после debounce коррекции ветки.
// Пишет word_evidence + word_meta с userCurated=true.
// classify проверяет userCurated в первую очередь (USER_OVERRIDE).

import { Tokenizer } from './stemmer.js';
import { TUNING } from './constants.js';

export const UserOverrideService = {
  /**
   * Создать override для всех content-токенов текста заметки.
   * @param {string} text — текст заметки
   * @param {string} toBranch — целевая ветка
   * @param {string} noteId — id заметки
   * @param {number} now — timestamp
   * @param {object} DB — объект БД (DB из index.html)
   * @returns {Promise<string[]>} созданные стемы
   */
  async override(text, toBranch, noteId, now, DB) {
    const tokens = Tokenizer.tokens(text);
    const stems = [...new Set(tokens.map(t => t.stem))];
    if (stems.length === 0) return [];

    // Одним чтением получаем все evidence + meta
    const [allEvidence, allMeta] = await Promise.all([
      DB.getAllEvidence(),
      DB.getAllMeta()
    ]);

    for (const stem of stems) {
      // Существующая evidence для этой ветки
      const existing = allEvidence.find(e => e.stem === stem && e.branch === toBranch);
      // Evidence для другой ветки (re-assignment)
      const conflict = allEvidence.filter(e => e.stem === stem && e.branch !== toBranch && e.evidence > 0);

      const updated = existing
        ? {
            ...existing,
            evidence: existing.evidence + 1,
            lastSeenAt: now,
            noteIds: existing.noteIds ? [...new Set([...existing.noteIds, noteId])] : [noteId],
            distinctNotes: new Set([...(existing.noteIds || []), noteId]).size
          }
        : {
            stem,
            branch: toBranch,
            evidence: 1,
            distinctNotes: 1,
            lastSeenAt: now,
            noteIds: [noteId]
          };

      await DB.putEvidence(updated);
      await DB.putMeta({
        stem,
        state: 'CONFIRMED',
        distinctNotes: updated.distinctNotes,
        userCurated: true,
        updatedAt: now
      });
    }

    return stems;
  },

  /**
   * Найти override для стема среди переданных массивов.
   * @param {string} stem
   * @param {object[]} allMeta
   * @param {object[]} allEvidence
   * @returns {{ branch, confidence, source, matched } | null}
   */
  findOverride(stem, allMeta, allEvidence) {
    const meta = allMeta.find(m => m.stem === stem);
    if (!meta || !meta.userCurated) return null;
    const ev = allEvidence.find(e => e.stem === stem && e.evidence > 0);
    if (!ev) return null;
    return {
      branch: ev.branch,
      confidence: 1.0,
      source: 'USER_OVERRIDE',
      matched: stem
    };
  }
};