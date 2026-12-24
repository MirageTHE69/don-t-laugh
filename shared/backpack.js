export const GIANT = 'hulk';
export const MASK = 'webcrawler';
export const SWORD = 'summit-bell';
export const canCarry = anim => ['idle', 'walk', 'run', 'jump'].includes(anim);

export class Backpack {
  slots = [SWORD, MASK, GIANT, null];
  giant = false;
  masked = false;
  equipped = null;

  setMask(owned) {
    this.slots[1] = owned ? MASK : null;
    if (!owned) this.masked = false;
  }

  toggle(index) {
    const item = this.slots[index];
    if (!item) return false;
    if (item === GIANT) {
      this.giant = !this.giant;
      this.masked = false;
      this.stow();
      return true;
    }
    if (this.giant) return false;
    if (item === MASK) { this.masked = !this.masked; return true; }
    this.equipped = this.equipped === item ? null : item;
    return true;
  }

  stow() { this.equipped = null; }
}
