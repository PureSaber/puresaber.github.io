// Original Researcher R-013 teaching model, Issue #16 comment 7302393056.
// Run: node lab-compiler-ir.mjs (standard JavaScript; teaching scope, not a production compiler).
function lr0(start, rules) {
  const p=[["@start",[start]],...rules], nt=new Set(p.map(x=>x[0])), ts=[...new Set(p.flatMap(x=>x[1]).filter(x=>!nt.has(x))),"$"];
  const closure=seed=>{const s=new Set(seed),q=[...s];for(let i=0;i<q.length;i++){const [a,b]=q[i].split(":").map(Number), x=p[a][1][b];if(nt.has(x))p.forEach(([l],j)=>{if(l===x&&!s.has(j+":0")){s.add(j+":0");q.push(j+":0")}})}return [...s].sort()};
  const states=[closure(["0:0"])],ids=new Map([[states[0].join(","),0]]),action=[],go=[],conflicts=[];
  function put(i,x,v){let old=action[i].get(x);if(old!==undefined&&old!==v){conflicts.push([i,x,old,v]);return}action[i].set(x,v)}
  for(let i=0;i<states.length;i++){action[i]=new Map();go[i]=new Map();const moves=new Map();
    for(const k of states[i]){let [a,b]=k.split(":").map(Number),x=p[a][1][b];if(x===undefined){if(a===0)put(i,"$","accept");else for(const t of ts)put(i,t,"r"+a)}else{if(!moves.has(x))moves.set(x,[]);moves.get(x).push(a+":"+(b+1))}}
    for(const [x,seed] of moves){let s=closure(seed),k=s.join(",");if(!ids.has(k)){ids.set(k,states.length);states.push(s)}let j=ids.get(k);if(nt.has(x))go[i].set(x,j);else put(i,x,"s"+j)}
  }
  return {p,ts,states,action,go,conflicts};
}

function recognizeLR(m,tokens){if(m.conflicts.length)throw Error("conflicting grammar");if(tokens.some(t=>t==="$"||!m.ts.includes(t)))return false;const s=[0],t=[...tokens,"$"];let i=0;for(let steps=0;steps<100*(t.length+1);steps++){const a=m.action[s.at(-1)].get(t[i]);if(!a)return false;if(a==="accept")return i===tokens.length;if(a[0]==="s"){s.push(Number(a.slice(1)));i++}else{const [l,r]=m.p[Number(a.slice(1))];s.length-=r.length;const j=m.go[s.at(-1)].get(l);if(j===undefined)throw Error("missing goto");s.push(j)}}throw Error("step limit");}

function lowerExpr(ast){const code=[];function visit(e){if(typeof e==="number")return {constant:e};const [op,a,b]=e,left=visit(a),right=visit(b),dest=code.length;code.push({dest,op,left,right});return {temp:dest}}const result=visit(ast);return {code,result}}

function runIR(ir){const values=[];const read=x=>"constant" in x?x.constant:values[x.temp];for(const {dest,op,left,right} of ir.code){const a=read(left),b=read(right);values[dest]=op==="+"?a+b:op==="-"?a-b:a*b}return read(ir.result)}

function cfg(code){if(!code.length)return [];const labels=new Map(),leaders=new Set([0]),term=new Set(["jmp","br","ret"]);code.forEach((a,i)=>{if(a[0]==="label"){if(labels.has(a[1]))throw Error("duplicate label");labels.set(a[1],i);leaders.add(i)}if(term.has(a[0])&&i+1<code.length)leaders.add(i+1)});const starts=[...leaders].sort((a,b)=>a-b),owner=[];const blocks=starts.map((start,i)=>{const end=starts[i+1]??code.length;for(let k=start;k<end;k++)owner[k]=i;return {start,end,succ:[]}});const target=name=>{if(!labels.has(name))throw Error("missing target");return owner[labels.get(name)]};blocks.forEach((b,i)=>{const a=code[b.end-1];b.succ=[...new Set(a[0]==="jmp"?[target(a[1])]:a[0]==="br"?[target(a[1]),target(a[2])]:a[0]==="ret"?[]:i+1<blocks.length?[i+1]:[])]});return blocks}

const grammar=[["E",["E","+","T"]],["E",["T"]],["T",["n"]],["T",["(","E",")"]]];
const m=lr0("E",grammar);
console.log(m.states.length,recognizeLR(m,["n","+","(","n",")"]));
console.log(runIR(lowerExpr(["-",9,["*",2,3]])));
console.log(cfg([["label","entry"],["br","yes","no"],["label","yes"],["ret"],["label","no"],["ret"]]));

// Builder: independent expression grammar, AST evaluator and explicit CFG checks.
function checkIR(){
 function eq(a,b){if(JSON.stringify(a)!==JSON.stringify(b))throw Error("oracle disagreement "+JSON.stringify({a,b}))}
 let lr=0,ir=0,edges=0;
 function oracle(tokens){let depth=0,needAtom=true;for(const t of tokens){if(t==="n"&&needAtom)needAtom=false;else if(t==="("&&needAtom)depth++;else if(t===")"&&!needAtom&&depth>0)depth--;else if(t==="+"&&!needAtom)needAtom=true;else return false}return !needAtom&&depth===0}
 function walk(xs,d){eq(recognizeLR(m,xs),oracle(xs));lr++;if(d)for(const x of ["n","+","(",")"])walk([...xs,x],d-1)}
 walk([],7);
 const ev=e=>typeof e==="number"?e:e[0]==="+"?ev(e[1])+ev(e[2]):e[0]==="-"?ev(e[1])-ev(e[2]):ev(e[1])*ev(e[2]);
 for(let i=-5;i<=5;i++)for(let j=-5;j<=5;j++)for(const a of ["+","-","*"])for(const b of ["+","-","*"]){const tree=[a,i,[b,j,3]];eq(runIR(lowerExpr(tree)),ev(tree));ir++}
 for(let i=1;i<=30;i++){const code=[["label","entry"],["jmp","end"],...Array.from({length:i},()=>["work"]),["label","end"],["ret"]];const blocks=cfg(code);eq(blocks.map(b=>b.succ),[[2],[2],[]]);eq(blocks.map(b=>[b.start,b.end]),[[0,2],[2,2+i],[2+i,4+i]]);edges+=2}
 eq(cfg([]),[]);
 for(const bad of [[["jmp","missing"]],[["label","a"],["label","a"]]]){let failed=false;try{cfg(bad)}catch{failed=true}eq(failed,true)}
 console.log(JSON.stringify({lr,ir,cfgChecks:edges+3}));
}
checkIR();
