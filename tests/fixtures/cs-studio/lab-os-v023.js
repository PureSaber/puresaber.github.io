function lab(){
 const counts={clock:0,cow:0};function eq(k,a,b){if(JSON.stringify(a)!==JSON.stringify(b))throw Error(k+": "+JSON.stringify(a)+" != "+JSON.stringify(b));counts[k]++}
 function clock(seq,n){const slots=Array(n).fill(null),bits=Array(n).fill(0),trace=[];let hand=0;for(const p of seq){let i=slots.indexOf(p),victim=null,cleared=[];const hit=i>=0;if(hit)bits[i]=1;else{while(slots[hand]!==null&&bits[hand]){cleared.push(hand);bits[hand]=0;hand=(hand+1)%n}victim=slots[hand];slots[hand]=p;bits[hand]=1;hand=(hand+1)%n}trace.push([hit?"hit":"fault",victim,cleared,[...slots],[...bits],hand])}return trace}
 eq("clock",clock("ABCADBEA",3),[["fault",null,[],["A",null,null],[1,0,0],1],["fault",null,[],["A","B",null],[1,1,0],2],["fault",null,[],["A","B","C"],[1,1,1],0],["hit",null,[],["A","B","C"],[1,1,1],0],["fault","A",[0,1,2],["D","B","C"],[1,0,0],1],["hit",null,[],["D","B","C"],[1,1,0],1],["fault","C",[1],["D","B","E"],[1,0,1],0],["fault","B",[0],["D","A","E"],[0,1,1],2]]);
 eq("clock",clock("AAB",1),[["fault",null,[],["A"],[1],0],["hit",null,[],["A"],[1],0],["fault","A",[0],["B"],[1],0]]);
 eq("clock",clock("",3),[]);eq("clock",clock("ABAA",2).filter(x=>x[0]==="fault").length,2);
 eq("clock",clock("ABCADBEA",3).filter(x=>x[0]==="fault").length,6);
 function cow(ops, originallyWritable=true){const frames=new Map([["F0",10]]),maps=new Map([["P",{frame:"F0",mode:originallyWritable?"W":"RO"}]]);let copies=0,next=1;const trace=[];const refs=f=>[...maps.values()].filter(m=>m.frame===f).length;const state=()=>[...maps.entries()].map(([p,m])=>[p,m.frame,m.mode,frames.get(m.frame),refs(m.frame)]);for(const [op,p,v] of ops){let outcome="ok",m=maps.get(p);if(op==="fork"){if(!m||maps.has(v))throw Error("bad fork");if(m.mode==="W")m.mode="COW";maps.set(v,{...m})}else if(op==="exit"){if(!m)throw Error("bad exit");maps.delete(p);if(!refs(m.frame))frames.delete(m.frame)}else if(!m)throw Error("bad process");else if(op==="write"){if(m.mode==="RO")outcome="denied";else{if(m.mode==="COW"){if(refs(m.frame)>1){const fresh="F"+next++;frames.set(fresh,frames.get(m.frame));m.frame=fresh;copies++;outcome="copy"}else outcome="reuse";m.mode="W"}frames.set(m.frame,v)}}else if(op==="read")outcome=frames.get(m.frame);else throw Error("bad op");trace.push([outcome,state(),copies,frames.size])}return trace}
 const ops=[["fork","P","C"],["read","C"],["write","C",20],["read","P"],["write","P",30],["exit","C"],["exit","P"]];
 eq("cow",cow(ops),[["ok",[["P","F0","COW",10,2],["C","F0","COW",10,2]],0,1],[10,[["P","F0","COW",10,2],["C","F0","COW",10,2]],0,1],["copy",[["P","F0","COW",10,1],["C","F1","W",20,1]],1,2],[10,[["P","F0","COW",10,1],["C","F1","W",20,1]],1,2],["reuse",[["P","F0","W",30,1],["C","F1","W",20,1]],1,2],["ok",[["P","F0","W",30,1]],1,1],["ok",[],1,0]]);
 eq("cow",cow([["fork","P","C"],["write","C",20]],false)[1],["denied",[["P","F0","RO",10,2],["C","F0","RO",10,2]],0,1]);
 eq("cow",cow([["fork","P","C"],["exit","C"],["write","P",9]])[2],["reuse",[["P","F0","W",9,1]],0,1]);
 eq("cow",cow([["fork","P","C"],["write","P",7],["write","P",8],["read","C"]])[3], [10,[["P","F1","W",8,1],["C","F0","COW",10,1]],1,2]);
 eq("cow",cow([["write","P",5]])[0],["ok",[["P","F0","W",5,1]],0,1]);eq("cow",cow([]),[]);
 return counts;
}
console.log(lab());
