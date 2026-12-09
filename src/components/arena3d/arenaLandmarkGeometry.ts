import * as T from 'three';

/** Cut edges with a small hand-carved bevel. Central faces stay visibly planar. */
export function bevelBlock() {
  const shape=new T.Shape();
  shape.moveTo(-.36,-.44); shape.lineTo(.39,-.44); shape.lineTo(.44,-.33);
  shape.lineTo(.44,.38); shape.lineTo(.33,.44); shape.lineTo(-.39,.44);
  shape.lineTo(-.44,.34); shape.lineTo(-.44,-.37); shape.closePath();
  const g=new T.ExtrudeGeometry(shape,{depth:.88,steps:1,bevelEnabled:true,bevelSegments:2,bevelSize:.059,bevelThickness:.059});
  g.translate(0,0,-.44); return g;
}

export function weatheredStone(seed:number,organic:boolean) {
  // Two subdivisions are enough for a broken silhouette without dense imported meshes.
  const g=new T.IcosahedronGeometry(1,organic?2:1);
  const p=g.getAttribute('position');
  const smooth=organic?.78:.30;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
    const ripple=Math.sin(x*7.3+z*3.1+seed)*Math.cos(y*5.7-z*.9+seed*.62);
    const bend=Math.sin(z*3.4+y*2.5+seed)*.09;
    const r=1+ripple*(organic?.075:.16)+bend;
    p.setXYZ(i,x*r+.082*y,y*r,z*r-.050*x);
  }
  g.computeVertexNormals();
  const n=g.getAttribute('normal'),a=new T.Vector3(),b=new T.Vector3();
  for(let i=0;i<p.count;i++){
    a.fromBufferAttribute(n,i).lerp(b.fromBufferAttribute(p,i).normalize(),smooth).normalize();
    n.setXYZ(i,a.x,a.y,a.z);
  }
  return g;
}

/** Tubes retain a stout root and a tapered tip rather than looking like bent pipes. */
export function taperedCurve(points: [number,number,number][],radius:number,shape:'gentle'|'vine') {
  const segments=28, sides=9;
  const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
  const mesh=new T.TubeGeometry(curve,segments,radius,sides,false);
  const pos=mesh.getAttribute('position');
  for(let j=0;j<=segments;j++){
    const t=j/segments, center=curve.getPointAt(t);
    const gain=shape==='vine' ? (1.25-.91*t) : (.82+.47*Math.sin(Math.PI*t)-.46*t);
    for(let k=0;k<=sides;k++){
      const i=j*(sides+1)+k;
      const lobe=gain*(1+.10*Math.sin(k*Math.PI*2/sides*3+t*10));
      pos.setXYZ(i,center.x+(pos.getX(i)-center.x)*lobe,center.y+(pos.getY(i)-center.y)*lobe,center.z+(pos.getZ(i)-center.z)*lobe);
    }
  }
  mesh.computeVertexNormals();
  return mesh;
}
