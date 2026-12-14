import {useEffect,useRef,useState, type CSSProperties} from 'react';
import {Coins, Store, PackageOpen, Library, X, Sparkles} from 'lucide-react';
import {packNames,packKinds,packPrice,type Pack,type PackView,type Order} from '../engine/packs';
import {DeckCardDetail} from './DeckCardDetail';
import {getCardDef,getCardDefView} from '../engine/cardRegistry';
import {CardArtSvg} from './CardArtSvg';
import './PackShop.css';

const seals:Record<Pack,[string,string]>={
  STANDARD:['#f9bf6b','ex-neutral-033'],RED:['#ff634d','dec13-ember-013'],BLUE:['#46c9ff','dec13-frost-001'],
  GREEN:['#47e099','dec13-green-015'],WHITE:['#fff6df','dec13-eden-031'],BLACK:['#cf82ff','dec13-purple-018'],
  YELLOW:['#ffe34e','dec13-midas-036'],GRAY:['#a2bdd7','dec12-gray-031']
};
const glints={COMMON:'#c1d4da',RARE:'#52beff',EPIC:'#d078ff',LEGENDARY:'#ffb72f'};
const css=(values:Record<string,string|number>)=>values as CSSProperties;
type Tab='buy'|'open'|'cards';
interface Props {
  initial:Tab;
  request:(order?:Order)=>Promise<PackView>;
  close:()=>void;
}
function Art({id}:{id:string}) {
  const card=getCardDefView(id);
  return <CardArtSvg cardId={id} art={card.art} className="pk-art"/>;
}
function Wrapper({kind}:{kind:Pack}) {
  return <div className="pk-foil" aria-hidden="true"><Art id={seals[kind][1]}/>
    <div className="pk-crest">✦</div><strong>ARCANE<small>{kind} · 05</small></strong><i/></div>;
}
function Face({id,gold=0,amount}:{id:string;gold?:number;amount?:number}) {
  const card=getCardDefView(id);
  return <div className="pk-face"><Art id={id}/><span>{card.rarity??'COMMON'}</span>
    <b>{card.name}</b>{amount && <em>×{amount}</em>}{gold>0&&<em>ครบแล้ว +{gold} Gold</em>}</div>;
}

