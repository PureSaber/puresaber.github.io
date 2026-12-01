// Original Researcher R-013 teaching model, Issue #16 comment 7304819567.
// Run: node lab-compiler-ssa-construction.mjs. Standalone teaching model; no dependencies or production compiler claims.
function graph(p){
 const succ=b=>b.term[0]==="jmp"?[b.term[1]]:b.term[0]==="br"?[...new Set(b.term.slice(2))]:[];
 const reach=new Set(), q=[p.entry]; while(q.length){const n=q.pop();if(reach.has(n))continue;reach.add(n);q.push(...succ(p.blocks[n]));}
 const ns=[...reach],s=Object.fromEntries(ns.map(n=>[n,succ(p.blocks[n])])),pred=Object.fromEntries(ns.map(n=>[n,[]]));
 for(const n of ns)for(const t of s[n])pred[t].push(n);
 return {ns,s,pred};
}

function termArgs(t){return t[0]==="jmp"?[]:[t[1]]}

function liveness(p,g=graph(p)){
 const use={},def={},ins={},outs={};const isVar=x=>typeof x==="string";
 for(const n of g.ns){const u=new Set(),d=new Set();for(const [v,op,...args] of p.blocks[n].ops){for(const a of args)if(isVar(a)&&!d.has(a))u.add(a);d.add(v);}for(const a of termArgs(p.blocks[n].term))if(isVar(a)&&!d.has(a))u.add(a);use[n]=u;def[n]=d;ins[n]=new Set();outs[n]=new Set();}
 const same=(a,b)=>a.size===b.size&&[...a].every(x=>b.has(x));
 let changed=true;while(changed){changed=false;for(const n of [...g.ns].reverse()){const o=new Set(g.s[n].flatMap(t=>[...ins[t]]));const i=new Set([...use[n],...[...o].filter(v=>!def[n].has(v))]);if(!same(o,outs[n])||!same(i,ins[n]))changed=true;outs[n]=o;ins[n]=i;}}
 return {use,def,ins,outs};
}

function toSSA(p){
 const g=graph(p),{ns,s,pred}=g;if(pred[p.entry].length)throw Error("entry needs a separate preheader");
 const live=liveness(p,g),dom=Object.fromEntries(ns.map(n=>[n,new Set(n===p.entry?[n]:ns)]));
 let change=true;while(change){change=false;for(const n of ns){if(n===p.entry)continue;const d=new Set([n,...ns.filter(v=>pred[n].every(t=>dom[t].has(v)))]);if(d.size!==dom[n].size||[...d].some(v=>!dom[n].has(v))){dom[n]=d;change=true;}}}
 const children=Object.fromEntries(ns.map(n=>[n,[]]));for(const n of ns)if(n!==p.entry){const d=[...dom[n]].filter(x=>x!==n).sort((a,b)=>dom[b].size-dom[a].size)[0];children[d].push(n);}
 const df=Object.fromEntries(ns.map(n=>[n,ns.filter(t=>pred[t].some(k=>dom[k].has(n))&&(n===t||!dom[t].has(n)))]));
 const defs=new Map(),addDef=(v,n)=>{if(!defs.has(v))defs.set(v,new Set());defs.get(v).add(n)};
 for(const v of p.params)addDef(v,p.entry);for(const n of ns)for(const v of live.def[n])addDef(v,n);
 const phis=Object.fromEntries(ns.map(n=>[n,new Map()]));
 for(const [v,ds] of defs){const work=[...ds],seen=new Set(work);while(work.length){const n=work.pop();for(const t of df[n])if(live.ins[t].has(v)&&!phis[t].has(v)){phis[t].set(v,{base:v,dst:null,inputs:{}});if(!seen.has(t)){seen.add(t);work.push(t);}}}}
 const stacks=new Map(),counter=new Map(),blocks={};
 function push(v){const k=counter.get(v)||0;counter.set(v,k+1);const name=v+"$"+k;if(!stacks.has(v))stacks.set(v,[]);stacks.get(v).push(name);return name;}
 function read(a){if(typeof a!=="string")return a;const name=stacks.get(a)?.at(-1);if(name===undefined)throw Error("undefined variable: "+a);return name;}
 const params=p.params.map(push);
 function visit(n){const pushed=[];for(const [v,f] of phis[n]){f.dst=push(v);pushed.push(v);}const ops=p.blocks[n].ops.map(([v,op,...a])=>{const args=a.map(read),dst=push(v);pushed.push(v);return [dst,op,...args]});
 const t=[...p.blocks[n].term];if(t[0]!=="jmp")t[1]=read(t[1]);blocks[n]={ops,term:t,phis:[...phis[n].values()]};
 for(const next of s[n])for(const [v,f] of phis[next])f.inputs[n]=read(v);
 for(const child of children[n])visit(child);
 for(const v of pushed.reverse())stacks.get(v).pop();
 }
 visit(p.entry);return {entry:p.entry,params,blocks};
}

