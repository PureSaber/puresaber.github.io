function lab(){
 const counts={};function check(g,ok){if(!ok)throw Error(g);counts[g]=(counts[g]||0)+1;}
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 // Fixed unicast local host, simplified unconnected UDP sockets. No wildcard/reuse.
 function demux(datagrams,bindings){
   const out=Object.fromEntries(Object.values(bindings).map(n=>[n,[]]));let dropped=0;
   for(const p of datagrams){const n=p.protocol==="UDP"?bindings[p.port]:undefined;if(n===undefined)dropped++;else out[n].push(p.bytes.slice());}
   return {out,dropped};
 }
 const b={8000:"A",8001:"B"};
 const d=[{protocol:"UDP",port:8000,bytes:[1,2]},{protocol:"UDP",port:8001,bytes:[3]},{protocol:"UDP",port:8000,bytes:[]},{protocol:"UDP",port:8000,bytes:[4]},{protocol:"TCP",port:8000,bytes:[5]},{protocol:"UDP",port:8002,bytes:[6]}];
 const q=demux(d,b);
 check("demux",eq(q.out.A,[[1,2],[],[4]]));
 check("demux",eq(q.out.B,[[3]]));
 check("demux",q.dropped===2);
 check("demux",eq(demux([],b),{out:{A:[],B:[]},dropped:0}));
 check("demux",eq(demux(d.slice(4),b),{out:{A:[],B:[]},dropped:2}));
 // Abstract per-destination next-hop table, unit decrement per router.
 function forward(start,dst,ttl,tables){
   let at=start;const path=[at];while(at!==dst){
     const hop=tables[at]?.[dst];if(hop===undefined)return {state:"no-route",path,ttl};
     ttl--;if(ttl<=0)return {state:"expired",path,ttl};
     at=hop;path.push(at);
   }return {state:"delivered",path,ttl};
 }
 const f={A:{H:"B"},B:{H:"H"}};
 check("forward",eq(forward("A","H",3,f),{state:"delivered",path:["A","B","H"],ttl:1}));
 check("forward",eq(forward("A","H",2,f),{state:"expired",path:["A","B"],ttl:0}));
 check("forward",eq(forward("A","H",1,f),{state:"expired",path:["A"],ttl:0}));
 check("forward",eq(forward("A","H",4,{A:{H:"B"}}),{state:"no-route",path:["A","B"],ttl:3}));
 check("forward",eq(forward("A","H",4,{A:{H:"B"},B:{H:"A"}}),{state:"expired",path:["A","B","A","B"],ttl:0}));
 // Static undirected positive-weight graph; deterministic tie order; no protocol convergence.
 function shortest(nodes,edges,source){
   const dist=Object.fromEntries(nodes.map(n=>[n,Infinity])), paths={[source]:[source]},remaining=new Set(nodes);
   dist[source]=0;
   while(remaining.size){
     const u=[...remaining].sort((a,b)=>dist[a]-dist[b]||a.localeCompare(b))[0];
     if(dist[u]===Infinity)break;remaining.delete(u);
     for(const [a,b,w] of edges){
       const v=a===u?b:b===u?a:null;if(v===null||!remaining.has(v))continue;
       const alt=dist[u]+w;if(alt<dist[v]){dist[v]=alt;paths[v]=[...paths[u],v];}
     }
   }return {dist,paths};
 }
 const nodes=["A","B","C","D"],edges=[["A","B",1],["B","D",2],["A","D",7],["A","C",2],["C","D",3]];
 const s=shortest(nodes,edges,"A");
 check("routing",s.dist.D===3);
 check("routing",eq(s.paths.D,["A","B","D"]));
 check("routing",s.dist.C===2);
 const after=shortest(nodes,edges.filter(e=>e[0]!=="B"),"A");
 check("routing",after.dist.D===5);
 check("routing",eq(after.paths.D,["A","C","D"]));
 check("routing",shortest(nodes,[["A","B",1]],"A").dist.D===Infinity);
 // 2-entry fully associative LRU TLB, permanent unique address-space IDs,
 // immutable resident mappings, no permissions, invalidation, or real timing.
 function tlbTrace(trace,tables){
   const cache=new Map();let walks=0;const out=[];
   for(const [asid,va] of trace){
     const vpn=Math.floor(va/4096),off=va%4096,key=asid+":"+vpn;
     const hit=cache.has(key);let pfn;
     if(hit){pfn=cache.get(key);cache.delete(key);}
     else{walks++;pfn=tables[asid]?.[vpn];if(pfn===undefined){out.push(["unmapped",null]);continue;}
       if(cache.size===2)cache.delete(cache.keys().next().value);}
     cache.set(key,pfn);out.push([hit?"hit":"miss",pfn*4096+off]);
   }return {out,walks};
 }
 const tables={A:{0:3,1:7,2:9},B:{0:5}};
 const t=tlbTrace([["A",0],["A",1],["B",1],["A",4096],["B",2],["A",0],["A",8192],["A",12288]],tables);
 check("tlb",eq(t.out,[["miss",12288],["hit",12289],["miss",20481],["miss",28672],["hit",20482],["miss",12288],["miss",36864],["unmapped",null]]));
 check("tlb",t.walks===6);
 const u=tlbTrace([["A",0],["A",4096],["A",1],["A",8192],["A",2],["A",4096]],tables);
 check("tlb",eq(u.out.map(x=>x[0]),["miss","miss","hit","miss","hit","miss"]));
 check("tlb",u.walks===4);
 check("tlb",eq(tlbTrace([["A",12288],["A",12288]],tables),{out:[["unmapped",null],["unmapped",null]],walks:2}));
 return counts;
}
console.log(lab());
