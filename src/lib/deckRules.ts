import type { Card, DeckCard } from '../types/cards'

export function copyLimit(card: Card): number {
  const override = card.deck_copy_limit
  if (typeof override === 'number' && Number.isInteger(override) && override >= 1 && override <= 50) return override
  if (card.card_code === 'OP16-042' || card.card_code === 'OP18-093') return 50
  const effect = (card.effect ?? '').replace(/\s+/g, ' ')
  if (/\byou may have any number of (?:copies of )?this card in your deck\b/i.test(effect)) return 50
  return 4
}

export function copyArt(entry: DeckCard): (string | null)[] {
  return Array.from({length: entry.quantity}, (_, i) => {
    const values = entry.copy_printing_ids
    if (values && i < values.length) return values[i] ?? null
    return entry.printing_id ?? null
  })
}

export function withCopyArt(entry: DeckCard, arts: (string | null)[]): DeckCard {
  const { printing_id: _legacy, copy_printing_ids: _old, ...base } = entry
  // Keep the legacy artwork field for homogeneous stacks.
  const first = arts[0] ?? null
  return {...base, quantity: arts.length, ...(arts.every(a => a === first) ? (first ? {printing_id:first} : {}) : {copy_printing_ids:arts})}
}

export function artGroups(entry: DeckCard): DeckCard[] {
  const counts = new Map<string | null, number>()
  for (const art of copyArt(entry)) counts.set(art, (counts.get(art) ?? 0) + 1)
  return [...counts].map(([art, quantity]) => ({card_code:entry.card_code, quantity, ...(art ? {printing_id:art} : {})}))
}

export function changeArt(entry: DeckCard, from: string | null, to: string | null, count: number): DeckCard {
  let remaining = count
  return withCopyArt(entry, copyArt(entry).map(art => {
    if (art === from && remaining > 0) { remaining--; return to }
    return art
  }))
}
