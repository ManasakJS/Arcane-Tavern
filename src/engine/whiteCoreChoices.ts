/** Private-zone choices of the main White set; only the choosing seat receives candidates. */
export type WhiteCorePrivateChoice =
  'WHITE_TUTOR'|'WHITE_REPLACE'|'WHITE_TOP_THREE'|'WHITE_GIVE_DRAW'|'WHITE_GRAVE_RETURN'|'WHITE_REWARD'|'WHITE_SPIRIT'|'WHITE_OFFER_KEEP'|'WHITE_OFFER_DISCARD'|'WHITE_OFFER_GIVE';
export const whiteCoreChoiceLabels:Record<WhiteCorePrivateChoice,{th:string;en:string;detailTh:string;detailEn:string}>={
  WHITE_TUTOR:{th:'เลือกครีเชอร์ขาวค่าร่ายไม่เกิน 3 จากเด็ค',en:'Choose a creature with White mana costing up to 3',detailTh:'นำใบที่เลือกขึ้นมือ แล้วสับเด็ค',detailEn:'Put the chosen card into hand and shuffle.'},
  WHITE_REPLACE:{th:'เลือกการ์ดบนมือกลับเข้าเด็ค',en:'Choose a card in hand to shuffle into deck',detailTh:'สับใบที่เลือกกลับเข้าเด็ค แล้วจั่ว 1 ใบ',detailEn:'Shuffle the selected card into your deck, then draw one.'},
  WHITE_TOP_THREE:{th:'เลือก 1 ใบจากบนสุดของเด็ค',en:'Choose one of the top cards',detailTh:'นำใบที่เลือกขึ้นมือ แล้วสับที่เหลือกลับเข้าเด็ค',detailEn:'Take the selected card and shuffle the remaining deck.'},
  WHITE_GIVE_DRAW:{th:'เลือก 1 ใบที่เพิ่งจั่วให้คู่แข่ง',en:'Choose one drawn card to give the opponent',detailTh:'ส่งเฉพาะการ์ดที่จั่วจากเวทนี้',detailEn:'Give one of the cards drawn by this spell.'},
  WHITE_GRAVE_RETURN:{th:'เลือกครีเชอร์ Common หรือ Rare จากสุสาน',en:'Choose a Common or Rare creature in your graveyard',detailTh:'สับใบที่เลือกกลับเข้าเด็ค',detailEn:'Shuffle the selected creature back into your deck.'},
  WHITE_OFFER_KEEP:{th:'เลือกเก็บ 1 ใบที่จั่ว',en:'Keep one of your drawn cards',detailTh:'จากนั้นเลือกทิ้ง 1 ใบ ที่เหลือวางใต้เด็ค',detailEn:'Then discard one and put the remaining card on the bottom.'},
  WHITE_OFFER_DISCARD:{th:'เลือกทิ้ง 1 ใบ',en:'Discard one card',detailTh:'ใบที่เหลือวางใต้เด็ค',detailEn:'Put the remaining card on the bottom.'},
  WHITE_OFFER_GIVE:{th:'เลือกส่งการ์ดให้คู่แข่ง 1 ใบ',en:'Give one non-Legendary card to opponent',detailTh:'ใบที่ส่งจะใช้ค่าร่ายไร้สีจำนวนเดิม',detailEn:'The transferred card keeps its cost as generic mana.'},
  WHITE_SPIRIT:{th:'เลือกครีเชอร์จากสุสานเพื่อเรียกวิญญาณ',en:'Choose a creature to return as a spirit',detailTh:'วิญญาณ ATK 0 มี Wall และตายหลังบล็อกครั้งแรก',detailEn:'Spirit has 0 ATK and Wall, and dies after its first block.'},
  WHITE_REWARD:{th:'พระพรแห่งผู้มีเมตตา: เลือกการ์ด 1 ใบ',en:'Merciful Blessing: choose one card',detailTh:'เลือกจาก 3 ใบที่สุ่มเปิด',detailEn:'Choose one of the three randomly revealed cards.'},
};
export const isWhiteCorePrivateChoice=(outcome:string):outcome is WhiteCorePrivateChoice=>Object.prototype.hasOwnProperty.call(whiteCoreChoiceLabels,outcome);

