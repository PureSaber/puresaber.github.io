function lab(){
 const count={branch:0,deadlock:0,condition:0};
 function eq(k,a,b){if(JSON.stringify(a)!==JSON.stringify(b))throw Error(k+":"+JSON.stringify(a)+" != "+JSON.stringify(b));count[k]++}
 // Branch fetched at cycle 1, resolved at end of MEM (cycle 4).
 function branch(taken){return {younger:taken?["flush","flush","flush"]:["keep","keep","keep"],nextCorrectIF:taken?5:2,penalty:taken?3:0,retire:taken?9:6}}
 eq("branch",branch(true),{younger:["flush","flush","flush"],nextCorrectIF:5,penalty:3,retire:9});
 eq("branch",branch(false),{younger:["keep","keep","keep"],nextCorrectIF:2,penalty:0,retire:6});
 function walk(orders){
  const seen=new Set(),term=new Set();
  function dfs(pc,owners){
   const key=JSON.stringify([pc,owners]);if(seen.has(key))return;seen.add(key);
   if(pc.every(p=>p===4)){term.add("done");return;}
   let move=false;
   for(let i=0;i<2;i++){
    const p=pc[i];if(p===4)continue;
    const k=orders[i][p<2?p:3-p];
    if(p<2?owners[k]!==-1:owners[k]!==i)continue;
    move=true;const q=pc.slice(),o=owners.slice();q[i]++;o[k]=p<2?i:-1;dfs(q,o);
   }
   if(!move)term.add("deadlock");
  }
  dfs([0,0],[-1,-1]);return [...term].sort();
 }
 eq("deadlock",walk([[0,1],[1,0]]),["deadlock","done"]);
 eq("deadlock",walk([[0,1],[0,1]]),["done"]);
 eq("deadlock",walk([[1,0],[1,0]]),["done"]);
 eq("deadlock",walk([[1,0],[0,1]]),["deadlock","done"]);
 function resume(count,useWhile){if(useWhile&&count===0)return "wait again";return count===0?"invalid consume":"consume";}
 eq("condition",resume(0,true),"wait again");
 eq("condition",resume(0,false),"invalid consume");
 eq("condition",resume(1,true),"consume");
 eq("condition",resume(1,false),"consume");
 return count;
}
console.log(lab());
