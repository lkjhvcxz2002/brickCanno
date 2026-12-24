const images=typeof CARD_IMAGES==='undefined'?{}:CARD_IMAGES;
export function iconColor(id){
  if(['nova','plasma','fission'].includes(id))return 'var(--gold)';
  if(['blast','chain','burn'].includes(id))return 'var(--fire)';
  if(['lightning','overload'].includes(id))return 'var(--electric)';
  if(['frost','shatter'].includes(id))return 'var(--frost)';
  if(['split','bounce'].includes(id))return 'var(--cyan)';
  return 'var(--muted)';
}
export function paintIcon(node,id){
  const src=images[id]??'assets/icons/cards/'+id+'.png';
  node.style?.setProperty('--ability','url("'+src+'")');
  if(node.style)node.style.color=iconColor(id);
}
