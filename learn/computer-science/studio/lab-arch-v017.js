function lab(){
 const counts={pipeline:0,cache:0};
 function eq(g,a,b){if(JSON.stringify(a)!==JSON.stringify(b))throw Error(g+" "+JSON.stringify(a)+" != "+JSON.stringify(b));counts[g]++;}
 // Each instruction is [op,rd,...source registers], already decoded.
 function schedule(program){
  const ready=new Map(),rows=[];let prior=2;
  for(const [op,rd,...src] of program){
   const nominal=prior+1;
   const ex=Math.max(nominal,...src.map(r=>ready.get(r)||0));
   rows.push([ex,ex+2,ex-nominal]);
   if(rd!==0)ready.set(rd,ex+(op==="lw"?2:1));
   prior=ex;
  }return rows;
 }
 const A=[["lw",5,1],["add",6,5,2],["sub",7,6,3],["add",0,7,4],["add",8,0,2]];
 const B=[["lw",5,1],["add",9,2,3],["add",6,5,9]];
 const cases=[
 [A,[[3,5,0],[5,7,1],[6,8,0],[7,9,0],[8,10,0]]],
 [B,[[3,5,0],[4,6,0],[5,7,0]]],
 [[["lw",0,1],["add",2,0,3]],[[3,5,0],[4,6,0]]],
 [[["add",5,1,2],["lw",5,3],["add",6,5,4]],[[3,5,0],[4,6,0],[6,8,1]]],
 [[],[]]];
 for(const [p,want] of cases){const got=schedule(p);eq("pipeline",got.length,want.length);want.forEach((r,i)=>eq("pipeline",got[i],r));}
 function cache(trace){
  const tags=Array(4).fill(null),out=[];
  for(const a of trace){const block=Math.floor(a/8),index=block%4,tag=Math.floor(block/4),offset=a%8,hit=tags[index]===tag;tags[index]=tag;out.push([tag,index,offset,hit,tags.slice()]);}
  return out;
 }
 const ca=[0,7,8,32,0,39,32,40];
 const want=[[0,0,0,false,[0,null,null,null]],[0,0,7,true,[0,null,null,null]],[0,1,0,false,[0,0,null,null]],[1,0,0,false,[1,0,null,null]],[0,0,0,false,[0,0,null,null]],[1,0,7,false,[1,0,null,null]],[1,0,0,true,[1,0,null,null]],[1,1,0,false,[1,1,null,null]]];
 const got=cache(ca);want.forEach((r,i)=>eq("cache",got[i],r));eq("cache",got.filter(r=>r[3]).length,2);
 eq("cache",cache([]),[]);eq("cache",cache([31,63]),[[0,3,7,false,[null,null,null,0]],[1,3,7,false,[null,null,null,1]]]);
 return counts;
}
console.log(lab());
