const officeSections=[
 ['Início',''],['Clientes','clientes'],['Caixa','caixa'],['Documentos','documentos'],
 ['Impostos','impostos'],['Contabilidade','contabilidade'],['RAV Assist','/escritorio/rav'],['Configurações','configuracoes']
];
function officeNavigation(active,companyMenu=''){
 const link=(label,path,local)=>{
  const selected=active===label?' class="sel" aria-current="page"':'';
  const action=local?' data-act="tab" data-id="'+label+'"':'';
  return '<a href="'+path+'"'+selected+action+'>'+label+'</a>';
 };
 const links=officeSections.map(([label,key])=>{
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
