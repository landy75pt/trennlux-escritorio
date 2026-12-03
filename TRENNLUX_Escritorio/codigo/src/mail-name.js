function mailDisplayName(name){
 const parts=name.trim().split(/\s+/);
 return parts.length>1?parts[0]+' '+parts.at(-1):parts[0];
}

function applicationGreeting(contact){
 const name=String(contact||'').trim().replace(/^Herrn\s+/i,'Herr ');
 if(!name||/^(?:-|–|n\/?a|unbekannt|nicht angegeben|sem contacto|não indicad[oa]|personalabteilung|hr|recruiting(?: team)?)$/i.test(name))return 'Sehr geehrte Damen und Herren';
 if(/^Frau\s+/i.test(name))return 'Sehr geehrte '+name;
 if(/^Herr\s+/i.test(name))return 'Sehr geehrter '+name;
 return 'Guten Tag '+name;
}
function applicationMail(c,a){
 const intro=a.kind==='spontaneous'
  ?'Ich möchte mich bei '+a.company+' für eine Tätigkeit im Bereich «'+a.job+'» bewerben.'
  :'Ihr Inserat für die Stelle «'+a.job+'» hat mich angesprochen. Gerne bewerbe ich mich bei '+a.company+' für diese Aufgabe.';
 const closing=a.docs?.length?'Meine Bewerbungsunterlagen finden Sie im Anhang. Gerne stelle ich mich Ihnen in einem persönlichen Gespräch vor.':'Gerne stelle ich mich Ihnen in einem persönlichen Gespräch vor und beantworte Ihre Fragen.';
 return [applicationGreeting(a.contactPerson),intro,c.mailProfile?.trim(),closing,'Freundliche Grüsse\n'+mailDisplayName(c.name)].filter(Boolean).join('\n\n');
}
