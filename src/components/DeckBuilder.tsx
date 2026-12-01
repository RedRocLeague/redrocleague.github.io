import { VisualPicker } from './VisualPicker'
import { LeaderVisual, useDeckArt } from './LiveDeckVisual'
import '../styles/LeagueLaunch.css'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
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
  X,
  Images,
} from 'lucide-react'

import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import { listDecks, writeDeck, removeSavedDeck } from '../lib/deckService'

import type {
  Card,
  DeckCard,
  SavedDeck,
  CardPrinting,
} from '../types/cards'

import {
  parseDecklist,
  exportDecklist,
} from '../lib/deckParser'

import { copyLimit, copyArt, withCopyArt, artGroups, changeArt } from '../lib/deckRules'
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

type Product = { product_id: string; product_code: string | null; name: string }
type Membership = { card_code: string; product_id: string }

async function loadProducts() {
  const products: Product[] = []
  const memberships: Membership[] = []
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await supabase.from('card_products')
      .select('product_id,product_code,name').order('product_id').range(offset, offset + 499)
    if (error) throw error
    products.push(...(data ?? []))
    if ((data ?? []).length < 500) break
  }
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await supabase.from('card_set_memberships')
      .select('card_code,product_id').order('card_code').order('product_id').range(offset, offset + 499)
    if (error) throw error
    memberships.push(...(data ?? []))
    if ((data ?? []).length < 500) break
  }
  return { products, memberships }
}

function alternatePrintings(card: Card, rows: CardPrinting[]) {
  const identity = (p: CardPrinting) => p.image_storage_path || p.thumbnail_storage_path
  const seen = new Set<string>([card.image_storage_path || card.thumbnail_storage_path].filter((v): v is string => Boolean(v)))
  for (const row of rows.filter(p => p.is_default)) {
    const path = identity(row); if (path) seen.add(path)
  }
  return rows.filter(p => {
    const path = identity(p)
    if (p.is_default || !path || seen.has(path)) return false
    seen.add(path)
    return true
  })
}

// Reuse signed URLs and coalesce simultaneous requests for the same object.
const signedImages = new Map<string, { expires: number; promise: Promise<string> }>()
function signedImage(path: string): Promise<string> {
  const cached = signedImages.get(path)
  if (cached && cached.expires > Date.now()) return cached.promise
  const promise = (async () => {
    const { data, error } = await supabase.storage.from('card-images').createSignedUrl(path, 3600)
    if (error || !data?.signedUrl) throw new Error(error?.message ?? 'Image unavailable')
    return data.signedUrl
  })()
  signedImages.set(path, { expires: Date.now() + 50 * 60 * 1000, promise })
  void promise.catch(() => { if (signedImages.get(path)?.promise === promise) signedImages.delete(path) })
  return promise
}

function ReliableCardImage({ card, paths, lazy = false }: { card: Card; paths: string[]; lazy?: boolean }) {
  const anchor = useRef<HTMLSpanElement>(null)
  const [near, setNear] = useState(!lazy)
  useEffect(() => {
    if (!lazy || near) return
    const node = anchor.current
    if (!node || typeof IntersectionObserver === 'undefined') { setNear(true); return }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { setNear(true); observer.disconnect() }
    }, { rootMargin: '250px' })
    observer.observe(node)
    return () => observer.disconnect()
  }, [lazy, near])
  const pathKey = JSON.stringify(paths)
  const [attempt, setAttempt] = useState(0)
  const [url, setUrl] = useState('')
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!near) return
    let active = true
    const candidates = JSON.parse(pathKey) as string[]
    const path = candidates[Math.floor(attempt / 2)]
    setUrl(''); setFailed(false)
    if (!path) { setFailed(true); return }
    const timer = window.setTimeout(() => {
      void signedImage(path).then(value => { if (active) setUrl(value) }).catch(() => {
        if (active) setAttempt(n => n + 1)
      })
    }, attempt % 2 ? 350 : 0)
    return () => { active = false; window.clearTimeout(timer) }
  }, [pathKey, attempt, near])
  if (!near) return <span ref={anchor} className="db-image-placeholder db-image-deferred" aria-hidden="true"/>
  if (url && !failed) return <img src={url} alt={`${card.name} ${card.card_code}`} loading={lazy ? "lazy" : "eager"} decoding="async" onError={() => {
    const path = paths[Math.floor(attempt / 2)]
    if (path) signedImages.delete(path)
    setUrl(''); setAttempt(n => n + 1)
  }} />
  return <div className="db-image-placeholder" aria-label={failed ? 'Image unavailable' : 'Loading card image'}>
    {failed ? <Layers size={22}/> : <RefreshCw size={22} className="db-image-spinner"/>}
    <span>{card.card_code}</span><small>{card.name}</small>
    {failed && <small>Image unavailable</small>}
  </div>
}

type CardPreview = { card: Card; paths: string[]; artwork?: string }

