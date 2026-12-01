// Original Researcher R-013 teaching model, Issue #16 comment 7309190491.
// Run: node lab-compiler-induction.mjs. Standalone teaching model; no dependencies or production compiler claims.
const add=(a,b)=>(a+b)|0, mul=(a,b)=>Math.imul(a,b);

function affine(e){
 if(typeof e==="number"&&Number.isInteger(e)&&e===(e|0))return [0,e];
 if(e==="i")return [1,0];
 if(!Array.isArray(e)||e.length!==3)return null;
 const [op,l,r]=e, a=affine(l),b=affine(r);if(!a||!b)return null;
 if(op==="+")return [add(a[0],b[0]),add(a[1],b[1])];
 if(op==="-")return [add(a[0],-b[0]),add(a[1],-b[1])];
 if(op==="*"&&(a[0]===0||b[0]===0))return [add(mul(a[0],b[1]),mul(a[1],b[0])),mul(a[1],b[1])];
 return null;
}

function recognize(p){
 if(p.backedges!==1||p.update[0]!=="+"||p.update[1]!=="i"||!Number.isInteger(p.update[2])||p.update[2]!==(p.update[2]|0))return null;
 const a=affine(p.expr);return a?{a:a[0],b:a[1],step:p.update[2]}:null;
}

function reduce(p){
 const f=recognize(p);return f?{...p,expr:p.expr,recurrence:{initial:add(mul(f.a,p.start),f.b),delta:mul(f.a,f.step)}}:p;
}

function evaluate(e,i,count){
 if(typeof e==="number")return e;if(e==="i")return i;
 const [op,l,r]=e,a=evaluate(l,i,count),b=evaluate(r,i,count);count[op]=(count[op]||0)+1;
 if(op==="+")return add(a,b);if(op==="-")return add(a,-b);if(op==="*")return mul(a,b);throw Error("unsupported operator");
}

function run(p,n){
 let i=p.start,j=p.recurrence?.initial,values=[],ops={};
 for(let k=0;k<n;k++){
 values.push(p.recurrence?j:evaluate(p.expr,i,ops));
 i=evaluate(p.update,i,ops);
 if(p.recurrence){j=add(j,p.recurrence.delta);ops["+"]=(ops["+"]||0)+1;}
 }
 return {values,exit:i,ops};
}

function tests(){
 const counts={programs:0,traceChecks:0,exitChecks:0,affineChecks:0,structureChecks:0,rejected:0};
 function ck(v,k){if(!v)throw Error(k);counts[k]++;}
 const w=x=>Number(BigInt.asIntN(32,x));
 for(const start of [-2147483648,-7,0,3,2147483647])for(const step of [-2147483648,-3,0,2,2147483647])for(const a of [-2147483648,-2,0,1,2147483647])for(const b of [-2147483648,-1,0,5,2147483647]){
 const p={start,update:["+", "i",step],expr:["-",["+",["*",a,"i"],b],1],backedges:1};
 const snapshot=JSON.stringify(p),f=recognize(p),q=reduce(p);
 ck(f.a===a&&f.b===w(BigInt(b)-1n)&&f.step===step,"affineChecks");
 ck(JSON.stringify(p)===snapshot&&q!==p&&q.update===p.update&&q.recurrence.delta===w(BigInt(a)*BigInt(step)),"structureChecks");
 for(const n of [0,1,2,7,33]){
 counts.programs++;
 const x=run(p,n),y=run(q,n);
 for(let k=0;k<n;k++){const i=BigInt(start)+BigInt(k)*BigInt(step);const expected=w(BigInt(a)*i+BigInt(b)-1n);ck(x.values[k]===expected&&y.values[k]===expected,"traceChecks");}
 ck(x.exit===w(BigInt(start)+BigInt(n)*BigInt(step))&&x.exit===y.exit,"exitChecks");
 ck((x.ops["*"]||0)===n&&(y.ops["*"]||0)===0&&x.values.length===y.values.length,"structureChecks");
 }
 }
 const base={start:3,update:["+", "i",2],expr:["*","i","i"],backedges:1};
 for(const p of [base,{...base,expr:["/","i",2]},{...base,expr:"x"},{...base,expr:4,backedges:2},{...base,expr:4,update:["+", "i","i"]},{...base,expr:4,update:["*","i",2]}])ck(recognize(p)===null&&reduce(p)===p,"rejected");
 return counts;
}

console.log(tests());
