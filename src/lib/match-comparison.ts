export type ComparisonOption = {
  topic:string; key:string; question:string; answer:string; action:string; href:string;
  matches:string[]; cards:{slug:string; title:string; note:string; alt:string; image:string}[];
};

// Always choose from reviewed topics. Stored names, images and URLs are never used.
export function savedComparison(choices: Pick<ComparisonOption,'matches'>[], saved: {slug?:string}[]) {
  const slugs = new Set(saved.map(item => item.slug).filter(Boolean));
  let index = -1, highest = 0;
  for (const [i, choice] of choices.entries()) {
    const score = choice.matches.filter(slug => slugs.has(slug)).length;
    if (score > highest) { highest = score; index = i; }
  }
  return index;
}
