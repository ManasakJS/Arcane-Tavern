import { forwardRef, type ReactNode } from 'react';
import type { LucideProps } from 'lucide-react';
export * from 'lucide-react';

// Subtle enamel planes give the game's most-used pictograms a shared visual language.
// Universal controls (close, chevrons, spinners, copy, etc.) remain familiar.
function seal(name: string, shape: ReactNode) {
 const Glyph=forwardRef<SVGSVGElement,LucideProps>(({size=24,strokeWidth=1.55,absoluteStrokeWidth,children,...rest},ref)=>(
  <svg ref={ref} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
   strokeWidth={absoluteStrokeWidth && typeof size==='number' ? Number(strokeWidth)*24/size : strokeWidth}
   strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...rest}>
   {shape}{children}
  </svg>
 ));
 Glyph.displayName=name;
 return Glyph;
}
const ink=(d:string)=> <path d={d} fill="currentColor" fillOpacity=".22"/>;
const flare=(x:number,y:number)=> <path d={`M${x} ${y-2.1}v4.2m-2.1-2.1h4.2`} opacity=".85"/>;

export const Flame=seal('Flame',<>{ink('M12 2c1 5.2-3.5 6.8-3 10.2-1.2-.7-1.8-1.8-2-3.4C4 11.7 3 14.3 4.2 17.5a8.4 8.4 0 0 0 15.4 0c2-4.9-1.4-8.7-3.8-10.2.4 2-1 3.2-1.8 3.7.7-3-.2-6.4-2-9Z')}<path d="M12 13c1.4 2.2 3.1 3.5 2.8 5.4a2.9 2.9 0 0 1-5.6 0c-.5-1.8 1.4-3.2 2.8-5.4Z" fill="currentColor" fillOpacity=".38"/></>);
export const Shield=seal('Shield',<>{ink('M12 2 21 5v7c0 5-4.5 8.3-9 10-4.5-1.7-9-5-9-10V5Z')}<path d="M12 5v14m-5-8 5-3 5 3-5 4Z"/><path d="m6 7 2-.7m10 .7-2-.7" opacity=".65"/></>);
export const Swords=seal('Swords',<>{ink('M3 3l4.5 1.2 11.8 12.7-2.3 2.3L4.2 7.5Z')}{ink('m21 3-4.5 1.2-5 5.25 2.7 2.7L19.8 7.5Z')}<path d="m10.4 15-4 4m-2-2 2.9 3m-2-1-2.2 2m13.8-4.2 3-2.8m-.8 4.8 2.1 2.2M6.5 6.5l10.2 10.2"/></>);
export const Crown=seal('Crown',<>{ink('m2.5 7 5 3.5 4.5-7 4.5 7 5-3.5L19 17H5Z')}<path d="M5 20h14m-9-7 2-2 2 2-2 2Z"/></>);
export const Skull=seal('Skull',<>{ink('M5 16c-2-1.1-2.5-3.3-2.5-5.7a9.5 9.5 0 0 1 19 0c0 2.4-.5 4.6-2.5 5.7v4l-3 1.5H8L5 20Z')}<path d="m6 11 3.6 1.1-1 2.5H6.3Zm12 0-3.6 1.1 1 2.5h2.3ZM10 21v-3m4 3v-3m-3-2h2" fill="currentColor" fillOpacity=".43"/></>);
export const Droplet=seal('Droplet',<>{ink('M12 2 5 11a8 8 0 1 0 14 0Z')}<path d="M7 14.5c0 1.8 1.5 4 3.6 4.4m2.2-13.1 3.2 4.1" opacity=".75"/></>);
export const Gem=seal('Gem',<>{ink('M7 3h10l5 6-10 12L2 9Z')}<path d="M2 9h20M7 3l1.3 6L12 21l3.7-12L17 3M8.3 9 12 3l3.7 6"/><path d="m12 3 3.7 6H8.3Z" fill="currentColor" opacity=".24"/></>);
export const Diamond=seal('Diamond',<>{ink('m12 2 9 10-9 10-9-10Z')}<path d="M12 2v20M3 12h18m-13 0 4-5 4 5-4 5Z"/></>);
export const Heart=seal('Heart',<>{ink('M12 21 4.2 13C-.9 7.5 6.6 2 12 7.1 17.4 2 24.9 7.5 19.8 13Z')}<path d="M5 10h4.1l1.5 2.9L13 9l1.2 1.7H19"/></>);
export const Sun=seal('Sun',<>{ink('M12 6.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 1 1 0-11Z')}<path d="M12 1.5v3m0 15v3M1.5 12h3m15 0h3M4.5 4.5l2.1 2.1m10.8 10.8 2.1 2.1m0-15-2.1 2.1M6.6 17.4l-2.1 2.1"/><path d="m12 9 2.5 3-2.5 3-2.5-3Z"/></>);
export const Moon=seal('Moon',<>{ink('M17.8 17.5A9 9 0 0 1 8.8 3 9.1 9.1 0 1 0 21 15.1c-1 .9-2 1.7-3.2 2.4Z')}{flare(17,7)}{flare(21,3.8)}</>);
export const Zap=seal('Zap',<>{ink('m13 1.8-10 12h7l-1 8.4L21 9.5h-7Z')}<path d="m13 6-5.8 6H12" opacity=".75"/></>);
export const Sparkles=seal('Sparkles',<>{ink('m10 2 2.3 6.7L19 11l-6.7 2.3L10 20l-2.3-6.7L1 11l6.7-2.3Z')}{flare(19,4)}{flare(20,18.7)}</>);
export const Compass=seal('Compass',<>{ink('m12 1.7 3.4 3.9 5 .5.4 5 1.5.9-1.5.9-.4 5-5 .5-3.4 3.9-3.4-3.9-5-.5-.4-5L1.7 12l1.5-.9.4-5 5-.5Z')}<path d="m15.7 8.3-1.5 5.9-5.9 1.5 1.5-5.9ZM12 12h.1"/></>);
export const Crosshair=seal('Crosshair',<>{ink('m12 4 7 4v8l-7 4-7-4V8Z')}<path d="M12 1.5v5m0 11v5M1.5 12h5m11 0h5m-10.5-2.2 2.2 2.2-2.2 2.2-2.2-2.2Z"/></>);
export const Eye=seal('Eye',<>{ink('M2 12s4-6.5 10-6.5S22 12 22 12s-4 6.5-10 6.5S2 12 2 12Z')}<path d="m12 8 2.7 4-2.7 4-2.7-4ZM2.5 6l2 1.3m15-1.3-2 1.3"/></>);
export const Clock=seal('Clock',<>{ink('M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18Z')}<path d="M12 6v6l4 2m-4-12v2m0 16v2M2 12h2m16 0h2"/></>);
export const Hourglass=seal('Hourglass',<>{ink('M6 3h12v2c0 3-2.7 5.2-4.1 7 1.4 1.8 4.1 4 4.1 7v2H6v-2c0-3 2.7-5.2 4.1-7C8.7 10.2 6 8 6 5Z')}<path d="M4 3h16M4 21h16m-2-3-6-3-6 3m3-11h6"/></>);
export const Layers=seal('Layers',<>{ink('m12 2.5 10 5.4-10 5.6L2 7.9Z')}<path d="m2 12 10 5.5L22 12M2 16l10 5.5L22 16m-10-11-3 2.5 3 1.7 3-1.7Z"/></>);
export const BookOpen=seal('BookOpen',<>{ink('M12 5.8c-2.6-2-5.9-2.4-10-1.5v14c4.1-1 7.4-.5 10 1.4 2.6-1.9 5.9-2.4 10-1.4v-14c-4.1-.9-7.4-.5-10 1.5Z')}<path d="M12 6v13M5 8.5c1.7-.2 3.2 0 4.3.7M5 12.2c1.7-.2 3.2 0 4.3.7m7.2-5 2 3-2 3-2-3Z"/></>);
export const Flag=seal('Flag',<>{ink('M5 3h14l-3 4 3 4H5Z')}<path d="M5 2v20M2.8 22h5m2.2-16 2 1.5-2 1.5"/></>);
export const Volume2=seal('Volume2',<>{ink('M3 9h4l5-5v16l-5-5H3Z')}<path d="M16 8a5 5 0 0 1 0 8m2.8-11a9.5 9.5 0 0 1 0 14"/></>);
export const VolumeX=seal('VolumeX',<>{ink('M3 9h4l5-5v16l-5-5H3Z')}<path d="m16 9 5 6m0-6-5 6"/></>);
export const Leaf=seal('Leaf',<>{ink('M21.8 2.5C19 5 8 3 4.8 8.5c-2.8 4.7.6 9.5 5.5 9.2C17 17.3 20.5 11.5 21.8 2.5Z')}<path d="M2.5 22 17 7m-8 8v-5m3 2h5"/></>);
export const Waves=seal('Waves',<><path d="M2 9c3.3 2.8 4.4 2.1 7 0 2-1.8 4.5-2 6.4 0 2.4 2.4 4.8 1.6 6.6-.6M2 15c3.4 2.8 4.6 2 7 0 2-1.8 4.5-2 6.4 0 2.4 2.4 4.8 1.6 6.6-.6M2 20c3.4 2.8 4.6 2 7 0 2-1.8 4.5-2 6.4 0 2.4 2.4 4.8 1.6 6.6-.6"/><path d="m12 2 2.2 2.5L12 7 9.8 4.5Z" fill="currentColor" opacity=".59"/></>);
export const ScrollText=seal('ScrollText',<>{ink('M5 3h12a3 3 0 0 1 3 3v12h2c-.2 1.8-1.2 3-3 3H7c-1.9 0-3-1.4-3-3V6a1.5 1.5 0 1 0-3 0h3')}<path d="M8 8h8m-8 4h8m-8 4h5"/></>);
export const Mountain=seal('Mountain',<>{ink('M2 20 10.5 4l4 7 2.5-4 5 13Z')}<path d="m7 11 3.5-7 4 7-4-1.5L9 12m5 3 3-8 2.4 5"/></>);
export const Castle=seal('Castle',<>{ink('M3 5h3v3h2V5h3v3h2V5h3v3h2V5h3v15H3Z')}<path d="M9 20v-5a3 3 0 1 1 6 0v5M6 12h1m10 0h1M2 20h20"/></>);
export const Trees=seal('Trees',<>{ink('m8 2 6 8h-3l4 5H9v6H7v-6H1l4-5H2Z')}{ink('m17.5 5 4 6h-2l3.5 5h-4.6v4h-1.9v-4h-3.2l3-5h-2Z')}</>);
export const Coins=seal('Coins',<>{ink('M15 7a6 6 0 1 0-12 0 6 6 0 1 0 12 0Z')}<path d="M14.8 9.4a6 6 0 1 1-5.5 6.4M9 3.8 11.5 7 9 10.2 6.5 7Zm5 11 2-1.4 1.7 2.5-1.7 2.4"/></>);
export const Bot=seal('Bot',<>{ink('m12 6 7 4v8l-7 4-7-4v-8Z')}<path d="M12 2v4m-2-4h4M2 13v3m20-3v3m-14-3h1m6 0h1m-6 4h4" strokeWidth="1.8"/></>);
export const Users=seal('Users',<>{ink('M5 8a4 4 0 1 0 8 0 4 4 0 0 0-8 0Z')}{ink('M2 20v-2.2c0-3 3-5.3 7-5.3s7 2.3 7 5.3V20Z')}<path d="M16.2 5.3a3.3 3.3 0 0 1 0 6.5m1.4 2.3c2.5.5 4.4 2 4.4 4.4V20h-2.7"/></>);
export const Play=seal('Play',<>{ink('m12 2.8 8.4 4.8v8.8L12 21.2l-8.4-4.8V7.6Z')}<path d="m9 7.6 7 4.4-7 4.4Z" fill="currentColor" opacity=".72"/></>);
export const Wind=seal('Wind',<><path d="M2 8h11.9c2.8 0 3-4 0-4-1 0-1.8.5-2.2 1.4M3.5 12.4h15.1c3.2 0 3-4.3.2-4.3M2 17h9.4c2.9 0 3.3 4.1.4 4.1-1.2 0-2.1-.65-2.3-1.65"/><path d="m5 3 1.25 1.3L5 5.6 3.7 4.3Z" fill="currentColor" opacity=".65"/></>);
export const Snowflake=seal('Snowflake',<>{ink('m12 7.5 3.9 2.25v4.5L12 16.5l-3.9-2.25v-4.5Z')}<path d="M12 1.8v20.4M3.2 6.9l17.6 10.2M20.8 6.9 3.2 17.1" strokeWidth="1.75"/><path d="M9.6 3.9 12 6.1l2.4-2.2M9.6 20.1 12 17.9l2.4 2.2M3.6 10.1 6.5 9l-.6-3M20.4 13.9 17.5 15l.6 3M20.4 10.1 17.5 9l.6-3M3.6 13.9 6.5 15l-.6 3" strokeWidth="1.6"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/></>);
export const Timer=seal('Timer',<>{ink('M12 5a8.3 8.3 0 1 0 0 16.6A8.3 8.3 0 0 0 12 5Z')}<path d="M9 2h6m-3 1v2m6 2 2-2m-8 7-3.3 3.3M12 8.3v3.6"/></>);
export const Cog=seal('Cog',<>{ink('m10 2 4 .1.7 2.9 1.6.9 2.9-.9L21.4 8l-1.6 2.1v2l2.3 1.8-2.1 3.5-2.9-.7-1.7 1-.6 3-4 .1-.8-2.9-1.7-1-2.9.9-2.2-3.5 1.9-2.2v-2L3 8l2-3.5L8 5.3l1.5-.8Z')}<circle cx="12" cy="11.5" r="3.5"/></>);
export const KeyRound=seal('KeyRound',<>{ink('M15.7 2a6.3 6.3 0 0 0-5.9 8.5L2.4 18v3.5H6v-2.2h2.6v-2.7h2.8l2.5-3.1A6.3 6.3 0 1 0 15.7 2Z')}<path d="m16.5 5.7 2 2-2 2-2-2Z" /></>);
export const Smartphone=seal('Smartphone',<>{ink('M7 2h10l2 2v16l-2 2H7l-2-2V4Z')}<path d="M8 5h8m-5.5 14h3m-3.5-7 2-3 2 3-2 3Z"/></>);