function run(p,args){
 const env=new Map(p.params.map((v,i)=>[v,args[i]]));const val=a=>{if(typeof a!=="string")return a;if(!env.has(a))throw Error("runtime undefined "+a);return env.get(a)};
 let n=p.entry,prev=null;for(let steps=0;steps<1000;steps++){const b=p.blocks[n];const ph=(b.phis||[]).map(f=>[f.dst,val(f.inputs[prev])]);for(const [d,v] of ph)env.set(d,v);for(const [d,op,...a] of b.ops){const x=a.map(val);env.set(d,op==="copy"?x[0]:op==="add"?x[0]+x[1]:op==="sub"?x[0]-x[1]:op==="lt"?Number(x[0]<x[1]):(()=>{throw Error("unknown op")})());}
 const t=b.term;if(t[0]==="ret")return val(t[1]);const next=t[0]==="jmp"?t[1]:val(t[1])?t[2]:t[3];prev=n;n=next;}throw Error("step limit");
}

function liveOracle(p,g,n,v,exit=false){
 const visited=new Set(),todo=exit?[...g.s[n]]:[n];while(todo.length){const k=todo.pop();if(visited.has(k))continue;visited.add(k);let killed=false;for(const [d,op,...a] of p.blocks[k].ops){if(a.includes(v))return true;if(d===v){killed=true;break;}}if(killed)continue;if(termArgs(p.blocks[k].term).includes(v))return true;todo.push(...g.s[k]);}return false;
}

function verify(p,assert){
 const g=graph(p),defs=new Map();function add(v,n,i){assert(!defs.has(v),"duplicate definition");defs.set(v,[n,i]);}
 for(const v of p.params)add(v,p.entry,-2);for(const n of g.ns){const b=p.blocks[n];for(const f of b.phis)add(f.dst,n,-1);b.ops.forEach((op,i)=>add(op[0],n,i));}
 function dominates(a,b){if(a===b)return true;const seen=new Set(),todo=[p.entry];while(todo.length){const n=todo.pop();if(n===a||seen.has(n))continue;if(n===b)return false;seen.add(n);todo.push(...g.s[n]);}return true;}
 function check(a,n,i){if(typeof a!=="string")return;const d=defs.get(a);assert(!!d&&(d[0]===n?d[1]<i:dominates(d[0],n)),"definition must dominate use "+a);}
 for(const n of g.ns){const b=p.blocks[n];for(const f of b.phis){assert(Object.keys(f.inputs).sort().join(",")===[...g.pred[n]].sort().join(","),"phi predecessor coverage");for(const [k,v] of Object.entries(f.inputs))check(v,k,Infinity);}
 b.ops.forEach((op,i)=>op.slice(2).forEach(a=>check(a,n,i)));termArgs(b.term).forEach(a=>check(a,n,Infinity));}
}

