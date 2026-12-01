
import { supabase } from './supabase'

export type TournamentStatus =
  | 'scheduled'
  | 'registration'
  | 'registration_closed'
  | 'ongoing'
  | 'completed'
  | 'cancelled'

export type Tournament = {
  season_id: string
  season_name: string
  tournament_id: string
  week_number: number
  name: string
  tournament_date: string
  tournament_type: 'tuesday' | 'saturday' | 'standalone' | 'test'
  status: TournamentStatus
  meeting_time: string | null
  start_time: string | null
  entry_fee: number
  venue_name: string
  venue_address: string
  maps_url: string | null
  youtube_url: string | null
  youtube_live_url: string | null
  twitch_live_url: string | null
  youtube_replay_url: string | null
  decklists_url: string | null
  metareport_url: string | null
  bandai_url?: string | null
  date_tbd?: boolean
  event_warning?: string | null
  registration_is_open: boolean
}

export type LeagueSettings = {
  whatsapp_url: string
  youtube_url: string
  twitch_url: string
  venue_name: string
  venue_address: string
  maps_url: string
}

export type SeasonFinaleData = {
  id: string
  season_id: string
  name: string
  subtitle: string
  slogan: string
  event_date: string | null
  meeting_time: string | null
  start_time: string | null
  entry_fee: number | null
  minimum_players: number | null
  prize_description: string
  status: TournamentStatus
  is_confirmed: boolean
}

export const officialLinks: LeagueSettings = {
  whatsapp_url:
    'https://chat.whatsapp.com/KyiUzZ4AKvy4mZF1v0WxjV?s=sw&p=a&mlu=4&ilr=4',
  youtube_url:
    'https://www.youtube.com/@redrocteam',
  twitch_url:
    'https://www.twitch.tv/redrocteam',
  venue_name:
    'La Rocca del Wargaming',
  venue_address:
    'Corso del Guercino, 61a, 44042 Cento FE',
  maps_url:
    'https://www.google.com/maps/place//data=!4m2!3m1!1s0x477fc98d766d52e3:0x3e2f37732320ad6f',
}

export const tournamentStatuses: Record<
  TournamentStatus,
  { label: string; color: string }
> = {
  scheduled: {
    label: 'Registration Opening Soon',
    color: 'soon',
  },
  registration: {
    label: 'Open Registration',
    color: 'open',
  },
  registration_closed: {
    label: 'Registration Closed',
    color: 'closed',
  },
  ongoing: {
    label: 'Tournament Live',
    color: 'live',
  },
  completed: {
    label: 'Tournament Completed',
    color: 'completed',
  },
  cancelled: {
    label: 'Tournament Cancelled',
    color: 'cancelled',
  },
}

export function formatTournamentDate(date: string) {
  return new Date(`${date}T12:00:00`).toLocaleDateString(
    'it-IT',
    {
      weekday: 'long',
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    }
  )
}

export function formatTournamentTime(
  time: string | null
) {
  return time ? time.slice(0, 5) : 'TBA'
}

export function getTournamentTitle(
  tournament: Tournament
) {
  return tournament.tournament_type === 'tuesday'
    ? 'TUESDAY STORE TOURNAMENT'
    : 'SATURDAY STORE TOURNAMENT'
}

export function getTournamentWeek(
  tournament: Tournament
) {
  return String(tournament.week_number).padStart(2, '0')
}

export function todayInRome() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Rome',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())

  const get = (type: string) =>
    parts.find(p => p.type === type)?.value ?? ''

  return `${get('year')}-${get('month')}-${get('day')}`
}

export function getNextTournament(
  tournaments: Tournament[]
) {
  return [...tournaments]
    .sort((a, b) =>
      a.tournament_date.localeCompare(b.tournament_date)
    )
    .find(event =>
      !event.date_tbd && event.tournament_date >= todayInRome() &&
      event.status !== 'completed' &&
      event.status !== 'cancelled'
    )
}

export async function loadTournamentPlatform(
  seasonId: string
) {
  const [calendar, settings, finale] =
    await Promise.all([
      supabase
        .from('v_public_calendar')
        .select('*')
        .eq('season_id', seasonId)
        .order('tournament_date'),

      supabase
        .from('league_settings')
        .select('*')
        .eq('id', 1)
        .single(),

      supabase
        .from('season_finales')
        .select('*')
        .eq('season_id', seasonId)
        .maybeSingle(),
    ])

  if (calendar.error) throw calendar.error
  if (settings.error) throw settings.error
  if (finale.error) throw finale.error

  return {
    tournaments: (calendar.data ?? []) as Tournament[],
    settings: settings.data as LeagueSettings,
    finale: finale.data as SeasonFinaleData | null,
  }
}
