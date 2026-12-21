/**
 * Lightweight generic object pool to avoid runtime garbage collection spikes
 * during 72–90 FPS WebXR sessions on Meta Quest 3.
 */
export class ObjectPool<T> {
  private readonly items: T[] = [];
  private readonly activeFlags: boolean[] = [];
  private readonly factory: () => T;
  private readonly onReset: (item: T) => void;
  private readonly maxSize: number;

  constructor(initialSize: number, maxSize: number, factory: () => T, onReset: (item: T) => void) {
    this.factory = factory;
    this.onReset = onReset;
    this.maxSize = Math.max(initialSize, maxSize);

    for (let i = 0; i < initialSize; i++) {
      const item = this.factory();
      this.onReset(item);
      this.items.push(item);
      this.activeFlags.push(false);
    }
  }

  public acquire(): T | null {
    for (let i = 0; i < this.items.length; i++) {
      if (!this.activeFlags[i]) {
        this.activeFlags[i] = true;
        return this.items[i];
      }
    }

    if (this.items.length < this.maxSize) {
      const item = this.factory();
      this.onReset(item);
      this.items.push(item);
      this.activeFlags.push(true);
      return item;
    }

    return null;
  }

  public release(item: T): void {
    const idx = this.items.indexOf(item);
    if (idx === -1 || !this.activeFlags[idx]) return;
    this.activeFlags[idx] = false;
    this.onReset(item);
  }

  public releaseAll(): void {
    for (let i = 0; i < this.items.length; i++) {
      if (this.activeFlags[i]) {
        this.activeFlags[i] = false;
        this.onReset(this.items[i]);
      }
    }
  }

  public forEachActive(visitor: (item: T) => void): void {
    for (let i = 0; i < this.items.length; i++) {
      if (this.activeFlags[i]) {
        visitor(this.items[i]);
      }
    }
  }

  public get activeCount(): number {
    let count = 0;
    for (let i = 0; i < this.activeFlags.length; i++) {
      if (this.activeFlags[i]) count++;
    }
    return count;
  }
}
