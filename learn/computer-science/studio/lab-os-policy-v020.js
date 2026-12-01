function lab(){
 const n={mlfq:0,paging:0};
 function eq(k,a,b){if(JSON.stringify(a)!==JSON.stringify(b))throw Error(k+":"+JSON.stringify(a)+" != "+JSON.stringify(b));n[k]++}
 function mlfq(bursts){
  let t=0;const rem=bursts.slice(),q=[bursts.map((_,i)=>i),[]],trace=[],first=bursts.map(()=>null),end=bursts.map(()=>null);
  while(q.some(x=>x.length)){const level=q[0].length?0:1,i=q[level].shift(),d=Math.min(rem[i],level===0?2:4);if(first[i]===null)first[i]=t;trace.push([i,level,t,t+d]);t+=d;rem[i]-=d;if(rem[i])q[1].push(i);else end[i]=t;}
  return {trace,first,end};
 }
 function charge(used,bursts){return bursts.map(d=>{used+=d;return used>=4?"demote":used})}
 eq("mlfq",mlfq([6,3,1]),{trace:[[0,0,0,2],[1,0,2,4],[2,0,4,5],[0,1,5,9],[1,1,9,10]],first:[0,2,4],end:[9,10,5]});
 eq("mlfq",mlfq([1]),{trace:[[0,0,0,1]],first:[0],end:[1]});
 eq("mlfq",mlfq([9]),{trace:[[0,0,0,2],[0,1,2,6],[0,1,6,9]],first:[0],end:[9]});
 eq("mlfq",mlfq([]),{trace:[],first:[],end:[]});
 eq("mlfq",charge(0,[1,1,2]),[1,2,"demote"]);
 eq("mlfq",charge(0,[4]),["demote"]);
 function pages(seq,cap,policy){
  const q=[],trace=[];let misses=0;
  for(const p of seq){let i=q.indexOf(p),evicted=null;const hit=i!==-1;if(hit){if(policy==="LRU"){q.splice(i,1);q.push(p)}}else{misses++;if(q.length===cap)evicted=q.shift();q.push(p)}trace.push([hit?"H":"M",evicted,q.slice()]);}
  return {trace,misses};
 }
 const s=[2,4,2,7,4,9,2,4];
 eq("paging",pages(s,3,"FIFO"),{trace:[["M",null,[2]],["M",null,[2,4]],["H",null,[2,4]],["M",null,[2,4,7]],["H",null,[2,4,7]],["M",2,[4,7,9]],["M",4,[7,9,2]],["M",7,[9,2,4]]],misses:6});
 eq("paging",pages(s,3,"LRU"),{trace:[["M",null,[2]],["M",null,[2,4]],["H",null,[4,2]],["M",null,[4,2,7]],["H",null,[2,7,4]],["M",2,[7,4,9]],["M",7,[4,9,2]],["H",null,[9,2,4]]],misses:5});
 eq("paging",pages(s,4,"FIFO").misses,4);
 eq("paging",pages(s,4,"LRU").misses,4);
 eq("paging",pages([1,1,2,1],1,"FIFO").misses,3);
 eq("paging",pages([1,1,2,1],1,"LRU").misses,3);
 eq("paging",pages([],3,"FIFO"),{trace:[],misses:0});
 return n;
}
console.log(lab());
