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
  tools(a) {
    for(let i=0;i<12;i++){
      a.box(11+i,21-i,6,3,'s')
      a.box(11+i,20-i,5,3,'a')
      a.box(11+i,20-i,2,1,'l')
    }
    a.stamp(19,5,[
      '....aa.......','..ala........','.ala.......a.','.la.......aa.',
      'ala......aas.','aaa.....aas..','aaaa..aaaas..','aaaaaaaaaas..',
      '.aaaaaaaas...','..aaaaass....','...asss......'])
  },
  mobile(a) {
    a.box(13,6,15,20,'l');a.box(14,5,13,22,'l')
    a.box(14,7,13,18,'n');a.box(15,8,11,16,'b')
    a.box(18,7,5,2,'n');a.box(15,16,11,7,'B')
    for(let i=0;i<3;i++)a.line(25,10+i,15,20+i,'t')
    a.line(25,10,15,20,'c');a.line(25,15,19,21,'t')
    a.box(27,8,1,14,'a')
  },
  components(a) {
    a.stamp(10,4,[
     '........bbbb......','.......bcbbbb.....','.......bbbbbb.....',
     '........bbbb......','..bbbbbbbbbbbbbbb.','.bccccccbbbbbbbbbb',
     '.bcbbbbbbbbbbbbbbb','.bcbbbbbbbbbbbbbbb','.bcbbbbbbbbbbbbbb.',
     '....bbbbbbbbbbbbb.','.....bbbbbbbbbbbb.',
     '.....bbbbbbbbbbbbb','....bbbbbbbbbbbbbb','.bbbbbbb...bbbbbbB',
     '.bbbbbb.....bbbbBB','.bbbbbb.....bbbBBB','.bbbbBB.....BBBBBB',
     '..BBBBB.....BBBBB.'])
    a.stamp(27,12,['..bb..','.bbbb.','bbbbbb','bbbbbb','.bbbB.','..BB..'])
    a.box(26,13,3,4,'b')
  },
  resources(a) {
    a.box(8,9,25,14,'R');a.box(9,8,23,14,'r')
    for(const sign of [-1,1]){
      for(let i=1;i<=10;i++) {
        const x=20+i*sign, top=6+(i<2?2:i<4?1:0)
        a.box(x,top,1,13,sign===1?'l':'W')
        for(const dy of [3,6,9]) if(i>1 && i<9) a.dot(x,top+dy,'s')
        a.dot(x,top+13,'a')
      }
    }
    a.box(20,8,1,13,'k');a.box(27,6,2,6,'r');a.dot(28,11,'l')
  },
  learn(a) {
    a.box(12,12,16,7,'n');a.box(13,18,14,2,'m')
    a.box(30,11,1,8,'g');a.box(29,16,3,4,'y')
    a.box(29,19,3,2,'g')
    a.spans(20,6,[3,9,15,21,27,25,19,13,7,3],'k')
    a.spans(20,5,[3,9,15,21,27,25,19,13,7,3],'m')
    a.line(8,9,18,5,'d');a.line(20,9,30,10,'g');a.box(19,8,3,2,'y')
  },
  projects(a) {
    a.stamp(8,14,['....rrr','...rrrr','..rrrR.','.rrRR..','rRR....'])
    a.stamp(21,17,['..rrr','..rrr','.rrR.','.rR..','rR...','R....'])
    a.stamp(11,16,['...ooo','..oyo.','.oyo..','oyo...'])
    a.stamp(13,4,[
      '............rrrrr','..........rrrrrrr','........WrrrrrrrR',
      '.......WWWrrrrrrR','......WWWWWrrrrRR','.....WWWWWWWrrrR.',
      '....WWWWbbWWWrR..','...WWWWbctbWWl...','..WWWWWbtbBWll...',
      '.WWWWWWWBBlll....','lWWWWWWWWlll.....','alWWWWWWlll......',
      '.alWWWWlll.......','..alWllll........','...allll.........','....aal..........'])
  }
}
function folder(draw,selected){
  const a=new Art(40),back=new Art(40),front=new Art(40),symbol=new Art(40)
  back.box(5,13,11,2,'Y');back.box(4,14,13,3,'Y')
  back.box(3,15,15,18,'Y');back.box(3,17,32,17,'g')
  back.box(4,16,30,1,'Y');back.box(5,16,11,1,'y')
  back.box(3,16,1,17,'i');back.box(4,18,30,15,'y')
  back.box(5,19,30,15,'G')
  a.paste(back,0,0,1,'k')
  draw(symbol)
  a.paste(symbol,0,(selected?-2:0)-(draw===folders.components?1:0),1,'k')
  const top=selected?24:21
  for(let y=top;y<=34;y++){
    const slide=Math.round((34-y)*(selected?0.35:0.14))
    const x=4+slide, len=y===34?29:31
    front.box(x,y,len,1,y===top?'i':y<top+3?'Y':y>32?'g':'y')
    front.dot(x,y,'Y');front.dot(x+len-1,y,'g')
  }
  a.paste(front,0,0,1,'k')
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
