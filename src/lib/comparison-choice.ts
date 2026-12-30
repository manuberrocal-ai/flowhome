import {readCatalog,catalogUrl,describeCatalog} from './catalog-return';
import { readTask } from './compare-scope';
import { homeNeeds, powerChoices } from './catalog-needs';
import { getCartStore } from './cart-store.js';
import { savedComparison, type ComparisonOption } from './match-comparison';

export function enableComparisons(root: HTMLElement) {
  const choices:ComparisonOption[] = JSON.parse(root.dataset.choiceSet || '[]');
  if (!choices.length || root.dataset.personalized) return;
  const select = root.querySelector<HTMLSelectElement>('[data-choice]')!;
  const hint = root.querySelector<HTMLElement>('[data-choice-hint]')!;
  const reset = root.querySelector<HTMLButtonElement>('[data-choice-reset]')!;
  const models = root.querySelectorAll<HTMLAnchorElement>('.pair-models a');
  const link = root.querySelector<HTMLAnchorElement>('.pair-copy a')!;
  const alternatives = Array.from(root.querySelectorAll<HTMLAnchorElement>('.decision-more a'));
  const original = alternatives.map(a => a.cloneNode(true) as HTMLAnchorElement);
  const store = getCartStore();
  let manual = -1, shown = 0;
  const resume = root.querySelector<HTMLElement>('.resume-decision');
  const topics:Record<string,[string,string,string]>={
    porch:['outdoor','Plan a door camera','/plans/front-door/'],
    lighting:['lamps','Check a lamp','/plans/smart-lamp/'],
    floors:['floors','Measure dock space','/#studio-cleaning'],
    entry:['locks','Check the door','/category/smart-lock/'],
    blinds:['hubs','Check your blinds','/plans/automate-blinds/'],
    climate:['climate','Estimate savings','/calculator/'],
  };

  function revisit() {
    const task=readTask();
    const need=homeNeeds.find(item=>item.key===task?.need);
    const headline=root.querySelector<HTMLElement>('#compare-today');
    if(headline) headline.textContent='Compare devices';
    if(!need || !task || !resume || !topics[need.key] || manual>=0) {
      if(resume)resume.hidden=true;
      delete root.dataset.resuming;
      return -1;
    }
    const saved=readCatalog();
    const context=saved && saved.need===need.key && saved.power===task.power ? saved : undefined;
    const power=need.key==='porch' ? powerChoices.find(c=>c.key===task.power) : undefined;
    const [topic,guide,path]=topics[need.key];
    const pair=choices.find(item=>item.key===topic);
    const missesPair=context && !pair?.cards.every(item=>context.models.includes(item.slug));
    root.dataset.resuming=power?.key==='outlet'||need.key==='blinds'||missesPair?'single':'pair';
    if(headline && root.dataset.resuming==='single') headline.textContent='Your next step';
    resume.hidden=false;
    resume.querySelector('strong')!.textContent=[need.label,...(context?describeCatalog(context).filters:power?[power.label]:[])].join(' · ');
    resume.querySelector('p')!.textContent=context && !context.count?'Review your filters to see which requirements still need checking.':power?.note || need.tip;
    const link=resume.querySelector<HTMLAnchorElement>('[data-resume-task]')!;
    link.href=context?catalogUrl(context):'/products/?need='+need.key+(power?'&power='+power.key:'')+'#catalog-results';
    link.textContent=context && !context.count?'Review filters →':power?.key==='outlet'?'Check the Tapo C120 →':need.key==='blinds'?'Check Blind Tilt →':'Return to results →';
    const more=resume.querySelector<HTMLAnchorElement>('[data-task-guide]')!;
    more.href=path;
    more.textContent=guide+' →';
    return choices.findIndex(item=>item.key===topic);
  }

  function update() {
    const match = savedComparison(choices, store.getItems());
    const recent=revisit();
    const next = manual >= 0 ? manual : recent>=0 ? recent : Math.max(0,match);
    const choice = choices[next];
    select.selectedIndex = next;
    reset.hidden = manual < 0;
    reset.textContent = readTask() ? 'Resume setup' : match < 0 ? 'Reset' : 'Use saved list';
    hint.textContent = recent<0 && manual < 0 && match >= 0 ? 'Based on your saved list' : '';
    if (shown === next) return;
    shown = next;
    root.querySelector('.pair-copy h3')!.textContent = choice.question;
    root.querySelector('.pair-copy p')!.textContent = choice.answer;
    link.href = choice.href;
    link.dataset.ctaPosition = 'home_compare_'+choice.key;
    link.firstChild!.textContent = choice.action + ' ';
    models.forEach((a,i)=>{
      const card = choice.cards[i];
      a.href = '/product/'+card.slug+'/';
      a.dataset.productSlug = card.slug;
      a.dataset.ctaPosition = next ? 'home_'+choice.key+'_pair' : 'home_camera_pair';
      const image = a.querySelector('img')!;
      image.src = card.image;
      image.alt = card.alt;
      a.querySelector('strong')!.textContent = card.title;
      a.querySelector('span')!.textContent = card.note;
    });
    // Don't offer a second link to the very same comparison in the side column.
    alternatives.forEach((a,i)=>{
      const initial = original[i], duplicate = initial.pathname === choice.href;
      a.href = duplicate ? choices[0].href : initial.href;
      a.querySelector('img')!.src = duplicate ? choices[0].cards[0].image : initial.querySelector('img')!.src;
      const copy = a.querySelector('span')!, title = document.createElement('strong');
      title.textContent = choices[0].question;
      if (duplicate) copy.replaceChildren(title,'Tapo vs. eufy C120');
      else copy.replaceWith(initial.querySelector('span')!.cloneNode(true));
    });
  }

  select.addEventListener('change',()=>{ manual = select.selectedIndex; update(); });
  reset.addEventListener('click',()=>{ manual = -1; update(); select.focus(); });
  store.subscribe(update);
  window.addEventListener('pageshow',update);
  document.addEventListener('flowhome:journey-reset',()=>{manual=-1;update();});
  update();
  root.dataset.personalized = 'true';
  root.querySelector<HTMLElement>('.choice-bar')!.hidden = false;
}
