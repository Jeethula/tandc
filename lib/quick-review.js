/* Fast passage retrieval. This scans text locally; it does not rate a contract. */
(function(root){
  const version=4;
  const rules=[
    ['disputes',/arbitrat|class.action|jury.trial|dispute resolution/i,10],
    ['payments',/refund|auto.?renew|recurring|cancel.{0,35}(subscription|any time)|non.refund/i,9],
    ['sharing',/(sell|shar).{0,65}(data|information)|third.party.{0,35}(advertis|market)|data broker/i,9],
    ['content',/perpetual|irrevocable|royalty.free|sublicens|license.{0,40}(content|input|output)|train.{0,50}(model|data)/i,8],
    ['liability',/liability|indemnif|warrant|consequential damages/i,7],
    ['account',/terminat|suspend.{0,30}account|without.{0,20}notice|change.{0,25}terms/i,6],
    ['rights',/opt.out|right.{0,25}(delet|access|export)|do not (sell|share)|delete.{0,20}(account|data)/i,6]
  ];
  function passages(text){return text.split(/(?<=[.!?])\s+|\n+/).map(value=>value.trim()).filter(value=>value.length>=18&&!/^(SOURCE|TITLE):/.test(value));}
  function select(text,{maxPassages=6,maxChars=1800}={}){
    const all=[...new Set(passages(text))];
    const ranked=all.map((quote,index)=>{const matches=rules.filter(([,pattern])=>pattern.test(quote));return {quote,index,topic:matches[0]?.[0]||'other',score:matches.reduce((sum,[,,weight])=>sum+weight,0)};}).sort((a,b)=>b.score-a.score||a.index-b.index);
    const chosen=[],seen=new Set();let chars=0;
    function add(item){if(!item||seen.has(item.index)||chosen.length>=maxPassages||chars+item.quote.length>maxChars)return false;chosen.push(item);seen.add(item.index);chars+=item.quote.length;return true;}
    // Cover distinct topics before adding another sentence from the same topic.
    const topics=new Set();
    for(const item of ranked){if(item.score>0&&!topics.has(item.topic)&&add(item))topics.add(item.topic);}
    for(const item of ranked)if(item.score>0)add(item);
    // With no keyword evidence, sample across the document, not just its intro.
    if(!chosen.length)for(let i=0;i<maxPassages;i++)add(ranked.find(item=>item.index===Math.floor(i*(all.length-1)/Math.max(1,maxPassages-1))));
    return {text:chosen.sort((a,b)=>a.index-b.index).map(item=>item.quote).join('\n'),totalPassages:all.length,reviewedPassages:chosen.length,selectedChars:chars,totalChars:text.length,mode:'quick',version};
  }
  root.TCQuick={select,passages,version};
  if(typeof module==='object'&&module.exports)module.exports=root.TCQuick;
})(typeof self!=='undefined'?self:this);
