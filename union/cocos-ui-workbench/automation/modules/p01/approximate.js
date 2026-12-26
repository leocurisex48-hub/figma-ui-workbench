'use strict'
const p03=require('../p03')
const unit=v=>Number.isFinite(v)&&v>=0&&v<=1
const color=c=>c&&[c.r,c.g,c.b].every(unit)&&(c.a===undefined||unit(c.a))

// Only explicitly supported losses: drop shadows, linear gradient and tracking.
function derive(n){
  const t=n.liveText
  if(n.kind!=='image'||n.children.length||n.textIssue!=='UNSUPPORTED_STYLE'||
     !t||t.type!=='TEXT'||t.id!==n.id||t.strokes!==0||t.isMask||t.mixed||
     !Array.isArray(t.effects)||!t.effects.every(e=>e==='DROP_SHADOW')||
     !Array.isArray(t.fills)||t.fills.length!==1||!t.font||!t.line||
     !['PIXELS','AUTO','PERCENT'].includes(t.line.unit)||
     !Number.isFinite(t.letterSpacing?.value)||!['PIXELS','PERCENT'].includes(t.letterSpacing.unit))return
  const b=t.bounds,f=t.fills[0]
  if(!b||![b.x,b.y,b.width,b.height].every(v=>Number.isFinite(v)&&Math.abs(v)<1e7)||
     b.width<=0||b.height<=0||!f||!f.visible||!unit(f.opacity)||f.blendMode!=='NORMAL')return
  let c=f.color
  if(f.type==='GRADIENT_LINEAR'){
    const stops=f.gradientStops
    if(!Array.isArray(stops)||stops.length<2||!stops.every(s=>s&&unit(s.position)&&color(s.color)))return
    c=stops.reduce((a,b)=>Math.abs(a.position-.5)<=Math.abs(b.position-.5)?a:b).color
  }else if(f.type!=='SOLID')return
  if(!color(c))return
  const {textMeta}=p03.extractText({
    type:'TEXT',characters:t.characters,fontName:t.font,fontSize:t.size,lineHeight:t.line,
    opacity:t.opacity,textAlignHorizontal:t.align,textAlignVertical:t.valign,
    fills:[{type:'SOLID',color:c,opacity:f.opacity*(c.a??1)}]
  })
  return textMeta
}

module.exports={
  plan(tree){
    const candidates=new Map()
    for(const n of tree.nodes){
      if(!n.liveText)continue
      const meta=derive(n)
      if(!meta)continue
      candidates.set(n.id,n.liveText)
      n.textMeta=meta
      delete n.textIssue
    }
    const result=p03.plan(tree)
    for(const e of result.text){
      const t=candidates.get(e.id)
      if(t)result.warnings.push({id:e.id,code:'LABEL_APPROXIMATION',action:'convert',
        omitted:t.effects,fill:t.fills[0].type,tracking:t.letterSpacing.value})
    }
    return result
  },
  applyText(n,e){
    const result=p03.applyText(n,e)
    if(n.textIssue==='UNSUPPORTED_STYLE'&&n.liveText){
      const b=n.liveText.bounds
      Object.assign(result,{x:b.x,y:b.y,w:b.width,h:b.height})
      delete result.textIssue
    }
    return result
  }
}
