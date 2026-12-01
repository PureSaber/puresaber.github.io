// Original Researcher R-013 teaching model, Issue #16 comment 7310687366.
// Run: node lab-compiler-register-allocation.mjs. Standalone teaching model; no dependencies or production compiler claims.
function select(root,cost,greedy=false){
 const memo=new Map();
 function plan(e){
  if(memo.has(e))return memo.get(e);
  const [op,a,b]=Array.isArray(e)?e:[typeof e==="number"?"imm":"arg",e];
  let choices;
  if(op==="arg"||op==="imm")choices=[{op,args:[],value:a}];
  else{
   choices=[{op,args:[a,b]}];
   if(op==="add"&&Array.isArray(a)&&a[0]==="mul")choices.unshift({op:"madd",args:[a[1],a[2],b]});
   if(op==="add"&&Array.isArray(b)&&b[0]==="mul")choices.unshift({op:"madd",args:[b[1],b[2],a]});
  }
  const plans=(greedy?choices.slice(0,1):choices).map(t=>{
   const kids=t.args.map(plan);
   return {...t,kids,cost:cost[t.op]+kids.reduce((s,k)=>s+k.cost,0)};
  });
  const best=plans.reduce((a,b)=>a.cost<=b.cost?a:b);memo.set(e,best);return best;
 }
 const p=plan(root),code=[];
 function emit(t){const args=t.kids.map(emit),dst=code.length;code.push({op:t.op,dst,args,value:t.value});return dst;}
 const out=emit(p);return {code,out,cost:p.cost};
}

function executeSelected(p,env){
 const r=[];
 for(const i of p.code){
  const [a,b,c]=i.args.map(x=>r[x]);
  r[i.dst]=i.op==="arg"?env[i.value]|0:i.op==="imm"?i.value|0:i.op==="add"?(a+b)|0:i.op==="sub"?(a-b)|0:i.op==="mul"?Math.imul(a,b):(Math.imul(a,b)+c)|0;
 }return r[p.out];
}

function linearScan(program,k){
 if(!Number.isInteger(k)||k<1)throw Error("k>=1");
 const ranges=new Map(),loc=new Map(),active=[];
 const read=(v,pos)=>{const r=ranges.get(v);if(!r)throw Error("undefined value "+v);r.end=Math.max(r.end,pos);};
 program.code.forEach((i,n)=>{
  i.args.forEach(v=>read(v,2*n));if(ranges.has(i.dst))throw Error("duplicate def");
  ranges.set(i.dst,{v:i.dst,start:2*n+1,end:2*n+1});
 });read(program.out,2*program.code.length);
 let slots=0;const spill=r=>loc.set(r.v,{kind:"slot",id:slots++});
 for(const r of ranges.values()){
  for(let j=active.length-1;j>=0;j--)if(active[j].end<r.start)active.splice(j,1);
  const used=new Set(active.map(x=>x.reg));let reg=Array.from({length:k},(_,i)=>i).find(i=>!used.has(i));
  if(reg===undefined){
   const victim=active.reduce((a,b)=>a.end>=b.end?a:b);
   if(victim.end>r.end){reg=victim.reg;spill(victim);active.splice(active.indexOf(victim),1);}
   else {spill(r);continue;}
  }
  active.push({...r,reg});loc.set(r.v,{kind:"reg",id:reg});
 }
 // Three reserved scratch registers for two inputs and a spilled output.
 // Supported virtual operations: arg, imm, add, sub, mul (not madd).
 const code=[];
 const load=(v,s)=>{const l=loc.get(v);if(l.kind==="reg")return l.id;code.push({op:"load",dst:k+s,slot:l.id});return k+s;};
 for(const i of program.code){
  if(!["arg","imm","add","sub","mul"].includes(i.op))throw Error("unsupported opcode");
  const args=i.args.map(load),l=loc.get(i.dst),dst=l.kind==="reg"?l.id:k+2;
  code.push({op:i.op,dst,args,value:i.value});
  if(l.kind==="slot")code.push({op:"store",src:dst,slot:l.id});
 }
 const out=load(program.out,0);return {code,out,slots,locations:[...loc],ranges:[...ranges.values()],allocatable:k,totalRegisters:k+3};
}

function executeMachine(p,env){
 const r=Array(p.totalRegisters),s=[];
 for(const i of p.code){
  if(i.op==="load"){if(s[i.slot]===undefined)throw Error("uninitialized slot");r[i.dst]=s[i.slot];continue;}
  if(i.op==="store"){if(r[i.src]===undefined)throw Error("uninitialized register");s[i.slot]=r[i.src];continue;}
  const args=i.args.map(x=>{if(r[x]===undefined)throw Error("uninitialized register");return r[x];});
  const [a,b]=args;r[i.dst]=i.op==="arg"?env[i.value]|0:i.op==="imm"?i.value|0:i.op==="add"?(a+b)|0:i.op==="sub"?(a-b)|0:Math.imul(a,b);
 }return r[p.out];
}