function FullscreenCard({ preview, onClose }: { preview: CardPreview; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = dialogRef.current
    const previous = document.activeElement
    if (dialog && !dialog.open) dialog.showModal()
    return () => {
      if (dialog?.open) dialog.close()
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus()
    }
  }, [])
  return <dialog ref={dialogRef} className="db-fullscreen-card" aria-label={`${preview.card.name} card preview`}
    onCancel={e => { e.preventDefault(); onClose() }} onClick={e => { if (e.target === e.currentTarget) onClose() }}>
    <div className="db-fullscreen-content">
      <button type="button" autoFocus className="db-fullscreen-close" aria-label="Chiudi anteprima" onClick={onClose}><X size={28}/></button>
      <div className="db-fullscreen-image"><ReliableCardImage key={JSON.stringify(preview.paths)} card={preview.card} paths={preview.paths}/></div>
      <div className="db-fullscreen-caption">{preview.card.name} · {preview.card.card_code}{preview.artwork ? ` · ${preview.artwork}` : ''}</div>
    </div>
  </dialog>
}

function DeckBuilder() {
  const { user, loading, signInWithGoogle } = useAuth()
  if (loading) return <section className="content-section">Loading account...</section>
  if (!user) return <section className="rr-launch-login panel"><Layers size={42}/><h2>DECK BUILDER · PLAYER ACCESS</h2><p>Accedi per creare e gestire le tue decklist.</p><button className="button button-primary" onClick={()=>void signInWithGoogle().catch(e=>window.alert(String(e)))}>Accedi con Google</button></section>
  return <DeckEditor key={user.id} userId={user.id} />
}

