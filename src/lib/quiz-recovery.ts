import { BUDGET_QUIZ_OPTIONS, ECOSYSTEM_QUIZ_OPTIONS, GOAL_QUIZ_OPTIONS, fitGaps, isCompleteQuizState, selectRecommendationResult,
  type QuizState, type QuizProduct, type QuizInstallation } from './quiz-recommend.ts';
import { dockFit } from './dock-fit.ts';
export { dockFit } from './dock-fit.ts';
import { approvedDestination } from './amazon-options.ts';

// A missing price is the only open question we can resolve at a retailer.
// A known over-budget offer or a missing compatibility check never qualifies.
export function priceCheckOnly(product:QuizProduct,state:QuizState,now=new Date()){
  if(!isCompleteQuizState(state) || !quizLimit(state) || product.catalogActive!==true ||
     !GOAL_QUIZ_OPTIONS.some(g=>g.id===state.goal && g.categories.includes(product.category)))return false;
  const {conflicts,missing}=fitGaps(product,state,now);
  return !conflicts.length && missing.length===1 && missing[0]==='current price';
}

export function quizLimit(state:QuizState){
  return BUDGET_QUIZ_OPTIONS.find(item=>item.id===state.budget)?.maxPrice;
}

export function priceCheckLink(product:QuizProduct,state:QuizState,now=new Date()){
  if(!priceCheckOnly(product,state,now) || typeof product.asin!=='string' || !/^[A-Z0-9]{10}$/.test(product.asin)) return null;
  const url=approvedDestination(product);
  return url && product.amazonUrl===url && product.affiliateUrl===url ? url : null;
}

// Describe one change, never make it silently. Reuse the caller's room pool
// and the exact same time for price eligibility and the proposed alternative.
export function setupChoice(state:QuizState,pool:QuizProduct[],now=new Date(),space=''){
  if(!isCompleteQuizState(state))return null;
  const current=selectRecommendationResult(state,pool,4,now,space);
  if(current.recommendations.length || current.pending.some(p=>priceCheckOnly(p,state,now)))return null;
  const levels:QuizInstallation[]=state.installation==='plug-and-play'?['light-setup','advanced']:
    state.installation==='light-setup'?['advanced']:[];
  for(const installation of levels){
    const next={...state,installation};
    const result=selectRecommendationResult(next,pool,4,now,space);
    const confirmed=result.recommendations.length>0;
    const options=confirmed?result.recommendations:result.pending.filter(item=>priceCheckOnly(item,next,now)).slice(0,2);
    if(!options.length)continue;
    const dock=installation==='light-setup' && state.goal==='cleaning' && options.every(p=>dockFit(p,now));
    return {installation,confirmed,options,dock};
  }
  return null;
}

// Preview a single explicit change. Never mix its results into the requested list.
export function alternativePath(state:QuizState, space:string, poolFor:(space:string)=>QuizProduct[], now=new Date()){
  if(!isCompleteQuizState(state) || state.ecosystem==='open')return null;
  const rentalCamera=space==='rental' && state.goal==='security';
  if(state.goal!=='cleaning' && state.goal!=='entertainment' && !rentalCamera)return null;
  const platform=ECOSYSTEM_QUIZ_OPTIONS.find(o=>o.id===state.ecosystem)?.heading;
  if(!platform)return null;
  const evaluate=(answers:QuizState,context:string)=>{
    const pool=poolFor(context);
    const result=selectRecommendationResult(answers,pool,4,now,context);
    if(result.recommendations.length)return 'matches';
    if(result.pending.some(p=>priceCheckOnly(p,answers,now)))return 'price';
    const setup=setupChoice(answers,pool,now,context);
    return setup ? 'setup' : null;
  };
  if(!selectRecommendationResult(state,poolFor(space),4,now,space).ecosystemEvidenceUnavailable)return null;
  if(state.goal==='entertainment' && !space && evaluate(state,'movie')){
    return {kind:'movie' as const, platform, answers:{...state}, space:'movie',
      heading:'Looking for movie lighting?',
      detail:'Keep '+platform+' and look at a Hue kit for room lighting instead of speakers or displays. Screen sync is a separate feature.',
      button:'Check movie lighting', note:'Switched to movie lighting.', position:'quiz_movie_lighting'};
  }
  if(state.goal!=='cleaning' && !rentalCamera)return null;
  const answers:QuizState={...state,ecosystem:'open'};
  const mode=evaluate(answers,space);
  if(!mode)return null;
  if(rentalCamera)return {kind:'camera' as const, platform, answers, space,
    heading:'Would the camera’s own app work for you?',
    detail:'Keep the rental and budget filters. Check a shelf camera using the Tapo app without requiring '+platform+'.',
    button:'Continue without '+platform, note:'Removed the '+platform+' requirement.', position:'quiz_camera_app'};
  return {kind:'vacuum' as const, platform, answers, space,
    heading:'Would you use a separate app?',
    detail:'See vacuums without requiring '+platform+'. '+(mode==='setup'
      ? 'You can check dock space before deciding whether to allow assembly.'
      : 'Your budget and setup preferences stay the same.'),
    button:'Continue without '+platform, note:'Removed the '+platform+' requirement.', position:'quiz_vacuum_app'};
}
