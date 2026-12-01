// Original Researcher R-013 teaching model, Issue #16 comment 7306150432.
// Run: node lab-compiler-constant-propagation.mjs. Standalone teaching model; no dependencies or production compiler claims.
function op(k,a,b){switch(k){case "add":return (a+b)|0;case "sub":return (a-b)|0;case "mul":return Math.imul(a,b);case "eq":return +(a===b);case "lt":return +(a<b);case "div":if(b===0)throw Error("division by zero");return (a/b)|0;case "copy":return a;default:throw Error("unknown operation "+k)}}

function constants(p){
 const BOT=Symbol("not yet known"),TOP=Symbol("not constant"), vals=new Map(p.params.map(x=>[x,TOP]));
 const instr=Object.values(p.blocks).flatMap(b=>b.ops);
 for(const i of instr)if(i.dst)vals.set(i.dst,BOT);
 const get=x=>typeof x==="number"?x:vals.get(x);
 const join=(a,b)=>a===BOT?b:b===BOT?a:a===b?a:TOP;
 let changed=true;
 while(changed){changed=false;for(const i of instr){if(!i.dst)continue;
 let v;if(i.op==="phi")v=Object.values(i.incoming).map(get).reduce(join,BOT);
 else if(i.op==="div")v=TOP; // deliberately retain possibly trapping division
 else {const a=i.args.map(get);v=a.includes(TOP)?TOP:a.includes(BOT)?BOT:op(i.op,...a);}
 const n=join(vals.get(i.dst),v);if(n!==vals.get(i.dst)){vals.set(i.dst,n);changed=true;}
 }}
 return new Map([...vals].filter(([,v])=>typeof v==="number"));
}

function fold(p){
 const c=constants(p),subst=x=>c.has(x)?c.get(x):x;
 const blocks={};
 for(const [name,b] of Object.entries(p.blocks)){
 const ops=b.ops.map(i=>i.op==="phi"?{...i,incoming:Object.fromEntries(Object.entries(i.incoming).map(([k,x])=>[k,subst(x)]))}:i.dst&&c.has(i.dst)?{dst:i.dst,op:"copy",args:[c.get(i.dst)]}:{...i,args:i.args.map(subst)});
 blocks[name]={ops,term:b.term[0]==="jump"?[...b.term]:[b.term[0],subst(b.term[1]),...b.term.slice(2)]};
 }return {...p,params:[...p.params],blocks};
}

function dce(p){
 const defs=new Map(),live=new Set(),queue=[];
 const mark=x=>{if(typeof x==="string"&&defs.has(x)&&!live.has(x)){live.add(x);queue.push(defs.get(x));}};
 for(const b of Object.values(p.blocks))for(const i of b.ops)if(i.dst)defs.set(i.dst,i);
 const uses=i=>i.op==="phi"?Object.values(i.incoming):i.args;
 for(const b of Object.values(p.blocks)){
 if(b.term[0]!=="jump")mark(b.term[1]);
 for(const i of b.ops)if(i.op==="print"||i.op==="div"){if(i.dst)mark(i.dst);else uses(i).forEach(mark);}
 }
 while(queue.length)uses(queue.pop()).forEach(mark);
 return {...p,blocks:Object.fromEntries(Object.entries(p.blocks).map(([k,b])=>[k,{...b,ops:b.ops.filter(i=>i.op==="print"||i.op==="div"||live.has(i.dst))}]))};
}

function run(p,args){
 const e=new Map(p.params.map((x,i)=>[x,args[i]|0])),out=[];let pc=p.entry,prev=null,steps=0;
 const get=x=>typeof x==="number"?x:e.get(x);
 while(steps++<200){
 const b=p.blocks[pc];const ph=b.ops.filter(i=>i.op==="phi").map(i=>[i.dst,get(i.incoming[prev])]);for(const [k,v] of ph)e.set(k,v);
 for(const i of b.ops){if(i.op==="phi")continue;const a=i.args.map(get);if(i.op==="print")out.push(a[0]);else if(i.op==="div"&&a[1]===0)return {trap:"division by zero",out};else e.set(i.dst,op(i.op,...a));}
 const [t,x,y,z]=b.term;if(t==="ret")return {value:get(x),out};prev=pc;pc=t==="jump"?x:get(x)?y:z;
 }throw Error("test fixture exceeded block budget");
}

