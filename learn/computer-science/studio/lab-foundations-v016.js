function lab(){
 const counts={representation:0,control:0,bits:0,isa:0,address:0};
 function eq(g,a,b){if(JSON.stringify(a)!==JSON.stringify(b))throw Error(g+" "+JSON.stringify(a)+" != "+JSON.stringify(b));counts[g]++;}
 function rep(x){const u=x&255;return [u.toString(2).padStart(8,"0"),u.toString(16).padStart(2,"0"),u,u>=128?u-256:u];}
 for(const [x,y] of [[0,["00000000","00",0,0]],[127,["01111111","7f",127,127]],[128,["10000000","80",128,-128]],[255,["11111111","ff",255,-1]],[256,["00000000","00",0,0]],[-5,["11111011","fb",251,-5]]])eq("representation",rep(x),y);
 function sumEven(n){let s=0,c=0;for(let i=1;i<=n;i++){if(i%2===0){s+=i;c++;}}return [s,c];}
 for(const [n,y] of [[0,[0,0]],[1,[0,0]],[2,[2,1]],[5,[6,2]],[6,[12,3]]])eq("control",sumEven(n),y);
 function flags(x){const set=x|2,clear=set&(~8&255),flip=clear^1;return [set,clear,flip,Boolean(flip&2),(flip>>>4)&15];}
 for(const [x,y] of [[0x9d,[159,151,150,true,9]],[0,[2,2,3,true,0]],[255,[255,247,246,true,15]]])eq("bits",flags(x),y);
 eq("bits",(0x96<<1)&255,44);eq("bits",0x96>>>1,75);
 function runISA(program){const r=Array(32).fill(0);r[1]=9;r[2]=4;const trace=[];for(const [op,rd,a,b] of program){const v=op==="add"?r[a]+r[b]:op==="sub"?r[a]-r[b]:r[a]+b;if(rd!==0)r[rd]=v>>>0;trace.push(r.slice(0,5));}return trace;}
 const program=[["add",3,1,2],["sub",1,3,2],["addi",2,2,-5],["add",0,3,1],["add",4,0,2]];
 const expected=[[0,9,4,13,0],[0,9,4,13,0],[0,9,4294967295,13,0],[0,9,4294967295,13,0],[0,9,4294967295,13,4294967295]];
 const trace=runISA(program);for(let i=0;i<expected.length;i++)eq("isa",trace[i],expected[i]);
 function translate(p,v){const base={A:1000,B:3000}[p];return base===undefined||!Number.isInteger(v)||v<0||v>=256?null:base+v;}
 for(const [p,v,y] of [["A",0,1000],["A",40,1040],["B",40,3040],["B",255,3255],["A",256,null],["B",-1,null]])eq("address",translate(p,v),y);
 return counts;
}
console.log(lab());
