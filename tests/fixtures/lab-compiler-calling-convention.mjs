// Original Researcher R-013 teaching model, Issue #16 comment 7313615043.
// Run: node lab-compiler-calling-convention.mjs. Standalone teaching model; no dependencies or production compiler claims.
function layout(outArgCount,locals,saved){
  if(!Number.isSafeInteger(outArgCount)||outArgCount<0||outArgCount>1000||!Number.isSafeInteger(locals)||locals<0||locals>1000||new Set(saved).size!==saved.length||saved.some(x=>!(/^(ra|s[0-9]|s10|s11)$/.test(x))))throw Error("invalid frame");
  const outgoing=Math.max(0,outArgCount-8)*8, size=Math.ceil((outgoing+locals*8+saved.length*8)/16)*16;
  return {outgoing,size,locals:Array.from({length:locals},(_,i)=>outgoing+8*i),saved:Object.fromEntries(saved.map((x,i)=>[x,size-8*(i+1)]))};
}

function pack(m,args){
  if(m.sp%16!==0)throw Error("misaligned call");
  args.forEach((v,i)=>{if(i<8)m.r["a"+i]=BigInt.asIntN(64,v);else m.mem.set(m.sp+8*(i-8),BigInt.asIntN(64,v));});
}

function unpack(m,n){
  if(m.sp%16!==0)throw Error("misaligned entry");
  return Array.from({length:n},(_,i)=>{const v=i<8?m.r["a"+i]:m.mem.get(m.sp+8*(i-8));if(typeof v!=="bigint")throw Error("missing argument");return v;});
}

function nested(m,token,stats){
  const entry=m.sp, incoming=unpack(m,10),d=Number(incoming[0]), payload=incoming.slice(1),sum=BigInt.asIntN(64,payload.reduce((a,b)=>a+b,0n));
  if(!Number.isInteger(d)||d<0||d>32||m.r.ra!==token)throw Error("invalid entry");
  stats.calls++;
  const initialS=m.r.s0;
  if(d===0){
    m.r.t0=-99n; for(let i=1;i<8;i++)m.r["a"+i]=-1n;
    m.r.a0=sum;
  }else{
    const l=layout(10,1,["ra","s0"]); m.sp-=l.size;
    if(m.sp%16!==0)throw Error("misaligned frame");
    m.mem.set(m.sp+l.saved.ra,m.r.ra);m.mem.set(m.sp+l.saved.s0,m.r.s0);
    m.r.s0=payload[0];m.r.t0=sum;
    m.mem.set(m.sp+l.locals[0],m.r.t0);
    // Read original stack arguments relative to the entry SP, not the new SP.
    if(m.mem.get(m.sp+l.size)!==incoming[8]||m.mem.get(m.sp+l.size+8)!==incoming[9])throw Error("incoming offset");
    stats.incomingChecks+=2;
    pack(m,[BigInt(d-1),...payload.map(x=>BigInt.asIntN(64,x+1n))]);
    m.r.ra=token+1n; nested(m,token+1n,stats);
    const child=m.r.a0;
    m.r.t0=m.mem.get(m.sp+l.locals[0]);m.r.a0=BigInt.asIntN(64,m.r.t0+child);
    m.r.s0=m.mem.get(m.sp+l.saved.s0);m.r.ra=m.mem.get(m.sp+l.saved.ra);
    for(let i=0;i<l.size;i+=8)m.mem.delete(m.sp+i);
    m.sp+=l.size;
  }
  if(m.sp!==entry||m.r.s0!==initialS||m.r.ra!==token)throw Error("return contract");
  stats.returnChecks+=3;
}

function test(){
 const stats={layouts:0,layoutChecks:0,argumentCases:0,argumentChecks:0,nestedCases:0,calls:0,incomingChecks:0,returnChecks:0,resultChecks:0,rejections:0};const check=(v,key)=>{if(!v)throw Error(key);stats[key]++};
 const saved=["ra","s0","s1","s2","s3","s4","s5","s6","s7","s8","s9","s10","s11"];
 for(let n=0;n<=24;n++)for(let l=0;l<=12;l++)for(let s=0;s<=saved.length;s++){
   const x=layout(n,l,saved.slice(0,s)), off=[...Array.from({length:Math.max(n-8,0)},(_,i)=>8*i),...x.locals,...Object.values(x.saved)];
   stats.layouts++;check(x.size%16===0,"layoutChecks");check(x.size>=off.length*8&&x.size-off.length*8<16,"layoutChecks");
   check(new Set(off).size===off.length,"layoutChecks");check(off.every(i=>i%8===0&&i>=0&&i<x.size),"layoutChecks");
 }
 for(let n=0;n<=32;n++)for(let seed=0;seed<10;seed++){
   const args=Array.from({length:n},(_,i)=>BigInt.asIntN(64,(1n<<63n)-BigInt(seed*77+i*31)));
   const m={sp:65536,r:{},mem:new Map()};pack(m,args);const actual=unpack(m,n);stats.argumentCases++;
   for(let i=0;i<n;i++){check(actual[i]===args[i],"argumentChecks");check((i<8?m.r["a"+i]:m.mem.get(65536+8*(i-8)))===args[i],"argumentChecks")}
 }
 for(let d=0;d<=16;d++)for(let seed=0;seed<30;seed++){
   const payload=Array.from({length:9},(_,i)=>BigInt.asIntN(64, (seed%2?1n<<63n:0n)+BigInt(seed*19-i*71)));
   const m={sp:65536,r:{s0:123n,ra:10n,t0:555n},mem:new Map()};pack(m,[BigInt(d),...payload]);nested(m,10n,stats);stats.nestedCases++;
   const D=BigInt(d), expected=BigInt.asIntN(64,(D+1n)*payload.reduce((a,b)=>a+b,0n)+9n*D*(D+1n)/2n);
   check(m.r.a0===expected,"resultChecks");check(m.sp===65536&&m.r.s0===123n&&m.r.ra===10n,"resultChecks");check(m.mem.size===2,"resultChecks");
 }
 for(const fn of [()=>layout(-1,0,[]),()=>layout(0,1,["a0"]),()=>layout(0,1,["s0","s0"]),()=>pack({sp:7,r:{},mem:new Map()},[]),()=>unpack({sp:16,r:{},mem:new Map()},1)]){let ok=false;try{fn()}catch{ok=true}check(ok,"rejections")}
 return stats;
}
console.log(JSON.stringify(test()));
