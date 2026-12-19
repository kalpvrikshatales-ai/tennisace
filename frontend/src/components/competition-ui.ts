export const FORMAT_INFO: Record<string, { icon: string; label: string; blurb: string }> = {
  ladder:   { icon: '🪜', label: 'Ladder',   blurb: 'Always on. Challenge anyone in the group, win matches and climb the table. Great for clubs and friend groups.' },
  league:   { icon: '🔁', label: 'League',   blurb: 'Everyone plays everyone once. Three points for a win, and the points table decides the champion.' },
  knockout: { icon: '🏆', label: 'Knockout', blurb: 'A single-elimination bracket seeded by rating. Winners advance, one champion.' },
}

export const STATUS_LABEL: Record<string, string> = { open: 'Open to join', active: 'Live', completed: 'Finished', cancelled: 'Cancelled' }
