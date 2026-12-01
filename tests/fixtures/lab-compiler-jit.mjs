// Abstract serial cost units, not timing or actual JIT compilation.
function tieredCost(n,t1,t2,exec=[5,2,1],compile=[4,20]){
  if(![n,t1,t2,...exec,...compile].every(x=>Number.isSafeInteger(x)&&x>=0&&x<=10000)||t1<1||t2<=t1||exec.length!==3||compile.length!==2)throw Error("model inputs");
  let total=0,tier=0;const calls=[0,0,0],transitions=[];
  for(let i=0;i<n;i++){
    if(i===t1||i===t2){total+=compile[tier];tier++;transitions.push({beforeCall:i+1,tier});}
    total+=exec[tier];calls[tier]++;
  }
  return {total,calls,transitions};
}
// Restricted to primitive Number and String. Explicit continuation after record(a).
function eligibleInt32(a,b){
  const i32=x=>typeof x==="number"&&Number.isInteger(x)&&!Object.is(x,-0)&&x>=-2147483648&&x<=2147483647;
  return i32(a)&&i32(b)&&i32(a+b);
}
function execute(a,b,specialized){
  if(![a,b].every(x=>typeof x==="number"||typeof x==="string")||typeof specialized!=="boolean")throw Error("model inputs");
  const effects=[a]; // already performed, before the guard
  const frame={pc:1,a,b}; // toy continuation at the addition
  if(specialized&&eligibleInt32(a,b))return {value:(a+b)|0,effects,path:"fast",resume:null};
  // Guard failure resumes at pc=1, never repeats record(a).
  return {value:frame.a+frame.b,effects,path:specialized?"deopt":"generic",resume:specialized?frame.pc:null};
}
function test(){
  const counts={costCases:0,costAssertions:0,guardCases:0,guardAssertions:0,fast:0,deopt:0,generic:0};
  function check(ok){if(!ok)throw Error("test mismatch");}
  for(let n=0;n<=80;n++)for(let t1=1;t1<=5;t1++)for(let t2=t1+1;t2<=t1+5;t2++){
    const e=[5,2,1],c=[4,20],r=tieredCost(n,t1,t2,e,c);
    const segments=[Math.min(n,t1),Math.max(0,Math.min(n,t2)-t1),Math.max(0,n-t2)];
    const oracle=segments.reduce((s,x,i)=>s+x*e[i],0)+(n>t1?c[0]:0)+(n>t2?c[1]:0);
    check(r.total===oracle);check(r.calls.every((x,i)=>x===segments[i]));check(r.transitions.length===Number(n>t1)+Number(n>t2));check(r.transitions.every((v,i)=>v.beforeCall===[t1+1,t2+1][i]&&v.tier===i+1));
    counts.costCases++;counts.costAssertions+=4;
  }
  const vals=[-2147483648,-2147483647,-1,-0,0,1,2147483646,2147483647,2147483648,-2147483649,1.5,NaN,Infinity,-Infinity,"","1","x"];
  for(const a of vals)for(const b of vals)for(const spec of [false,true]){
    const r=execute(a,b,spec);
    const expected=a+b;
    check(Object.is(r.value,expected));check(r.effects.length===1&&Object.is(r.effects[0],a));
    check(r.resume===(r.path==="deopt"?1:null));
    const valid=typeof a==="number"&&typeof b==="number"&&[a,b,expected].every(x=>Number.isInteger(x)&&x>=-(2**31)&&x<2**31&&!Object.is(x,-0));
    check(r.path===(!spec?"generic":valid?"fast":"deopt"));counts[r.path]++;counts.guardCases++;counts.guardAssertions+=4;
  }
  return counts;
}
console.log(test());
