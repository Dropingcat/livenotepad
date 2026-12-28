// Человеческая причина ветки: «почему ML выбрал эту ветку» словами.

export function reasonForBranch(result, meta = {}) {
  if (!result) {
    return { text: 'не распознано — оставлено без ветки', badge: false };
  }
  const { source, confidence, matched } = result;
  const conf = Number.isFinite(Number(confidence)) ? Number(confidence) : 0;
  const lowConf = conf > 0 && conf < 0.7;

  if (source === 'USER_OVERRIDE') {
    const n = Number(meta.corrections);
    return {
      text: Number.isFinite(n) && n > 0 ? `ты поправил ${n} раз` : 'ты сам выбрал ветку',
      badge: false,
    };
  }
  if (source === 'SEED') {
    const m = typeof matched === 'string' ? matched : '';
    const kind = m.includes(' ') ? 'биграмма' : 'слово';
    return { text: `сид: ${kind} «${m || '—'}»`, badge: lowConf };
  }
  if (source === 'LEARNED' || source === 'USER_CORRECTED') {
    const k = Number(meta.learnedNotes);
    return {
      text: Number.isFinite(k) && k > 0 ? `обучено на ${k} заметках` : 'обучено на твоих правках',
      badge: lowConf,
    };
  }
  return { text: `правило: ${source || 'неизвестно'}`, badge: lowConf };
}
