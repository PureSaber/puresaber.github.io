function fare(units,rate){return Math.max(0,units-2)*rate}

function frequency(xs){const order=[],seen=new Set(),counts=new Map();for(const x of xs){counts.set(x,(counts.get(x)??0)+1);if(!seen.has(x)){seen.add(x);order.push(x)}}return [order,[...counts]]}

function triangular(n,enter=[],leave=[]){enter.push(n);const result=n===0?0:n+triangular(n-1,enter,leave);leave.push(result);return result}

function iterations(n){let a=1,b=0,c=0,d=0;for(let i=0;i<n;i++){b++;for(let j=0;j<n;j++)c++}for(let m=n;m>0;m=Math.floor(m/2))d++;return [a,b,c,d]}

function test(){let count=0;const eq=(a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error(JSON.stringify({a,b}));count++};for(const [a,b,v] of [[0,3,0],[2,3,0],[5,3,9],[5,0,0],[5,3,9]])eq(fare(a,b),v);const xs=[4,2,4,3,2];eq(frequency(xs),[[4,2,3],[[4,2],[2,2],[3,1]]]);eq(xs,[4,2,4,3,2]);eq(frequency([]),[[],[]]);for(const n of [0,1,4,8])eq(triangular(n),n*(n+1)/2);const enter=[],leave=[];eq(triangular(4,enter,leave),10);eq(enter,[4,3,2,1,0]);eq(leave,[0,1,3,6,10]);for(const [n,b,c,d] of [[1,1,1,1],[2,2,4,2],[4,4,16,3],[8,8,64,4]])eq(iterations(n),[1,b,c,d]);return count}

console.log('programming:',test());
