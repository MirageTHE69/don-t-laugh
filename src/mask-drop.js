import * as T from 'three';

export class MaskDrop {
  constructor(scene) {
    this.root = new T.Group();
    this.root.visible = false;
    scene.add(this.root);
    const material = new T.MeshBasicMaterial({color:0x87ecff,transparent:true,opacity:.85,side:T.DoubleSide});
    this.ring = new T.Mesh(new T.RingGeometry(.43,.47,48),material);
    this.ring.rotation.x = -Math.PI/2;
    this.ring.position.y = -.32;
    this.root.add(this.ring);
  }

  update(d,source,time) {
    this.root.visible = !!d;
    if (!d) return;
    if (!this.model && source) {
      const mesh=source.clone();
      mesh.visible=true;
      mesh.position.set(0,0,0);
      mesh.scale.setScalar(1);
      const bounds=new T.Box3().setFromObject(mesh);
      mesh.position.sub(bounds.getCenter(new T.Vector3()));
      this.model=new T.Group();
      this.model.add(mesh);
      this.model.scale.setScalar(.68/bounds.getSize(new T.Vector3()).y);
      this.root.add(this.model);
    }
    this.root.position.set(d.x,d.y,d.z);
    this.ring.visible=d.landed || !this.model;
    this.ring.scale.setScalar(1+.11*Math.sin(time*5));
    if (this.model) {
      this.model.position.y=d.landed ? .16+.08*Math.sin(time*3) : 0;
      this.model.rotation.set(d.landed ? 0 : -d.age*9, d.landed ? time*1.6 : Math.atan2(d.vx,d.vz),0);
    }
  }
}
