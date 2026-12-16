import assert from "node:assert/strict";
import {setTimeout as sleep} from "node:timers/promises";
const base="https://kareo.viz963.workers.dev";
const read=async path=>{
  const response=await fetch(base+path,{redirect:"error",signal:AbortSignal.timeout(8000),cache:"no-store"});
  assert.equal(response.status,200);
  return response.json();
};
assert.match(process.env.EXPECTED,/^[a-f0-9]{40}$/);
for(let attempt=0;attempt<25;attempt++){
  const marker=await read("/kareo-version.json");
  if(marker.commit===process.env.EXPECTED){
    const scope=await read("/kareo-public-version.json");
    assert.equal(scope.cloudPersonalCollection,false);
    assert.equal(scope.formalConsentActivated,false);
    assert.equal(scope.publicReadApi,"real");
    console.log("Confirmed preview commit and public scope",marker.commit);
    process.exit(0);
  }
  await sleep(8000);
}
throw Error("Preview has not switched to expected revision");
