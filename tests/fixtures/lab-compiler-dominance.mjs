// Original Researcher R-013 teaching model, Issue #16 comment 7303597837.
// Run: node lab-compiler-dominance.mjs. Standalone teaching model; no dependencies or production compiler claims.
function dominance(adj,entry=0){
  const reach=new Set(),todo=[entry];
  while(todo.length){const v=todo.pop();if(reach.has(v))continue;reach.add(v);todo.push(...adj[v]);}
  const nodes=[...reach].sort((a,b)=>a-b),pred=new Map(nodes.map(v=>[v,nodes.filter(u=>adj[u].includes(v))]));
  const dom=new Map(nodes.map(v=>[v,new Set(v===entry?[entry]:nodes)]));
  let changed=true;
  while(changed){changed=false;for(const v of nodes){if(v===entry)continue;const next=new Set([v,...nodes.filter(x=>pred.get(v).every(p=>dom.get(p).has(x)))]);if(next.size!==dom.get(v).size||[...next].some(x=>!dom.get(v).has(x))){dom.set(v,next);changed=true;}}}
  const idom=new Map(nodes.map(v=>[v,v===entry?null:[...dom.get(v)].filter(x=>x!==v).find(x=>[...dom.get(v)].every(d=>d===v||dom.get(x).has(d)))]));
  const frontier=new Map(nodes.map(x=>[x,nodes.filter(v=>(v===x||!dom.get(v).has(x))&&pred.get(v).some(p=>dom.get(p).has(x)))]));
  return {nodes,dom,idom,frontier};
}

function runSSA(blocks,inputs,entry="entry"){
  const env=new Map(Object.entries(inputs));let block=entry,prev=null,steps=0;
  const trace=[];
  const read=x=>{if(typeof x==="number")return x;if(!env.has(x))throw Error("undefined value "+x);return env.get(x);};
  while(steps++<1000){
    const {phi=[],ops=[],term}=blocks[block];
    const pending=phi.map(([dest,incoming])=>{const matches=incoming.filter(([p])=>p===prev);if(matches.length!==1)throw Error("phi predecessor");return [dest,read(matches[0][1])];});
    for(const [d,v] of pending)env.set(d,v);
    trace.push({block,prev,phi:pending});
    for(const [d,op,a,b] of ops){const x=read(a);env.set(d,op==="copy"?x:op==="add"?x+read(b):op==="lt"?Number(x<read(b)):(()=>{throw Error("unknown op")})());}
    if(term[0]==="ret")return {value:term.slice(1).map(read),trace};
    const next=term[0]==="jmp"?term[1]:term[0]==="br"?(read(term[1])?term[2]:term[3]):(()=>{throw Error("unknown term")})();prev=block;block=next;
  }
  throw Error("step limit");
}
const diamond={
  "entry": {
    "term": [
      "br",
      "cond",
      "left",
      "right"
    ]
  },
  "left": {
    "ops": [
      [
        "x1",
        "add",
        "x",
        1
      ]
    ],
    "term": [
      "jmp",
      "join"
    ]
  },
  "right": {
    "ops": [
      [
        "x2",
        "add",
        "x",
        2
      ]
    ],
    "term": [
      "jmp",
      "join"
    ]
  },
  "join": {
    "phi": [
      [
        "x3",
        [
          [
            "left",
            "x1"
          ],
          [
            "right",
            "x2"
          ]
        ]
      ]
    ],
    "term": [
      "ret",
      "x3"
    ]
  }
};
const swapLoop={
  "entry": {
    "term": [
      "jmp",
      "header"
    ]
  },
  "header": {
    "phi": [
      [
        "i",
        [
          [
            "entry",
            0
          ],
          [
            "body",
            "next"
          ]
        ]
      ],
      [
        "a",
        [
          [
            "entry",
            "a0"
          ],
          [
            "body",
            "b"
          ]
        ]
      ],
      [
        "b",
        [
          [
            "entry",
            "b0"
          ],
          [
            "body",
            "a"
          ]
        ]
      ]
    ],
    "ops": [
      [
        "cond",
        "lt",
        "i",
        "n"
      ]
    ],
    "term": [
      "br",
      "cond",
      "body",
      "exit"
    ]
  },
  "body": {
    "ops": [
      [
        "next",
        "add",
        "i",
        1
      ]
    ],
    "term": [
      "jmp",
      "header"
    ]
  },
  "exit": {
    "term": [
      "ret",
      "a",
      "b",
      "i"
    ]
  }
};
function test(){
 const counts={graphs:0,dominanceChecks:0,idomChecks:0,frontierChecks:0,ssaDiamond:0,ssaLoop:0,ssaTrace:0};
 function eq(a,b,msg){if(JSON.stringify(a)!==JSON.stringify(b))throw Error(msg+" "+JSON.stringify([a,b]));}
 function reach(adj,skip=-1){let seen=new Set(),q=skip===0?[]:[0];while(q.length){let v=q.shift();if(v===skip||seen.has(v))continue;seen.add(v);q.push(...adj[v]);}return seen;}
 function graph(adj){
  let {nodes,dom,idom,frontier}=dominance(adj),all=[...reach(adj)].sort((a,b)=>a-b);eq(nodes,all,"reachable");counts.graphs++;
  const oracle=new Map(all.map(d=>[d,reach(adj,d)]));
  const dominates=(d,v)=>!oracle.get(d).has(v);
  for(const v of all){
    const expected=all.filter(d=>dominates(d,v));eq([...dom.get(v)].sort((a,b)=>a-b),expected,"dom");counts.dominanceChecks++;
    const candidates=expected.filter(d=>d!==v);
    const parent=v===0?null:candidates.find(d=>!candidates.some(e=>e!==d&&dominates(d,e)));
    eq(idom.get(v),parent,"idom");counts.idomChecks++;
    const f=all.filter(w=>(v===w||!dominates(v,w))&&all.some(p=>adj[p].includes(w)&&dominates(v,p)));
    eq(frontier.get(v),f,"frontier");counts.frontierChecks++;
  }
 }
 const edges=[];for(let i=0;i<4;i++)for(let j=0;j<4;j++)if(i!==j)edges.push([i,j]);
 for(let mask=0;mask<1<<edges.length;mask++){let a=Array.from({length:4},()=>[]);edges.forEach(([u,v],k)=>{if(mask>>k&1)a[u].push(v)});graph(a)}
 graph([[0]]);graph([[1],[1,2],[]]);graph([[1,2],[3],[3],[],[3]]);
 for(let x=-25;x<=25;x++)for(const cond of [0,1]){const result=runSSA(diamond,{x,cond});eq(result.value,[x+(cond?1:2)],"diamond");eq(result.trace.at(-1).prev,cond?"left":"right","edge");counts.ssaDiamond++;}
 for(let n=0;n<=20;n++)for(let a0=-3;a0<=3;a0++)for(let b0=-3;b0<=3;b0++){
   const result=runSSA(swapLoop,{n,a0,b0});let a=a0,b=b0;
   const headers=result.trace.filter(t=>t.block==="header");eq(headers.length,n+1,"header length");
   for(let i=0;i<=n;i++){eq(headers[i].phi,[["i",i],["a",a],["b",b]],"parallel phi");counts.ssaTrace++;if(i<n)[a,b]=[b,a];}
   eq(result.value,[a,b,n],"loop");counts.ssaLoop++;
 }
 return counts;
}
console.log(test());
