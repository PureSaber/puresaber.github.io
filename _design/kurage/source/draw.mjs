// Kurage pixel originals. Run with npm run build from this directory.
import {mkdirSync, writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {PNG} from 'pngjs'
import gifenc from 'gifenc'

const output = fileURLToPath(new URL('../../../assets/kurage/', import.meta.url))
const review = fileURLToPath(new URL('../review/', import.meta.url))
const pal = {
  '.':'00000000', k:'10111d', n:'16345b', m:'355997', s:'8796ab',
  a:'c2ccdc', l:'e4ecf7', w:'fffdf6', W:'ffffff', i:'fff8de',
  y:'ffe778', Y:'fff5ab', g:'f7bf37', G:'c97821', o:'ff9839',
  r:'ef594d', R:'ab3247', p:'ffab99', h:'ffdad5', b:'50b8f5',
  B:'2174cd', c:'b2eaff', t:'77c8ff', d:'5b92e1', u:'c8e2ff',
  j:'e4f5ff', f:'36c391', F:'188396', A:'2cd4d8', D:'1c3456'
}
const index = Object.keys(pal)
const colors = Object.values(pal).map(hex=>[...Buffer.from(hex,'hex')])
const ink = color => {
  const id=index.indexOf(color)
  assert(id>=0, 'unknown ink '+color)
  return id
}
class Art {
  constructor(w,h=w,bg='.') {
    this.w=w; this.h=h; this.p=new Uint8Array(w*h).fill(ink(bg))
  }
  dot(x,y,c) {
    if(x>=0 && y>=0 && x<this.w && y<this.h) this.p[y*this.w+x]=ink(c)
  }
  box(x,y,w,h,c) {
    for(let j=0;j<h;j++) for(let i=0;i<w;i++) this.dot(x+i,y+j,c)
  }
  line(x,y,X,Y,c) {
    const n=Math.max(1,Math.abs(X-x),Math.abs(Y-y))
    for(let i=0;i<=n;i++) this.dot(x+Math.round((X-x)*i/n),y+Math.round((Y-y)*i/n),c)
  }
  stamp(x,y,rows) {
    rows.forEach((row,j)=>[...row].forEach((c,i)=>{if(c!=='.') this.dot(x+i,y+j,c)}))
  }
  spans(x,y,widths,c) {
    widths.forEach((w,i)=>this.box(x-Math.floor(w/2),y+i,w,1,c))
  }
  paste(a,x,y,scale=1,stroke='') {
    const each=cb=>a.p.forEach((v,i)=>{if(v)cb(x+(i%a.w)*scale,y+Math.floor(i/a.w)*scale,index[v])})
    if(stroke) each((X,Y)=>{this.box(X-1,Y,scale+2,scale,stroke);this.box(X,Y-1,scale,scale+2,stroke)})
    each((X,Y,c)=>this.box(X,Y,scale,scale,c))
  }
  save(name,root=output) {
    const png=new PNG({width:this.w,height:this.h})
    this.p.forEach((v,i)=>{
      png.data.set(colors[v],4*i)
      png.data[4*i+3]=v?255:0
    })
    const bytes=PNG.sync.write(png)
    assert.deepEqual(PNG.sync.read(bytes).data,png.data)
    writeFileSync(root+name+'.png',bytes)
  }
}
const folders={
  tools(a){
    for(let i=0;i<12;i++){
      a.box(14+i,20-i,5,3,'s')
      a.box(14+i,19-i,4,3,'a')
      a.box(14+i,19-i,2,1,'W')
    }
    a.stamp(21,4,[
      '...laaa......','..lWl........','.lWl.......a.','.Wl.......aa.',
      'Wlaa.....aas.','llaaa...aaas.','alaaaaaaass..','aalaaaaass...',
      '.aaaaaass....','..aasss......'])
  },
  mobile(a){
    for(let x=15;x<=28;x++){
      const y=7-Math.floor((x-15)*.29)
      a.box(x,y+Number(x===15||x===28),1,17,x===28?'s':'n')
      if(x>15 && x<28)a.dot(x,y,'l')
      if(x>16 && x<27){
        a.box(x,y+3,1,11,'B')
        a.box(x,y+3,1,5,'b')
        a.dot(x,y+2,x>=20&&x<=23?'n':'b')
      }
    }
    a.line(17,14,25,6,'c');a.line(17,15,26,6,'t');a.line(22,12,26,8,'b')
    a.box(15,9,1,11,'s');a.line(17,10,18,9,'W')
  },
  components(a){
    a.stamp(11,4,[
      '.......ccc............',
      '......cbbbB...........',
      '......cbbbB...........',
      '......tbbbB...........',
      '........bB....cc......',
      '........bBccccbbB.....',
      '..cccccccbbbbbbbB..cc.',
      '.cbbbbbbbbbbbbbbB.cbbB',
      '.bbbbbBbbbbbbbbbbbttbB',
      '.BBB..bbbbbbbbbbB.bBB.',
      '......bbbbbbbbbbB.....',
      '.....bbbb...bbBB......',
      '.bbbbbbb.....B........',
      '.bbbbbbb..............',
      '.bbbbbBB..............',
      '..BBB.................'])
  },
  resources(a){
    for(let x=10;x<=32;x++){
      const spine=Math.abs(x-21),top=5+Math.round((32-x)*.23)+(spine<2?2:spine<5?1:0)
      a.box(x,top+1,1,15,'R')
      if(x===10||x===32){a.box(x,top+1,1,13,'r');continue}
      a.box(x,top,1,13,x===21?'s':x===22?'l':'W')
      if(spine>1 && spine<9)for(const line of [3,6,9])a.dot(x,top+line,'s')
    }
    a.box(27,5,2,6,'r');a.dot(28,10,'W')
  },
  learn(a){
    a.box(14,11,16,8,'n');a.box(15,14,8,4,'m')
    a.spans(22,5,[3,9,15,21,27,27,23,17,11,5],'k')
    a.spans(22,4,[3,9,15,21,27,25,19,13,7,3],'m')
    a.line(10,8,20,4,'t');a.line(21,8,30,10,'g');a.box(20,7,3,2,'y')
  },
  projects(a){
    a.stamp(12,11,['....rrr','...rrrr','..rrrR.','.rrRR..','rRR....'])
    a.stamp(24,14,['..rrr','..rrr','.rrR.','.rR..','rR...','R....'])
    a.stamp(13,14,['...ooo','..oyo.','.oyo..','oyo...'])
    a.stamp(16,4,[
      '............rrrrr','..........rppprrr','........WrrrrrrrR',
      '.......WWWrrrrrrR','......WWWWWrrrrRR','.....WWWWWWWrrrR.',
      '....WWWBBbWWWrR..','...WWWWBctbWWl...','..WWWWWBbbBWll...',
      '.WWWWWWWBBlll....','lWWWWWWWWlll.....','alWWWWWWlll......',
      '.alWWWWlll.......','..alWllll........','...allll.........','....aal..........'])
  }
}
// The accordion spine and bottom hinge stay fixed while the cover opens.
function folder(draw,selected){
  const a=new Art(40),back=new Art(40),front=new Art(40),symbol=new Art(40)
  for(let x=4;x<=26;x++){
    const tab=x>=6 && x<=18 ? 3-Number(x===6 || x===18) : 0
    const top=15-Math.floor((x-4)*.38)-tab
    back.box(x,top,1,31-top,'g')
    back.dot(x,top,'Y')
    back.dot(x,top+1,'y')
  }
  back.box(4,14,1,16,'Y')
  a.paste(back,0,0,1,'k')

  // Paper dividers, with the folds turning towards the viewer at the left.
  for(let i=0;i<2;i++){
    const x0=6+i*4, y0=16+i*2
    const leaf=new Art(40)
    for(let dx=0;dx<24;dx++){
      const top=y0-Math.floor(dx*.36)
      leaf.box(x0+dx,top,1,15,'i')
      leaf.box(x0+dx,top,1,2,'W')
      leaf.dot(x0+dx,top+3,'a')
    }
    a.paste(leaf,0,0,1,'k')
  }
  draw(symbol)
  a.paste(symbol,0,selected?-2:0,1,'k')
  for(let x=4;x<=13;x++){
    const top=15+Math.floor((x-4)*.55), bottom=30+Math.floor((x-4)*.6)
    const c='YygGyggGyg'[x-4]
    a.box(x,top,1,bottom-top+1,c)
    a.dot(x,top-1,'k')
    if(c!=='G')a.dot(x,top,'Y')
    a.dot(x,bottom,'G');a.dot(x,bottom-1,'g')
    a.dot(x,bottom+1,'k')
  }
  a.box(3,15,1,16,'k')
  a.box(12,20,1,16,'k')
  const opening=selected?5:2, height=selected?12:16
  for(let i=0;i<opening;i++){
    const y=20+Math.floor(i*.65)
    a.box(13+i,y,1,36-y,i%3===1?'G':'g')
    a.dot(13+i,y-1,'k')
  }
  // Parallel stepped diagonals define a single perspective across all six sprites.
  for(let row=0;row<height;row++){
    const offset=Math.round(opening*(1-row/(height-1)))
    for(let col=0;col<=20;col++){
      const x=13+offset+col, y=36-height+row-Math.floor(col*.36)
      let c=row===0?'i':row===1?'Y':row>=height-3?'g':'y'
      if(row>1 && col+row>height+10)c='g'
      if(col===0)c='Y'
      if(col===20 || row===height-1)c='g'
      if(row===height-1 && col>15)c='G'
      if((row===1 && col<7) || (row>=2 && row<6 && col<6-row))c='W'
      front.dot(x,y,c)
    }
  }
  a.paste(front,0,1,1,'k')
  a.paste(front,0,0,1,'k')
  // The tassel hangs in front of the folder rim.
  if(draw===folders.learn){
    const tassel=new Art(40)
    tassel.box(30,10,1,7,'y')
    tassel.box(29,15,3,4,'g')
    tassel.box(29,15,1,3,'Y')
    a.paste(tassel,0,selected?-2:0,1,'k')
  }
  if(selected) a.stamp(1,2,['..G..','..y..','GyWyG','..y..','..G..'])
  return a
}
mkdirSync(output+'folders',{recursive:true})
mkdirSync(output+'icons',{recursive:true})
mkdirSync(output+'pet',{recursive:true})
const pairs=Object.entries(folders).map(([name,draw])=>[false,true].map(active=>{
  const a=folder(draw,active)
  a.save('folders/'+name+(active?'-open':''))
  return a
}))

if(process.argv.includes('--folders-only')) process.exit(0)
// Menu, tray, and inline symbols drawn on a 16px grid.
const signs={
  star:[
    '.......kk','......kYyk','......kYyk','.....kYyyyk','.....kYyyyk',
    '.kkkkYYYYyykkkk','kYYYYyyyyyyyyygk','.kyyyyyyyyyyygk',
    '..kyyyyyyyyygk','...kyyyyyyygk','...kyyyyyyygk',
    '..kYyygggyyygk','..kyggkkkggygk','..kgkk...kkggk','..kk.......kkk'],
  clock:[
    '.....kkkkkk','...kkctttttkk','..kctwwkwwtbBk','.kctwwwkwwwtbBk',
    '.ktwwwwkwwwwbBk','ktwwwwwkwwwwwbBk','ktwwwwwkwwwwwbBk',
    'ktkwwwwkkwwwkbbk','ktwwwwkrwwwwwbBk','kbwwwkrwwwwwwbBk',
    'kbwwkrwwwwwwwbBk','.kbwwwwwwwwwbBk','.kbbwwwkwwwwbBk',
    '..kbbwwkwwbbBk','...kkbbbbBBkk','.....kkkkkk'],
  dice:[
    '......kkk','....kkWWWkk','..kkWWrrrWWkk','.kWWWWrrrWWWWkk',
    '.kkkWWWWWWWkkak','.kwlkkWWWkkalak','.kwwllkkkaallak',
    '.kwwklllkalklak','.kwwlkllkalllak','.kwwllklkalllak',
    '.klwwlllkalklak','..kklwllkallakk','....kklakllkk','......kkakk','........k'],
  palette:[
    '.....kkkkkk','...kkYYYYyykk','..kYYyyrryyygk','.kYffyyrryoogk',
    '.kYffyyyyyoogk','kYyyyyyyyyyyggk','kYbbyyyyyRyyggk',
    'kybbyyyyyRyyggk','kyyyyyyygggggk','kgyydyygkkkkk',
    '.kgyyyygk','.kgyyiiygk','..kggiiyggk','...kkgggggk','.....kkkkk'],
  folder:[
    '','', '.kkkkkk','kYYYYYYk','kYyyyyyykkkkkk','kYyyyyyyyyyyygk',
    'kYykkkkkkkkkkkkk','kYkYYYYYYYYYYYYk','kkYyyyyyyyyyyygk','kkYyyyyyyyyyyygk',
    'kYyyyyyyyyyyygk','kYyyyyyyyyyyygk','kyggggggggggggk','.kkkkkkkkkkkkk'],
  settings:[
    '......kkkk','.....klaaak','..kk.klaask.kk','.kllklllaaakaak',
    '.kallllllaaaask','..kallkkkkaask','.kallk....kaask',
    'kallak....kaassk','kallak....kaassk','.kassk....kassk',
    '..kasskkkkassk','.kallasaaaaassk','.kaaksaassskssk',
    '..kk.kasssk.kk','.....kssssk','......kkkk'],
  search:[
    '....kkkkk','..kkWWWWWkk','.kWWWWWWWWWk','.kWWcWWWWWWk',
    'kWWcWWWWWWWWk','kWWWWWWWWWWWk','kWWWWWWWWWWlk',
    'kWWWWWWWWWllk','kWWWWWWWWlllk','.kWWWWWWlllk','.kWWWWllllkkk',
    '..kkllllkkksak','....kkkkk..ksak','............ksak','.............ksk','..............k'],
  external:[
    '','','......kkkkkkkk','......kkkkkkkk','..........kkkk',
    '.........kkk.k','........kkk.kk','.......kkk..kk','......kkk...kk',
    '.....kkk....kk','....kkk','...kkk','..kkk','..kk'],
  back:[
    '','','.....kk','....kk','...kk','..kk','.kk','kkkkkkkkkkkkkkk',
    'kkkkkkkkkkkkkkk','.kk','..kk','...kk','....kk','.....kk'],
  fish:[
    '','','','....kkkkkkk','..kkopwwookk..kk','.kpooowwoorakkok',
    'kpoWkoowwoorkyok','koookoowwoorrork','kyoooowwoorkkork',
    '.kgyoowwoork.kkk','..kkggwwrrk','....kkkkkkk'],
  jelly:[
    '','.....kkkkkk','...kkWWWWWWkk','..kWWWWWWWWWWk','.kWWWWWWWWWWWWk',
    '.kWWWWWWWWWWWWk','kWWWWkWWWWkWWWWk','kWWWpkWWWWkpWWWk','kjWppWWWWWWppWjk',
    '.kutjuuwwuujtuk','..kkkkkkkkkkkk','..kwkkwk.kwkuk','.kwk.kwkkwkkwk',
    '.kk..kukkuk.kk','.....kk.kk']
}
const darkVariants = new Map()
const icons=Object.entries(signs).map(([name,rows])=>{
  const a=new Art(16)
  a.stamp(0,0,rows)
  a.save('icons/'+name)
  if(name==='back'||name==='external'){
    const alt=new Art(16)
    alt.stamp(0,0,rows.map(row=>row.replaceAll('k','w')))
    alt.save('icons/'+name+'-light')
    darkVariants.set(a,alt)
  }
  return a
})
const favicon=new Art(32)
favicon.paste(icons.at(-1),0,0,2);favicon.save('favicon')

// Local origin of the bell is at (20,11). Tentacles follow the bell a beat later.
function jelly({y=0,sway=0,eyes='open',bubbles=0,shape='normal',stars=false}={}){
  const frame=new Art(48,40), bell=new Art(48,40)
  const profile=shape==='squish'?[12,16,20,24,26,28,28,28,26,22]:
    shape==='lift'?[8,12,16,18,20,22,22,24,24,24,24,24,24,22,18]:
    [10,14,18,20,22,24,24,26,26,26,26,26,24,20]
  const top=11+y,base=top+profile.length-1
  const spread=shape==='squish'?3:shape==='lift'?-1:0
  for(const dir of [-1,1]){
    for(const outer of [true,false]){
      const reach=outer?7:10
      const x=20+dir*(outer?9:4)
      for(let i=0;i<reach;i++){
        const t=i/(reach-1)
        const dx=Math.round((outer?dir*(3+spread):dir*spread*0.27)*t+
          Math.sin(t*Math.PI)*dir*(outer?-0.45:0.85)+sway*t)
        const w=i===reach-1?2:3
        const xx=x+dx-(dir>0?w-1:1)
        bell.box(xx,base+i,w,1,i<2?'t':i===reach-1?'u':'w')
        if(i>=2 && i<reach-1) bell.dot(xx+w-1,base+i,'u')
      }
    }
  }
  bell.spans(20,top,profile,'w')
  for(let i=0;i<profile.length;i++){
    const radius=profile[i]/2
    if(i<4) bell.box(20-radius+2,top+i,Math.min(radius,6),1,'W')
    if(i>4) bell.box(20+radius-2,top+i,2,1,'j')
  }
  for(let dx=-10;dx<10;dx++){
    const scallop=[1,1,0,0,0,1,1,0,0,0][(dx+10)%10]
    bell.box(20+dx,base-1+scallop,1,2,'u')
    bell.dot(20+dx,base+1+scallop,'k')
  }
  for(const dir of [-1,1]){
    const x=20+dir*4-(dir<0?1:0),Y=base-5
    bell.box(x+(dir>0?2:-3),Y+2,3,2,'p')
    bell.box(x+(dir>0?2:-3),Y+2,2,1,'h')
    if(eyes==='shut') bell.box(x-1,Y+1,4,1,'k')
    else if(eyes==='happy') bell.stamp(x-1,Y,['.kk.','k..k'])
    else if(eyes==='squint') bell.stamp(x-1,Y,dir===1?['..k','.k.','..k']:['k..','.k.','k..'])
    else if(eyes==='wow') bell.stamp(x-1,Y-1,['.kk.','kWWk','kWkk','.kk.'])
    else bell.box(x,Y,2,eyes==='half'?1:3,'k')
  }
  frame.paste(bell,0,0,1,'k')
  if(bubbles){
    const rings=[['WW','Wc'],['.WW.','W..W','W..c','.Wc.'],['.WWW.','WW..W','W...W','W...c','.Wcc.']]
    for(let i=0;i<3;i++){
      const step=bubbles-i*2
      if(step>0 && step<=7)frame.stamp(34+Math.round(step*0.95),23-step*3,rings[Math.floor((step-1)/2.5)])
    }
  }
  if(stars){
    for(const [x,Y] of [[3,12],[33,6]])frame.stamp(x,Y,['..G..','.GyG.','GyWyG','.GyG.','..G..'])
  }
  return frame
}
const sequence={
  idle:[{}, {y:-1,sway:-1},{y:-2,sway:-1},{y:-2,sway:0},{y:-1,sway:1},{y:0,sway:1},{y:1,sway:1},{y:1,sway:0}],
  blink:[{}, {eyes:'half'},{eyes:'shut'},{eyes:'half'},{}],
  bubbles:Array.from({length:13},(_,bubbles)=>({bubbles,y:bubbles>2 && bubbles<8?-1:0})),
  click:[{}, {y:4,eyes:'squint',shape:'squish'},{y:3,eyes:'squint',shape:'squish'},
    {y:-3,eyes:'wow',shape:'lift',stars:true},{y:-4,eyes:'wow',stars:true},{y:-2,eyes:'happy'},
    {y:1,eyes:'happy'},{}]
}
const durations={idle:280,blink:70,bubbles:120,click:100}
const clips={}
const frames=Object.entries(sequence).map(([id,list],row)=>{
  const poses=list.map(jelly)
  clips[id]={row,count:poses.length,ms:durations[id],loop:id==='idle'}
  for(const a of poses){
    for(let x=0;x<a.w;x++)assert(!a.p[x]&&!a.p[(a.h-1)*a.w+x])
    for(let y=0;y<a.h;y++)assert(!a.p[y*a.w]&&!a.p[y*a.w+a.w-1])
  }
  if(id!=='idle')assert.deepEqual(poses[0].p,poses.at(-1).p)
  return poses
})
const sheet=new Art(48*Math.max(...frames.map(row=>row.length)),40*frames.length)
frames.forEach((row,j)=>row.forEach((frame,i)=>sheet.paste(frame,i*48,j*40)))
sheet.save('pet/jellyfish')
frames[0][0].save('pet/rest')
writeFileSync(output+'pet/frames.json',JSON.stringify({width:48,height:40,clips},null,2)+'\n')
writeFileSync(output+'palette.json',JSON.stringify(pal,null,2)+'\n')

// The contact sheet presents the same transparent art at 1x and 4x on opposite values.
const board=new Art(1200,736,'i')
board.box(0,212,1200,212,'D')
board.box(0,424,1200,126,'A')
pairs.forEach((pair,i)=>pair.forEach((a,j)=>{
  board.paste(a,i*200+20,j*212+5,4)
  board.paste(a,i*200+80,j*212+163)
}))
icons.forEach((icon,i)=>{
  const x=50+100*i
  board.paste(icon,x-32,442,4)
  board.paste(icon,x-8,519)
})
for(const [i,pose] of [frames[0][0],frames[1][2],frames[2][7],frames[3][1],frames[3][3],frames[3][6]].entries()){
  board.paste(pose,12+i*200,551,4)
}
board.save('atlas',review)
const all=[...pairs.flat(),...icons,frames[0][0]]
const proof=new Art(960,320,'i')
proof.box(0,160,960,160,'D')
all.forEach((a,i)=>{
  for (const y of [0,160])proof.paste(y && darkVariants.has(a)?darkVariants.get(a):a,i%12*80+40-a.w,Math.floor(i/12)*80+y+40-a.h,2)
})
proof.save('contrast',review)
const strip=new Art(sheet.w*2,320,'A')
strip.paste(sheet,0,0,2)
strip.save('poses',review)
const gif=gifenc.GIFEncoder()
for(const [name,clip] of Object.entries(clips)){
  for(const pose of frames[clip.row]){
    const screen=new Art(288,240,'A')
    screen.paste(pose,12,0,6)
    gif.writeFrame(screen.p,screen.w,screen.h,{palette:colors.map(c=>c.slice(0,3)),delay:clip.ms,repeat:0})
  }
}
gif.finish()
writeFileSync(review+'motion.gif',gif.bytes())
console.log('12 folders, '+(icons.length+darkVariants.size)+' icons, '+frames.flat().length+' poses. PNG round trips and animation bounds passed.')