export function DeckEditor({ userId, adminEditing = false }: { userId: string | null; adminEditing?: boolean }) {
  const [catalog, setCatalog] = useState<Card[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [memberships, setMemberships] = useState<Membership[]>([])
  const [productError, setProductError] = useState('')
  const [printingsByCard, setPrintingsByCard] = useState<Record<string, CardPrinting[]>>({})
  const [printingError, setPrintingError] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [hoverCard, setHoverCard] = useState<{ preview: CardPreview; side: 'left' | 'right' } | null>(null)
  const [fullscreenCard, setFullscreenCard] = useState<CardPreview | null>(null)

  const [search, setSearch] = useState('')
  const [color, setColor] = useState('')
  const [category, setCategory] = useState('')
  const [expansion, setExpansion] = useState('')
  const [cost, setCost] = useState('')
  const [visibleCount, setVisibleCount] = useState(10)

  const [filtersOpen, setFiltersOpen] = useState(false)
  const tabsRef = useRef<HTMLDivElement>(null)
  const [mobileTab, setMobileTab] = useState<'cards' | 'deck'>('cards')
  const [showAll, setShowAll] = useState(false)
  const [power, setPower] = useState('')
  const [counter, setCounter] = useState('')
  const [rarity, setRarity] = useState('')
  const [archetype, setArchetype] = useState('')
  const [artCard, setArtCard] = useState<Card | null>(null)
  const [artFrom, setArtFrom] = useState<string | null>(null)
  const [artCount, setArtCount] = useState(1)
  const [artOptions, setArtOptions] = useState<CardPrinting[]>([])
  const [artPaths, setArtPaths] = useState<Record<string, string[]>>({})
  const [artLoading, setArtLoading] = useState(false)
  const [artError, setArtError] = useState('')

  const [leader, setLeader] = useState('')
  const [deck, setDeck] = useState<DeckCard[]>([])
  const [deckName, setDeckName] = useState('')
  const [deckId, setDeckId] = useState<string | null>(null)

  const [importText, setImportText] = useState('')
  const [showImport, setShowImport] = useState(false)

  const [savedDecks, setSavedDecks] = useState<SavedDeck[]>([])
  const {art: savedArt} = useDeckArt(savedDecks.map(d=>({user_id:d.id,bandai_id:'',confirmed:true,deck_snapshot:{...d,cards:[]}})))
  const [saving, setSaving] = useState(false)
  const [cloudReady, setCloudReady] = useState(false)
  const [localDecks, setLocalDecks] = useState<SavedDeck[]>(() => {
    try {
      const data: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
      return Array.isArray(data) ? data.filter(d => d && typeof d.id === 'string' && typeof d.name === 'string' && typeof d.leader === 'string' && Array.isArray(d.cards)) : []
    } catch { return [] }
  })
  const [leaderPrinting, setLeaderPrinting] = useState<string | undefined>()
  const [format, setFormat] = useState<'standard' | 'extended'>('standard')
  useEffect(() => {
    const header = document.querySelector<HTMLElement>('.header')
    if (!header) return
    const update = () => tabsRef.current?.style.setProperty('--db-sticky-top', `${header.offsetHeight}px`)
    update()
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null
    observer?.observe(header)
    window.addEventListener('resize', update)
    return () => { observer?.disconnect(); window.removeEventListener('resize', update) }
  }, [loading])
  function switchMobileTab(tab: 'cards' | 'deck') {
    setMobileTab(tab)
    const node = tabsRef.current
    if (node && window.matchMedia('(max-width: 850px)').matches) {
      const header = document.querySelector<HTMLElement>('.header')
      const top = header?.offsetHeight ?? 0
      if (node.getBoundingClientRect().top <= top + 2) {
        window.requestAnimationFrame(() => { const layout = node.nextElementSibling; if (layout) window.scrollTo({ top: Math.max(0, window.scrollY + layout.getBoundingClientRect().top - top - node.offsetHeight - 12), behavior: 'auto' }) })
      }
    }
  }

  useEffect(() => {
    if (!userId) return
    let active = true
    listDecks(userId).then(rows => {
      if (active) { setSavedDecks(rows); setCloudReady(true) }
    }).catch(err => {
      if (active) setNotice(`Cloud load failed: ${err.message ?? String(err)}`)
    })
    return () => { active = false }
  }, [userId])


  useEffect(() => {
    let cancelled = false

    Promise.all([loadCatalog(), loadProducts().catch(err => {
      if (!cancelled) setProductError(err.message ?? String(err))
      return { products: [], memberships: [] }
    })])
      .then(([data, productData]) => {
        if (!cancelled) {
          setCatalog(data)
          setProducts(productData.products)
          setMemberships(productData.memberships)
        }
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

  const productsById = useMemo(() => new Map(products.map(p => [p.product_id, p])), [products])
  const productsByCard = useMemo(() => {
    const map = new Map<string, Product[]>()
    for (const membership of memberships) {
      const product = productsById.get(membership.product_id)
      if (!product) continue
      const list = map.get(membership.card_code) ?? []
      list.push(product)
      map.set(membership.card_code, list)
    }
    return map
  }, [memberships, productsById])
  const expansions = useMemo(() => [...new Set([
    ...catalog.flatMap(card => card.set_code ? [card.set_code] : []),
    ...products.flatMap(product => product.product_code ? [product.product_code] : []),
  ])].sort(), [catalog, products])
  const deckCardKey = JSON.stringify([...new Set([leader, ...deck.map(d => d.card_code)].filter(Boolean))].sort())
  useEffect(() => {
    let active = true
    const codes = JSON.parse(deckCardKey) as string[]
    if (!codes.length) { setPrintingsByCard({}); setPrintingError(''); return }
    async function loadPrintings() {
      const map: Record<string, CardPrinting[]> = {}
      for (const code of codes) map[code] = []
      for (let i = 0; i < codes.length; i += 50) {
        for (let offset = 0; ; offset += 500) {
          const { data, error } = await supabase.from('card_printings').select('*')
            .in('card_code', codes.slice(i, i + 50)).order('printing_id').range(offset, offset + 499)
          if (error) throw error
          for (const row of (data ?? []) as CardPrinting[]) map[row.card_code]?.push(row)
          if ((data ?? []).length < 500) break
        }
      }
      if (active) { setPrintingsByCard(map); setPrintingError('') }
    }
    void loadPrintings().catch(err => { if (active) setPrintingError(err.message ?? String(err)) })
    return () => { active = false }
  }, [deckCardKey])
  const hasAlt = (card: Card) => alternatePrintings(card, printingsByCard[card.card_code] ?? []).length > 0

  const filterOptions = useMemo(() => ({
    powers: [...new Set(catalog.map(c=>c.power).filter((v): v is number=>v!==null))].sort((a,b)=>a-b),
    rarities: [...new Set(catalog.flatMap(c=>c.rarity?[c.rarity]:[]))].sort(),
    archetypes: [...new Set(catalog.flatMap(c=>c.card_types ?? []))].sort(),
  }), [catalog])
  const latestSet = expansions.filter(x => /^OP\d+$/.test(x)).sort((a,b) => Number(b.slice(2))-Number(a.slice(2)))[0]
  const hasFilters = Boolean(search.trim() || color || category || expansion || cost || power || counter || rarity || archetype)
  const filteredCards = useMemo(() => {
    const query = search.toLowerCase().trim()
    const productQuery = query.replace(/^(op|st|eb|prb)[ -]+(?=\d)/, '$1')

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
        !card.card_code.toLowerCase().includes(query) &&
        !card.card_types?.some(t => t.toLowerCase().includes(query)) &&
        !(productsByCard.get(card.card_code) ?? []).some(p => p.product_code?.toLowerCase() === productQuery || p.name.toLowerCase().includes(query))
      ) return false

      if (power !== '' && card.power !== Number(power)) return false
      if (counter !== '' && (card.counter ?? 0) !== Number(counter)) return false
      if (rarity && card.rarity !== rarity) return false
      if (archetype && !card.card_types?.includes(archetype)) return false
      if (color && !card.colors.includes(color)) {
        return false
      }

      if (category && card.category !== category) {
        return false
      }

      if (expansion && card.set_code !== expansion && !(productsByCard.get(card.card_code) ?? []).some(p => p.product_code === expansion)) {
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
    cost, power, counter, rarity, archetype, productsByCard,
  ])

  const previewCards = useMemo(() => !hasFilters && !showAll ? (filteredCards.some(c => c.set_code === latestSet) ? filteredCards.filter(c => c.set_code === latestSet) : filteredCards) : filteredCards, [hasFilters, showAll, filteredCards, latestSet])
  const visibleCards = useMemo(() => previewCards.slice(0, visibleCount), [previewCards, visibleCount])
  const resetFilters = () => { setSearch(''); setColor(''); setCategory(''); setExpansion(''); setCost(''); setPower(''); setCounter(''); setRarity(''); setArchetype(''); setShowAll(false) }
  useEffect(() => { setVisibleCount(hasFilters || showAll ? 30 : 10) }, [leader, search, color, category, expansion, cost, power, counter, rarity, archetype, hasFilters, showAll])

  const printingIds = useMemo(() => [...new Set([leaderPrinting, ...deck.flatMap(copyArt)].filter((p): p is string => Boolean(p)))].sort(), [leaderPrinting, deck])
  const printingKey = JSON.stringify(printingIds)
  useEffect(() => {
    const ids = JSON.parse(printingKey) as string[]
    if (!ids.length) return
    let active = true
    supabase.from('card_printings').select('printing_id,thumbnail_storage_path,image_storage_path').in('printing_id', ids).then(({data,error}) => {
      if (!active || error || !data) return
      setArtPaths(prev => ({...prev, ...Object.fromEntries(data.flatMap(p => { const paths = [p.thumbnail_storage_path, p.image_storage_path].filter((v): v is string => Boolean(v)); return paths.length ? [[p.printing_id,paths]] : [] }))}))
    })
    return () => { active = false }
  }, [printingKey])

  useEffect(() => {
    if (!artCard) return
    let active = true
    setArtLoading(true); setArtError(''); setArtOptions([])
    supabase.from('card_printings').select('*').eq('card_code', artCard.card_code).order('is_default', {ascending:false}).order('printing_id').then(({data,error}) => {
      if (!active) return
      if (error) setArtError(error.message)
      else setArtOptions((data ?? []) as CardPrinting[])
      setArtLoading(false)
    })
    return () => { active = false }
  }, [artCard])

  function imageDetails(card: Card, printingId?: string, printing?: CardPrinting, full = false): CardPreview {
    const chosen = printing ?? (printingId ? (printingsByCard[card.card_code] ?? []).find(p => p.printing_id === printingId) : undefined)
    const raw = chosen ? [chosen.thumbnail_storage_path, chosen.image_storage_path] : printingId ? (artPaths[printingId] ?? []) : [card.thumbnail_storage_path, card.image_storage_path]
    // The existing artPaths cache is thumbnail-first; reverse it for large previews.
    const paths = [...new Set((full ? [...raw].reverse() : raw).filter((v): v is string => Boolean(v)))]
    return { card, paths, artwork: chosen?.printing_name ?? printingId }
  }

  function renderImage(card: Card, printingId?: string, printing?: CardPrinting, lazy = true) {
    const preview = imageDetails(card, printingId, printing)
    return <ReliableCardImage key={JSON.stringify(preview.paths)} card={card} paths={preview.paths} lazy={lazy}/>
  }

  function previewHandlers(card: Card, side: 'left' | 'right', printingId?: string, printing?: CardPrinting) {
    const preview = () => imageDetails(card, printingId, printing, true)
    return {
      onPointerEnter: (e: PointerEvent<HTMLButtonElement>) => {
        if (e.pointerType === 'mouse' && window.matchMedia('(hover: hover) and (pointer: fine)').matches) setHoverCard({ preview: preview(), side })
      },
      onPointerLeave: () => setHoverCard(null),
      onFocus: () => { if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) setHoverCard({ preview: preview(), side }) },
      onBlur: () => setHoverCard(null),
      onClick: () => { setHoverCard(null); setFullscreenCard(preview()) },
    }
  }

  function chooseLeader(card: Card) {
    if (
      deck.length &&
      !window.confirm('Changing Leader will clear your deck. Continue?')
    ) return

    setLeader(card.card_code)
    setLeaderPrinting(undefined)
    setDeck([])
    const normalized = search.trim().toUpperCase().replace(/^(OP|ST|EB|PRB)[ -]+(?=\d)/, '$1')
    const product = expansion || (expansions.includes(normalized) ? normalized : '')
    resetFilters()
    if (product) setExpansion(product)
    setNotice('')
  }

  function addCard(card: Card, artwork?: string | null) {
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

      if (entry && entry.quantity >= copyLimit(card)) {
        return previous
      }

      if (entry) {
        return previous.map(item =>
          item.card_code === card.card_code
            ? withCopyArt(item, [...copyArt(item), artwork === undefined ? (copyArt(item)[0] ?? null) : artwork])
            : item
        )
      }

      return [
        ...previous,
        {
          card_code: card.card_code,
          quantity: 1,
          ...(artwork ? {printing_id:artwork} : {}),
        },
      ]
    })
  }

  function removeCard(code: string, artwork?: string | null) {
    setDeck(previous => previous.map(entry => {
      if (entry.card_code !== code) return entry
      const arts = copyArt(entry)
      const index = artwork === undefined ? arts.length - 1 : arts.lastIndexOf(artwork)
      if (index < 0) return entry
      arts.splice(index, 1)
      return withCopyArt(entry, arts)
    }).filter(entry => entry.quantity > 0))
  }

  function openArtwork(card: Card, from: string | null = null) {
    setArtFrom(from)
    setArtCount(1)
    setArtCard(card)
  }

  function selectArtwork(printingId?: string) {
    if (!artCard) return
    if (artCard.card_code === leader) setLeaderPrinting(printingId)
    else setDeck(prev => prev.map(entry => entry.card_code === artCard.card_code
      ? changeArt(entry, artFrom, printingId ?? null, artCount) : entry))
    setArtCard(null)
    setHoverCard(null)
  }

  async function uniqueName(name:string, exclude?:string|null) {
    if (!userId) return null
    const base=name.trim(); if(!base || base.length>100) return null
    const latest=await listDecks(userId)
    const names=new Set(latest.filter(d=>d.id!==exclude).map(d=>d.name.trim().toLowerCase()))
    if(!names.has(base.toLowerCase()))return base
    const stem=base.replace(/\s*\(v\d+\)$/i,'');let version=2;let proposed=''
    do {const suffix=` (v${version++})`;proposed=stem.slice(0,100-suffix.length)+suffix} while(names.has(proposed.toLowerCase()))
    return window.confirm(`Esiste già un mazzo con questo nome. Salvare come "${proposed}"?`)?proposed:null
  }
  async function saveDeck(asNew = false) {
    if (!userId || !cloudReady || saving || (adminEditing && (asNew || !deckId))) return
    if (!leader || !deckName.trim() || deckName.trim().length > 100) {
      setNotice('Select a Leader and enter a deck name (1–100 characters).')
      return
    }
    setSaving(true)
    try {
      const name=await uniqueName(deckName,asNew?null:deckId);if(!name)return
      const saved = await writeDeck(userId, {
        id: asNew ? crypto.randomUUID() : deckId ?? crypto.randomUUID(),
        name, leader, cards: deck,
        leader_printing_id: leaderPrinting,
        format, updated_at: new Date().toISOString(),
      }, !asNew && Boolean(deckId))
      setSavedDecks(previous => [saved, ...previous.filter(d => d.id !== saved.id)])
      setDeckId(saved.id)
      setDeckName(saved.name)
      setNotice('Deck saved online. Available on all your devices.')
    } catch (err) {
      setNotice(`Save failed: ${err instanceof Error ? err.message : String(err)}. Complete your Player Area profile if needed.`)
    } finally { setSaving(false) }
  }

  async function migrateLocalDecks() {
    if (adminEditing || !userId || !cloudReady || saving || !localDecks.length) return
    if (!window.confirm('Import these browser-local decks into your current account and remove their local copies after successful import? Continue only if they belong to you.')) return
    setSaving(true)
    let count = 0
    try {
      for (const local of localDecks) {
        const saved = await writeDeck(userId, local, false, true)
        setSavedDecks(previous => [saved, ...previous.filter(d => d.id !== saved.id)])
        // Remove only the exact local snapshot confirmed by the cloud write
        // (or an existing cloud deck with the same ID in this account).
        // Re-read storage so unrelated entries are never discarded.
        const raw = localStorage.getItem(STORAGE_KEY)
        if (raw !== null) {
          const current: unknown = JSON.parse(raw)
          if (!Array.isArray(current)) throw new Error('Unexpected local deck storage format; no local data removed.')
          const remaining = current.filter(entry => JSON.stringify(entry) !== JSON.stringify(local))
          if (remaining.length !== current.length) {
            if (remaining.length === 0) localStorage.removeItem(STORAGE_KEY)
            else localStorage.setItem(STORAGE_KEY, JSON.stringify(remaining))
          }
          if (remaining.some(entry => entry && entry.id === local.id)) {
            throw new Error('A local deck changed during import; its local copy was retained.')
          }
        }
        setLocalDecks(previous => previous.filter(d => d.id !== local.id))
        count++
      }
      setNotice(`${count} local decks imported online and removed from this browser.`)
    } catch (err) {
      setNotice(`Completed ${count} local deck transfers. Migration stopped: ${err instanceof Error ? err.message : String(err)}. Unfinished local decks were retained; you can retry safely.`)
    } finally { setSaving(false) }
  }

  function openDeck(saved: SavedDeck) {
    setDeckId(saved.id)
    setDeckName(saved.name)
    setLeader(saved.leader)
    setLeaderPrinting(saved.leader_printing_id)
    setFormat(saved.format ?? 'standard')
    setDeck(saved.cards)
    resetFilters()
    setNotice('Deck loaded.')
    setMobileTab('deck')
  }

  function newDeck() {
    setDeckId(null)
    setDeckName('')
    setLeader('')
    setLeaderPrinting(undefined)
    setFormat('standard')
    setDeck([])
    resetFilters()
    setNotice('')
    setMobileTab('cards')
  }

  async function duplicateDeck(saved: SavedDeck) {
    if (adminEditing || !userId || !cloudReady || saving) return
    setSaving(true)
    try {
      const name=await uniqueName(saved.name);if(!name)return
      const copy = await writeDeck(userId, {
        ...saved, id: crypto.randomUUID(),
        name,
        updated_at: new Date().toISOString(),
      }, false)
      setSavedDecks(previous => [copy, ...previous])
      setNotice('Deck copied online.')
    } catch (err) { setNotice(`Copy failed: ${err instanceof Error ? err.message : String(err)}`) }
    finally { setSaving(false) }
  }

  async function deleteDeck(id: string) {
    if (!userId || !cloudReady || saving || !window.confirm('Delete this saved deck from your account?')) return
    setSaving(true)
    try {
      await removeSavedDeck(userId, id)
      setSavedDecks(previous => previous.filter(item => item.id !== id))
      if (deckId === id) newDeck()
      setNotice('Deck deleted online.')
    } catch (err) { setNotice(`Delete failed: ${err instanceof Error ? err.message : String(err)}`) }
    finally { setSaving(false) }
  }

  function importDeck() {
    try {
      const result = parseDecklist(
        importText,
        catalog
      )

      setLeader(result.leader)
      setLeaderPrinting(undefined)
      setFormat('standard')
      setDeck(result.cards)
      setDeckId(null)
      setDeckName('')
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

        return card?.cost != null && (costValue === 10 ? card.cost >= 10 : card.cost === costValue)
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

      {!userId && <div className="db-notice">Sign in with Google in Player Area to save decks online.</div>}
      {userId && !cloudReady && <div className="db-notice">Cloud decks not ready. If loading fails, reload the page.</div>}
      {!adminEditing && userId && localDecks.length > 0 && (
        <div className="panel db-import">
          <p>{localDecks.length} legacy decks found in this browser.</p>
          <button className="button button-outline" disabled={saving || !cloudReady} onClick={() => void migrateLocalDecks()}>Import local decks to my account</button>
        </div>
      )}

      {showImport && (
        <div className="panel db-import">
          <div className="db-library-header"><h3>IMPORT FROM SIMULATOR</h3><button className="db-close" aria-label="Close import" onClick={() => setShowImport(false)}><X size={22}/></button></div>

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

      {productError && <div className="db-notice">Product associations unavailable: {productError}. Original set search remains available.</div>}
      {!productError && !memberships.length && <div className="db-notice">Product associations are not yet synchronized.</div>}
      {printingError && <div className="db-notice">Could not load alternate versions: {printingError}</div>}
      {notice && (
        <div className="db-notice" role="status">
          {notice}
        </div>
      )}

      <div ref={tabsRef} className="db-mobile-tabs" role="group" aria-label="Deck builder view">
        <button aria-pressed={mobileTab === 'cards'} onClick={() => switchMobileTab('cards')}>Cards</button>
        <button aria-pressed={mobileTab === 'deck'} onClick={() => switchMobileTab('deck')}>Deck · {totalCards}/50</button>
      </div>
      <div className={`db-layout db-view-${mobileTab}`}>
        <div className="panel db-library">
          <div className="db-library-header">
            <h3>
              {leader ? 'CARD LIBRARY' : 'SELECT YOUR LEADER'}
            </h3>

            <span>{!hasFilters && !showAll ? `${previewCards.some(c => c.set_code === latestSet) ? latestSet : "Preview"} · ${visibleCards.length} cards` : `${filteredCards.length} cards`}</span>
          </div>

          <div className="db-search">
            <Search size={18} />

            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search name, code, archetype or set..."
            />
          </div>

          <button type="button" className="db-mobile-filter-toggle" aria-expanded={filtersOpen} aria-controls="db-card-filters" onClick={() => setFiltersOpen(v => !v)}>{filtersOpen ? "Hide filters" : "Filters"}{hasFilters ? " · Active" : ""}</button>
          <div id="db-card-filters" className={`db-filters ${filtersOpen ? "db-filters-open" : ""}`}>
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
            <select aria-label="Power" value={power} onChange={e=>setPower(e.target.value)}><option value="">All Power</option>{filterOptions.powers.map(v=><option key={v} value={v}>{v}</option>)}</select>
            <select aria-label="Counter" value={counter} onChange={e=>setCounter(e.target.value)}><option value="">All Counter</option>{[0,1000,2000].map(v=><option key={v} value={v}>{v}</option>)}</select>
            <select aria-label="Rarity" value={rarity} onChange={e=>setRarity(e.target.value)}><option value="">All Rarities</option>{filterOptions.rarities.map(v=><option key={v}>{v}</option>)}</select>
            <select aria-label="Archetype" value={archetype} onChange={e=>setArchetype(e.target.value)}><option value="">All Archetypes</option>{filterOptions.archetypes.map(v=><option key={v}>{v}</option>)}</select>
            <button className="button button-outline" onClick={resetFilters}>Clear filters</button>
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
                    {...previewHandlers(card, 'right')}
                    aria-label={`Ingrandisci ${card.name}`}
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

                  {!leader && <button type="button" className="db-select-leader" onClick={() => chooseLeader(card)}>Select Leader</button>}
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
                        disabled={quantity >= copyLimit(card) || totalCards >= 50}
                      >
                        <Plus size={16} />
                      </button>
                    </div>
                  )}
                </article>
              )
            })}
          </div>

          {previewCards.length === 0 && (
            <p>No matching {leader ? "cards" : "leaders"} found. {!leader && "Choose a Leader first to browse compatible cards."}</p>
          )}

          {(visibleCount < previewCards.length || (!showAll && !hasFilters)) && (
            <button
              className="button button-outline db-load-more"
              onClick={() => { if (!hasFilters && !showAll) setShowAll(true); else setVisibleCount(n => n + 30) }}
            >
              {!hasFilters && !showAll ? "Show all compatible cards" : "Load More Cards"}
            </button>
          )}
        </div>

        <aside className="db-sidebar">
          <div className="panel db-current-deck">
            <div className="db-deck-picker">
              <VisualPicker value={deckId??''} disabled={saving} placeholder="Seleziona decklist" onChange={v=>{const found=savedDecks.find(d=>d.id===v);if(found)openDeck(found);else newDeck()}} options={[{id:'',label:'Nuovo mazzo',content:<span>＋ Nuovo mazzo</span>},...savedDecks.map(d=>({id:d.id,label:`${d.name} ${cardsByCode.get(d.leader)?.name??d.leader}`,content:<span className="rr-picker-deck"><LeaderVisual deck={d} art={savedArt}/><span className="rr-picker-copy"><strong>{d.name}</strong><small>{cardsByCode.get(d.leader)?.name??d.leader}</small></span></span>}))]}/>
            <input
              className="db-deck-name"
              aria-label="Deck name" placeholder="Nome decklist (obbligatorio)" maxLength={100} required
              value={deckName}
              onChange={e => setDeckName(e.target.value)}
            />
            </div>
                  <div className="db-toolbar">
        <button
          className="button button-primary"
          disabled={saving}
          onClick={newDeck}
        >
          <Plus size={17} /> New Deck
        </button>

        <button className="button button-outline db-clear-deck" disabled={(!leader && !deck.length) || saving} onClick={() => {
          if (!window.confirm('Clear the entire deck, including the Leader? Your saved online deck will not be deleted.')) return
          setLeader('')
          setLeaderPrinting(undefined)
          setDeck([])
          setArtCard(null)
          setShowImport(false)
          resetFilters()
          setMobileTab('cards')
          setNotice('Deck cleared. Your saved online deck is unchanged until you save again.')
        }}><Trash2 size={17}/> Clear Deck</button>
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
          onClick={() => void saveDeck()}
          disabled={!leader || !deckName.trim() || !userId || !cloudReady || saving || (adminEditing&&!deckId)}
        >
          <Save size={17} /> {saving ? 'Saving...' : deckId ? 'Update Deck' : 'Save Deck'}
        </button>
      </div>

            {deckId && userId && <div className="db-toolbar"><button className="button button-outline" disabled={adminEditing || saving || !cloudReady} onClick={()=>void saveDeck(true)}>Save as New</button><button className="button button-outline" disabled={saving} onClick={()=>void deleteDeck(deckId)}>Delete</button></div>}
            <label className="db-format">Format <select value={format} onChange={e=>setFormat(e.target.value as 'standard'|'extended')}><option value="standard">Standard</option><option value="extended">Extended</option></select></label>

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

          <details className="db-mobile-analytics" open>
          <summary>Deck statistics</summary>
          <div className="db-analytics">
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

                  <small>{item.cost === 10 ? "10+" : item.cost}</small>
                </div>
              ))}
            </div>
            <div className="db-stat-groups">
              <div><strong>Average cost</strong><p>{totalCards ? (deck.reduce((sum,e)=>sum+(cardsByCode.get(e.card_code)?.cost ?? 0)*e.quantity,0)/totalCards).toFixed(1) : '—'}</p></div>
              <div><strong>Types</strong>{['Character','Event','Stage'].map(v=><p key={v}>{deck.filter(e=>cardsByCode.get(e.card_code)?.category.toLowerCase()===v.toLowerCase()).reduce((n,e)=>n+e.quantity,0)} {v}</p>)}</div>
              <div><strong>Counter</strong>{[1000,2000,0].map(v=><p key={v}>{deck.filter(e=>(cardsByCode.get(e.card_code)?.counter ?? 0)===v).reduce((n,e)=>n+e.quantity,0)} · {v || 'No counter'}</p>)}</div>
              <div><strong>Colors</strong>{COLORS.map(v=>({v,n:deck.filter(e=>cardsByCode.get(e.card_code)?.colors.includes(v)).reduce((n,e)=>n+e.quantity,0)})).filter(x=>x.n).map(x=><p key={x.v}>{x.n} {x.v}</p>)}</div>
              <div><strong>Archetypes</strong>{Object.entries(deck.reduce<Record<string,number>>((acc,e)=>{ for(const t of new Set(cardsByCode.get(e.card_code)?.card_types ?? [])) acc[t]=(acc[t]??0)+e.quantity; return acc },{})).sort((a,b)=>b[1]-a[1]).map(([t,n])=><p key={t}>{n} {t}</p>)}</div>
            </div>
          </div>

            </details>
            <div className="db-real-deck-notice">
              <strong>AIUTACI A MIGLIORARE LA RED ROC LEAGUE</strong>
              <p>Inserisci esattamente le carte del tuo mazzo reale, comprese le versioni Alternate Art che utilizzi. Ci aiuterai a migliorare lo streaming e le statistiche di fine giornata. Grazie per la collaborazione! ❤️</p>
            </div>
            <div className="db-deck-board">
            {selectedLeader ? (
              <div className="db-deck-section db-leader-column"><h3>LEADER</h3><div className="db-visual-grid"><article className="db-stack"><button type="button" className="db-stack-image db-preview-button" aria-label={`Ingrandisci ${selectedLeader.name}`} {...previewHandlers(selectedLeader, 'left', leaderPrinting)}>{renderImage(selectedLeader, leaderPrinting)}</button>{<button className="db-art-btn db-leader-alt" onClick={()=>openArtwork(selectedLeader)}><Images size={15}/> Choose Alt Version</button>}<button className="db-change-leader" onClick={()=>{ if(deck.length && !window.confirm('Clear deck and change Leader?')) return; setLeader(''); setLeaderPrinting(undefined); setDeck([]); resetFilters(); setMobileTab('cards') }}>Change Leader</button></article></div></div>
            ) : <p>Select your Leader to begin.</p>}
            <div className="db-main-column">
            <div className="db-deck-section"><h3>MAIN DECK · {totalCards}</h3><div className="db-visual-grid">
            {['Character','Event','Stage','Other'].flatMap(type=>{
              const entries=deck.filter(e=>{const cat=cardsByCode.get(e.card_code)?.category.toLowerCase(); return type==='Other' ? !['character','event','stage'].includes(cat ?? '') : cat===type.toLowerCase()}).sort((a,b)=>(cardsByCode.get(a.card_code)?.cost ?? 0)-(cardsByCode.get(b.card_code)?.cost ?? 0)||a.card_code.localeCompare(b.card_code))
              if (!entries.length) return []
              return entries.flatMap(artGroups).map(entry=>{const card=cardsByCode.get(entry.card_code); if(!card) return <div key={`${entry.card_code}:${entry.printing_id ?? "default"}`}>{entry.card_code} ×{entry.quantity}</div>; return <article className="db-stack" key={`${entry.card_code}:${entry.printing_id ?? "default"}`}><button type="button" className="db-stack-image db-preview-button" aria-label={`Ingrandisci ${card.name}`} {...previewHandlers(card, 'left', entry.printing_id)} style={{boxShadow: Array.from({length:Math.min(entry.quantity-1,3)},(_,i)=>`${(i+1)*3}px ${(i+1)*4}px 0 #281c1c, ${(i+1)*3+1}px ${(i+1)*4+1}px 0 #634444`).join(', ') || 'none'}}>{renderImage(card,entry.printing_id)}<span className="db-card-count">×{entry.quantity}</span></button><div className="db-card-controls"><button aria-label="Remove copy" onClick={()=>removeCard(entry.card_code, entry.printing_id ?? null)}><Minus size={14}/></button><span>{entry.quantity}</span><button aria-label="Add copy" disabled={(deck.find(e=>e.card_code===entry.card_code)?.quantity ?? 0)>=copyLimit(card)||totalCards>=50} onClick={()=>addCard(card, entry.printing_id ?? null)}><Plus size={14}/></button></div>{hasAlt(card) && <button className="db-art-btn db-card-alt" aria-label={`Choose alternate version of ${card.name}`} onClick={()=>openArtwork(card, entry.printing_id ?? null)}><Images size={13}/> ALT</button>}</article>})
            })}
            </div></div>

            </div>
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

          <div className="panel db-saved">
            <h3>MY DECKLISTS</h3>

            <small>{userId ? "Saved online in your account." : "Sign in to access your saved decks."}</small>

            {savedDecks.length === 0 && (
              <p>No saved decks yet.</p>
            )}

            {savedDecks.map(saved => (
              <div
                className="db-saved-row"
                key={saved.id}
              >
                <button disabled={saving} onClick={() => openDeck(saved)}>
                  <strong>{saved.name}</strong>
                  <small>{saved.leader}</small>
                </button>

                <button
                  aria-label="Duplicate deck"
                  disabled={saving}
                  onClick={() => void duplicateDeck(saved)}
                >
                  <Copy size={16} />
                </button>

                <button
                  aria-label="Delete deck"
                  disabled={saving}
                  onClick={() => void deleteDeck(saved.id)}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
        </aside>
      </div>
      {hoverCard && !fullscreenCard && <aside className={`db-hover-preview db-hover-${hoverCard.side}`} aria-hidden="true">
        <div className="db-hover-image"><ReliableCardImage key={JSON.stringify(hoverCard.preview.paths)} card={hoverCard.preview.card} paths={hoverCard.preview.paths}/></div>
        <strong>{hoverCard.preview.card.name}</strong><small>{hoverCard.preview.card.card_code} · Click per ingrandire</small>
      </aside>}
      {fullscreenCard && <FullscreenCard preview={fullscreenCard} onClose={() => { setFullscreenCard(null); setHoverCard(null) }}/>}
      {artCard && <div className="db-art-overlay" onClick={()=>setArtCard(null)}>
        <section role="dialog" aria-modal="true" aria-label="Choose artwork" className="panel db-art-modal" onClick={e=>e.stopPropagation()}>
          <div className="db-library-header"><h3>{artCard.name} · Choose Alt Version</h3><button className="button button-outline" onClick={()=>setArtCard(null)}>Close</button></div>
          {artCard.card_code === leader ? <p>Scegli la versione del Leader.</p> : <div className="db-art-quantity"><label>Copie da modificare <select value={artCount} onChange={e=>setArtCount(Number(e.target.value))}>{Array.from({length: (deck.find(e=>e.card_code===artCard.card_code) ? copyArt(deck.find(e=>e.card_code===artCard.card_code)!).filter(id=>id===artFrom).length : 0)},(_,i)=><option key={i+1} value={i+1}>{i+1}</option>)}</select></label><p>Seleziona la nuova versione: le altre copie rimarranno invariate.</p></div>}
          {artLoading && <p>Loading artworks...</p>}{artError && <p>{artError}</p>}
          {!artLoading && !artError && !alternatePrintings(artCard, artOptions).length && <p>No alternate artwork with an available storage path is currently registered for this card.</p>}
          <div className="db-card-grid">
            <div className="db-art-choice db-art-choice-view">
              <button type="button" className="db-card-image" aria-label={`Ingrandisci ${artCard.name} Default`} {...previewHandlers(artCard, 'right')}>{renderImage(artCard)}</button>
              <button type="button" className="db-select-leader" onClick={()=>{selectArtwork()}}>Select Default</button>
            </div>
            {alternatePrintings(artCard, artOptions).map(p=><div className="db-art-choice db-art-choice-view" key={p.printing_id}>
              <button type="button" className="db-card-image" aria-label={`Ingrandisci ${artCard.name} ${p.printing_name || p.printing_id}`} {...previewHandlers(artCard, 'right', undefined, p)}>{renderImage(artCard,undefined,p)}</button>
              <button type="button" className="db-select-leader" onClick={()=>{const paths=[p.thumbnail_storage_path,p.image_storage_path].filter((v): v is string=>Boolean(v));if(paths.length)setArtPaths(prev=>({...prev,[p.printing_id]:paths}));selectArtwork(p.printing_id)}}>Select {p.printing_name||p.artwork_type}</button>
            </div>)}
          </div>
        </section>
      </div>}
    </section>
  )
}

export default DeckBuilder
