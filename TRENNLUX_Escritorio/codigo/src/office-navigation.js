// Menu principal organizado pelo trabalho do dia a dia:
// atendimento a particulares (clientes, RAV, documentos, caixa) e
// contabilidade das empresas. Configurações fica sempre no fim.
const officeSections=[
 ['Início',''],
 ['#Atendimento'],['Clientes','clientes'],['RAV Assist','/escritorio/rav'],['Documentos','documentos'],['Caixa','caixa'],
 ['#Contabilidade'],['Contabilidade','contabilidade'],['Impostos','impostos'],
 ['#'],['Configurações','configuracoes']
];
// Nome mostrado no menu quando difere do nome interno do ecrã.
const officeLabels={Contabilidade:'Empresas'};
function officeNavigation(active,companyMenu=''){
 const link=(label,path,local)=>{
  const selected=active===label?' class="sel" aria-current="page"':'';
  const action=local?' data-act="tab" data-id="'+label+'"':'';
  return '<a href="'+path+'"'+selected+action+'>'+(officeLabels[label]||label)+'</a>';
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
