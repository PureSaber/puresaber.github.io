// Original Researcher R-013 teaching model, Issue #16 comment 7307702906.
// Run: node lab-compiler-sccp.mjs. Standalone teaching model; no dependencies or production compiler claims.
function op(k,a,b){switch(k){case "copy":return a;case "add":return (a+b)|0;case "sub":return (a-b)|0;case "mul":return Math.imul(a,b);case "eq":return +(a===b);case "lt":return +(a<b);case "div":if(b===0)throw Error("division by zero");return (a/b)|0;default:throw Error(k)}}

function sccp(p){
 const U=Symbol("unseen"),V=Symbol("varying"),values=new Map(),users=new Map(),edges=new Map(),live=new Set(),queue=[],pending=new Set();
 for(const x of p.params)values.set(x,V);
 const watch=(x,b)=>{if(typeof x==="string"){if(!users.has(x))users.set(x,new Set());users.get(x).add(b)}};
 for(const [k,b] of Object.entries(p.blocks)){
  edges.set(k,new Set());
  for(const i of b.ops){if(i.dst)values.set(i.dst,U);for(const x of i.op==="phi"?Object.values(i.incoming):i.args)watch(x,k)}
  if(b.term[0]!=="jump")watch(b.term[1],k);
 }
 const get=x=>typeof x==="number"?x:values.get(x);
 const join=(a,b)=>a===U?b:b===U?a:a===b?a:V;
 const schedule=k=>{if(live.has(k)&&!pending.has(k)){pending.add(k);queue.push(k)}};
 const edge=(a,b)=>{if(!edges.get(a).has(b)){edges.get(a).add(b);live.add(b);schedule(b)}};
 live.add(p.entry);schedule(p.entry);
 for(let head=0;head<queue.length;head++){
  const k=queue[head],b=p.blocks[k];pending.delete(k);
  for(const i of b.ops){
   if(!i.dst)continue;
   let v;
   if(i.op==="phi")v=Object.entries(i.incoming).filter(([a])=>edges.get(a).has(k)).map(([,x])=>get(x)).reduce(join,U);
   else if(i.op==="div")v=V;
   else{const a=i.args.map(get);v=a.includes(V)?V:a.includes(U)?U:op(i.op,...a)}
   const n=join(values.get(i.dst),v);
   if(n!==values.get(i.dst)){values.set(i.dst,n);for(const u of users.get(i.dst)||[])schedule(u)}
  }
  const [t,x,y,z]=b.term;
  if(t==="jump")edge(k,x);
  if(t==="br"){const c=get(x);if(c===V){edge(k,y);edge(k,z)}else if(c!==U)edge(k,c?y:z)}
 }
 return {live,edges,constants:new Map([...values].filter(([,v])=>typeof v==="number"))};
}

function simplify(p){
 const {live,edges,constants}=sccp(p),sub=x=>constants.has(x)?constants.get(x):x,blocks={};
 for(const [k,b] of Object.entries(p.blocks)){
  if(!live.has(k))continue;
  const ops=b.ops.map(i=>i.op==="phi"?{...i,incoming:Object.fromEntries(Object.entries(i.incoming).filter(([a])=>edges.get(a).has(k)).map(([a,x])=>[a,sub(x)]))}:i.dst&&constants.has(i.dst)?{dst:i.dst,op:"copy",args:[constants.get(i.dst)]}:{...i,args:i.args.map(sub)});
  const [t,x,y,z]=b.term;
  let term=t==="jump"?[t,x]:t==="ret"?[t,sub(x)]:edges.get(k).size===1?["jump",[...edges.get(k)][0]]:["br",sub(x),y,z];
  blocks[k]={ops,term};
 }
 return {...p,params:[...p.params],blocks};
}

function run(p,args){
 const e=new Map(p.params.map((x,i)=>[x,args[i]|0])),out=[],path=[],seen=new Map();
 const get=x=>{if(typeof x==="number")return x;if(!e.has(x))throw Error("undefined "+x);return e.get(x)};
 let pc=p.entry,prev=null;
 for(let step=0;step<500;step++){
  const b=p.blocks[pc];if(!b)throw Error("missing block");path.push(pc);
  const assign=(k,v)=>{e.set(k,v);if(!seen.has(k))seen.set(k,new Set());seen.get(k).add(v)};
  const ph=b.ops.filter(i=>i.op==="phi").map(i=>[i.dst,get(i.incoming[prev])]);for(const [k,v] of ph)assign(k,v);
  for(const i of b.ops){if(i.op==="phi")continue;const a=i.args.map(get);if(i.op==="print")out.push(a[0]);else if(i.op==="div"&&a[1]===0)return {result:{trap:"division by zero",out},path,seen};else assign(i.dst,op(i.op,...a))}
  const [t,x,y,z]=b.term;if(t==="ret")return {result:{value:get(x),out},path,seen};
  prev=pc;pc=t==="jump"?x:get(x)?y:z;
 }
 throw Error("fixture exceeds block budget");
}

