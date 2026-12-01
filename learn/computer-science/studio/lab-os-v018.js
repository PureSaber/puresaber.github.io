function lab(){
 const counts={process:0,scheduling:0,concurrency:0};
 function eq(g,a,b){if(JSON.stringify(a)!==JSON.stringify(b))throw Error(g+":"+JSON.stringify(a)+" != "+JSON.stringify(b));counts[g]++}
 function states(events){
  const edges={ready:{dispatch:"running"},running:{preempt:"ready",io:"blocked",exit:"done"},blocked:{complete:"ready"},done:{}};
  let s="ready";return events.map(e=>{const n=edges[s][e];if(!n)return ["invalid",s];s=n;return ["ok",s]});
 }
 eq("process",states(["dispatch","io","dispatch","complete","dispatch","preempt","dispatch","exit","dispatch"]),[["ok","running"],["ok","blocked"],["invalid","blocked"],["ok","ready"],["ok","running"],["ok","ready"],["ok","running"],["ok","done"],["invalid","done"]]);
 eq("process",states(["complete","exit"]),[["invalid","ready"],["invalid","ready"]]);
 eq("process",states(["dispatch","dispatch","complete"]),[["ok","running"],["invalid","running"],["invalid","running"]]);
 eq("process",states([]),[]);
 function schedule(bursts,quantum){
  const remaining=bursts.slice(),q=bursts.map((_,i)=>i),first=bursts.map(()=>null),finish=bursts.map(()=>0),trace=[];let t=0;
  while(q.length){const i=q.shift(),d=Math.min(quantum,remaining[i]);if(first[i]===null)first[i]=t;trace.push([i,t,t+d]);t+=d;remaining[i]-=d;if(remaining[i])q.push(i);else finish[i]=t}
  return {trace,response:first,turnaround:finish,waiting:finish.map((x,i)=>x-bursts[i])};
 }
 eq("scheduling",schedule([4,2,3],Infinity),{trace:[[0,0,4],[1,4,6],[2,6,9]],response:[0,4,6],turnaround:[4,6,9],waiting:[0,4,6]});
 eq("scheduling",schedule([4,2,3],2),{trace:[[0,0,2],[1,2,4],[2,4,6],[0,6,8],[2,8,9]],response:[0,2,4],turnaround:[8,4,9],waiting:[4,2,6]});
 eq("scheduling",schedule([4,2,3],10),schedule([4,2,3],Infinity));
 eq("scheduling",schedule([1],2),{trace:[[0,0,1]],response:[0],turnaround:[1],waiting:[0]});
 eq("scheduling",schedule([2,2],1),{trace:[[0,0,1],[1,1,2],[0,2,3],[1,3,4]],response:[0,1],turnaround:[3,4],waiting:[1,2]});
 eq("scheduling",schedule([],2),{trace:[],response:[],turnaround:[],waiting:[]});
 function interleave(order){let x=10;const local={};const seen={A:0,B:0};const trace=[];
  for(const k of order){if(seen[k]===0)local[k]=x;else x=local[k]+(k==="A"?2:3);seen[k]++;trace.push(x)}return trace;
 }
 const orders=["AABB","ABAB","ABBA","BAAB","BABA","BBAA"],expected=[[10,12,12,15],[10,10,12,13],[10,10,13,12],[10,10,12,13],[10,10,13,12],[10,13,13,15]];
 orders.forEach((o,i)=>eq("concurrency",interleave(o),expected[i]));
 eq("concurrency",orders.map(o=>interleave(o).at(-1)).sort((a,b)=>a-b),[12,12,13,13,15,15]);
 eq("concurrency",["AABB","BBAA"].map(o=>interleave(o).at(-1)),[15,15]);
 return counts;
}
console.log(lab());
