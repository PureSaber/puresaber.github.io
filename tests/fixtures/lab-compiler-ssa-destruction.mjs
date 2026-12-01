// Original Researcher R-013 teaching model, Issue #16 comment 7312025170.
// Run: node lab-compiler-ssa-destruction.mjs. Standalone teaching model; no dependencies or production compiler claims.
function interference(nodes,liveSets,defLiveOut=[]){
  const adj=new Map(nodes.map(v=>[v,new Set()]));
  function edge(a,b){if(!adj.has(a)||!adj.has(b))throw Error("unknown vertex");if(a!==b){adj.get(a).add(b);adj.get(b).add(a);}}
  for(const live of liveSets){for(const a of live){if(!adj.has(a))throw Error("unknown vertex");for(const b of live)edge(a,b);}}
  for(const [d,live] of defLiveOut)for(const v of live)edge(d,v);
  return [...adj].flatMap(([a,ns])=>[...ns].filter(b=>a<b).map(b=>[a,b]));
}

function colorGraph(nodes,edges,k){
  if(!Number.isInteger(k)||k<1||new Set(nodes).size!==nodes.length)throw Error("invalid input");
  const adj=new Map(nodes.map(v=>[v,new Set()]));
  for(const [a,b] of edges){if(a===b||!adj.has(a)||!adj.has(b))throw Error("invalid edge");adj.get(a).add(b);adj.get(b).add(a);}
  const remaining=new Set(nodes),stack=[],colors=new Map(),spilled=[];
  while(remaining.size){const degree=v=>[...adj.get(v)].filter(w=>remaining.has(w)).length;
    let v=[...remaining].find(v=>degree(v)<k);
    if(v===undefined)v=[...remaining].reduce((a,b)=>degree(a)>=degree(b)?a:b);
    stack.push(v);remaining.delete(v);
  }
  while(stack.length){const v=stack.pop(),used=new Set([...adj.get(v)].filter(w=>colors.has(w)).map(w=>colors.get(w)));
    let c=0;while(c<k&&used.has(c))c++;if(c===k)spilled.push(v);else colors.set(v,c);
  }
  return {colors:[...colors],spilled};
}

function scheduleCopies(copies,tmp){
  const dest=new Set(copies.map(x=>x[0]));
  if(dest.size!==copies.length||copies.some(([d,s])=>d===tmp||s===tmp))throw Error("duplicate destination or temporary collision");
  let pending=copies.filter(([d,s])=>d!==s).map(x=>x.slice()),out=[];
  while(pending.length){const sources=new Set(pending.map(x=>x[1])),i=pending.findIndex(([d])=>!sources.has(d));
    if(i>=0){out.push(pending.splice(i,1)[0]);continue;}
    const old=pending[0][0];out.push([tmp,old]);pending=pending.map(([d,s])=>[d,s===old?tmp:s]);
  }return out;
}

function lowerPhi(blocks,tmp){
  // Valid teaching CFG; tmp must be globally fresh. One edge per ordered block pair.
  const byId=new Map(blocks.map(b=>[b.id,b]));
  if(byId.size!==blocks.length)throw Error("duplicate block");
  const copy=blocks.map(b=>({...b,phis:[],ops:b.ops.map(x=>x.slice()),targets:b.targets.slice()}));
  const mapped=new Map(copy.map(b=>[b.id,b]));let serial=0;
  for(const b of blocks){if(!b.phis.length)continue;
    const preds=blocks.filter(p=>p.targets.includes(b.id));
    for(const phi of b.phis)if(Object.keys(phi.from).length!==preds.length||preds.some(p=>!Object.hasOwn(phi.from,p.id)))throw Error("bad phi predecessors");
    for(const p of preds){let id;do{id="__edge"+serial++;}while(mapped.has(id));
      const ops=scheduleCopies(b.phis.map(phi=>[phi.dst,phi.from[p.id]]),tmp).map(([d,s])=>["mov",d,s]);
      const e={id,phis:[],ops,targets:[b.id]};copy.push(e);mapped.set(id,e);
      mapped.get(p.id).targets=mapped.get(p.id).targets.map(t=>t===b.id?id:t);
    }
  }return copy;
}

function execute(blocks,initial){
  const byId=new Map(blocks.map(b=>[b.id,b])),env=new Map(Object.entries(initial));let current=blocks[0].id,prev=null;
  const read=v=>{if(!env.has(v))throw Error("undefined "+v);return env.get(v);};
  for(let step=0;step<1000;step++){const b=byId.get(current);
    const vals=b.phis.map(p=>[p.dst,read(p.from[prev])]);for(const [d,v] of vals)env.set(d,v);
    for(const [op,d,s] of b.ops){if(op!=="mov"&&op!=="dec")throw Error("unknown op");env.set(d,read(s)-(op==="dec"?1:0));}
    if(b.ret)return b.ret.map(read);
    const next=b.targets.length===1?b.targets[0]:b.targets[read(b.cond)!==0?0:1];prev=current;current=next;
  }throw Error("step bound");
}

