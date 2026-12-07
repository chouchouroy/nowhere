import library from "./devices.json" with {type:"json"};
import {relations} from "./facts.mjs";
export {library};

export function predict(action, anchor, facts) {
  const present = anchor?.factIds?.map(id => !!facts[id]) ?? [];
  const linked = !!anchor && relations(facts).some(a => a.kind === anchor.kind &&
    a.key === anchor.key && a.factIds.every((id,i)=>id===anchor.factIds[i]));
  const rule = library.actions[action];
  const state = {...library.initial};
  // This is a fictional opportunity to act. Transfer/copy requires a second accessible position.
  const positioned = present[0] && (action === "conceal" || linked);
  if (!rule || !positioned || !library.affordances[anchor?.kind]?.actions.includes(action) ||
      !Object.entries(rule.requires).every(([k,v])=>state[k]===v)) {
    return {performed:false, observations:{}};
  }
  Object.assign(state,rule.set);
  const observations = {};
  for (const [id,sensor] of Object.entries(library.observation)) {
    if (sensor.station === "second" && !linked) continue;
    observations[id] = state[sensor.field];
  }
  return {performed:true, state, observations};
}

export function evidence(candidate, anchor, facts) {
  const truth = predict(candidate.action,anchor,facts);
  const rival = predict(candidate.rival,anchor,facts);
  const shared = [], distinguishes = [];
  for (const [id,v] of Object.entries(truth.observations)) {
    if (!Object.hasOwn(rival.observations,id)) continue;
    const sensor = library.observation[id];
    if (sensor.station === "first" && v === rival.observations[id] && v !== library.initial[sensor.field]) shared.push(id);
    if (sensor.station === "second" && v !== rival.observations[id]) distinguishes.push(id);
  }
  return {truth,rival,shared,distinguishes};
}

export function buildPlan(candidate, anchors, facts, arm) {
  const anchor = anchors[candidate.anchor];
  const result = evidence(candidate,anchor,facts);
  const early = arm === "guided" ? result.shared[0] : candidate.early;
  const decisive = arm === "guided" ? result.distinguishes[0] : candidate.decisive;
  return {version:1, anchor, candidate, early, decisive,
    chapters:[{id:"first",observe:early,actor:"player"},{id:"second",observe:decisive,actor:"witness"}],
    paths: candidate.choices.map(choice => [
      {op:"tell",actor:"witness",to:"player",sensor:decisive},
      {op:"reveal",actor:"player"}, {op:"choose",choice}])};
}
