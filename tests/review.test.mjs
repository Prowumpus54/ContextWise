import test from "node:test";
import assert from "node:assert/strict";
import { normalizeWorkspace } from "../web/src/validate.mjs";
import { entry, assess, merge, encode, handoff } from "../web/src/review.mjs";

const event = {id:"one",date:"2026-01-01",type:"decision",title:"Plan",summary:"Initial",sourceRefs:["ref"]};
const project = normalizeWorkspace({schemaVersion:1,projects:[{id:"demo",title:"Demo",events:[event]}]}).projects[0];
const note = entry(event,"question","Still applicable?","Reviewer");
const fix = entry(event,"correction","Revised","Editor","ref2");
test("round trip preserves history and excludes older opinions from handoff",()=>{
  const raw = JSON.parse(encode(project,[note,fix]));
  const restored = merge(project,[],raw);
  assert.deepEqual(merge(project,restored,raw),[note,fix]);
  assert.deepEqual(assess(project,restored).map(r=>r.status),["Current","Earlier"]);
  const text = handoff(project,restored);
  assert.match(text,/Revised/);
  assert.match(text,/ref2/);
  assert.doesNotMatch(text,/Still applicable/);
  assert.equal(event.summary,"Initial");
});
test("source drift or missing evidence prevents silent carryover",()=>{
  for (const events of [[],[{...event,sourceRefs:["different"]}],[{...event,summary:"Changed"}]]) {
    const changed = {...project,events};
    assert.doesNotMatch(handoff(changed,[fix]),/Revised/);
    assert.equal(assess(changed,[fix])[0].status,events.length?"Changed":"Missing");
  }
});
test("reject mismatched projects, malformed entries, missing correction source and oversized reviews",()=>{
  const raw = JSON.parse(encode(project,[note]));
  assert.throws(()=>merge({...project,id:"other"},[],raw));
  for(const field of [{at:"bad"},{kind:"bogus"},{note:" "},{snapshot:{}},{reviewer:"a".repeat(81)}])
    assert.throws(()=>merge(project,[],{...raw,rows:[{...note,...field}]}));
  assert.throws(()=>entry(event,"correction","new","Editor"));
  assert.throws(()=>encode(project,Array(5000).fill({...note,note:"星".repeat(200)})));
});
