// Menu principal em três grupos curtos; Configurações fica sempre no fim.
const officeSections=[
 ['Início',''],
 ['#Escritório'],['Clientes','clientes'],['Caixa','caixa'],['Documentos','documentos'],['RAV Assist','/escritorio/rav'],
 ['#Finanças'],['Contabilidade','contabilidade'],['Impostos','impostos'],
 ['#'],['Configurações','configuracoes']
];
function officeNavigation(active,companyMenu=''){
 const link=(label,path,local)=>{
  const selected=active===label?' class="sel" aria-current="page"':'';
  const action=local?' data-act="tab" data-id="'+label+'"':'';
  return '<a href="'+path+'"'+selected+action+'>'+label+'</a>';
 };
 const links=officeSections.map(([label,key])=>{
  if(label.startsWith('#'))return label.length>1?'<small class="nav-group">'+label.slice(1)+'</small>':'<span class="nav-spacer" aria-hidden="true"></span>';
  if(key.startsWith('/'))return link(label,key,false);
  const item=link(label,'/escritorio'+(key?'?area='+key:''),true);
  return label==='Contabilidade'?item+companyMenu:item;
 });
 return links.join('');
}
$('menuToggle').onclick=()=>{
 const expanded=$('side').classList.toggle('menu-open');
 $('menuToggle').setAttribute('aria-expanded',String(expanded));
};
