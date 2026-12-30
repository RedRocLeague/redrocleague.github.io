export type AdminEventGroupKey = 'ongoing' | 'upcoming' | 'recovery' | 'completed'
type EventLike = { id: string; name: string; status: string; tournament_date: string | null; date_tbd?: boolean | null }

export function groupAdminEvents<T extends EventLike>(events: readonly T[], today: string): Record<AdminEventGroupKey,T[]> {
  const groups: Record<AdminEventGroupKey,T[]> = { ongoing: [], upcoming: [], recovery: [], completed: [] }
  for(const event of events){
    const status = event.status
    if(status === 'completed' || status === 'cancelled') groups.completed.push(event)
    else if(status === 'ongoing') groups.ongoing.push(event)
    else if(event.date_tbd || !event.tournament_date || event.tournament_date < today) groups.recovery.push(event)
    else groups.upcoming.push(event)
  }
  const byDate = (a:T,b:T) => (a.tournament_date || '9999-12-31').localeCompare(b.tournament_date || '9999-12-31') || a.name.localeCompare(b.name) || a.id.localeCompare(b.id)
  groups.ongoing.sort(byDate)
  groups.upcoming.sort(byDate)
  groups.recovery.sort((a,b)=>Number(Boolean(a.date_tbd || !a.tournament_date))-Number(Boolean(b.date_tbd || !b.tournament_date)) || byDate(a,b))
  groups.completed.sort((a,b)=>-byDate(a,b))
  return groups
}