export function PackShop({initial,request,close}:Props) {
  const dialog=useRef<HTMLDialogElement>(null);
  const lock=useRef(false);
  const [view,setView]=useState<PackView>();
  const [kind,select]=useState<Pack>('STANDARD');
  const [tab,setTab]=useState<Tab>(initial);
  const [busy,setBusy]=useState(true);
  const [notice,say]=useState('');
  const [confirm,ask]=useState<1|10>();
  const [detail,inspect]=useState<string>();
  const [page,show]=useState(-1);
  const [turned,turn]=useState<number[]>([]);
  const [retry,setRetry]=useState<Order>();
  function reveal(n:number) {show(n);turn([]);}
  async function send(order?:Order) {
    if(lock.current)return;
    lock.current=true;setBusy(true);say('');ask(undefined);
    try {
      const next=await request(order);
      if(!next.inventory)throw Error();
      setView(next);setRetry(undefined);
      if(next.issue)say({funds:'ทองไม่พอ',stock:'ซองไม่พอ',changed:'คลังมีการเปลี่ยนแปลง ตรวจยอดล่าสุดแล้วลองใหม่'}[next.issue]);
      else if(!order){
        if(initial==='open')select(packKinds.find(k=>next.inventory.packs[k])??'STANDARD');
      } else if(order.action==='buy'){
        say('เก็บ '+packNames[order.kind]+' × '+order.count+' ซองแล้ว');
      } else reveal(0);
    }catch{setRetry(order);say('เชื่อมต่อไม่ได้ ลองตรวจสอบรายการเดิมอีกครั้ง');}
    finally{lock.current=false;setBusy(false);}
  }
  useEffect(()=>{
    const d=dialog.current!;
    d.showModal();
    void send();
    return ()=>d.close();
  },[]);
  const inv=view?.inventory;
  const stock=inv?.packs[kind]??0;
  const drops=inv?.reveals??[];
  const total=Object.values(inv?.packs??{}).reduce((a,b)=>a+b,0);
  const go=(t:Tab)=>{setTab(t);ask(undefined);say('');reveal(-1);
    if(t==='open'&&!stock)select(packKinds.find(k=>inv?.packs[k])??kind);};
  const act=(action:Order['action'],count:1|10)=>void send({kind,count,action,version:inv!.version,id:crypto.randomUUID()});
  const frozen=busy||!!retry;
  const batch=drops.slice(page*5,page*5+5);
  const all=turned.length===5;
  return <><dialog className="pk" ref={dialog} style={css({'--hue':seals[kind][0]})}
    aria-label="ร้านค้าและเปิดแพ็ก" onCancel={e=>{e.preventDefault();if(!busy)close();}}>
    <header><nav>{([['buy','ร้านค้า',Store],['open','เปิดแพ็ก',PackageOpen],['cards','การ์ดของฉัน',Library]] as const).map(([id,label,Icon])=>
      <button key={id} aria-pressed={tab===id} disabled={frozen} onClick={()=>go(id)}><Icon size={17}/>{label}{id==='open'?' ('+total+')':''}</button>)}</nav>
      <strong><Coins size={18}/>{view?.gold??'…'} Gold</strong><button aria-label="กลับล็อบบี้" disabled={busy&&!!view} onClick={close}><X/></button></header>
    <section>
    {notice&&<p role="status">{notice}</p>}
    {busy&&<p role="status">กำลังตรวจสอบบัญชี…</p>}
    {(!view||retry)&&!busy&&<button onClick={()=>void send(retry)}>ลองอีกครั้ง</button>}
    {inv&&view&&page<0&&tab!=='cards'&&<>
      <div className="pk-main">
        <div className="pk-stage" key={kind}><div className="pk-orbit"/><Wrapper kind={kind}/></div>
        <div className="pk-info">
          <small>ARCANE TAVERN　 /　 {tab==='buy'?'PACK SHOP':'MY PACKS'}</small>
          <h2>{packNames[kind]}</h2>
          <p>5 ใบ · {kind==='STANDARD'?'รวมทุกสีและการ์ดไร้สี':'เฉพาะ'+packNames[kind].slice(4)} · มี {stock} ซอง</p>
          <div className="pk-swatches">{packKinds.map(k=><button key={k} disabled={frozen} title={packNames[k]} aria-label={packNames[k]}
            aria-pressed={k===kind} style={css({'--gem':seals[k][0]})} onClick={()=>{select(k);ask(undefined);say('')}}>
            <i>{k==='STANDARD'?'✦':''}</i>{tab==='open'&&<small>{inv.packs[k]??0}</small>}</button>)}</div>
          {confirm?<><p>ซื้อ {packNames[kind]} × {confirm} ซอง ใช้ {packPrice(kind,confirm)} Gold?</p>
            <div className="pk-actions"><button disabled={frozen} onClick={()=>act('buy',confirm)}>ยืนยันซื้อ</button><button disabled={frozen} onClick={()=>ask(undefined)}>ยกเลิก</button></div></>
          :<div className="pk-actions">{([1,10] as const).map(n=><button key={n} disabled={frozen||(tab==='buy'?view.gold<packPrice(kind,n):stock<n)}
            onClick={()=>tab==='buy'?ask(n):act('open',n)}>{tab==='buy'?'ซื้อ':'เปิด'} {n} ซอง{tab==='buy'&&<b>{packPrice(kind,n)} Gold</b>}</button>)}</div>}
          {tab==='buy'&&view.gold<packPrice(kind,1)&&<p>ทองไม่พอสำหรับแพ็กนี้</p>}
          {tab==='open'&&!stock&&<button disabled={frozen} onClick={()=>go('buy')}>ไปที่ร้านค้า</button>}
          {tab==='open'&&drops.length>0&&<button disabled={frozen} onClick={()=>{if(inv.last?.action==='open')select(inv.last.kind);reveal(0)}}>ดูผลเปิดล่าสุด</button>}
          <p className="pk-pity"><Sparkles size={16}/> การันตี Legendary ภายในอีก {30-inv.pity} ซอง</p>
          <progress max={30} value={inv.pity}/>
          <details><summary>อัตราสุ่มและการ์ดซ้ำ</summary>โอกาสพื้นฐานต่อใบ Common 65% · Rare 25% · Epic 8% · Legendary 2% หาก 4 ใบแรกเป็น Common ใบสุดท้ายจะเป็น Rare ขึ้นไป การันตี Legendary ทุก 30 ซองรวมทุกสี รีเซ็ตเมื่อสุ่มได้ระดับนี้<br/>
          สุ่มเฉพาะใบที่ยังไม่มีในระดับที่ออกของแพ็กนี้ เมื่อสะสมครบระดับนั้นแล้ว รับทองแทนต่อใบ · Common 2 · Rare 4 · Epic 6 · Legendary 10 Gold</details>
        </div>
      </div>
    </>}
    {inv&&tab==='cards'&&<><h2>การ์ดของฉัน</h2><p>สะสมจากซองแล้ว {Object.keys(inv.cards).length} แบบ</p>
      <div className="pk-library">{Object.entries(inv.cards).map(([id,n])=><button key={id} aria-haspopup="dialog" aria-label={'ดูรายละเอียด '+getCardDefView(id).name+' จำนวน '+n+' ใบ'} onClick={()=>inspect(id)} style={css({'--shine':glints[getCardDefView(id).rarity??'COMMON']})}><Face id={id} amount={n}/></button>)}</div></>}
    {page>=0&&<div key={page} className="pk-reveal">
      <div className="pk-burst" aria-hidden="true">{[0,1].map(i=><div key={i}><Wrapper kind={kind}/></div>)}
      {Array.from({length:36},(_,i)=><i key={i} style={css({'--angle':i*137.5+'deg','--reach':(19+i%9*3)+'vmin'})}/>)}</div>
      <small>บันทึกแล้ว　·　ซอง {page+1} / {drops.length/5}</small>
      <p>แตะเพื่อพลิกการ์ด · แตะหน้าการ์ดเพื่อดูรายละเอียด</p>
      <div className="pk-row">{batch.map(({card,gold},i)=>{
        const face=turned.includes(i)?getCardDefView(card):undefined;
        const tier=face?.rarity??'COMMON';
        return <button key={i} type="button" aria-label={face?'ดูรายละเอียด '+face.name:'พลิกใบที่ '+(i+1)}
          aria-haspopup={face?'dialog':undefined} className={face?'pk-up':''}
          onClick={()=>face?inspect(card):turn(old=>old.includes(i)?old:[...old,i])}
          style={css({'--i':i,'--shine':face?glints[tier]:'transparent'})}>
          <div className="pk-dealt">
            {tier!=='COMMON'&&<div className={'pk-aura pk-'+tier} aria-hidden="true">
              {Array.from({length:16},(_,k)=>{
                const x=[0,25,50,75,100,100,100,100,100,75,50,25,0,0,0,0][k];
                const y=[0,0,0,0,0,25,50,75,100,100,100,100,100,75,50,25][k];
                return <i key={k} style={css({left:x+'%',top:y+'%','--drift':(x-50)*1.65+'%','--lift':(y-50)*1.6-24+'%',
                  '--lag':(k*47%123)+'ms','--tilt':(k%2?1:-1)*(24+k*3)+'deg'})}/>;
              })}
            </div>}
            <div className="pk-flip"><div className="pk-back" aria-hidden="true"/>{face&&<Face id={card} gold={gold}/>}</div>
          </div>
        </button>;
      })}</div>
      <div className="pk-actions">{!all?<button onClick={()=>turn([0,1,2,3,4])}>พลิกทั้งหมด</button>:
      <button onClick={()=>reveal((page+1)*5<drops.length?page+1:-1)}>{(page+1)*5<drops.length?'ซองถัดไป':'เสร็จสิ้น'}</button>}
      <button onClick={()=>go('cards')}>ดูคลังการ์ด</button></div>
    </div>}
    </section>
  </dialog>
    {detail&&<DeckCardDetail card={getCardDef(detail)} onClose={()=>inspect(undefined)}/>}
  </>;
}
