function readRenderedSections() {
  const list = document.getElementById('list')
  if (!list?.childElementCount) throw new Error('I0: #list has not rendered')
  const find = selector => list.querySelector(selector)
  const all = selector => Array.from(list.querySelectorAll(selector))
  const trashCollapsed = !!find('#trashBody')?.hidden
  const overdueCollapsed = !!find('#overdueMore')
  if (trashCollapsed) find('#trashHead')?.click()
  if (overdueCollapsed) find('#overdueMore')?.click()
  if (find('#trashBody')?.hidden || find('#overdueMore')) {
    throw new Error('I0: cannot reveal all trash or overdue rows')
  }

  const rows = (selector, status) => all(selector).map(el => {
    const id = el.dataset.id ?? el.dataset.deletedId
    const text = status === 'digest'
      ? el.textContent.replace(/^· /, '')
      : el.querySelector('.note-text')?.textContent
    if (!id || text == null || !el.getClientRects().length) {
      throw new Error(`I0: incomplete or hidden ${status} row (${id})`)
    }
    return { id, text, status }
  })
  return {
    sharedView: true,
    overview: null,
    sheet: rows(':scope > .note:not(.deleted):not(.closed)', 'open'),
    done: rows(':scope > .note.closed', 'done'),
    trash: rows('#trashBody .note.deleted', 'trash'),
    overdue: rows('#overdueBody .overdue-item', 'overdue'),
    digest: rows('.digest-block .digest-item[data-id]', 'digest'),
    capsules: all('.capsule-toggle').map(el => ({
      label: el.textContent,
      expanded: el.getAttribute('aria-expanded') === 'true',
    })),
    headings: all('.section-head, .digest-head, #trashHead, #overdueHead').map(el => el.textContent),
    trashCollapsed,
    overdueCollapsed,
  }
}

export async function observe(evaluate) {
  return evaluate(`(${readRenderedSections.toString()})()`)
}
