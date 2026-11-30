
import { useEffect, useMemo, useState } from 'react'
import {
  Layers,
  Search,
  Plus,
  Minus,
  Save,
  Trash2,
  Download,
  Upload,
  Copy,
  RefreshCw,
} from 'lucide-react'

import { supabase } from '../lib/supabase'

import type {
  Card,
  DeckCard,
  SavedDeck,
} from '../types/cards'

import {
  parseDecklist,
  exportDecklist,
} from '../lib/deckParser'

import '../styles/DeckBuilder.css'

const STORAGE_KEY = 'redroc-saved-decks-v1'

const COLORS = [
  'Red',
  'Green',
  'Blue',
  'Purple',
  'Black',
  'Yellow',
]

async function loadCatalog() {
  const result: Card[] = []
  const pageSize = 500

  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from('cards')
      .select('*')
      .order('card_code')
      .range(offset, offset + pageSize - 1)

    if (error) throw error

    const page = (data ?? []) as Card[]

    result.push(...page)

    if (page.length < pageSize) break
  }

  return result
}

function DeckBuilder() {
  const [catalog, setCatalog] = useState<Card[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [search, setSearch] = useState('')
  const [color, setColor] = useState('')
  const [category, setCategory] = useState('')
  const [expansion, setExpansion] = useState('')
  const [cost, setCost] = useState('')
  const [visibleCount, setVisibleCount] = useState(48)

  const [leader, setLeader] = useState('')
  const [deck, setDeck] = useState<DeckCard[]>([])
  const [deckName, setDeckName] = useState('My New Deck')
  const [deckId, setDeckId] = useState<string | null>(null)

  const [importText, setImportText] = useState('')
  const [showImport, setShowImport] = useState(false)

  const [savedDecks, setSavedDecks] =
    useState<SavedDeck[]>(() => {
      try {
        const value = localStorage.getItem(STORAGE_KEY)
        return value ? JSON.parse(value) : []
      } catch {
        return []
      }
    })

  const [imageUrls, setImageUrls] =
    useState<Record<string, string>>({})

  useEffect(() => {
    let cancelled = false

    loadCatalog()
      .then(data => {
        if (!cancelled) setCatalog(data)
      })
      .catch(err => {
        if (!cancelled) {
          setError(err.message ?? 'Could not load catalog')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [])

  const cardsByCode = useMemo(
    () => new Map(
      catalog.map(card => [card.card_code, card])
    ),
    [catalog]
  )

  const selectedLeader = cardsByCode.get(leader)

  const totalCards = deck.reduce(
    (sum, card) => sum + card.quantity,
    0
  )

  const expansions = useMemo(
    () => [...new Set(
      catalog
        .map(card => card.set_code)
        .filter((value): value is string => Boolean(value))
    )].sort(),
    [catalog]
  )

  const filteredCards = useMemo(() => {
    const query = search.toLowerCase().trim()

    return catalog.filter(card => {
      const isLeader =
        card.category.toLowerCase() === 'leader'

      if (!leader && !isLeader) return false
      if (leader && isLeader) return false

      if (
        selectedLeader &&
        !card.colors.some(
          value => selectedLeader.colors.includes(value)
        )
      ) return false

      if (
        query &&
        !card.name.toLowerCase().includes(query) &&
        !card.card_code.toLowerCase().includes(query)
      ) return false

      if (color && !card.colors.includes(color)) {
        return false
      }

      if (category && card.category !== category) {
        return false
      }

      if (expansion && card.set_code !== expansion) {
        return false
      }

      if (
        cost !== '' &&
        card.cost !== Number(cost)
      ) return false

      return true
    })
  }, [
    catalog,
    leader,
    selectedLeader,
    search,
    color,
    category,
    expansion,
    cost,
  ])

  const visibleCards = useMemo(
    () => filteredCards.slice(0, visibleCount),
    [filteredCards, visibleCount]
  )

  useEffect(() => {
    setVisibleCount(48)
  }, [
    leader,
    search,
    color,
    category,
    expansion,
    cost,
  ])

  const imagePaths = useMemo(() => {
    const needed = [
      ...visibleCards,
      ...deck.map(entry => cardsByCode.get(entry.card_code)),
      selectedLeader,
    ]

    return [...new Set(
      needed
        .map(card => card?.thumbnail_storage_path)
        .filter((path): path is string => Boolean(path))
    )]
  }, [visibleCards, deck, cardsByCode, selectedLeader])

  useEffect(() => {
    let cancelled = false

    async function loadImages() {
      if (!imagePaths.length) return

      const { data } = await supabase.storage
        .from('card-images')
        .createSignedUrls(imagePaths, 3600)

      if (cancelled || !data) return

      const urls: Record<string, string> = {}

      for (const item of data) {
        if (item.path && item.signedUrl) {
          urls[item.path] = item.signedUrl
        }
      }

      setImageUrls(previous => ({
        ...previous,
        ...urls,
      }))
    }

    void loadImages()

    return () => {
      cancelled = true
    }
  }, [imagePaths])

  function renderImage(card: Card) {
    const url = card.thumbnail_storage_path
      ? imageUrls[card.thumbnail_storage_path]
      : undefined

    return url ? (
      <img
        src={url}
        alt={`${card.name} ${card.card_code}`}
        loading="lazy"
      />
    ) : (
      <div className="db-image-placeholder">
        <Layers size={32} />
        <span>{card.card_code}</span>
        <small>{card.name}</small>
      </div>
    )
  }

  function chooseLeader(card: Card) {
    if (
      deck.length &&
      !window.confirm('Changing Leader will clear your deck. Continue?')
    ) return

    setLeader(card.card_code)
    setDeck([])
    setSearch('')
    setColor('')
    setCategory('')
    setExpansion('')
    setCost('')
    setNotice('')
  }

  function addCard(card: Card) {
    if (card.category.toLowerCase() === 'leader') {
      chooseLeader(card)
      return
    }

    if (!selectedLeader) return

    if (!card.colors.some(
      value => selectedLeader.colors.includes(value)
    )) return

    setDeck(previous => {
      const total = previous.reduce(
        (sum, entry) => sum + entry.quantity,
        0
      )

      if (total >= 50) return previous

      const entry = previous.find(
        item => item.card_code === card.card_code
      )

      if (entry && entry.quantity >= 4) {
        return previous
      }

      if (entry) {
        return previous.map(item =>
          item.card_code === card.card_code
            ? { ...item, quantity: item.quantity + 1 }
            : item
        )
      }

      return [
        ...previous,
        {
          card_code: card.card_code,
          quantity: 1,
        },
      ]
    })
  }

  function removeCard(code: string) {
    setDeck(previous =>
      previous
        .map(entry =>
          entry.card_code === code
            ? { ...entry, quantity: entry.quantity - 1 }
            : entry
        )
        .filter(entry => entry.quantity > 0)
    )
  }

  function persistDecks(value: SavedDeck[]) {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(value)
      )

      setSavedDecks(value)

      return true
    } catch {
      setNotice('Unable to save decks in this browser.')
      return false
    }
  }

  function saveDeck() {
    if (!leader || !deckName.trim()) {
      setNotice('Select a Leader and enter a deck name.')
      return
    }

    const id = deckId ?? crypto.randomUUID()

    const saved: SavedDeck = {
      id,
      name: deckName.trim(),
      leader,
      cards: deck,
      updated_at: new Date().toISOString(),
    }

    if (persistDecks([
      ...savedDecks.filter(item => item.id !== id),
      saved,
    ])) {
      setDeckId(id)
      setNotice('Deck saved on this device.')
    }
  }

  function openDeck(saved: SavedDeck) {
    setDeckId(saved.id)
    setDeckName(saved.name)
    setLeader(saved.leader)
    setDeck(saved.cards)
    setSearch('')
    setColor('')
    setCategory('')
    setExpansion('')
    setCost('')
    setNotice('Deck loaded.')
  }

  function newDeck() {
    setDeckId(null)
    setDeckName('My New Deck')
    setLeader('')
    setDeck([])
    setSearch('')
    setColor('')
    setCategory('')
    setExpansion('')
    setCost('')
    setNotice('')
  }

  function duplicateDeck(saved: SavedDeck) {
    persistDecks([
      ...savedDecks,
      {
        ...saved,
        id: crypto.randomUUID(),
        name: `${saved.name} - Copy`,
        updated_at: new Date().toISOString(),
      },
    ])
  }

  function deleteDeck(id: string) {
    if (!window.confirm('Delete this saved deck?')) return

    if (persistDecks(
      savedDecks.filter(item => item.id !== id)
    )) {
      if (deckId === id) newDeck()
    }
  }

  function importDeck() {
    try {
      const result = parseDecklist(
        importText,
        catalog
      )

      setLeader(result.leader)
      setDeck(result.cards)
      setDeckId(null)
      setDeckName('Imported Deck')
      setShowImport(false)
      setSearch('')
      setColor('')
      setCategory('')
      setExpansion('')
      setCost('')
      setNotice('Deck imported successfully.')
    } catch (err) {
      setNotice(
        err instanceof Error
          ? err.message
          : 'Import failed'
      )
    }
  }

  async function exportDeck() {
    if (!leader) return

    try {
      await navigator.clipboard.writeText(
        exportDecklist(leader, deck)
      )

      setNotice('Decklist copied to clipboard.')
    } catch {
      setNotice('Clipboard access unavailable.')
    }
  }

  const costDistribution = Array.from(
    { length: 11 },
    (_, costValue) => ({
      cost: costValue,
      total: deck.reduce((sum, entry) => {
        const card = cardsByCode.get(entry.card_code)

        return card?.cost === costValue
          ? sum + entry.quantity
          : sum
      }, 0),
    })
  )

  if (loading) {
    return (
      <section className="content-section">
        <div className="panel db-loading">
          <RefreshCw size={30} />
          Loading Red Roc Card Database...
        </div>
      </section>
    )
  }

  if (error) {
    return (
      <section className="content-section">
        <div className="panel db-loading">
          {error}
        </div>
      </section>
    )
  }

  return (
    <section className="content-section deck-builder">
      <div className="section-heading">
        <div className="eyebrow">
          <Layers size={17} />
          RED ROC CARD DATABASE
        </div>

        <h2>DECK <span>BUILDER</span></h2>

        <p>Build your deck. Master your strategy.</p>
      </div>

      <div className="db-toolbar">
        <button
          className="button button-primary"
          onClick={newDeck}
        >
          <Plus size={17} /> New Deck
        </button>

        <button
          className="button button-outline"
          onClick={() => setShowImport(!showImport)}
        >
          <Upload size={17} /> Import Deck
        </button>

        <button
          className="button button-outline"
          onClick={exportDeck}
          disabled={!leader}
        >
          <Download size={17} /> Export Deck
        </button>

        <button
          className="button button-primary"
          onClick={saveDeck}
          disabled={!leader}
        >
          <Save size={17} /> Save Deck
        </button>
      </div>

      {showImport && (
        <div className="panel db-import">
          <h3>IMPORT FROM SIMULATOR</h3>

          <textarea
            value={importText}
            onChange={e => setImportText(e.target.value)}
            placeholder={'1xOP09-042\n4xOP09-056'}
            rows={10}
          />

          <button
            className="button button-primary"
            onClick={importDeck}
          >
            Import Decklist
          </button>

          <small>
            Oplay URL import is not yet supported.
          </small>
        </div>
      )}

      {notice && (
        <div className="db-notice" role="status">
          {notice}
        </div>
      )}

      <div className="db-layout">
        <div className="panel db-library">
          <div className="db-library-header">
            <h3>
              {leader ? 'CARD LIBRARY' : 'SELECT YOUR LEADER'}
            </h3>

            <span>{filteredCards.length} cards</span>
          </div>

          <div className="db-search">
            <Search size={18} />

            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search card name or ID..."
            />
          </div>

          <div className="db-filters">
            <select
              value={color}
              onChange={e => setColor(e.target.value)}
            >
              <option value="">All Colors</option>
              {COLORS.map(value => (
                <option key={value}>{value}</option>
              ))}
            </select>

            <select
              value={expansion}
              onChange={e => setExpansion(e.target.value)}
            >
              <option value="">All Sets</option>
              {expansions.map(value => (
                <option key={value}>{value}</option>
              ))}
            </select>

            {leader && (
              <>
                <select
                  value={category}
                  onChange={e => setCategory(e.target.value)}
                >
                  <option value="">All Types</option>
                  {['Character', 'Event', 'Stage'].map(value => (
                    <option key={value}>{value}</option>
                  ))}
                </select>

                <select
                  value={cost}
                  onChange={e => setCost(e.target.value)}
                >
                  <option value="">All Costs</option>
                  {Array.from({ length: 11 }, (_, i) => (
                    <option key={i} value={i}>
                      Cost {i}
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>

          <div className="db-card-grid">
            {visibleCards.map(card => {
              const quantity = deck.find(
                entry => entry.card_code === card.card_code
              )?.quantity ?? 0

              return (
                <article
                  className="db-card"
                  key={card.card_code}
                >
                  <button
                    className="db-card-image"
                    onClick={() => addCard(card)}
                    aria-label={`Select ${card.name}`}
                  >
                    {renderImage(card)}

                    {quantity > 0 && (
                      <span className="db-card-count">
                        {quantity}x
                      </span>
                    )}
                  </button>

                  <strong>{card.name}</strong>
                  <small>{card.card_code}</small>

                  {leader && (
                    <div className="db-card-controls">
                      <button
                        onClick={() => removeCard(card.card_code)}
                        disabled={quantity === 0}
                      >
                        <Minus size={16} />
                      </button>

                      <span>{quantity}</span>

                      <button
                        onClick={() => addCard(card)}
                        disabled={quantity >= 4 || totalCards >= 50}
                      >
                        <Plus size={16} />
                      </button>
                    </div>
                  )}
                </article>
              )
            })}
          </div>

          {filteredCards.length === 0 && (
            <p>No matching cards found.</p>
          )}

          {visibleCount < filteredCards.length && (
            <button
              className="button button-outline db-load-more"
              onClick={() => setVisibleCount(n => n + 48)}
            >
              Load More Cards
            </button>
          )}
        </div>

        <aside className="db-sidebar">
          <div className="panel db-current-deck">
            <input
              className="db-deck-name"
              aria-label="Deck name"
              value={deckName}
              onChange={e => setDeckName(e.target.value)}
            />

            <div className="db-deck-total">
              <span>MAIN DECK</span>

              <strong className={
                totalCards === 50 ? 'db-complete' : ''
              }>
                {totalCards}/50
              </strong>
            </div>

            <div className="db-progress">
              <div style={{
                width: `${totalCards / 50 * 100}%`,
              }} />
            </div>

            {selectedLeader ? (
              <div className="db-leader">
                {renderImage(selectedLeader)}

                <div>
                  <small>LEADER</small>

                  <h3>{selectedLeader.name}</h3>

                  <p>{selectedLeader.card_code}</p>

                  <p>{selectedLeader.colors.join(' / ')}</p>

                  <button
                    className="button button-outline"
                    onClick={() => {
                      if (
                        deck.length &&
                        !window.confirm('Clear deck and change Leader?')
                      ) return

                      setLeader('')
                      setDeck([])
                      setSearch('')
                      setCategory('')
                      setColor('')
                      setCost('')
                      setExpansion('')
                    }}
                  >
                    Change Leader
                  </button>
                </div>
              </div>
            ) : (
              <p>Select your Leader to begin.</p>
            )}

            <div className="db-deck-list">
              {deck.map(entry => {
                const card = cardsByCode.get(entry.card_code)

                if (!card) return null

                return (
                  <div
                    className="db-deck-row"
                    key={entry.card_code}
                  >
                    {renderImage(card)}

                    <div>
                      <strong>{card.name}</strong>
                      <small>{card.card_code}</small>
                    </div>

                    <button
                      onClick={() => removeCard(entry.card_code)}
                    >
                      <Minus size={14} />
                    </button>

                    <b>{entry.quantity}</b>

                    <button
                      onClick={() => addCard(card)}
                      disabled={
                        entry.quantity >= 4 ||
                        totalCards >= 50
                      }
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                )
              })}
            </div>

            {totalCards === 50 && (
              <div className="db-valid">
                50/50 cards — Deck size complete
              </div>
            )}

            <small className="db-disclaimer">
              Tournament legality is not yet verified.
            </small>
          </div>

          <div className="panel db-analytics">
            <h3>COST DISTRIBUTION</h3>

            <div className="db-chart">
              {costDistribution.map(item => (
                <div
                  className="db-chart-column"
                  key={item.cost}
                >
                  <span>{item.total}</span>

                  <div
                    className="db-chart-bar"
                    style={{
                      height: `${item.total * 3}px`,
                    }}
                  />

                  <small>{item.cost}</small>
                </div>
              ))}
            </div>
          </div>

          <div className="panel db-saved">
            <h3>MY DECKLISTS</h3>

            <small>Saved locally on this device.</small>

            {savedDecks.length === 0 && (
              <p>No saved decks yet.</p>
            )}

            {savedDecks.map(saved => (
              <div
                className="db-saved-row"
                key={saved.id}
              >
                <button onClick={() => openDeck(saved)}>
                  <strong>{saved.name}</strong>
                  <small>{saved.leader}</small>
                </button>

                <button
                  aria-label="Duplicate deck"
                  onClick={() => duplicateDeck(saved)}
                >
                  <Copy size={16} />
                </button>

                <button
                  aria-label="Delete deck"
                  onClick={() => deleteDeck(saved.id)}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
        </aside>
      </div>
    </section>
  )
}

export default DeckBuilder
