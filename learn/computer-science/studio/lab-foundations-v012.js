function lab(){
  const counts={};
  function check(group,ok){if(!ok)throw Error(group);counts[group]=(counts[group]||0)+1;}
  // Ideal binary gates; one XOR expressed with NAND only.
  const nand=(a,b)=>1-(a&b);
  const xor=(a,b)=>{const n=nand(a,b);return nand(nand(a,n),nand(b,n));};
  for(const [a,b,y] of [[0,0,0],[0,1,1],[1,0,1],[1,1,0]])check("gates",xor(a,b)===y);
  // Invented one-byte layer tags, not actual network header formats.
  const wrap=(tag,data)=>[tag,...data];
  const unwrap=(tag,data)=>{if(data[0]!==tag)throw Error("wrong layer");return data.slice(1);};
  for(const data of [[],[65],[0,255]]){
    const frame=wrap(3,wrap(2,wrap(1,data)));
    check("layering",JSON.stringify(frame)===JSON.stringify([3,2,1,...data]));
    check("layering",JSON.stringify(unwrap(1,unwrap(2,unwrap(3,frame))))===JSON.stringify(data));
  }
  let rejected=false;try{unwrap(2,[3,2,1]);}catch(e){rejected=true;}check("layering",rejected);
  // Stop-and-wait receiver, unbounded packet IDs; one outstanding packet.
  function transfer(fault){
    let expected=0,delivered=[],attempts=0;
    for(let n=0;n<2;n++){
      let ack=-1;
      while(ack!==n){
        attempts++;
        if(fault==="data"&&attempts===1)continue; // timeout
        if(n===expected){delivered.push(n);expected++;}
        if(fault==="ack"&&attempts===1)continue; // timeout, then duplicate data
        ack=n; // ACK packet ID, not TCP byte ACK
      }
    }
    return [delivered.join(","),attempts];
  }
  for(const [fault,n] of [["none",2],["data",3],["ack",3]]){
    const [out,attempts]=transfer(fault);check("reliability",out==="0,1");check("reliability",attempts===n);
  }
  // TCP-like byte reassembly: established stream, no wrap, window or conflicting overlap.
  let next=100;const pending=new Map();let output="";
  function receive(seq,data){
    [...data].forEach((b,i)=>{if(seq+i>=next)pending.set(seq+i,b);});
    while(pending.has(next)){output+=pending.get(next);pending.delete(next++);}
    return next;
  }
  check("tcp",receive(103,"DE")===100&&output==="");
  check("tcp",receive(100,"ABC")===105&&output==="ABCDE");
  check("tcp",receive(101,"BC")===105&&output==="ABCDE");
  check("tcp",receive(107,"H")===105);
  check("tcp",receive(105,"FG")===108&&output==="ABCDEFGH");
  // IPv4 destination lookup; fixed valid dotted addresses, no equal-length ties.
  const ip=s=>s.split(".").reduce((n,x)=>n*256+Number(x),0);
  function lookup(dst,table){
    let best=-1,hop=null;
    for(const [prefix,bits,target] of table){
      const block=2**(32-bits);
      if(Math.floor(ip(dst)/block)===Math.floor(ip(prefix)/block)&&bits>best){best=bits;hop=target;}
    }
    return hop;
  }
  const table=[["0.0.0.0",0,"D"],["192.0.2.0",24,"A"],["192.0.2.128",25,"B"],["192.0.2.130",32,"C"]];
  for(const [dst,hop] of [["192.0.2.127","A"],["192.0.2.128","B"],["192.0.2.130","C"],["192.0.2.255","B"],["198.51.100.1","D"]])check("forwarding",lookup(dst,table)===hop);
  check("forwarding",lookup("198.51.100.1",table.slice(1))===null);
  return counts;
}
console.log(lab());
