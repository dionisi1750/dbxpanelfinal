import { useEffect, useRef, useState, type DragEvent, type CSSProperties, type ReactNode } from 'react';
import { Star, Instagram, MapPin, MessageCircle, Clock, Phone, Globe, Facebook, Music2, ArrowUpRight, Link2, Calendar, ShoppingBag, Share2, ChevronDown, ChevronLeft, ChevronRight, UtensilsCrossed } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from './ui/button';
import { MiniAvatar } from './common';
import { isOpenNow, youtubeEmbed, visiblePromo } from '@/lib/mini-utils';
import { normalizeWhatsapp, whatsappLink, telLink } from '@/lib/whatsapp';
import { ambientacionPorId, ambientacionVisible } from '@/lib/ambientaciones';
import { Ambiente } from './ambiente';
import { TurnosSection } from './turnos-booking';
import { InstallBanner } from './install-banner';
import type { TurnosConfig } from '@/lib/turnos';
import { neutralReviewText } from '@/lib/api';
import type { LocalInput } from '@/lib/types';
export function googleReview(local:Pick<LocalInput,'review_url'|'place_id'>) {return local.review_url||(local.place_id?`https://search.google.com/local/writereview?placeid=${encodeURIComponent(local.place_id)}`:'');}
export function safeLink(link:string) {return /^(https?:\/\/|tel:)/i.test(link)?link:'#';}
export function MiniPage({local,preview=false,turnos,onReorder,huecos=false}:{huecos?:boolean;onReorder?:(patch:{orden_secciones?:string[];orden_redes?:string[]})=>void;local:LocalInput;preview?:boolean;turnos?:TurnosConfig|null}) {
 const [hours,setHours]=useState(false);const [photo,setPhoto]=useState(0);const [dark,setDark]=useState(false);const [clock,setClock]=useState(new Date());
 const v=local.config_visual;
 useEffect(()=>{const mq=window.matchMedia('(prefers-color-scheme: dark)');setDark(mq.matches);const update=()=>setDark(mq.matches);mq.addEventListener('change',update);return()=>mq.removeEventListener('change',update);},[]);
 useEffect(()=>{if(!v.efectos.abierto)return;const timer=setInterval(()=>setClock(new Date()),60000);return()=>clearInterval(timer);},[v.efectos.abierto]);
 const drag=useRef<{g:string;k:string}|null>(null);
 const t=(k:string,def:string)=>v.textos?.[k]?.trim()||def;
 const escala=Math.max(.85,Math.min(1.25,Number(v.textos?.['tamano'])||1));
 const zoom:CSSProperties=escala===1?{}:{zoom:escala};
 const theme=v.tema==='automatico'?(dark?'oscuro':'claro'):v.tema;
 const style:CSSProperties & Record<string,string|number>={'--mini-radius':`${v.radio}px`,'--mini-width':`${v.ancho}px`,'--mini-gap':`${v.separacion??12}px`};
 if(v.colores.texto)style['--mini-text']=v.colores.texto;if(v.colores.tarjeta)style['--mini-card']=v.colores.tarjeta;
 if(v.acento){style['--user-accent']=v.acento;const hex=v.acento.replace('#','');const rgb=[0,2,4].map(i=>parseInt(hex.slice(i,i+2),16));style['--review-text']=((rgb[0]||0)*.299+(rgb[1]||0)*.587+(rgb[2]||0)*.114)>160?'var(--ink)':'var(--paper)';}
 if(v.fondo.tipo==='color'&&v.fondo.valor)style['--mini-bg']=v.fondo.valor;
 if(v.fondo.tipo==='degradado')style['--mini-background']=`linear-gradient(${v.fondo.angulo}deg, ${v.fondo.colores.join(', ')})`;
 if(v.fondo.tipo==='imagen'&&/^(https?:\/\/|blob:)/.test(v.fondo.valor)){style['--mini-background']=`url("${v.fondo.valor.replaceAll('"','')}")`;style['--mini-blur']=`${v.fondo.blur}px`;style['--mini-overlay']=v.fondo.overlay/100;}
 const review=googleReview(local);const video=youtubeEmbed(v.video_url);const wa=normalizeWhatsapp(local.whatsapp).digits;const tel=telLink(local.telefono);const amb=(preview?v.ambientacion.activa:ambientacionVisible(v.ambientacion,clock))?ambientacionPorId(v.ambientacion.tipo):undefined;const saludo=amb?(v.ambientacion.mensaje.trim()||amb.saludo):'';
 const haptic=()=>{if(v.efectos.haptica&&!preview&&navigator.vibrate)navigator.vibrate(12);};
 const link=(name:string,value:string,Icon:typeof Star,isReview=false)=><Button asChild className={`mini-link ${isReview?'review':''}`} key={name}><a href={value.startsWith('blob:')?value:safeLink(value)} target="_blank" rel="noopener noreferrer" onClick={e=>{if(preview)e.preventDefault();else haptic();}}><Icon/><span className="min-w-0 flex-1">{name}</span>{!isReview&&<ArrowUpRight className="size-3.5 opacity-50"/>}</a></Button>;
 const socialBase=[{id:'instagram',name:t('instagram','Instagram'),value:local.instagram,icon:Instagram},{id:'facebook',name:t('facebook','Facebook'),value:local.facebook,icon:Facebook},{id:'tiktok',name:t('tiktok','TikTok'),value:local.tiktok,icon:Music2},{id:'web',name:t('web','Nuestra web'),value:local.web,icon:Globe},{id:'tel',name:t('tel','Llamanos'),value:tel,icon:Phone}];
 const ordenRedes=[...new Set([...(v.orden_redes??[]),...socialBase.map(s=>s.id)])];
 const social=ordenRedes.flatMap(id=>socialBase.filter(s=>s.id===id));
 const dnd=(g:'s'|'r',k:string,list:string[])=>onReorder?{draggable:true,'data-drag':true,onDragStart:(e:DragEvent)=>{e.stopPropagation();e.dataTransfer.setData('text/plain',k);drag.current={g,k};},onDragOver:(e:DragEvent)=>{if(drag.current?.g===g)e.preventDefault();},onDrop:(e:DragEvent)=>{const d=drag.current;if(d?.g!==g||d.k===k)return;e.preventDefault();e.stopPropagation();const next=list.filter(x=>x!==d.k);next.splice(list.indexOf(k),0,d.k);drag.current=null;onReorder(g==='s'?{orden_secciones:next}:{orden_redes:next});}}:{};
 const sections:Record<string,ReactNode>={
  resena:(review||preview)?link(neutralReviewText(v.texto_boton_resena)?v.texto_boton_resena:'Dejar una reseña en Google',review,Star,true):null,
  redes:social.some(s=>s.value)?<div className="mini-links-grid">{social.filter(s=>s.value).map(s=><div key={s.id} {...dnd('r',s.id,ordenRedes)}>{link(s.name,s.value,s.icon)}</div>)}</div>:null,
  whatsapp:wa?link(t('whatsapp','Escribinos por WhatsApp'),whatsappLink(wa,local.whatsapp_msg),MessageCircle):null,
  turnos:<TurnosSection local={local} preview={preview} previewConfig={turnos}/>,
  ubicacion:local.maps_url?link(t('maps','Cómo llegar'),local.maps_url,MapPin):null,
  horarios:(local.horarios||v.efectos.abierto)?<><Button type="button" className="mini-link" onClick={()=>{haptic();setHours(!hours);}} aria-expanded={hours}><Clock/><span className="flex-1">{t('horarios','Nuestros horarios')}</span><ChevronDown/></Button>{hours&&<div className="mini-panel mt-3 text-xs">{v.efectos.abierto?v.horarios_semana.map(day=><div key={day.dia} className="flex justify-between gap-3 py-1.5"><span>{['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'][day.dia]}</span><span className="text-right">{day.turnos.length?day.turnos.map(t=>`${t.desde} – ${t.hasta}`).join(' / '):'Cerrado'}</span></div>):<p className="whitespace-pre-line">{local.horarios}</p>}</div>}</>:null,
  galeria:v.galeria_fotos.length?<div className="mini-gallery"><img src={v.galeria_fotos[Math.min(photo,v.galeria_fotos.length-1)]} alt={`${local.nombre} · Foto ${photo+1}`} loading="lazy"/><div className="mt-3 flex items-center justify-between"><Button type="button" variant="ghost" size="icon" aria-label="Foto anterior" onClick={()=>setPhoto((photo-1+v.galeria_fotos.length)%v.galeria_fotos.length)}><ChevronLeft/></Button><span className="text-[10px] opacity-60">{photo+1} / {v.galeria_fotos.length}</span><Button type="button" variant="ghost" size="icon" aria-label="Foto siguiente" onClick={()=>setPhoto((photo+1)%v.galeria_fotos.length)}><ChevronRight/></Button></div></div>:null,
  video:(video||v.carta_url)?<div className="space-y-3">{video&&<iframe className="mini-video" src={video} title={`Video de ${local.nombre}`} loading="lazy" allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"/>}{v.carta_url&&link(t('carta','Nuestra carta'),v.carta_url,UtensilsCrossed)}</div>:null,
  faq:v.faq.length?<div className="mini-panel"><h2 className="mb-3 text-sm font-semibold">Preguntas frecuentes</h2>{v.faq.filter(f=>f.pregunta&&f.respuesta).map((faq,i)=><details key={i} className="mini-faq"><summary>{faq.pregunta}<ChevronDown className="size-3 shrink-0"/></summary><p className="whitespace-pre-line pt-3 text-xs opacity-75">{faq.respuesta}</p></details>)}</div>:null,
  extras:local.botones_extra.some(b=>b.texto&&b.link)?<div className="mini-links-grid">{local.botones_extra.filter(b=>b.texto&&b.link).map((b,i)=>link(b.texto,b.link,b.icono==='calendar'?Calendar:b.icono==='shopping'?ShoppingBag:b.icono==='star'?Star:Link2))}</div>:null,
 };
 const order=[...new Set([...v.orden_secciones,...Object.keys(sections)])];
 const share=async()=>{if(preview)return;haptic();try{if(navigator.share)await navigator.share({title:local.nombre,url:window.location.href});else{await navigator.clipboard.writeText(window.location.href);toast.success('Enlace copiado');}}catch(e){if(e instanceof Error&&e.name==='AbortError')return;try{await navigator.clipboard.writeText(window.location.href);toast.success('Enlace copiado');}catch{toast.error('No pudimos compartir el enlace.');}}};
 return <div className={`mini-page design-${local.diseno} theme-${theme} font-pair-${v.fuente} buttons-${v.estilo_botones} align-${v.alineacion} layout-${v.disposicion} ${preview?'preview':''} ${v.efectos.entrada?'staggered':''} ${v.efectos.microinteracciones?'micro-buttons':''} ${v.efectos.orbita||v.fondo.tipo==='patron'?'animated-orbit':''}`} style={style}><div className={`mini-background ${v.fondo.tipo==='imagen'?'image-background':''}`}/>{(v.efectos.orbita||v.fondo.tipo==='patron')&&<div className="mini-orbits" aria-hidden="true"><i/><i/><i/></div>}{amb&&<Ambiente emojis={amb.emojis}/>}<div className="mini-inner"><header className="mini-header" style={zoom}><MiniAvatar nombre={local.nombre} logo_url={local.logo_url} logo={v.logo}/><h1 className="mt-5 font-semibold">{local.nombre||'Tu local'}</h1><p className="mt-3 text-sm opacity-75">{(local.mensaje_bienvenida||'¿Cómo la pasaste en {local}?').replaceAll('{local}',local.nombre||'tu local')}</p>{v.efectos.abierto&&<span className={`mini-open ${isOpenNow(v.horarios_semana,clock)?'is-open':''}`}>{isOpenNow(v.horarios_semana,clock)?'Abierto ahora':'Cerrado'}</span>}</header>{saludo&&<p className="mini-saludo">{amb?.emojis[0]} {saludo} {amb?.emojis[0]}</p>}
 {visiblePromo(v.promo)&&<div className="mini-promo mt-6">{v.promo.link?<a href={safeLink(v.promo.link)} target="_blank" rel="noopener noreferrer">{v.promo.texto}<ArrowUpRight className="size-4 shrink-0"/></a>:<p>{v.promo.texto}</p>}</div>}
 <div className="mini-sections mt-7" style={zoom}>{order.filter(s=>s==='resena'||!v.secciones_ocultas.includes(s)).map((key,i)=>sections[key]?<section key={key} className={`mini-section section-${key}`} style={{'--section-index':i} as CSSProperties} {...dnd('s',key,order)}>{sections[key]}</section>:null)}{preview&&huecos&&[!wa&&'Acá va tu WhatsApp',!social.some(s=>s.value)&&'Acá van tus redes',!local.maps_url&&'Acá va tu ubicación',!local.horarios&&'Acá van tus horarios'].filter(Boolean).map(h=><div key={String(h)} className="rounded-md border border-dashed p-3 text-center text-[11px] opacity-50">{h}</div>)}</div>
 {!preview&&<InstallBanner slug={local.slug} nombre={local.nombre} logo={v.marca?.favicon||local.logo_url} color=""/>}
 {((v.efectos.contacto&&(wa||tel))||v.efectos.compartir)&&<div className="mini-utilities mt-6">{v.efectos.contacto&&(wa||tel)&&<Button asChild className="mini-link"><a href={wa?whatsappLink(wa,local.whatsapp_msg||`¡Hola ${local.nombre}!`):tel} target={wa?'_blank':undefined} rel="noopener noreferrer" onClick={e=>{if(preview)e.preventDefault();else haptic();}}>{wa?<MessageCircle/>:<Phone/>}<span>{t('contacto',wa?'Agendar por WhatsApp':'Llamar')}</span></a></Button>}{v.efectos.compartir&&<Button type="button" className="mini-link" onClick={()=>void share()}><Share2/><span>{t('compartir','Compartir')}</span></Button>}</div>}
 <p className="mt-10 text-center text-[9px] opacity-50">Hecho con <strong className="font-medium">Digital Business X</strong></p></div></div>;
}
