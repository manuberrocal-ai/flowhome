// Server only. Resolve the eligible first slide once so its preload follows
// the same order and responsive candidates as the visible cover.
import { readCoverOrder } from '../../scripts/lib/cover-order.mjs';
import voice from '../assets/covers/voice.png';
import camera from '../assets/covers/camera.png';
import floor from '../assets/covers/floor.png';

export const coverSizes = '(max-width: 660px) 104vw, 100vw';
export const coverWidths = (image: ImageMetadata) => [480, 660, 828, 960, 1280, image.width];

const editorialStories = [
  {
    slug:'echo-dot-5th-gen', image:voice, name:'Echo Dot', model:'Echo Dot · 5th Gen',
    first:'Alexa, turn off', last:'the lights.',
    tip:'Pair an Echo with a smart plug for on and off, or a compatible bulb for dimming.',
    alt:'Illustration of a charcoal Echo Dot on a walnut table in the evening.',
    line:'M2 12h4m3-4v8m4-12v16m4-18v20m4-16v12m4-8v4m4-8v12m4-14v16m4-12v8m4-4h4'
  },
  {
    slug:'tapo-c120-security-camera', image:camera, name:'Tapo C120', model:'TP-Link · Tapo C120',
    first:'Who’s on', last:'the porch?',
    tip:'Mount the camera outside. Can the cable reach an outlet indoors?',
    alt:'Illustration of a wired Tapo C120 camera on an entryway console.',
    line:'M3 12q20-20 40 0-20 20-40 0ZM29 12a6 6 0 1 1-12 0 6 6 0 1 1 12 0Z'
  },
  {
    slug:'roborock-q5-plus', image:floor, name:'Roborock Q5+', model:'Roborock · Q5+',
    first:'Clean floors.', last:'Less emptying.',
    tip:'The Q5+ empties itself at the dock. Leave space near an outlet.',
    alt:'Illustration of the Roborock Q5+ and its dock on a hardwood floor.',
    line:'M3 19h31a4 4 0 0 0 0-8H14a4 4 0 0 1 0-8h21M43 3a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z'
  }
];

// Commercial evidence can change placement, never the text, fit or destination.
const { order }=readCoverOrder(editorialStories.map(story=>story.slug));
export const stories=editorialStories.slice().sort((a,b)=>order.indexOf(a.slug)-order.indexOf(b.slug));
