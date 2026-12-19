import GuideLayout, { guideMeta } from '../GuideLayout'
const TITLE = 'Tennis Levels Explained: Beginner to Competitive'
const DESC = 'How to judge your tennis level honestly, with simple descriptions of beginner, intermediate, advanced and competitive players.'
export const metadata = guideMeta('tennis-levels-explained', TITLE, DESC)
export default function Page() {
  return <GuideLayout path="tennis-levels-explained" title={TITLE} intro={DESC} sections={[
    { h: 'Why your level matters', p: ['Most good hitting sessions happen between players of a similar level, so rating yourself honestly leads to better matches and more fun for both people.'] },
    { h: 'Beginner', p: ['You are learning the basic strokes and the rules. Rallies are short, and getting the ball in play consistently is the main challenge. Serves may be underarm or still developing.'] },
    { h: 'Intermediate', p: ['You can sustain rallies from the baseline, serve with reasonable consistency and keep score in a match. You are working on depth, spin and movement, and you still make unforced errors under pressure.'] },
    { h: 'Advanced', p: ['You hit with control and pace on both wings, have a reliable serve, and use tactics such as changing direction and approaching the net. Most of your points are won by decisions, not by the opponent’s mistakes.'] },
    { h: 'Competitive', p: ['You play regular tournaments or league matches, train with structure, and have strong fitness and match toughness. Your game plan adapts to the opponent.'] },
    { h: 'If you are between levels', p: ['Choose the lower one on your profile and move up after a few sessions. Partners tend to prefer being pleasantly surprised to being outplayed by someone who rated themselves too low.'] },
  ]} />
}
