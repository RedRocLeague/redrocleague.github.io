
export type Card = {
  card_code: string
  name: string
  category: string
  colors: string[]
  set_code: string | null
  rarity: string | null
  cost: number | null
  power: number | null
  counter: number | null
  life: number | null
  card_types?: string[] | null
  attributes?: string[] | null
  block_number?: number | null
  effect?: string | null
  deck_copy_limit?: number | null
  image_storage_path: string | null
  thumbnail_storage_path: string | null
}

export type CardPrinting = {
  printing_id: string
  card_code: string
  artwork_type: string
  printing_name: string | null
  is_default: boolean
  image_storage_path: string | null
  thumbnail_storage_path: string | null
}

export type DeckCard = {
  card_code: string
  quantity: number
  printing_id?: string
  copy_printing_ids?: (string | null)[]
}

export type SavedDeck = {
  id: string
  name: string
  leader: string
  leader_printing_id?: string
  cards: DeckCard[]
  format?: 'standard' | 'extended'
  updated_at: string
}
