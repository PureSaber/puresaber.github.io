function clamp(x,lo,hi){if(![x,lo,hi].every(Number.isSafeInteger)||lo>hi)throw new RangeError("invalid bounds or input");return x<lo?lo:x>hi?hi:x;}

function alternate(x,lo,hi){if(![x,lo,hi].every(Number.isSafeInteger)||lo>hi)throw new RangeError("invalid bounds or input");return Math.min(hi,Math.max(lo,x));}

function oracle(x,lo,hi){return [lo,x,hi].sort((a,b)=>a<b?-1:a>b?1:0)[1];}

function test(){let cases=0,checks=0,rejections=0;const eq=(a,b)=>{if(a!==b)throw Error(`${a} != ${b}`);checks++};for(let lo=-5;lo<=5;lo++)for(let hi=lo;hi<=5;hi++)for(let x=-5;x<=5;x++){cases++;let y=clamp(x,lo,hi);eq(y,oracle(x,lo,hi));eq(alternate(x,lo,hi),y);eq(y>=lo&&y<=hi,true);eq(clamp(y,lo,hi),y);if(x<5)eq(clamp(x+1,lo,hi)>=y,true);}const invalid=[[0,2,1],[NaN,0,2],[1.5,0,2],[1,0,Infinity],[1,0,Number.MAX_SAFE_INTEGER+1],["1",0,2],[1,undefined,2]];for(const a of invalid)for(const f of [clamp,alternate]){let caught=false;try{f(...a)}catch(e){caught=e instanceof RangeError}eq(caught,true);rejections++}const suite=[[-1,0,4,0],[0,0,4,0],[2,0,4,2],[4,0,4,4],[5,0,4,4],[3,2,2,2]];const mutants=[(x,l,h)=>x<l?l+1:x>h?h:x,(x,l,h)=>x>h?h-1:x<l?l:x,(x,l,h)=>x===l?l+1:clamp(x,l,h),(x,l,h)=>x===h?h-1:clamp(x,l,h),(x,l,h)=>Math.max(l,x),(x,l,h)=>l===h?x:clamp(x,l,h),(x,l,h)=>x>l&&x<h?l:clamp(x,l,h)];for(const [x,l,h,y] of suite)eq(clamp(x,l,h),y);const detected=mutants.map(m=>suite.some(([x,l,h,y])=>m(x,l,h)!==y));eq(detected.every(Boolean),true);for(const x of [Number.MIN_SAFE_INTEGER,Number.MAX_SAFE_INTEGER])eq(clamp(x,-2,2),oracle(x,-2,2));return {cases,checks,rejections,mutants:mutants.length,detected:detected.filter(Boolean).length,selectedTests:suite.length};}

console.log(JSON.stringify(test()));
