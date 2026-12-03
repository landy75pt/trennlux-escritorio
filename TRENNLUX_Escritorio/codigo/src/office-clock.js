const officeDateFormat=new Intl.DateTimeFormat('pt-PT',{timeZone:'Europe/Zurich',day:'2-digit',month:'2-digit',year:'numeric'});
const officeTimeFormat=new Intl.DateTimeFormat('pt-PT',{timeZone:'Europe/Zurich',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
function updateOfficeHeader(){
 const now=new Date();
 if($('officeDate')){$('officeDate').dateTime=now.toISOString();$('officeDate').textContent=officeDateFormat.format(now)}
 if($('officeTime')){$('officeTime').dateTime=now.toISOString();$('officeTime').textContent=officeTimeFormat.format(now)}
}
updateOfficeHeader();setInterval(updateOfficeHeader,1000);
document.addEventListener('visibilitychange',updateOfficeHeader);
