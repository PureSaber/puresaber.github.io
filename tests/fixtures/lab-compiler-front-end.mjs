// Original Researcher R-013 v0.1 lexer/parser (Issue #16 comment 7299231003).
// Run: node lab-compiler-front-end.mjs [--clang] (Clang and native linker only needed for --clang).
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
function lex(s){
  const tokens=[];let i=0;
  while(i<s.length){
    if(/[ \t\r\n]/.test(s[i])){i++;continue}
    const start=i,c=s[i];let kind;
    if(/[A-Za-z_]/.test(c)){
      i++;while(i<s.length&&/[A-Za-z_0-9]/.test(s[i]))i++;
      kind=s.slice(start,i)==="let"?"LET":"ID";
    }else if(/[0-9]/.test(c)){
      i++;while(i<s.length&&/[0-9]/.test(s[i]))i++;
      kind="INT";
    }else if("+-*()=;".includes(c)){i++;kind=c}
    else throw new SyntaxError("lex:"+i);
    tokens.push({kind,lexeme:s.slice(start,i),start,end:i});
  }
  tokens.push({kind:"EOF",lexeme:"",start:i,end:i});return tokens;
}
function parse(s){
  const t=lex(s);let i=0;
  const peek=()=>t[i].kind;
  function expect(k){if(peek()!==k)throw new SyntaxError("parse:"+t[i].start);return t[i++]}
  function atom(){
    if(peek()==="INT"||peek()==="ID"){const x=t[i++];return [x.kind,x.lexeme]}
    if(peek()==="("){expect("(");const x=expr();expect(")");return x}
    throw new SyntaxError("parse:"+t[i].start);
  }
  function term(){let a=atom();while(peek()==="*"){expect("*");a=["*",a,atom()]}return a}
  function expr(){let a=term();while(peek()==="+"||peek()==="-"){const op=t[i++].kind;a=[op,a,term()]}return a}
  const root=expr();expect("EOF");return root;
}


function testFrontend(){
 const equal=(a,b)=>assert.deepEqual(a,b);let lexCases=0,parseCases=0;
 const oracle=s=>{
  const out=[];const re=/[ \t\r\n]+|[A-Za-z_][A-Za-z_0-9]*|[0-9]+|[+\-*()=;]/y;
  let i=0;while(i<s.length){re.lastIndex=i;const m=re.exec(s);if(!m)throw new SyntaxError("lex:"+i);
    const x=m[0],start=i;i=re.lastIndex;if(/^[ \t\r\n]/.test(x))continue;
    out.push({kind:x==="let"?"LET":/^[A-Za-z_]/.test(x)?"ID":/^[0-9]/.test(x)?"INT":x,lexeme:x,start,end:i});}
  out.push({kind:"EOF",lexeme:"",start:i,end:i});return out;
 };
 const result=fn=>{try{return {value:fn()}}catch(e){return {error:e.message}}};
 const checkLex=s=>{equal(result(()=>lex(s)),result(()=>oracle(s)));lexCases++};
 function enumerate(s,d){checkLex(s);if(d)for(const c of ["a","_","1"," ","+","-","*","(",")",";","=","@","\n"])enumerate(s+c,d-1)}
 enumerate("",3);for(const s of ["let let1 letter","12abc","99999999999999999999999","é","😀","\r\t","a😀","let_",""])checkLex(s);
 const yard=s=>{const values=[],ops=[],priority={"+":1,"-":1,"*":2};
  const reduce=()=>{const op=ops.pop(),r=values.pop(),l=values.pop();values.push([op,l,r])};
  for(const t of oracle(s)){const k=t.kind;if(k==="EOF")break;
    if(k==="INT"||k==="ID")values.push([k,t.lexeme]);
    else if(k==="(")ops.push(k);
    else if(k===")"){while(ops.at(-1)!=="(")reduce();ops.pop()}
    else{while(ops.length&&ops.at(-1)!=="("&&priority[ops.at(-1)]>=priority[k])reduce();ops.push(k)}}
  while(ops.length)reduce();assert.equal(values.length,1);return values[0];};
 const atoms=["1","2","x","xyz","(3+4)","(x*2)"];
 for(const a of atoms)for(const b of atoms)for(const c of atoms)for(const op of ["+","-","*"])for(const oq of ["+","-","*"])for(const s of [a+op+b+oq+c,"("+a+op+b+")"+oq+c,a+op+"("+b+oq+c+")"]){equal(parse(s),yard(s));parseCases++}
 for(const [s,offset] of [["",0],["(",1],["1+",2],["(1",2],["1)",1],["1 2",2],["-1",0],["let",0],["1**2",2],["12abc",2],["()",1],["1;",1]])assert.throws(()=>parse(s),{name:"SyntaxError",message:"parse:"+offset});
 console.log("Frontend: "+lexCases+" lexical oracle cases, "+parseCases+" AST oracle cases, 12 syntax error offsets PASS");
}


function testClang(){
 const dir=mkdtempSync(join(tmpdir(),"cs-clang-"));
 const run=(command,args,expectedFailure=false)=>{
  const r=spawnSync(command,args,{cwd:dir,encoding:"utf8"});if(r.error)throw r.error;
  if(expectedFailure){assert.ok(Number.isInteger(r.status)&&r.status!==0);console.log("Expected failure: "+command+" "+args.join(" ")+"\n"+r.stderr.trim())}
  else assert.equal(r.status,0,r.stderr);return r;
 };
 try{
  console.log(run("clang",["--version"]).stdout.trim());
  writeFileSync(join(dir,"main.c"),"#define N 3\nint twice(int x);\nint main(void){return twice(N)==6 ? 0 : 1;}\n");
  writeFileSync(join(dir,"twice.c"),"int twice(int x){return x*2;}\n");
  writeFileSync(join(dir,"invalid.c"),"int main(void){return unknown;}\n");
  run("clang",["-E","main.c","-o","main.i"]);
  assert.match(readFileSync(join(dir,"main.i"),"utf8"),/twice\s*\(\s*3\s*\)/);
  run("clang",["-fsyntax-only","main.c"]);run("clang",["-S","-emit-llvm","main.c","-o","main.ll"]);
  assert.match(readFileSync(join(dir,"main.ll"),"utf8"),/call[^\n]*@twice/);
  run("clang",["-S","main.c","-o","main.s"]);assert.match(readFileSync(join(dir,"main.s"),"utf8"),/twice/);
  run("clang",["-c","main.c","-o","main.o"]);run("clang",["-c","twice.c","-o","twice.o"]);
  assert.ok(readFileSync(join(dir,"main.o")).length>0);
  assert.match(run("clang",["main.o","-o","missing"],true).stderr,/twice/);
  run("clang",["main.o","twice.o","-o","app"]);run(join(dir,"app"),[]);
  assert.match(run("clang",["-fsyntax-only","invalid.c"],true).stderr,/unknown/);
  console.log("Clang: preprocessing, syntax, IR, assembly, objects, link, execution and expected failures PASS");
 }finally{rmSync(dir,{recursive:true,force:true})}
}
testFrontend();
if(process.argv.includes("--clang"))testClang();
else console.log("Clang pipeline not run; pass --clang to execute it.");