function tests(){
 let seed=57299;const rnd=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n};
 const counts={straightPrograms:0,diamondPrograms:0,loopPrograms:0,semanticComparisons:0,structureChecks:0,constantChecks:0,specialChecks:0};
 const check=(k,x)=>{if(!x)throw Error(k+" failed");counts[k]++};
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const i=(dst,op,...args)=>({dst,op,args}),print=x=>({op:"print",args:[x]}),phi=(dst,incoming)=>({dst,op:"phi",incoming}),b=(ops,...term)=>({ops,term});
 const signed=x=>Number(BigInt.asIntN(32,x));
 const big=(k,a,b)=>{let x=BigInt(a),y=BigInt(b);return k==="add"?signed(x+y):k==="sub"?signed(x-y):k==="mul"?signed(x*y):k==="eq"?+(x===y):+(x<y)};
 const size=p=>Object.values(p.blocks).reduce((n,b)=>n+b.ops.length,0);
 const validate=(p,inputs,expected)=>{
 const before=JSON.stringify(p),f=fold(p),q=dce(f);
 check("semanticComparisons",same(run(p,inputs),expected));
 check("semanticComparisons",same(run(f,inputs),expected));
 check("semanticComparisons",same(run(q,inputs),expected));
 check("structureChecks",JSON.stringify(p)===before);
 check("structureChecks",size(q)<=size(p));
 check("structureChecks",same(q,dce(q)));
 for(const [k,v] of Object.entries(p.blocks)){
 check("structureChecks",v.term[0]===q.blocks[k].term[0]);
 check("structureChecks",v.ops.filter(x=>x.op==="div"||x.op==="print").length===q.blocks[k].ops.filter(x=>x.op==="div"||x.op==="print").length);
 }return q;
 };
 for(let j=0;j<500;j++){
 const ops=[],known=[-2147483648,2147483647,-1,0,1,7,"arg"],env=new Map(),kinds=["add","sub","mul","eq","lt"];
 for(let n=0;n<12;n++){const a=known[rnd(known.length)],b=known[rnd(known.length)],k=kinds[rnd(kinds.length)],d="v"+n;ops.push(i(d,k,a,b));known.push(d);}
 ops.push(print("v5"));const p={entry:"E",params:["arg"],blocks:{E:b(ops,"ret","v8")}};
 counts.straightPrograms++;
 for(const input of [-2147483648,-3,0,2147483647]){env.clear();env.set("arg",input);const get=x=>typeof x==="number"?x:env.get(x);for(const o of ops.slice(0,12))env.set(o.dst,big(o.op,...o.args.map(get)));validate(p,[input],{value:env.get("v8"),out:[env.get("v5")]});}
 }
 for(let j=0;j<200;j++){const a=rnd(101)-50,z=j%2?a:rnd(101)-50;
 const p={entry:"E",params:["c"],blocks:{E:b([],"br","c","L","R"),L:b([i("l","copy",a)],"jump","J"),R:b([i("r","copy",z)],"jump","J"),J:b([phi("v",{L:"l",R:"r"}),i("d","add","v",2),i("dead","mul","v",5),print("d")],"ret","d")}};
 counts.diamondPrograms++;const c=constants(p);check("constantChecks",a===z?c.get("v")===a:!c.has("v"));
 for(const x of [0,1]){const v=(x?a:z)+2;validate(p,[x],{value:v,out:[v]});}
 }
 for(let j=0;j<100;j++){const a=rnd(100)-50;
 const p={entry:"E",params:["n"],blocks:{E:b([],"jump","H"),H:b([phi("k",{E:0,B:"next"}),phi("s",{E:a,B:"s2"}),phi("invariant",{E:a,B:"invariant"}),phi("deadCycle",{E:1,B:"deadNext"}),i("cond","lt","k","n")],"br","cond","B","X"),B:b([i("next","add","k",1),i("s2","add","s",3),i("deadNext","add","deadCycle",1)],"jump","H"),X:b([print("invariant")],"ret","s")}};
 counts.loopPrograms++;const c=constants(p);check("constantChecks",c.get("invariant")===a&&!c.has("k")&&!c.has("s"));
 for(const n of [0,1,2,5,10]){const q=validate(p,[n],{value:a+3*n,out:[a]});check("specialChecks",!q.blocks.H.ops.some(x=>x.dst==="deadCycle")&&!q.blocks.B.ops.some(x=>x.dst==="deadNext"));}
 }
 const p={entry:"E",params:["x"],blocks:{E:b([i("a","add",3,4),i("unused","mul","a",2),print("a"),i("maybeTrap","div",5,"x"),print(99)],"ret",0)}};
 for(const x of [0,1,-2]){const q=validate(p,[x],x===0?{trap:"division by zero",out:[7]}:{value:0,out:[7,99]});check("specialChecks",q.blocks.E.ops.some(x=>x.dst==="maybeTrap")&&!q.blocks.E.ops.some(x=>x.dst==="unused"));}
 const branch={entry:"E",params:[],blocks:{E:b([],"br",1,"L","R"),L:b([],"jump","J"),R:b([],"jump","J"),J:b([phi("v",{L:1,R:2})],"ret","v")}};
 check("specialChecks",!constants(branch).has("v"));validate(branch,[],{value:1,out:[]});
 return counts;
}
console.log(tests());
