function verify(code,locals,params,maxStack=64){
  const fail=m=>{throw Error(m)};
  if(!Array.isArray(code)||!code.length||!Number.isInteger(locals)||locals<0||locals>30||!Number.isInteger(params)||params<0||params>locals||!Number.isInteger(maxStack)||maxStack<0)fail("header");
  const effects={CONST:[0,1],LOAD:[0,1],STORE:[1,0],ADD:[2,1],SUB:[2,1],MUL:[2,1],JZ:[1,0],JMP:[0,0],RET:[1,0]};
  for(const ins of code){
    if(!Array.isArray(ins)||typeof ins[0]!=="string"||!Object.hasOwn(effects,ins[0]))fail("opcode");
    const [op,x]=ins, has=["CONST","LOAD","STORE","JZ","JMP"].includes(op);
    if(ins.length!==(has?2:1))fail("arity");
    if(has&&!Number.isInteger(x))fail("operand");
    if(op==="CONST"&&(x<-2147483648||x>2147483647))fail("constant");
    if(["LOAD","STORE"].includes(op)&&(x<0||x>=locals))fail("local index");
    if(["JZ","JMP"].includes(op)&&(x<0||x>=code.length))fail("jump target");
  }
  const states=Array(code.length).fill(null),q=[0];states[0]=[0,(1<<params)-1];let peak=0;
  for(let i=0;i<q.length;i++){
    const pc=q[i],[op,x]=code[pc],[pop,push]=effects[op];let [h,mask]=states[pc];
    if(h<pop)fail("underflow");
    if(op==="LOAD"&&!(mask&(1<<x)))fail("uninitialized");
    if(op==="RET"&&h!==1)fail("return height");
    if(op==="STORE")mask|=1<<x;
    h=h-pop+push;peak=Math.max(peak,h);
    if(h>maxStack)fail("overflow");
    const successors=op==="RET"?[]:op==="JMP"?[x]:op==="JZ"?[x,pc+1]:[pc+1];
    for(const s of successors){
      if(s>=code.length)fail("fallthrough");
      if(states[s]===null){states[s]=[h,mask];q.push(s);}
      else {if(states[s][0]!==h)fail("join height");const merged=states[s][1]&mask;if(merged!==states[s][1]){states[s]=[h,merged];q.push(s);}}
    }
  }
  return {states,peak};
}

function run(code,locals,args,maxStack=64,fuel=10000){
  if(!Array.isArray(args)||!Number.isInteger(fuel)||fuel<0)throw Error("arguments");
  for(let i=0;i<args.length;i++){const x=args[i];if(!Object.hasOwn(args,i)||!Number.isInteger(x)||x<-2147483648||x>2147483647)throw Error("arguments");}
  verify(code,locals,args.length,maxStack);
  const l=Array(locals).fill(undefined),s=[];args.forEach((x,i)=>l[i]=x);let pc=0,peak=0;
  for(let n=0;n<fuel;n++){
    const [op,x]=code[pc++];let a,b;
    switch(op){
      case "CONST":s.push(x);break;
      case "LOAD":s.push(l[x]);break;
      case "STORE":l[x]=s.pop();break;
      case "ADD":b=s.pop();a=s.pop();s.push((a+b)|0);break;
      case "SUB":b=s.pop();a=s.pop();s.push((a-b)|0);break;
      case "MUL":b=s.pop();a=s.pop();s.push(Math.imul(a,b));break;
      case "JMP":pc=x;break;
      case "JZ":if(s.pop()===0)pc=x;break;
      case "RET":return {value:s.pop(),peak,steps:n+1};
    }
    peak=Math.max(peak,s.length);
  }
  throw Error("fuel");
}