function fixtures(a,b){
 const B=(ops,term)=>({ops,term});return [
 {entry:"E",params:["c","d"],blocks:{E:B([["x","copy",a]],["br","c","A","J"]),A:B([],["br","d","L","R"]),L:B([["x","add","x",b],["dead","copy",9]],["jmp","M"]),R:B([["x","sub","x",b]],["jmp","M"]),M:B([],["jmp","J"]),J:B([],["ret","x"]),U:B([["x","copy",999]],["jmp","J"])}},
 {entry:"E",params:["n","c"],blocks:{E:B([["i","copy",0],["x","copy",a]],["jmp","H"]),H:B([["cond","lt","i","n"]],["br","cond","B","X"]),B:B([],["br","c","L","R"]),L:B([["x","add","x",b]],["jmp","J"]),R:B([["x","sub","x",b]],["jmp","J"]),J:B([["i","add","i",1]],["jmp","H"]),X:B([],["ret","x"])}},
 {entry:"E",params:["n"],blocks:{E:B([["i","copy",0],["a","copy",a],["b","copy",b]],["jmp","H"]),H:B([["cond","lt","i","n"]],["br","cond","B","X"]),B:B([["tmp","copy","a"],["a","copy","b"],["b","copy","tmp"],["i","add","i",1]],["jmp","H"]),X:B([],["ret","a"])}}
 ];}

function tests(){
 const counts={cfgs:0,liveAssertions:0,ssaAssertions:0,executionPairs:0,specialAssertions:0};const ck=(k,v,m)=>{if(!v)throw Error(m);counts[k]++};let seed=91387;const rnd=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n};
 for(let i=0;i<200;i++){const a=rnd(61)-30,b=rnd(37)-18;for(const [j,p] of fixtures(a,b).entries()){const before=JSON.stringify(p),g=graph(p),l=liveness(p,g),v=new Set([...p.params,...g.ns.flatMap(n=>p.blocks[n].ops.map(x=>x[0]))]);counts.cfgs++;
 for(const n of g.ns)for(const x of v)for(const exit of [false,true])ck("liveAssertions",(exit?l.outs:l.ins)[n].has(x)===liveOracle(p,g,n,x,exit),"liveness oracle");
 const s=toSSA(p);verify(s,(ok,m)=>ck("ssaAssertions",ok,m));ck("specialAssertions",JSON.stringify(p)===before,"input changed");
 if(j===0){ck("specialAssertions",!s.blocks.U,"unreachable");for(const n of ["M","J"])ck("specialAssertions",s.blocks[n].phis.some(f=>f.base==="x"),"cascaded phi");ck("specialAssertions",!Object.values(s.blocks).some(b=>b.phis.some(f=>f.base==="dead")),"dead phi");}
 if(j===1)for(const n of ["H","J"])ck("specialAssertions",s.blocks[n].phis.some(f=>f.base==="x"),"loop phi");
 const cases=j===0?[[0,0],[0,1],[1,0],[1,1]]:j===1?Array.from({length:12},(_,k)=>[k>>1,k%2]):Array.from({length:6},(_,k)=>[k]);
 for(const args of cases){const expect=j===0?(args[0]?(args[1]?a+b:a-b):a):j===1?a+(args[1]?b:-b)*args[0]:args[0]%2?b:a;ck("executionPairs",run(p,args)===expect&&run(s,args)===expect,"semantic mismatch");}
 }}
 // independent arbitrary CFG liveness tests, without executing possibly infinite loops
 for(let i=0;i<400;i++){const blocks={},vars=["x","y","z"];const n=1+rnd(6);for(let k=0;k<n;k++){const ops=Array.from({length:rnd(4)},()=>[vars[rnd(3)],"add",vars[rnd(3)],rnd(5)]);const term=rnd(3)===0?["ret",vars[rnd(3)]]:["br",vars[rnd(3)],String(rnd(n)),String(rnd(n))];blocks[String(k)]={ops,term};}const p={entry:"0",params:vars,blocks},g=graph(p),l=liveness(p,g);counts.cfgs++;for(const n of g.ns)for(const v of vars)for(const exit of [false,true])ck("liveAssertions",(exit?l.outs:l.ins)[n].has(v)===liveOracle(p,g,n,v,exit),"random liveness");}
 const bad={entry:"E",params:[],blocks:{E:{ops:[],term:["ret","x"]}}};let rejected=false;try{toSSA(bad)}catch(e){rejected=String(e).includes("undefined variable")}ck("specialAssertions",rejected,"undefined input rejection");
 return counts;
}
console.log(tests());