function test(){
 let seed=12345;const rnd=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n;};
 const values=[-2147483648,2147483647,-3,-1,0,1,2,7];
 const counts={trees:0,costChecks:0,treeSemanticChecks:0,programs:0,allocationCases:0,allocationSemanticChecks:0,interferenceChecks:0,registerBoundsChecks:0,spillCases:0};
 const assert=(v,m)=>{if(!v)throw Error(m);};
 const big=(n)=>Number(BigInt.asIntN(32,n));
 function oracle(e,env){if(!Array.isArray(e))return BigInt(typeof e==="string"?env[e]:e);const [op,a,b]=e,x=oracle(a,env),y=oracle(b,env);return BigInt.asIntN(32,op==="add"?x+y:op==="sub"?x-y:x*y);}
 // Brute-force enumeration of costs (no memoization, independent recurrence).
 function allCosts(e,c){
  if(!Array.isArray(e))return [c[typeof e==="string"?"arg":"imm"]];
  const [op,a,b]=e;
  const combinations=(parts,base)=>parts.reduce((acc,p)=>acc.flatMap(x=>allCosts(p,c).map(y=>x+y)),[base]);
  let out=combinations([a,b],c[op]);
  if(op==="add")for(const [x,y] of [[a,b],[b,a]])if(Array.isArray(x)&&x[0]==="mul")out.push(...combinations([x[1],x[2],y],c.madd));
  return out;
 }
 function tree(d){if(!d||rnd(4)===0)return rnd(2)?"x":values[rnd(values.length)];return [["add","sub","mul"][rnd(3)],tree(d-1),tree(d-1)];}
 const profiles=[{arg:1,imm:1,add:1,sub:1,mul:2,madd:2},{arg:1,imm:1,add:1,sub:1,mul:2,madd:5}];
 for(let t=0;t<600;t++){
  const e=t===0?["add",["mul","x",3],4]:tree(4);counts.trees++;
  for(const c of profiles){
   const p=select(e,c),g=select(e,c,true);
   const min=Math.min(...allCosts(e,c));assert(p.cost===min,"minimum");assert(p.cost<=g.cost,"greedy cost");counts.costChecks+=2;
   for(const x of values){const v=big(oracle(e,{x}));assert(executeSelected(p,{x})===v,"DP semantics");assert(executeSelected(g,{x})===v,"greedy semantics");counts.treeSemanticChecks+=2;}
  }
 }
 const plain={arg:1,imm:1,add:1,sub:1,mul:1,madd:100};
 for(let t=0;t<500;t++){
  // Independent SSA programs with shared definitions and non-adjacent uses.
  const code=[{op:"arg",dst:0,args:[],value:"x"},{op:"imm",dst:1,args:[],value:values[rnd(values.length)]}];
  const n=3+rnd(15);
  for(let i=2;i<n;i++)code.push({op:["add","sub","mul"][rnd(3)],dst:i,args:[rnd(i),rnd(i)]});
  const p={code,out:n-1};counts.programs++;
  for(const k of [1,2,3,4]){
   const a=linearScan(p,k);counts.allocationCases++;if(a.slots)counts.spillCases++;
   // independent pairwise lifetime oracle from original use positions
   const intervals=code.map((v,i)=>({v:v.dst,start:2*i+1,end:Math.max(2*i+1,...code.flatMap((q,j)=>q.args.includes(v.dst)?[2*j]:[]),...(p.out===v.dst?[2*n]:[]))}));
   const locations=new Map(a.locations);
   for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
    const x=intervals[i],y=intervals[j],l=locations.get(x.v),m=locations.get(y.v);
    if(l.kind==="reg"&&m.kind==="reg"&&l.id===m.id)assert(x.end<y.start||y.end<x.start,"register interference");
    if(l.kind==="slot"&&m.kind==="slot")assert(l.id!==m.id,"slot collision");
    counts.interferenceChecks++;
   }
   for(const i of a.code){
    for(const r of [i.dst,i.src,...(i.args||[])].filter(v=>v!==undefined)){assert(r>=0&&r<k+3,"register bound");counts.registerBoundsChecks++;}
   }
   for(const x of values){
    const virtual=[];
    for(const i of code){const [u,v]=i.args.map(j=>virtual[j]);virtual[i.dst]=i.op==="arg"?BigInt(x):i.op==="imm"?BigInt(i.value):BigInt.asIntN(32,i.op==="add"?u+v:i.op==="sub"?u-v:u*v);}
    assert(executeMachine(a,{x})===big(virtual[p.out]),"allocated semantics");counts.allocationSemanticChecks++;
   }
  }
 }
 const sample=select(["add",["mul","x",3],4],plain);
 const a=linearScan(sample,1);assert(executeMachine(a,{x:7})===25,"pipeline");
 return {...counts,pipelineChecks:1};
}
console.log(test());
