import GuideLayout, { guideMeta } from '../GuideLayout'
const TITLE = 'How to Choose a Tennis Coach'
const DESC = 'What to look for in a tennis coach, what to ask before your first lesson, and how to tell whether a coach is right for your goals and level.'
export const metadata = guideMeta('choose-a-tennis-coach', TITLE, DESC)
export default function Page() {
  return <GuideLayout path="choose-a-tennis-coach" title={TITLE} intro={DESC} sections={[
    { h: 'Start with your goal', p: ['Are you learning the basics, fixing a stroke, getting match-ready, or staying fit? A good coach for a beginner is not always the right coach for a competitive junior or a returning adult player.'] },
    { h: 'Match the coach to your level and age', p: ['Ask whether the coach regularly works with players like you: adult beginners, juniors, or advanced players. Experience with your group matters more than a long list of titles.'] },
    { h: 'Questions to ask before booking', p: ['How long are sessions and how many players are on court? Where do they teach and on which surface? What is their cancellation policy? Can you do a trial session first?', 'Agree the fee, court costs and schedule up front so there are no surprises.'] },
    { h: 'Watch how they teach', p: ['A good coach explains clearly, gives you a small number of things to work on, and adjusts to how you learn. After a trial session you should leave knowing what to practise.'] },
    { h: 'Check credentials and feedback', p: ['Ask about their coaching background and any certifications, and talk to current students if you can. Photos or videos of their sessions on their profile can also show their style.'] },
    { h: 'Combine lessons with hitting partners', p: ['Lessons teach technique; regular hitting with a partner is where it becomes habit. Many players take one lesson a week and play with a partner on other days.'] },
  ]} />
}
