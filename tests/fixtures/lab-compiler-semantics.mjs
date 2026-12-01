// Original Researcher R-013 teaching model, Issue #16 comment 7301384555.
// Run: node lab-compiler-semantics.mjs (standard JavaScript; teaching scope, not a production compiler).
function resolveScopes(ops){
 const frames=[new Map()],out=[];
 for(const [op,name,id] of ops){
  if(op==="enter"){frames.push(new Map());continue}
  if(op==="exit"){if(frames.length===1)throw Error("root exit");frames.pop();continue}
  if(op==="declare"){const f=frames.at(-1);if(f.has(name))out.push(["duplicate",name]);else{f.set(name,id);out.push(["declared",id])}continue}
  if(op==="use"){let binding=null;for(let i=frames.length-1;i>=0;i--)if(frames[i].has(name)){binding=frames[i].get(name);break}out.push(binding===null?["unbound",name]:["bound",binding]);continue}
  throw Error("unknown operation");
 }
 return out;
}
function typeCheck(program){
 const env=[new Map()],types=[];
 const lookup=n=>{for(let i=env.length-1;i>=0;i--)if(env[i].has(n))return env[i].get(n);throw Error("unbound:"+n)};
 const expect=(got,want)=>{if(got!==want)throw Error("type:"+want+":"+got)};
 function expr(e){
  let t;
  switch(e[0]){
   case "int":t="int";break;
   case "bool":t="bool";break;
   case "var":t=lookup(e[1]);break;
   case "+":expect(expr(e[1]),"int");expect(expr(e[2]),"int");t="int";break;
   case "<":expect(expr(e[1]),"int");expect(expr(e[2]),"int");t="bool";break;
   case "&&":expect(expr(e[1]),"bool");expect(expr(e[2]),"bool");t="bool";break;
   case "==":{const a=expr(e[1]),b=expr(e[2]);expect(b,a);t="bool";break}
   default:throw Error("unsupported expression");
  }
  types.push(t);return t;
 }
 function block(ss){env.push(new Map());try{for(const s of ss)stmt(s)}finally{env.pop()}}
 function stmt(s){
  switch(s[0]){
   case "let":{const [,name,t,e]=s,f=env.at(-1);if(f.has(name))throw Error("duplicate:"+name);expect(expr(e),t);f.set(name,t);break}
   case "set":expect(expr(s[2]),lookup(s[1]));break;
   case "expr":expr(s[1]);break;
   case "block":block(s[1]);break;
   case "if":expect(expr(s[1]),"bool");block(s[2]);block(s[3]);break;
   default:throw Error("unsupported statement");
  }
 }
 for(const s of program)stmt(s);
 return types;
}
function test(){
 const stats={scopeSequences:0,scopeComparisons:0,expressionCases:0,statementCases:0};
 const eq=(a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error(JSON.stringify({a,b}))};
 // Independent flat active declaration log; scope identity is a unique number.
 function oracle(ops){let seq=0,scope=[0],decl=[],out=[];for(const [op,n,id] of ops){if(op==="enter")scope.push(++seq);else if(op==="exit"){const old=scope.pop();decl=decl.filter(x=>x.s!==old)}else if(op==="declare"){if(decl.some(x=>x.s===scope.at(-1)&&x.n===n))out.push(["duplicate",n]);else{decl.push({s:scope.at(-1),n,id});out.push(["declared",id])}}else{const hit=decl.filter(x=>x.n===n).at(-1);out.push(hit?["bound",hit.id]:["unbound",n])}}return out}
 let seed=711;const rand=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n};
 for(let k=0;k<300;k++){let depth=1,ops=[];for(let i=0;i<80;i++){const op=rand(5),n=["x","y","__proto__","constructor"][rand(4)];if(op===0){ops.push(["enter"]);depth++}else if(op===1&&depth>1){ops.push(["exit"]);depth--}else if(op===2||op===3)ops.push(["declare",n,i]);else ops.push(["use",n])}const a=resolveScopes(ops),b=oracle(ops);eq(a,b);stats.scopeSequences++;stats.scopeComparisons+=b.length}
 const I=["int",1],B=["bool",true],X=["var","x"],Y=["var","y"],Z=["var","z"],leaves=[I,B,X,Y,Z];
 const prefix=[["let","x","int",I],["let","y","bool",B]];
 // Independent bottom-up signatures, undefined variable is invalid.
 const sig={"+":{"int,int":"int"},"<":{"int,int":"bool"},"&&":{"bool,bool":"bool"},"==":{"int,int":"bool","bool,bool":"bool"}};
 function result(e){if(e[0]==="int"||e[0]==="bool")return e[0];if(e[0]==="var")return ({x:"int",y:"bool"})[e[1]]??null;const a=result(e[1]),b=result(e[2]);return sig[e[0]][a+","+b]??null}
 const first=[...leaves];for(const op of Object.keys(sig))for(const a of leaves)for(const b of leaves)first.push([op,a,b]);
 function run(e){let got;try{got=typeCheck([...prefix,["expr",e]]).at(-1)}catch{got=null}eq(got,result(e));stats.expressionCases++}
 for(const e of first)run(e);
 for(const op of Object.keys(sig))for(const a of first)for(const b of first)run([op,a,b]);
 const cases=[
 [ [...prefix,["block",[["let","x","bool",B],["expr",["&&",X,B]]]],["expr",["+",X,I]]],null],
 [ [["let","x","int",X]],"unbound:x"],
 [ [...prefix,["let","x","int",I]],"duplicate:x"],
 [ [...prefix,["block",[["let","z","int",I]]],["expr",Z]],"unbound:z"],
 [ [...prefix,["set","x",B]],"type:int:bool"],
 [ [...prefix,["if",I,[],[]]],"type:bool:int"],
 [ [...prefix,["if",B,[],[["set","x",B]]]],"type:int:bool"],
 [ [...prefix,["block",[["let","x","int",["+",X,I]]]]],null],
 [ [...prefix,["if",B,[["let","z","int",I]],[["expr",Z]]]],"unbound:z"],
 [ [["let","__proto__","int",I],["expr",["var","__proto__"]]],null]
 ];for(const [p,want] of cases){let got=null;try{typeCheck(p)}catch(e){got=e.message}eq(got,want);stats.statementCases++}
 return stats;
}
console.log(test());

