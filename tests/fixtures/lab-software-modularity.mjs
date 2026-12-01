// Original dependency-injection and behavior-preserving refactoring model.
// Input: dense array of unique lowercase ASCII one-letter IDs, due integer 0..2,
// done boolean; day integer 0..3. Preconditions, invalid inputs unspecified.
// list() returns fresh records in any order, no side effects on abstract state.
export function arrayRepo(rows) {
  const stored=rows.map(r=>({...r}));
  return {list:()=>stored.map(r=>({...r}))};
}
export function mapRepo(rows) {
  const stored=new Map(rows.map(r=>[r.id,{...r}]));
  return {list:()=>[...stored.values()].reverse().map(r=>({...r}))};
}
export function dueIds(repo,day) {
  return repo.list().filter(r=>!r.done&&r.due<=day).map(r=>r.id).sort();
}
export function legacyReport(rows,day) {
  let done=0,open=0;const due=[];
  for(const r of rows){
    if(r.done)done++;
    else {open++;if(r.due<=day)due.push(r.id);}
  }
  return {done,open,due:due.sort()};
}
export function refactoredReport(rows,day) {
  const done=rows.filter(r=>r.done).length;
  return {done,open:rows.length-done,due:dueIds(arrayRepo(rows),day)};
}
export function test() {
  const count={cases:0,assertions:0,adapterComparisons:0,refactorComparisons:0,fakeCalls:0,mutantDetected:0};
  function ok(v){if(!v)throw Error("assertion");count.assertions++}
  const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const ids=["a","b","c","d"];
  // For each ID: absent, or six combinations of due and done.
  for(let code=0;code<7**4;code++){
    const states=ids.map((_,i)=>Math.floor(code/7**i)%7);
    const rows=ids.flatMap((id,i)=>states[i]===0?[]:[{id,due:(states[i]-1)%3,done:states[i]>3}]).reverse();
    const snapshot=JSON.stringify(rows);
    for(let day=0;day<=3;day++){
      // Oracle operates on encoded states and fixed ID order, not repository or filtering code.
      const expected={done:states.filter(s=>s>3).length,open:states.filter(s=>s>=1&&s<=3).length,due:ids.filter((_,i)=>states[i]>=1&&states[i]<=Math.min(3,day+1))};
      for(const create of [arrayRepo,mapRepo]){
        const repo=create(rows);
        ok(eq(dueIds(repo,day),expected.due));count.adapterComparisons++;
        const exposed=repo.list();if(exposed.length)exposed[0].done=!exposed[0].done;
        exposed.push({id:"z",due:0,done:false});
        ok(eq(dueIds(repo,day),expected.due));
      }
      let calls=0; const fake={list(){calls++;return rows.map(r=>({...r}))}};
      ok(eq(dueIds(fake,day),expected.due));ok(calls===1);count.fakeCalls+=calls;
      for(const run of [legacyReport,refactoredReport]){ok(eq(run(rows,day),expected));count.refactorComparisons++;}
      ok(JSON.stringify(rows)===snapshot);count.cases++;
    }
  }
  // A deliberate behavior change: replacing <= with < loses due-today tasks.
  const boundary=[{id:"a",due:1,done:false}];
  const wrong=boundary.filter(r=>!r.done&&r.due<1).map(r=>r.id);
  ok(!eq(wrong,dueIds(arrayRepo(boundary),1)));count.mutantDetected++;
  return count;
}

// Builder: execute the original teaching assertions when running this downloadable script.
console.log(JSON.stringify(test()));
