// Combos only take portions without options; a dish with picked options stays on its own line.
export function customerCartGroups(entries,combos=[]) {
  const plain=entries.filter(item=>!item.optionKey),remaining=new Map(plain.map(item=>[item.productId,item.quantity])),groups=[];
  for(const combo of combos){
    const ids=combo.productIds||String(combo.key).split('-').map(Number);
    if(!ids.length||!Number.isInteger(combo.quantity)||combo.quantity<1||new Set(ids).size!==ids.length||!ids.every(id=>(remaining.get(id)||0)>=combo.quantity))continue;
    const items=ids.map(id=>plain.find(item=>item.productId===id));
    ids.forEach(id=>remaining.set(id,remaining.get(id)-combo.quantity));
    groups.push({...combo,items,name:`Combo ${items.map(item=>item.name).join(' + ')}`,lineTotal:combo.price*combo.quantity});
  }
  return {combos:groups,items:entries.filter(item=>item.optionKey||remaining.get(item.productId)>0).map(item=>item.optionKey?item:({...item,quantity:remaining.get(item.productId),lineTotal:item.lineTotal==null?item.sellingPrice*remaining.get(item.productId):item.lineTotal/item.quantity*remaining.get(item.productId)}))};
}