export type WhiteCoreModeChoice='WHITE_VIRTUE_MODE'|'WHITE_OFFER_REPLY'|'WHITE_OFFER_COLOR';
export const isWhiteCoreModeChoice=(mode:string):mode is WhiteCoreModeChoice=>['WHITE_VIRTUE_MODE','WHITE_OFFER_REPLY','WHITE_OFFER_COLOR'].includes(mode);
const choices=[
  {id:'white-virtue-heal',th:'ฟื้น HP ฮีโร่คู่แข่งรวม 12 ภายใน 3 เทิร์นคู่แข่ง',en:'Restore 12 actual HP to opposing hero within 3 opponent turns'},
  {id:'white-virtue-draw',th:'งดจั่วเพิ่ม 2 เทิร์นเรา',en:'No extra draws for two owner turns'},
  {id:'white-virtue-damage',th:'ไม่ทำดาเมจถึง HP ฮีโร่คู่แข่ง 2 เทิร์นเรา',en:'No opposing hero HP damage for two owner turns'},
];
const colors=[['YELLOW','เหลือง'],['WHITE','ขาว'],['BLUE','ฟ้า'],['BLACK','ดำ'],['RED','แดง'],['GREEN','เขียว'],['GRAY','เทา']];
export function whiteCoreModeOptions(mode:WhiteCoreModeChoice,eligible:string[]){
 const opts=mode==='WHITE_VIRTUE_MODE'?choices:mode==='WHITE_OFFER_REPLY'?[{id:'white-accept',th:'รับข้อเสนอ',en:'Accept'},{id:'white-reject',th:'ปฏิเสธ',en:'Reject'}]:colors.map(([color,th])=>({id:'white-color-'+color,th,en:color}));
 return eligible.flatMap(id=>{const o=opts.find(o=>o.id===id);return o?[o]:[];});
}
export function whiteCoreModeLabel(mode:WhiteCoreModeChoice,offer?:{kind:number;firstAccept?:boolean}){
 if(mode==='WHITE_VIRTUE_MODE')return {th:'เลือกบททดสอบ Virtue ให้คู่แข่ง',en:'Choose Virtue for your opponent',detailTh:'เลือก 1 เงื่อนไข',detailEn:'Choose one condition.'};
 if(mode==='WHITE_OFFER_COLOR')return {th:'เลือกสีมานาที่จะลดค่าร่าย',en:'Choose one mana color to discount',detailTh:'ลดเฉพาะการ์ดในมือตอนนี้',detailEn:'Discount cards currently in hand only.'};
 const proposals=[['',''],['จั่ว 3 ใบ เก็บ 1 ทิ้ง 1 วางใต้เด็ค 1','Draw 3: keep 1, discard 1, put 1 on bottom'],['จั่ว 3 ใบ เลือกส่งฝ่ายตรงข้าม 1 ใบ ไม่ใช่ Legendary','Draw 3 and give 1 non-Legendary to opponent'],['จั่ว 4 ใบ สุ่มส่งการ์ดจากมือ 1 ใบ ไม่ใช่ Legendary','Draw 4 and give 1 random non-Legendary hand card']];
 const p=proposals[offer?.kind??0]??proposals[0];
 return {th:'ข้อเสนอจากแสงนิรันดร์',en:'Offer from Eternal Light',detailTh:p[0]+(offer?.firstAccept===undefined?'':offer.firstAccept?' · คู่แข่งรับแล้ว':' · คู่แข่งปฏิเสธแล้ว'),detailEn:p[1]+(offer?.firstAccept===undefined?'':offer.firstAccept?' · Opponent accepted':' · Opponent rejected')};
}
