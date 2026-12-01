// R-013 v0.14, Issue #16 comment 7315213459; V-068 teaching sub-scope.
// Run: node lab-compiler-runtime.mjs
// Educational shared-cell closure and static heap snapshots; not a real GC.
function makePair(start) {
  const cell={value:start};
  return {inc:{code:(env,d)=>env.cell.value+=d,env:{cell}},read:{code:env=>env.cell.value,env:{cell}}};
}

function invoke(closure,...args){return closure.code(closure.env,...args)}

function markSweep(heap,roots){
  if(!(heap instanceof Map)||!Array.isArray(roots))throw Error("invalid heap");
  for(const [id,edges] of heap){if(!Array.isArray(edges)||edges.some(e=>!heap.has(e)))throw Error("dangling edge")}
  if(roots.some(x=>!heap.has(x)))throw Error("dangling root");
  const marked=new Set(), work=[...roots];
  while(work.length){const id=work.pop();if(marked.has(id))continue;marked.add(id);for(const e of heap.get(id))if(!marked.has(e))work.push(e)}
  return {live:new Map([...heap].filter(([id])=>marked.has(id))),freed:[...heap.keys()].filter(id=>!marked.has(id))};
}

function zeroCountReclaim(heap,roots){
  const counts=new Map([...heap.keys()].map(k=>[k,0]));
  for(const e of roots)counts.set(e,counts.get(e)+1);
  for(const edges of heap.values())for(const e of edges)counts.set(e,counts.get(e)+1);
  const work=[...counts].filter(([,n])=>n===0).map(([k])=>k),freed=new Set();
  while(work.length){const k=work.pop();if(freed.has(k))continue;freed.add(k);for(const e of heap.get(k)){counts.set(e,counts.get(e)-1);if(counts.get(e)===0)work.push(e)}}
  return [...heap.keys()].filter(k=>!freed.has(k));
}

let seed=0x14c0ffee;
const counts={closureCases:0,closureChecks:0,graphs:0,gcChecks:0,rcChecks:0,rejections:0};
function assert(v,key){if(!v)throw Error(key);counts[key]++}

function rand(n){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return (seed>>>8)%n}

function checkGraph(heap,roots){counts.graphs++;const ids=[...heap.keys()],n=ids.length;const mat=ids.map((id,i)=>ids.map((j,k)=>i===k||heap.get(id).includes(j)));for(let k=0;k<n;k++)for(let i=0;i<n;i++)for(let j=0;j<n;j++)mat[i][j]=mat[i][j]||(mat[i][k]&&mat[k][j]);const expected=ids.filter((_,j)=>roots.some(r=>mat[ids.indexOf(r)][j]));const before=JSON.stringify([...heap]);const got=markSweep(heap,roots);assert(JSON.stringify([...got.live.keys()])===JSON.stringify(expected),"gcChecks");assert(got.freed.length+got.live.size===n,"gcChecks");assert(JSON.stringify([...heap])===before,"gcChecks");assert([...got.live.values()].every(es=>es.every(e=>got.live.has(e))),"gcChecks");assert(markSweep(got.live,roots).freed.length===0,"gcChecks");const rc=zeroCountReclaim(heap,roots);assert(expected.every(k=>rc.includes(k)),"rcChecks");}

function nativePair(start){let value=start;return {inc:d=>value+=d,read:()=>value}}
for(let i=0;i<500;i++){
  counts.closureCases++;
  const starts=[rand(201)-100,rand(201)-100], pairs=starts.map(makePair), native=starts.map(nativePair);
  for(let j=0;j<40;j++){
    const d=rand(21)-10,k=rand(2);
    assert(invoke(pairs[k].inc,d)===native[k].inc(d),"closureChecks");
    assert(invoke(pairs[0].read)===native[0].read(),"closureChecks");
    assert(invoke(pairs[1].read)===native[1].read(),"closureChecks");
    assert(pairs[k].inc.env.cell===pairs[k].read.env.cell&&pairs[0].inc.env.cell!==pairs[1].inc.env.cell,"closureChecks");
  }
}
for(let bits=0;bits<512;bits++)for(let rb=0;rb<8;rb++){
  const h=new Map([0,1,2].map(i=>[i,[0,1,2].filter(j=>bits&(1<<(3*i+j)))]));
  checkGraph(h,[0,1,2].filter(i=>rb&(1<<i)));
}
for(let t=0;t<300;t++){
  const ids=Array.from({length:rand(12)},(_,i)=>i);
  const heap=new Map(ids.map(i=>[i,ids.filter(()=>rand(4)===0)]));
  checkGraph(heap,ids.filter(()=>rand(4)===0));
}
const cycle=new Map([["a",["b"]],["b",["a"]]]);
assert(markSweep(cycle,[]).freed.length===2,"gcChecks");
assert(zeroCountReclaim(cycle,[]).length===2,"rcChecks");
const env=new Map([["closure",["env"]],["env",["cell"]],["cell",[]]]);
assert(markSweep(env,["closure"]).live.size===3,"gcChecks");
assert(markSweep(env,[]).freed.length===3,"gcChecks");
for(const [heap,roots] of [[new Map([[0,[1]]]),[0]],[new Map([[0,[]]]),[1]]]){
  let rejected=false;try{markSweep(heap,roots)}catch{rejected=true}assert(rejected,"rejections");
}
console.log(JSON.stringify(counts));