function tests(){
  const counts={graphs:0,colorCases:0,vertexChecks:0,edgeChecks:0,oracleChecks:0,heuristicExtraSpill:0,interferenceChecks:0,parallelCases:0,copyValueChecks:0,copyStructureChecks:0,cfgCases:0,cfgChecks:0,rejections:0};const eq=(a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error(JSON.stringify({a,b}));};
  const nodes=["a","b","c","d","e"],all=nodes.flatMap((a,i)=>nodes.slice(i+1).map(b=>[a,b]));
  for(let mask=0;mask<1<<all.length;mask++){const edges=all.filter((_,i)=>mask&(1<<i));counts.graphs++;
    for(let k=1;k<=4;k++){const {colors,spilled}=colorGraph(nodes,edges,k),m=new Map(colors),s=new Set(spilled);counts.colorCases++;
      for(const v of nodes){eq(Number(m.has(v))+Number(s.has(v)),1);if(m.has(v))eq(m.get(v)>=0&&m.get(v)<k,true);counts.vertexChecks++;}
      for(const [a,b] of edges){eq(!m.has(a)||!m.has(b)||m.get(a)!==m.get(b),true);counts.edgeChecks++;}
      // Independent enumeration of all k-color or spill assignments for five vertices.
      let min=nodes.length;for(let q=0;q<(k+1)**nodes.length;q++){let z=q,v=[];for(let i=0;i<nodes.length;i++){v.push(z%(k+1));z=Math.floor(z/(k+1));}
        const n=v.filter(c=>c===k).length;if(n>=min)continue;
        if(edges.every(([a,b])=>{const x=v[nodes.indexOf(a)],y=v[nodes.indexOf(b)];return x===k||y===k||x!==y;}))min=n;
      }eq(spilled.length>=min,true);counts.oracleChecks++;if(spilled.length>min)counts.heuristicExtraSpill++;
    }
  }
  for(let mask=0;mask<32;mask++){const l=nodes.filter((_,i)=>mask&(1<<i)),d="e",edges=interference(nodes,[l],[[d,l]]);
    for(const [a,b] of all){eq(edges.some(e=>e[0]===a&&e[1]===b),(l.includes(a)&&l.includes(b))||(b===d&&l.includes(a)));counts.interferenceChecks++;}
  }
  const dst=nodes.slice(0,4),initial=new Map(nodes.map((v,i)=>[v,100+i]));
  for(let q=0;q<6**4;q++){let z=q,copies=[];for(const d of dst){const c=z%6;z=Math.floor(z/6);if(c<5)copies.push([d,nodes[c]]);}
    const old=JSON.stringify(copies),expected=new Map(initial),actual=new Map(initial),moves=scheduleCopies(copies,"tmp");
    for(const [d,s] of copies)expected.set(d,initial.get(s));
    for(const [d,s] of moves){eq(actual.has(s),true);actual.set(d,actual.get(s));counts.copyStructureChecks++;}
    for(const v of nodes){eq(actual.get(v),expected.get(v));counts.copyValueChecks++;}
    eq(JSON.stringify(copies),old);eq(moves.length<=copies.length*2,true);counts.copyStructureChecks+=2;counts.parallelCases++;
  }
  const loop=[{id:"P",phis:[],ops:[],targets:["H"]},{id:"H",phis:[{dst:"x",from:{P:"a",H:"y"}},{dst:"y",from:{P:"b",H:"x"}},{dst:"i",from:{P:"n",H:"next"}}],ops:[["dec","next","i"]],targets:["H","E"],cond:"i"},{id:"E",phis:[],ops:[],targets:[],ret:["x","y","i"]}];
  const diamond=[{id:"P",phis:[],ops:[],targets:["J","Q"],cond:"c"},{id:"Q",phis:[],ops:[],targets:["J"]},{id:"J",phis:[{dst:"x",from:{P:"a",Q:"b"}}],ops:[],targets:[],ret:["x"]}];
  for(const [program,inputs,oracle] of [[loop,Array.from({length:101},(_,n)=>({a:7,b:13,n})),v=>v.n%2?[13,7,0]:[7,13,0]],[diamond,[{a:7,b:13,c:0},{a:7,b:13,c:1}],v=>[v.c?v.a:v.b]]]){
    const original=JSON.stringify(program),lowered=lowerPhi(program,"tmp");
    eq(lowered.every(b=>b.phis.length===0),true);eq(JSON.stringify(program),original);counts.cfgChecks+=2;
    for(const input of inputs){const expected=oracle(input);eq(execute(program,input),expected);eq(execute(lowered,input),expected);counts.cfgChecks+=2;counts.cfgCases++;}
  }
  for(const f of [()=>scheduleCopies([["a","b"],["a","c"]],"tmp"),()=>scheduleCopies([["a","tmp"]],"tmp"),()=>colorGraph(["a"],[["a","a"]],1),()=>colorGraph(["a"],[],0)]){let fail=false;try{f();}catch{fail=true;}eq(fail,true);counts.rejections++;}
  return counts;
}

console.log(JSON.stringify(tests()));
