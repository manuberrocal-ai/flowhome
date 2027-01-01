import { c120Models, c120Path, c120Sources } from './c120';
import { garage, garagePath } from './garage-fit';

export const buyingVideos = {
  'tapo-eufy-c120': {
    question: 'Which C120 can go outside?',
    name: 'Tapo vs. eufy C120',
    title: 'Tapo vs. eufy C120 for a Porch | Video Guide | FlowHome',
    description: 'See the two C120 cameras side by side. Check where the Tapo power adapter goes and what to do if your porch has no cable route to an indoor outlet.',
    posterAlt: 'Illustrations of the round Tapo C120 and the square eufy Indoor Cam C120.',
    original: '2026-12-29',
    seconds: 16,
    heading: 'For a porch, pick Tapo.',
    answer: 'The Tapo C120 can go outside. Its power adapter has to stay indoors. The eufy Indoor Cam C120 belongs inside.',
    action: 'Check my porch setup',
    href: c120Path + '#porch',
    slug: c120Models.tapo.slug,
    other: c120Models.eufy.slug,
    alternative: 'No indoor outlet? See a battery option',
    alternativeHref: '/product/blink-outdoor-4/',
    chapters: [
      { at: 0, label: 'Spot the difference', text: 'Both boxes say C120. The Tapo has a round front. The fixed eufy Indoor Cam C120 (T8400) has a square front.' },
      { at: 4, label: 'Choose the location', text: 'For a porch, pick the Tapo C120. You can mount it outside. Use the eufy Indoor Cam C120 indoors only.' },
      { at: 10, label: 'Route the cable', text: 'Keep the Tapo power adapter inside your home. Check for 2.4 GHz Wi-Fi at the camera and plan a cable route to an indoor outlet.' },
    ],
    sources: [
      ['Tapo C120 specifications', c120Sources.tapoSpecs],
      ['US setup guide (PDF)', c120Sources.tapoManual],
      ['eufy indoor cameras', c120Sources.eufySpecs],
    ],
  },
  'meross-msg100': {
    question: 'Will the MSG100 fit your garage?',
    name: 'Meross MSG100',
    title: 'Meross MSG100 Opener Compatibility | Video Guide | FlowHome',
    description: 'See where to find your garage opener model, how to check for a Meross MSG100 accessory and what to measure before ordering a US kit.',
    posterAlt: 'A garage cutaway shows the opener motor above the door and the sensor beside it.',
    original: '2026-12-30',
    seconds: 22,
    heading: 'Start with the motor label.',
    answer: 'Use the brand and model printed on your opener. The remote may show a different number. Check whether you need an accessory before ordering.',
    action: 'Check my opener model',
    href: garagePath,
    slug: garage.slug,
    other: undefined,
    alternative: 'Check power and cable length',
    alternativeHref: '/product/' + garage.slug + '/#garage-setup',
    chapters: [
      { at: 0, label: 'Find the model', text: 'The Meross MSG100 adds phone control to a compatible garage door opener. Find the brand and model number on the motor unit. The remote can have a different number.' },
      { at: 10, label: 'Check for an accessory', text: 'Look up the model in the Meross compatibility checker. For a direct fit, confirm the US kit and version. If an accessory is required, check the part and its cost. If you get no match or are unsure, ask Meross before buying.' },
      { at: 17, label: 'Measure the route', text: 'Check for 2.4 GHz Wi-Fi and power in the garage. The illustration shows a 23 ft sensor cable. Measure the route to the door and verify the cable length in your kit.' },
    ],
    sources: [
      ['Meross compatibility checker', garage.checker],
      ['Accessory requirements', garage.accessory],
      ['Kit and sensor specifications', garage.kit],
    ],
  },
} as const;

export type BuyingVideo = keyof typeof buyingVideos;
export const watchPath = (id: BuyingVideo) => '/watch/' + id + '/';