function test(){
  let counts={arithmetic:0,branches:0,loops:0,peakChecks:0,rejections:0,initCases:0};const eq=(a,b)=>{if(a!==b)throw Error("mismatch "+a+" "+b)};
  const wrap=x=>Number(BigInt.asIntN(32,x));
  const vals=[-2147483648,-100,-1,0,1,17,2147483647];
  for(const a of vals)for(const b of vals)for(const c of vals){
    const p=[["LOAD",0],["LOAD",1],["SUB"],["LOAD",2],["MUL"],["RET"]];
    const r=run(p,3,[a,b,c]);eq(r.value,wrap((BigInt(a)-BigInt(b))*BigInt(c)));counts.arithmetic++;eq(r.peak,2);counts.peakChecks++;
  }
  for(const a of vals)for(const b of vals)for(const cond of vals){
    const p=[["LOAD",0],["JZ",6],["LOAD",1],["CONST",2],["MUL"],["JMP",9],["LOAD",2],["CONST",3],["ADD"],["RET"]];
    const r=run(p,3,[cond,a,b]);eq(r.value,wrap(cond?BigInt(a)*2n:BigInt(b)+3n));counts.branches++;eq(r.peak,2);counts.peakChecks++;
  }
  const loop=[["CONST",0],["STORE",1],["LOAD",0],["JZ",13],["LOAD",1],["LOAD",0],["ADD"],["STORE",1],["LOAD",0],["CONST",1],["SUB"],["STORE",0],["JMP",2],["LOAD",1],["RET"]];
  for(let n=0;n<=200;n++){let r=run(loop,2,[n]);eq(r.value,Number(BigInt(n)*(BigInt(n)+1n)/2n));counts.loops++;eq(r.peak,n?2:1);counts.peakChecks++;}
  const bad=(f,m)=>{let e;try{f()}catch(x){e=x}if(!e||e.message!==m)throw Error("expected "+m+" got "+e);counts.rejections++;};
  bad(()=>verify([["ADD"],["RET"]],0,0),"underflow");
  bad(()=>verify([["CONST",1],["RET"]],0,0,0),"overflow");
  bad(()=>verify([["JMP",2]],0,0),"jump target");
  bad(()=>verify([["CONST",0]],0,0),"fallthrough");
  bad(()=>verify([["LOAD",0],["RET"]],1,0),"uninitialized");
  bad(()=>verify([["LOAD",0],["JZ",4],["CONST",7],["JMP",4],["CONST",1],["RET"]],1,1),"join height");
  bad(()=>verify([["CONST",1],["CONST",2],["RET"]],0,0),"return height");
  bad(()=>verify([["JMP",0],["BOGUS"]],0,0),"opcode");
  bad(()=>verify([["CONST",2147483648],["RET"]],0,0),"constant");
  bad(()=>verify([["LOAD",1],["RET"]],1,1),"local index");
  bad(()=>run([["JMP",0]],0,[],64,10),"fuel");
  // Both branches must initialize local 1, even when concrete input selects the safe path.
  for(const left of [false,true])for(const right of [false,true]){
    const p=[["LOAD",0],["JZ",5],["CONST",5],left?["STORE",1]:["STORE",2],["JMP",7],["CONST",6],right?["STORE",1]:["STORE",2],["LOAD",1],["RET"]];
    if(left&&right){eq(run(p,3,[1]).value,5);eq(run(p,3,[0]).value,6);}
    else bad(()=>verify(p,3,1),"uninitialized");counts.initCases++;
  }
  // Backedge can weaken a join's initialized-mask only if entry paths disagree; here first iteration lacks local 1.
  bad(()=>verify([["LOAD",0],["JZ",6],["CONST",1],["STORE",1],["JMP",0],["JMP",0],["LOAD",1],["RET"]],2,1),"uninitialized");
  return counts;
}
function regression(){
  const counts={argumentRejects:0,opcodeRejects:0,validCases:0};
  const load=[["LOAD",0],["RET"]];
  function bad(f,m,k){let e;try{f()}catch(x){e=x}if(!e||e.message!==m)throw Error("expected "+m+" got "+e);counts[k]++;}
  for(const args of [Array(1),[1,,3],[undefined],[null],[NaN],[Infinity],[1.5],[2147483648],[-2147483649],["1"],[1n],[true]])bad(()=>run(load,3,args),"arguments","argumentRejects");
  const inherited=Array(1);Object.setPrototypeOf(inherited,Object.assign(Object.create(Array.prototype),{0:7}));bad(()=>run(load,1,inherited),"arguments","argumentRejects");
  for(const op of [["RET"],["CONST"],new String("RET"),0,null,undefined,{},Symbol("RET")]){
    bad(()=>verify([["JMP",0],[op]],0,0),"opcode","opcodeRejects");
    bad(()=>verify([[op]],0,0),"opcode","opcodeRejects");
  }
  const values=[-2147483648,-1,0,1,2147483647];
  for(const n of values){if(run(load,1,[n]).value!==n)throw Error("load");counts.validCases++;}
  for(const a of values)for(const b of values)for(const op of ["ADD","SUB","MUL"]){
    const p=[["LOAD",0],["LOAD",1],[op],["RET"]];
    const x=BigInt(a),y=BigInt(b),expected=Number(BigInt.asIntN(32,op==="ADD"?x+y:op==="SUB"?x-y:x*y));
    if(run(p,2,[a,b]).value!==expected)throw Error("arithmetic");counts.validCases++;
  }
  if(run([["CONST",0],["RET"]],0,[]).value!==0)throw Error("no params");counts.validCases++;
  return counts;
}
console.log({original:test(),regression:regression()});