function tests(){
 let seed=10691;const rnd=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return (seed>>>8)%n};
 const count={diamondPrograms:0,loopPrograms:0,edgeCases:0,semantic:0,analysisSoundness:0,structure:0,precision:0};
 const ck=(k,v)=>{if(!v)throw Error(k+" assertion "+count[k]);count[k]++},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const i=(dst,op,...args)=>({dst,op,args}),phi=(dst,incoming)=>({dst,op:"phi",incoming}),pr=x=>({op:"print",args:[x]}),b=(ops,...term)=>({ops,term});
 const validate=(p,cases)=>{
  const original=JSON.stringify(p),a=sccp(p),q=simplify(p),pred=new Map(Object.keys(q.blocks).map(k=>[k,new Set()]));
  for(const [k,v] of Object.entries(q.blocks)){
   const [t,x,y,z]=v.term;const s=t==="jump"?[x]:t==="br"?[y,z]:[];
   for(const n of s){ck("structure",pred.has(n));pred.get(n).add(k)}
   ck("structure",a.live.has(k));
   ck("structure",same(v.ops.filter(x=>x.op==="print"||x.op==="div").map(x=>x.op),p.blocks[k].ops.filter(x=>x.op==="print"||x.op==="div").map(x=>x.op)));
  }
  for(const [k,v] of Object.entries(q.blocks))for(const ph of v.ops.filter(i=>i.op==="phi"))ck("structure",same(Object.keys(ph.incoming).sort(),[...pred.get(k)].sort()));
  ck("structure",Object.keys(q.blocks).length===a.live.size);ck("structure",JSON.stringify(p)===original);
  for(const [args,expected] of cases){
   const r=run(p,args),s=run(q,args);ck("semantic",same(r.result,expected));ck("semantic",same(s.result,expected));ck("semantic",same(r.path,s.path));
   for(let j=0;j<r.path.length;j++){ck("analysisSoundness",a.live.has(r.path[j]));if(j)ck("analysisSoundness",a.edges.get(r.path[j-1]).has(r.path[j]))}
   for(const [name,v] of r.seen)if(a.constants.has(name))for(const x of v)ck("analysisSoundness",x===a.constants.get(name));
  }
  return {a,q};
 };
 for(let j=0;j<400;j++){
  const l=rnd(101)-50,r=j%5===0?l:rnd(101)-50,mode=j%4,cond=mode===0?0:mode===1?1:mode===2?"arg":"c";
  const p={entry:"E",params:["arg"],blocks:{J:b([phi("v",{L:"l",R:"r"}),i("z","add","v",1)],"ret","z"),R:b([i("r","copy",r),pr(r)],"jump","J"),L:b([i("l","copy",l),pr(l)],"jump","J"),E:b([i("c","lt",2,3)],"br",cond,"L","R")}};
  const cases=[-1,0,1,2147483647].map(x=>{const left=mode===0?false:mode===2?!!x:true;const v=left?l:r;return [[x],{value:v+1,out:[v]}]});
  const {a,q}=validate(p,cases);count.diamondPrograms++;
  ck("precision",mode===2?Object.keys(q.blocks).length===4:Object.keys(q.blocks).length===3);
  ck("precision",mode===2&&l!==r?!a.constants.has("v"):a.constants.get("v")===(mode===0?r:l));
 }
 for(let j=0;j<200;j++){
  const n=j%11,base=rnd(31)-15,inc=(j%5)+1;
  const p={entry:"E",params:[],blocks:{X:b([],"ret","x"),B:b([i("next","add","x",inc),i("in","add","k",1),pr("x")],"jump","H"),H:b([phi("x",{E:base,B:"next"}),phi("k",{E:0,B:"in"}),i("c","lt","k",n)],"br","c","B","X"),E:b([],"jump","H")}};
  const {a,q}=validate(p,[[[],{value:base+n*inc,out:Array.from({length:n},(_,k)=>base+k*inc)}]]);count.loopPrograms++;
  ck("precision",n===0?a.constants.get("x")===base&&!q.blocks.B:!a.constants.has("x")&&!!q.blocks.B);
 }
 // Constant branch must prune edge even when both predecessor blocks survive.
 const e={entry:"E",params:["c"],blocks:{E:b([],"br","c","A","B"),A:b([i("a","copy",4)],"br",1,"X","J"),B:b([i("b","copy",8)],"jump","J"),X:b([],"jump","J"),J:b([phi("v",{A:"a",B:"b",X:6})],"ret","v")}};
 let q=validate(e,[[[1],{value:6,out:[]}],[[0],{value:8,out:[]}]]).q;ck("precision",!Object.hasOwn(q.blocks.J.ops[0].incoming,"A")&&!!q.blocks.A);count.edgeCases++;
 // Remove an unreachable trap, but preserve an executable trap and print order.
 for(const c of [0,1]){
  const p={entry:"E",params:[],blocks:{E:b([pr(9)],"br",c,"T","F"),T:b([i("bad","div",1,0)],"ret","bad"),F:b([pr(2)],"ret",5)}};
  validate(p,[[[],c?{trap:"division by zero",out:[9]}:{value:5,out:[9,2]}]]);count.edgeCases++;
 }
 const p={entry:"E",params:["c"],blocks:{E:b([],"br","c","J","J"),J:b([phi("v",{E:7})],"ret","v")}};
 q=validate(p,[[[0],{value:7,out:[]}],[[1],{value:7,out:[]}]]).q;ck("precision",q.blocks.E.term[0]==="jump");count.edgeCases++;
 return count;
}
console.log(tests());
