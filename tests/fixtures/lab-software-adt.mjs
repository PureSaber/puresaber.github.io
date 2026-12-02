// Original teaching model, Node.js ES module; no dependencies.
// Abstract value: mutable subset of integers 0..7; -0 denotes 0.
// Constructor copies input, values() returns a fresh ascending array.
// add/delete return whether membership changed, has returns membership.
function member(x) {
  if (!Number.isInteger(x) || x < 0 || x > 7) throw new RangeError("member");
  return x === 0 ? 0 : x;
}
function input(xs) {
  if (!Array.isArray(xs)) throw new TypeError("array required");
  const out = [];
  for (let i=0; i<xs.length; i++) {
    if (!Object.hasOwn(xs,i)) throw new TypeError("sparse array");
    out.push(member(xs[i]));
  }
  return out;
}
export class ArraySmallSet {
  #items;
  // RI: dense strictly increasing array of canonical integers 0..7.
  // AF: mathematical set of its elements.
  constructor(xs=[]) {
    this.#items = [...new Set(input(xs))].sort((a,b)=>a-b);
    this.#check();
  }
  #check() {
    if (!this.#items.every((x,i)=>Number.isInteger(x)&&x>=0&&x<=7&&!Object.is(x,-0)&&(i===0||this.#items[i-1]<x))) throw new Error("RI");
  }
  has(x) { return this.#items.includes(member(x)); }
  add(x) {
    x=member(x);
    if (this.#items.includes(x)) return false;
    this.#items.push(x); this.#items.sort((a,b)=>a-b); this.#check(); return true;
  }
  delete(x) {
    const i=this.#items.indexOf(member(x));
    if (i<0) return false;
    this.#items.splice(i,1); this.#check(); return true;
  }
  values() { return this.#items.slice(); }
}
export class BitSmallSet {
  #bits=0;
  // RI: integer mask in [0,255]. AF: set of positions of 1 bits.
  constructor(xs=[]) {
    for(const x of input(xs)) this.#bits |= 1<<x;
    this.#check();
  }
  #check() { if(!Number.isInteger(this.#bits)||this.#bits<0||this.#bits>255) throw new Error("RI"); }
  has(x) { return (this.#bits & (1<<member(x)))!==0; }
  add(x) {
    x=member(x); const changed=!this.has(x);
    this.#bits |= 1<<x; this.#check(); return changed;
  }
  delete(x) {
    x=member(x); const changed=this.has(x);
    this.#bits &= ~(1<<x); this.#check(); return changed;
  }
  values() { return Array.from({length:8},(_,i)=>i).filter(i=>this.has(i)); }
}
// Deliberately unsafe counterexample; no general-purpose API claim.
export function leakyArray(xs) { return {values:()=>xs}; }
export function test() {
  const counts={states:0,transitions:0,assertions:0,aliasChecks:0,rejections:0,leakWitnesses:0};
  function ok(v){if(!v) throw new Error("assertion failed");counts.assertions++;}
  function equal(a,b){return a.length===b.length&&a.every((x,i)=>Object.is(x,b[i]));}
  function observe(s,b){const expected=b.flatMap((v,i)=>v?[i]:[]);ok(equal(s.values(),expected));for(let i=0;i<8;i++)ok(s.has(i)===b[i]);}
  for(let mask=0;mask<256;mask++){
    // Reference: boolean vector, not the tested representation's methods.
    const b=Array.from({length:8},(_,i)=>Math.floor(mask/2**i)%2===1);
    const xs=b.flatMap((v,i)=>v?[i]:[]).reverse();
    for(const C of [ArraySmallSet,BitSmallSet]){
      counts.states++;
      const init=[...xs,...xs], s=new C(init); observe(s,b);
      init.push(99); observe(s,b); counts.aliasChecks++;
      const snapshot=s.values(); snapshot.push(99); observe(s,b); counts.aliasChecks++;
      for(let x=0;x<8;x++)for(const op of ["add","delete"]){
        const t=new C(xs), q=b.slice(), target=op==="add";
        ok(t[op](x)===(q[x]!==target)); q[x]=target;
        observe(t,q); ok(t[op](x)===false); observe(t,q); counts.transitions++;
      }
    }
  }
  for(const C of [ArraySmallSet,BitSmallSet]){
    const s=new C([-0,0]);
    ok(equal(new C().values(),[])); ok(equal(new C(undefined).values(),[]));ok(equal(s.values(),[0]));ok(s.has(-0));ok(!s.add(-0));ok(s.delete(-0));ok(equal(s.values(),[]));
    for(const bad of [-1,8,1.5,NaN,Infinity,"1",null,undefined]){
      for(const f of [()=>new C([bad]),()=>s.has(bad),()=>s.add(bad),()=>s.delete(bad)]){
        let rejected=false;try{f();}catch(e){rejected=e instanceof RangeError;}ok(rejected);counts.rejections++;
      }
      ok(equal(s.values(),[]));
    }
    for(const bad of [null,{},Array(1),0,false,"",new Uint8Array(0)]){
      let rejected=false;try{new C(bad);}catch(e){rejected=e instanceof TypeError;}ok(rejected);counts.rejections++;
    }
  }
  const external=[1,3], leak=leakyArray(external);
  external.push(1); ok(leak.values().length===3); counts.leakWitnesses++;
  leak.values().push(99); ok(external.includes(99)); counts.leakWitnesses++;
  return counts;
}

// Builder: execute the original teaching assertions when running this downloadable script.
console.log(JSON.stringify(test()));
