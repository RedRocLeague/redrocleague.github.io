import { supabase } from './supabase'
import type { SavedDeck, DeckCard } from '../types/cards'

type DeckRow = {
  id: string
  name: string
  leader_code: string
  leader_printing_id: string | null
  cards: DeckCard[]
  format: 'standard' | 'extended'
  updated_at: string
}

function fromRow(row: DeckRow): SavedDeck {
  return {
    id: row.id, name: row.name, leader: row.leader_code,
    leader_printing_id: row.leader_printing_id ?? undefined,
    cards: row.cards, format: row.format, updated_at: row.updated_at,
  }
}

const columns = 'id,name,leader_code,leader_printing_id,cards,format,updated_at'

export async function listDecks(userId: string): Promise<SavedDeck[]> {
  const { data, error } = await supabase.from('saved_decks').select(columns)
    .eq('user_id', userId).order('updated_at', { ascending: false })
  if (error) throw new Error(error.message)
  return (data ?? []).map(row => fromRow(row as DeckRow))
}

export async function writeDeck(userId: string, deck: SavedDeck, update: boolean, migrate = false): Promise<SavedDeck> {
  // Migration is idempotent: never overwrite a previously imported cloud deck.
  if (migrate) {
    const { data, error } = await supabase.from('saved_decks').select(columns)
      .eq('user_id', userId).eq('id', deck.id).maybeSingle()
    if (error) throw new Error(error.message)
    if (data) return fromRow(data as DeckRow)
  }
  const payload = {
    name: deck.name.trim(), leader_code: deck.leader,
    leader_printing_id: deck.leader_printing_id ?? null,
    cards: deck.cards, format: deck.format ?? 'standard',
    updated_at: new Date().toISOString(),
  }
  const query = update
    ? supabase.from('saved_decks').update(payload).eq('id', deck.id).eq('user_id', userId)
    : supabase.from('saved_decks').insert({ ...payload, id: deck.id, user_id: userId })
  const { data, error } = await query.select(columns).single()
  if (error) throw new Error(error.message)
  return fromRow(data as DeckRow)
}

export async function removeSavedDeck(userId: string, id: string): Promise<void> {
  const { error } = await supabase.from('saved_decks').delete().eq('id', id).eq('user_id', userId).select('id').single()
  if (error) throw new Error(error.message)
}
