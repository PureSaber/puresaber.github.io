function lab(){
  const counts={paging:0,http:0};
  function eq(k,a,b){if(JSON.stringify(a)!==JSON.stringify(b))throw Error(k+":"+JSON.stringify(a)+" != "+JSON.stringify(b));counts[k]++}
  function pages(ops,capacity=2){
    const backing={A:10,B:20,C:30},resident=new Map(),trace=[];let reads=0,writes=0;
    for(const [op,p,v] of ops){
      let victim=null,writeback=false,fault=false;
      if(!Object.hasOwn(backing,p)){trace.push(["invalid",null,false,null,[...resident.keys()],reads,writes]);continue}
      if(!resident.has(p)){
        fault=true;
        if(resident.size===capacity){victim=resident.keys().next().value;const old=resident.get(victim);if(old.dirty){backing[victim]=old.value;writes++;writeback=true}resident.delete(victim)}
        resident.set(p,{value:backing[p],dirty:false});reads++;
      }
      const entry=resident.get(p);
      if(op==="W"){entry.value=v;entry.dirty=true}
      trace.push([fault?"fault":"hit",victim,writeback,entry.value,[...resident.keys()],reads,writes]);
    }
    return {trace,backing};
  }
  const ops=[["R","A"],["W","A",11],["R","B"],["R","C"],["R","A"],["W","C",31],["R","B"],["R","X"]];
  eq("paging",pages(ops),{trace:[["fault",null,false,10,["A"],1,0],["hit",null,false,11,["A"],1,0],["fault",null,false,20,["A","B"],2,0],["fault","A",true,30,["B","C"],3,1],["fault","B",false,11,["C","A"],4,1],["hit",null,false,31,["C","A"],4,1],["fault","C",true,20,["A","B"],5,2],["invalid",null,false,null,["A","B"],5,2]],backing:{A:11,B:20,C:31}});
  eq("paging",pages([["R","A"],["R","B"]],1).backing,{A:10,B:20,C:30});
  eq("paging",pages([["W","A",99],["R","B"],["R","A"]],1).trace[2][3],99);
  eq("paging",pages([["W","A",99]]).backing.A,10);
  eq("paging",pages([["R","X"]]).trace[0],["invalid",null,false,null,[],0,0]);
  eq("paging",pages([]),{trace:[],backing:{A:10,B:20,C:30}});
  // ASCII-only finite byte-string teaching subset, no extensions/trailers.
  function chunked(s){
    let pos=0,out="";
    const line=()=>{const end=s.indexOf("\r\n",pos);if(end<0)throw Error("incomplete");const x=s.slice(pos,end);pos=end+2;return x};
    while(true){const h=line();if(!/^[0-9a-fA-F]{1,4}$/.test(h))throw Error("outside subset");const n=parseInt(h,16);
      if(!n){if(line()!=="")throw Error("outside subset");return [out,s.slice(pos)]}
      if(s.length<pos+n+2)throw Error("incomplete");
      out+=s.slice(pos,pos+n);pos+=n;
      if(s.slice(pos,pos+2)!=="\r\n")throw Error("bad delimiter");pos+=2;
    }
  }
  function outcome(s){try{return chunked(s)}catch(e){return e.message}}
  eq("http",chunked("2\r\nhi\r\n3\r\nbye\r\n0\r\n\r\nTAIL"),["hibye","TAIL"]);
  eq("http",chunked("A\r\n0123456789\r\n00\r\n\r\n"),["0123456789",""]);
  eq("http",chunked("0\r\n\r\n"),["",""]);
  eq("http",outcome("2\r\nhi\r\n"),"incomplete");
  eq("http",outcome("0\r\n"),"incomplete");
  eq("http",outcome("G\r\n"),"outside subset");
  eq("http",outcome("2\r\nhiXX"),"bad delimiter");
  eq("http",outcome("3\r\nh"),"incomplete");
  eq("http",outcome("0\r\nX: y\r\n\r\n"),"outside subset");
  return counts;
}
console.log(lab());
