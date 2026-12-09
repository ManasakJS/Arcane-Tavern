import type { CSSProperties } from 'react';
import type { ManaColor } from '@/engine/types';
import { Compass, Droplet, Flame, Gem, Leaf, Moon, Sparkles, Sun } from './ArcaneIcons';
import './mana-crest.css';

type CrestColor = ManaColor | 'TOTAL' | 'GENERIC';
type CrestStyle = readonly [string,string,string,typeof Flame];
const palette:Record<CrestColor,CrestStyle> = {
 YELLOW:['#ffdc88','#8d4a0a','#fff0b5',Sun],
 WHITE:['#eeefff','#5d6987','#f6f8ff',Sparkles],
 BLUE:['#63d7ff','#153982','#d9f7ff',Droplet],
 BLACK:['#d9a0ff','#3b155f','#f5dfff',Moon],
 RED:['#ff9778','#871c23','#ffe0c8',Flame],
 GREEN:['#a6ef84','#215c30','#e2ffd5',Leaf],
 GRAY:['#b4c3db','#3b4962','#f2f4ff',Gem],
 TOTAL:['#80e1ff','#24357a','#e1f7ff',Compass],
 GENERIC:['#d3bda1','#514135','#fff4db',Gem],
};

export function ManaCrest({color,value,className='',title}:{
 color:CrestColor;value?:number|'X';className?:string;title?:string;
}) {
 const [edge,core,ink,Mark]=palette[color];
 const style={'--crest-edge':edge,'--crest-core':core,'--crest-ink':ink} as CSSProperties;
 return <span className={`mana-crest ${className}`} title={title} style={style}
  role={title?'img':undefined} aria-label={title} aria-hidden={title?undefined:true} data-mana-crest={color}>
  <svg className="mana-crest-cut" viewBox="0 0 26 26" aria-hidden="true" focusable="false">
   <path d="M13 .8 24.1 6.8v12.4L13 25.2 1.9 19.2V6.8Z" fill="#0d0c14" stroke="var(--crest-edge)" strokeWidth="1.15"/>
   <path d="M13 3.6 21.6 8v10L13 22.4 4.4 18V8Z" fill="var(--crest-core)"/>
   <path d="M13 3.6 4.4 8l8.6 3.3L21.6 8ZM4.4 18l8.6-6.7v11.1Z" fill="var(--crest-edge)" opacity=".26"/>
   <path d="m21.6 18-8.6-6.7v11.1Z" fill="#030512" opacity=".32"/>
   <path d="m6.5 7 2.3-1.2M17 20.9l2.3-1.25M13 2.4v2.2m-9.6 8.4h2m15.2 0h2" stroke="var(--crest-ink)" strokeWidth=".86" strokeLinecap="round" opacity=".84"/>
  </svg>
  {value===undefined ? <Mark className="mana-crest-mark" /> : <span className="mana-crest-value">{value}</span>}
 </span>;
}
