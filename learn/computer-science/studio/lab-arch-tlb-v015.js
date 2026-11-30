function lab(){
 const counts={tlb:0,alu:0,edge:0};
 function check(group,actual,expected){
  if(JSON.stringify(actual)!==JSON.stringify(expected))throw Error(group+": "+JSON.stringify(actual));
  counts[group]++;
 }
 function tlbTrace(trace,tables){
  const cache=new Map(),out=[];let walks=0;
  for(const [asid,va] of trace){
   const vpn=Math.floor(va/4096),off=va%4096,key=asid+":"+vpn;
   const hit=cache.has(key);let pfn;
   if(hit){pfn=cache.get(key);cache.delete(key);}
   else{walks++;pfn=tables[asid]?.[vpn];}
   if(pfn===undefined){out.push(["unmapped",null,[...cache.keys()],walks]);continue;}
   if(!hit&&cache.size===2)cache.delete(cache.keys().next().value);
   cache.set(key,pfn);out.push([hit?"hit":"miss",pfn*4096+off,[...cache.keys()],walks]);
  }return out;
 }
 const tables={A:{0:3,1:7,2:9},B:{0:5}};
 const cases=[
 [[["A",0],["A",1],["B",1],["A",4096],["B",2],["A",0],["A",8192],["A",12288]],[["miss",12288,["A:0"],1],["hit",12289,["A:0"],1],["miss",20481,["A:0","B:0"],2],["miss",28672,["B:0","A:1"],3],["hit",20482,["A:1","B:0"],3],["miss",12288,["B:0","A:0"],4],["miss",36864,["A:0","A:2"],5],["unmapped",null,["A:0","A:2"],6]]],
 [[["A",0],["A",4096],["A",1],["A",8192],["A",2],["A",4096]],[["miss",12288,["A:0"],1],["miss",28672,["A:0","A:1"],2],["hit",12289,["A:1","A:0"],2],["miss",36864,["A:0","A:2"],3],["hit",12290,["A:2","A:0"],3],["miss",28672,["A:0","A:1"],4]]],
 [[["A",12288],["A",12288]],[["unmapped",null,[],1],["unmapped",null,[],2]]]];
 for(const [trace,expected] of cases){const actual=tlbTrace(trace,tables);check("tlb",actual.length,expected.length);expected.forEach((row,i)=>check("tlb",actual[i],row));}
 function alu(op,a,b){if(op==="add")return(a+b)>>>0;if(op==="sub")return(a-b)>>>0;throw Error("unsupported operation");}
 for(const [op,a,b,expected] of [["add",7,5,12],["sub",7,5,2],["add",0xffffffff,1,0],["sub",0,1,0xffffffff]])check("alu",alu(op,a,b),expected);
 function prepare(state,[op,rd,rs1,rs2]){return{rd,wdata:alu(op,state.r[rs1],state.r[rs2]),nextPC:(state.pc+4)>>>0};}
 function edge(state,signals){const r=state.r.slice();if(signals.rd!==0)r[signals.rd]=signals.wdata;return{pc:signals.nextPC,r};}
 let state={pc:100,r:Array(32).fill(0)};state.r[1]=7;state.r[2]=5;
 const program=[["add",1,1,2],["sub",3,1,2],["add",0,3,2],["add",4,0,3]],expected=[[12,104,[0,12,5,0,0]],[7,108,[0,12,5,7,0]],[12,112,[0,12,5,7,0]],[7,116,[0,12,5,7,7]]];
 for(let i=0;i<program.length;i++){const old=JSON.stringify(state),signals=prepare(state,program[i]);check("edge",JSON.stringify(state),old);const next=edge(state,signals);check("edge",JSON.stringify(state),old);check("edge",[signals.wdata,next.pc,next.r.slice(0,5)],expected[i]);state=next;}
 return counts;
}
console.log(lab());
