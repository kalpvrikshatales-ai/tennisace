import GuideLayout, { guideMeta } from '../GuideLayout'
const TITLE = 'How to Find a Tennis Partner Near You'
const DESC = 'A practical guide to finding a tennis hitting partner at your level: where to look, what to put on your profile, and how to invite someone.'
export const metadata = guideMeta('find-a-tennis-partner', TITLE, DESC)
export default function Page() {
  return <GuideLayout path="find-a-tennis-partner" title={TITLE} intro={DESC} sections={[
    { h: 'Know what you are looking for', p: ['Decide whether you want a regular hitting partner, practice matches, or a doubles team. Being specific makes it easier to find the right person and easier for them to say yes.', 'Think about your level, how often you can play, and which days and times work. These three details do most of the matching work.'] },
    { h: 'Be honest about your level', p: ['Playing someone far above or below your level is frustrating for both of you. If you are unsure, choose the lower level; it is more fun to be slightly ahead than constantly chasing.', 'Our guide to tennis levels explains the usual beginner, intermediate, advanced and competitive bands.'] },
    { h: 'Build a profile people say yes to', p: ['Add a clear photo, a one-line bio, your area and the days you are free. Profiles with photos and a short video of you playing get more invites because the other person can see how you hit before meeting.', 'Mention your preferred surface and whether you play singles, doubles or both.'] },
    { h: 'Send a friendly, specific invite', p: ['Mention a day, a rough time and an area, for example a weekend morning near you. A specific invite is easier to accept than a vague “want to play sometime?”.', 'Once your invite is accepted you can chat in TennisAce to agree a court and time.'] },
    { h: 'Stay safe when meeting someone new', p: ['Meet at a public court or club the first time, tell a friend where you are going, and keep contact inside the app until you are comfortable. You can report or block anyone from their profile.'] },
    { h: 'Keep the partnership going', p: ['If a session goes well, suggest a regular slot. A fixed weekly time is the easiest way to keep a hitting partnership alive.'] },
  ]} />
}
