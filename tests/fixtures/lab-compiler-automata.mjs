// Original Researcher R-013 teaching model, Issue #16 comment 7300275218.
// Run: node lab-compiler-automata.mjs (standard JavaScript; teaching scope, not a production compiler).
function determinize(nfa){
 const {alphabet,start,accept,edges}=nfa;
 const close=xs=>{const s=new Set(xs),q=[...s];for(let i=0;i<q.length;i++)for(const [a,c,b] of edges)if(a===q[i]&&c===null&&!s.has(b)){s.add(b);q.push(b)}return [...s].sort((a,b)=>a-b)};
 const states=[],ids=new Map(),trans=[],final=[];
 function intern(xs){const s=close(xs),k=JSON.stringify(s);if(!ids.has(k)){ids.set(k,states.length);states.push(s)}return ids.get(k)}
 intern([start]);for(let i=0;i<states.length;i++){final[i]=states[i].some(x=>accept.includes(x));trans[i]=Object.fromEntries(alphabet.map(c=>[c,intern(edges.filter(([a,b])=>states[i].includes(a)&&b===c).map(e=>e[2]))]))}
 return {states,trans,final};
}

function accepts(d,s){let q=0;for(const c of s){if(!Object.hasOwn(d.trans[q],c))return false;q=d.trans[q][c]}return d.final[q]}

function grammarTables(g,start){
 const nts=Object.keys(g),non=new Set(nts),nullable=new Set(),first=Object.fromEntries(nts.map(n=>[n,new Set()])),follow=Object.fromEntries(nts.map(n=>[n,new Set()]));
 const add=(s,xs)=>{let changed=false;for(const x of xs)if(!s.has(x)){s.add(x);changed=true}return changed};
 const nullSeq=rhs=>rhs.every(x=>nullable.has(x));
 let changed=true;while(changed){changed=false;for(const n of nts)for(const rhs of g[n])if(nullSeq(rhs)&&!nullable.has(n)){nullable.add(n);changed=true}}
 function firstSeq(rhs){const out=new Set();for(const x of rhs){if(!non.has(x)){out.add(x);break}add(out,first[x]);if(!nullable.has(x))break}return out}
 changed=true;while(changed){changed=false;for(const n of nts)for(const rhs of g[n])if(add(first[n],firstSeq(rhs)))changed=true}
 follow[start].add("$");changed=true;while(changed){changed=false;for(const n of nts)for(const rhs of g[n])for(let i=0;i<rhs.length;i++){const x=rhs[i];if(!non.has(x))continue;const suffix=rhs.slice(i+1);if(add(follow[x],firstSeq(suffix)))changed=true;if(nullSeq(suffix)&&add(follow[x],follow[n]))changed=true}}
 const table=Object.fromEntries(nts.map(n=>[n,new Map()])),conflicts=[];
 for(const n of nts)for(let i=0;i<g[n].length;i++){const rhs=g[n][i],look=firstSeq(rhs);if(nullSeq(rhs))add(look,follow[n]);for(const a of look){const cell=table[n].get(a)||[];cell.push(i);table[n].set(a,cell);if(cell.length===2)conflicts.push([n,a])}}
 return {nullable,first,follow,table,conflicts};
}

function recognize(g,start,tokens,t){if(t.conflicts.length)throw Error("non-LL(1)");const input=[...tokens,"$"],stack=["$",start];let i=0;while(stack.length){const x=stack.pop(),a=input[i];if(Object.hasOwn(g,x)){const cell=t.table[x].get(a);if(!cell)return false;stack.push(...g[x][cell[0]].slice().reverse())}else{if(x!==a)return false;i++}}return i===input.length}

const nfa={"alphabet":["a","b"],"start":0,"accept":[4],"edges":[[0,null,1],[1,"a",1],[1,"b",1],[1,null,2],[2,"a",3],[3,"b",5],[5,"b",4]]};
const epsilon={"alphabet":["a","b"],"start":0,"accept":[1],"edges":[[0,null,1],[1,null,0],[1,"a",1]]};
const g={"S":[["(","S",")","S"],["x","S"],[]]};
const tables=grammarTables(g,"S");

// Builder: enumerate words and compare to independent language predicates.
function checkAutomata(){
 const a=determinize(nfa),e=determinize(epsilon);let dfa=0,ll=0;
 function words(alphabet,max,fn,s=""){fn(s);if(s.length<max)for(const c of alphabet)words(alphabet,max,fn,s+c)}
 function eq(a,b){if(a!==b)throw Error("oracle disagreement "+a+" "+b)}
 words(["a","b"],10,s=>{eq(accepts(a,s),s.endsWith("abb"));eq(accepts(e,s),/^a*$/.test(s));dfa+=2});
 words(["(",")","x"],8,s=>{let depth=0,valid=true;for(const c of s){if(c==="(")depth++;if(c===")")depth--;if(depth<0)valid=false}eq(recognize(g,"S",[...s],tables),valid&&depth===0);ll++});
 eq(tables.conflicts.length,0);eq(tables.nullable.has("S"),true);eq(tables.follow.S.has("$"),true);
 const bad={S:[["x"],["x","x"]]};eq(grammarTables(bad,"S").conflicts.length,1);
 console.log(JSON.stringify({dfa,ll,grammar:4}));
}
checkAutomata();
