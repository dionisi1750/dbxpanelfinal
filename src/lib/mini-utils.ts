import type { ConfigVisual, LocalInput } from './types';
export const sectionLabels:Record<string,string>={resena:'Reseña en Google',redes:'Redes sociales',whatsapp:'WhatsApp',turnos:'Turnos y reservas',ubicacion:'Ubicación',horarios:'Horarios',galeria:'Galería de fotos',video:'Video y carta',faq:'Preguntas frecuentes',extras:'Botones extra'};
export const fontPairs=[{id:'space',name:'Space Grotesk + Inter'},{id:'editorial',name:'Playfair Display + Lato'},{id:'modern',name:'Sora + DM Sans'},{id:'heritage',name:'Oswald + Open Sans'},{id:'fashion',name:'Bodoni Moda + Montserrat'},{id:'mono',name:'Space Mono + Roboto'},{id:'friendly',name:'Nunito + Source Sans 3'},{id:'elegant',name:'Cormorant Garamond + Work Sans'}];
export function isOpenNow(schedule:ConfigVisual['horarios_semana'], date=new Date()):boolean {
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/Argentina/Buenos_Aires',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(date);
 const value=(type:string)=>parts.find(p=>p.type===type)?.value||'';
 const weekdays=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];const day=weekdays.indexOf(value('weekday'));const time=`${value('hour')}:${value('minute')}`;
 const today=schedule.find(d=>d.dia===day)?.turnos||[];const yesterday=schedule.find(d=>d.dia===(day+6)%7)?.turnos||[];
 return today.some(s=>s.desde<s.hasta?time>=s.desde&&time<s.hasta:time>=s.desde)||yesterday.some(s=>s.desde>s.hasta&&time<s.hasta);
}
export function youtubeEmbed(value:string):string {try{const u=new URL(value);if(!['youtube.com','www.youtube.com','m.youtube.com','youtu.be'].includes(u.hostname))return '';const id=u.hostname==='youtu.be'?u.pathname.slice(1):u.searchParams.get('v')||u.pathname.split('/').at(-1)||'';return /^[\w-]{11}$/.test(id)?`https://www.youtube-nocookie.com/embed/${id}`:'';}catch{return '';}}
export function vCard(local:LocalInput):string {const escape=(s:string)=>s.replaceAll('\\','\\\\').replaceAll('\n','\\n').replaceAll(',','\\,').replaceAll(';','\\;');return ['BEGIN:VCARD','VERSION:3.0',`FN:${escape(local.nombre)}`,`ORG:${escape(local.nombre)}`,...(local.telefono||local.whatsapp?[`TEL;TYPE=WORK:${escape(local.telefono||local.whatsapp)}`]:[]),...(local.web?[`URL:${escape(local.web)}`]:[]),...(local.maps_url?[`NOTE:${escape(local.maps_url)}`]:[]),'END:VCARD'].join('\r\n');}
export function visiblePromo(promo:ConfigVisual['promo'], date=new Date()):boolean {return promo.activo&&Boolean(promo.texto.trim())&&(!promo.vence||date.getTime()<=new Date(`${promo.vence}T23:59:59-03:00`).getTime());}
export function saveBlob(blob:Blob, filename:string){const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
export function baseURL():string {return (import.meta.env['VITE_PUBLIC_BASE_URL']||window.location.origin).replace(/\/$/,'');}
export function qrLink(slug:string):string {return `${baseURL()}/q/${slug}`;}
export function applyVisualDesign(current:ConfigVisual,next:ConfigVisual):ConfigVisual {return {...next,galeria_fotos:current.galeria_fotos,video_url:current.video_url,carta_url:current.carta_url,faq:current.faq,promo:current.promo,horarios_semana:current.horarios_semana,texto_boton_resena:current.texto_boton_resena,logo:current.logo,ambientacion:current.ambientacion,marca:current.marca,textos:current.textos,orden_redes:current.orden_redes,separacion:next.separacion??current.separacion,orden_secciones:current.orden_secciones,secciones_ocultas:current.secciones_ocultas};}

export function isUploadedFile(url:string):boolean {return url.includes('/storage/v1/object/public/');}
