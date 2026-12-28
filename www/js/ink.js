import { escapeHtml } from './render-note-row.js'

const colors = new Set(['sun', 'mint', 'rose'])

function valid(ranges, size) {
  if (!Array.isArray(ranges)) return []
  let end = 0
  return ranges.filter(r => {
    if (!Array.isArray(r)) return false
    const [a,b,c] = r
    if (!Number.isInteger(a) || !Number.isInteger(b) || a < end || b <= a || b > size || !colors.has(c)) return false
    end = b
    return true
  })
}

export function hasInk(note) {
  return valid(note.ink,String(note.text ?? '').length).length > 0
}

export function paint(ranges, start, end, color) {
  const pieces = []
  for (const [a,b,c] of valid(ranges, Number.MAX_SAFE_INTEGER)) {
    if (a < start) pieces.push([a,Math.min(b,start),c])
    if (b > end) pieces.push([Math.max(a,end),b,c])
  }
  if (colors.has(color) && end > start) pieces.push([start,end,color])
  const out = []
  for (const piece of pieces.sort((x,y) => x[0]-y[0])) {
    const prev = out.at(-1)
    if (prev && prev[1] === piece[0] && prev[2] === piece[2]) prev[1] = piece[1]
    else out.push(piece)
  }
  return out
}

export function inkText(text, ranges) {
  let html = '', pos = 0
  for (const [a,b,c] of valid(ranges, text.length)) {
    html += escapeHtml(text.slice(pos,a)) + '<mark class="'+c+'">'+escapeHtml(text.slice(a,b))+'</mark>'
    pos = b
  }
  return html + escapeHtml(text.slice(pos))
}

export function shiftInk(note, next) {
  const old = note.text
  let left = 0, right = 0
  const limit = Math.min(old.length,next.length)
  while (left < limit && old[left] === next[left]) left++
  while (right < limit-left && old[old.length-right-1] === next[next.length-right-1]) right++
  const delta = next.length-old.length
  const result = []
  for (const [a,b,c] of valid(note.ink, old.length)) {
    if (a < left) result.push([a,Math.min(left,b),c])
    if (b > old.length-right) result.push([Math.max(a,old.length-right)+delta,b+delta,c])
  }
  return result
}
