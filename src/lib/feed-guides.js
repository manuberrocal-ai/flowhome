// Editorial editions, not store listings. Use the day of the verified release,
// never the build clock. Keep the canonical path as the reader's stable GUID.
const decemberGuides = [
  {
    link: '/compare/eufy-security-indoor-cam-c120-vs-tapo-c120-security-camera/',
    title: 'Two C120 cameras, only one for the porch',
    description: 'The Tapo C120 can go outside with its adapter indoors. The eufy Indoor Cam C120 stays inside. Compare power and recording options before you mount either camera.',
  },
  {
    link: '/compare/smart-plug-vs-smart-bulb/',
    title: 'Smart plug or smart bulb? Start with the switch',
    description: 'A plug can run a lamp on a timer if the lamp comes back on when power returns. For dimming or color, check the bulb and socket instead.',
  },
  {
    link: '/plans/automate-blinds/',
    title: 'Will SwitchBot Blind Tilt work with your blinds?',
    description: 'Check how the wand turns the slats, what the motor can move and when you need a hub. Count the wands before choosing a pack.',
  },
  {
    link: '/plans/front-door/',
    title: 'Blink Outdoor 4 or Tapo C120 for your front door?',
    description: 'Trace the power cable from the porch to an indoor outlet. If it cannot reach, compare a battery installation and check what you need to save clips.',
  },
  {
    link: '/plans/smart-lamp/',
    title: 'Plan a reading light that everyone can still switch on',
    description: 'Choose a timer, a dimmer or a color scene. Check shade clearance and decide how to keep the lamp working for people who use the wall switch.',
  },
];

export const feedGuides = decemberGuides.map(guide => ({
  ...guide, type: 'guide', pubDate: new Date('2026-12-29T00:00:00Z'),
}));
