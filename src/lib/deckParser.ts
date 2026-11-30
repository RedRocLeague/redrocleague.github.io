import { copyLimit } from './deckRules'

import type { Card, DeckCard } from '../types/cards'

export function parseDecklist(
  text: string,
  catalog: Card[]
) {
  const cardsByCode = new Map(
    catalog.map(card => [card.card_code, card])
  )

  const lines = text
    .replace(/\\/g, '')
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean)

  let leader = ''

  const quantities = new Map<string, number>()

  for (const line of lines) {
    const match = line.match(
      /^(\d+)\s*x?\s*([A-Z0-9]+-\d{3})$/i
    )

    if (!match) {
      throw new Error(`Invalid line: ${line}`)
    }

    const quantity = Number(match[1])
    const code = match[2].toUpperCase()

    const card = cardsByCode.get(code)

    if (!card) {
      throw new Error(`Unknown card: ${code}`)
    }

    if (quantity < 1) {
      throw new Error(`Invalid quantity: ${code}`)
    }

    if (card.category.toLowerCase() === 'leader') {
      if (leader || quantity !== 1) {
        throw new Error('A deck must have exactly one Leader')
      }

      leader = code
      continue
    }

    quantities.set(
      code,
      (quantities.get(code) ?? 0) + quantity
    )
  }

  if (!leader) {
    throw new Error('No Leader found')
  }

  const leaderCard = cardsByCode.get(leader)!

  const cards: DeckCard[] = Array.from(
    quantities.entries()
  ).map(([card_code, quantity]) => ({
    card_code,
    quantity,
  }))

  for (const entry of cards) {
    const card = cardsByCode.get(entry.card_code)!

    if (entry.quantity > copyLimit(card)) {
      throw new Error(
        `Copy limit exceeded (${copyLimit(card)}): ${entry.card_code}`
      )
    }

    if (!card.colors.some(
      color => leaderCard.colors.includes(color)
    )) {
      throw new Error(
        `Incompatible color: ${entry.card_code}`
      )
    }
  }

  const total = cards.reduce(
    (sum, card) => sum + card.quantity,
    0
  )

  if (total !== 50) {
    throw new Error(
      `Main deck must contain 50 cards. Found: ${total}`
    )
  }

  return {
    leader,
    cards,
    total,
  }
}

export function exportDecklist(
  leader: string,
  cards: DeckCard[]
) {
  return [
    `1x${leader}`,
    ...cards.map(
      card => `${card.quantity}x${card.card_code}`
    ),
  ].join('\n')
}
