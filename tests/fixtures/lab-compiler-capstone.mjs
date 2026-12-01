// R-013 v0.17 (#7320190564); V-071 teaching scope (#7321288504).
// Standalone educational expression language; node lab-compiler-capstone.mjs
function compile(source,optimize=false){
  if(typeof source!=="string"||source.length>4096)throw Error("source");
  const tokens=[];let pos=0;
  while(pos<source.length){
    const m=/^(?:\s+|[0-9]+|[A-Za-z_][A-Za-z_0-9]*|[()+*;=\-])/.exec(source.slice(pos));
    if(!m)throw Error("lex at "+pos);
    if(!/^\s/.test(m[0]))tokens.push(m[0]);pos+=m[0].length;
  }
  let i=0;const peek=()=>tokens[i],take=()=>tokens[i++],expect=t=>{if(take()!==t)throw Error("expected "+t)};
  const names=new Map(),bindings=[];
  function atom(){
    const t=take();
    if(t==="("){const a=expr();expect(")");return a;}
    if(t==="-")return {op:"neg",a:atom()};
    if(t!==undefined&&/^[0-9]+$/.test(t)){const v=BigInt(t);if(v>2147483647n)throw Error("literal range");return {op:"const",v:Number(v)};}
    if(names.has(t))return {op:"load",slot:names.get(t)};
    throw Error("unknown expression "+t);
  }
  function term(){let a=atom();while(peek()==="*"){take();a={op:"*",a,b:atom()};}return a;}
  function expr(){let a=term();while(peek()==="+"||peek()==="-"){const op=take();a={op,a,b:term()};}return a;}
  while(peek()==="let"){take();const name=take();if(!name||!/^[A-Za-z_][A-Za-z_0-9]*$/.test(name)||["let","return"].includes(name)||names.has(name))throw Error("binding");expect("=");const a=expr();expect(";");const slot=names.size;names.set(name,slot);bindings.push({slot,a});}
  expect("return");const result=expr();expect(";");if(i!==tokens.length)throw Error("trailing");
  const ast={bindings,result};
  const calc=(op,a,b)=>op==="+"?(a+b)|0:op==="-"?(a-b)|0:op==="*"?Math.imul(a,b):(-a)|0;
  const code=[];
  function fold(n){if(n.op==="const"||n.op==="load")return n;const a=fold(n.a),b=n.b?fold(n.b):null;if(a.op==="const"&&(!b||b.op==="const"))return {op:"const",v:calc(n.op,a.v,b?.v)};return {...n,a,...(b?{b}:{})};}
  function emit(n){if(n.op==="const"){code.push(["CONST",n.v]);return;}if(n.op==="load"){code.push(["LOAD",n.slot]);return;}emit(n.a);if(n.b)emit(n.b);code.push([{"+":"ADD","-":"SUB","*":"MUL",neg:"NEG"}[n.op]]);}
  for(const {slot,a} of bindings){emit(optimize?fold(a):a);code.push(["STORE",slot]);}
  emit(optimize?fold(result):result);code.push(["RET"]);
  return {tokens,ast,code,slots:names.size};
}

function execute(program){
  const {code,slots}=program;const s=[],locals=Array(slots).fill(undefined);let peak=0;
  for(const [op,x] of code){
    if(op==="CONST")s.push(x);
    else if(op==="LOAD"){if(locals[x]===undefined)throw Error("uninitialized");s.push(locals[x]);}
    else if(op==="STORE"){if(!s.length)throw Error("underflow");locals[x]=s.pop();}
    else if(op==="NEG"){if(!s.length)throw Error("underflow");s.push((-s.pop())|0);}
    else if(op==="RET"){if(s.length!==1)throw Error("return height");return {value:s.pop(),peak};}
    else{if(s.length<2)throw Error("underflow");const b=s.pop(),a=s.pop();if(op==="ADD")s.push((a+b)|0);else if(op==="SUB")s.push((a-b)|0);else if(op==="MUL")s.push(Math.imul(a,b));else throw Error("opcode");}
    peak=Math.max(peak,s.length);
  }throw Error("no return");
}

function test(){
  const counts={generatedPrograms:0,semanticChecks:0,structureChecks:0,fixedCases:0,rejections:0};const eq=(a,b)=>{if(a!==b)throw Error("mismatch "+a+" "+b)};
  const wrap=x=>BigInt.asIntN(32,x);let seed=1907;const rnd=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n;};
  const values=[0n,1n,2n,17n,2147483647n,65536n,123456789n];
  function gen(d,env){
    if(d===0||rnd(5)===0){if(env.length&&rnd(2)){const k=rnd(env.length);return {s:"v"+k,v:env[k]};}const v=values[rnd(values.length)];return {s:String(v),v};}
    const a=gen(d-1,env);if(rnd(4)===0)return {s:"-("+a.s+")",v:wrap(-a.v)};
    const b=gen(d-1,env),op=["+","-","*"][rnd(3)];return {s:"("+a.s+op+b.s+")",v:wrap(op==="+"?a.v+b.v:op==="-"?a.v-b.v:a.v*b.v)};
  }
  function check(src,expected){
    const a=compile(src),b=compile(src,true),ra=execute(a),rb=execute(b);
    eq(ra.value,Number(expected));eq(rb.value,Number(expected));counts.semanticChecks+=2;
    eq(b.code.length<=a.code.length,true);eq(b.slots,a.slots);eq(JSON.stringify(b.ast),JSON.stringify(a.ast));eq(ra.peak>=1&&rb.peak>=1,true);counts.structureChecks+=4;
  }
  for(let i=0;i<1200;i++){
    const env=[];let src="";for(let k=0;k<i%4;k++){const a=gen(3,env);src+="let v"+k+" = "+a.s+";\n";env.push(a.v);}
    const a=gen(4,env);check(src+"return "+a.s+";",a.v);counts.generatedPrograms++;
  }
  for(const [s,v] of [["return 2+3*4;",14n],["return (2+3)*4;",20n],["return 9-4-2;",3n],["return -2*3+7;",1n],["return 2147483647+1;",-2147483648n],["return 65536*65536;",0n],["let x=2;let y=x*3;return y-x;",4n],["return --3;",3n]]){check(s,v);counts.fixedCases++;}
  for(const s of ["","return 1","return 1;2","return @;","return (1+2;","return 2 3;","return x;","let x=x;return x;","let x=1;let x=2;return x;","let return=1;return 2;","return 2147483648;","let x=1;","return 1+;","return 1/2;","return 1;return 2;"]){let threw=false;try{compile(s)}catch(e){threw=true;}eq(threw,true);counts.rejections++;}
  return counts;
}

console.log(JSON.stringify(test()));
