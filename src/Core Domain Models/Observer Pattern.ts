
// ── Observer Pattern ──
export class EventEmitter {
  public listeners: { [event: string]: Function[] } = {};
  on(event: string, cb: Function) {
    if (!this.listeners[event]) this.listeners[event] = [];
    this.listeners[event].push(cb);
  }
  off(event: string, cb: Function) {
    if (this.listeners[event])
      this.listeners[event] = this.listeners[event].filter((c) => c !== cb);
  }
  emit(event: string, data?: any) {
    if (this.listeners[event]) {
      // console.log("on", event, data);
      this.listeners[event].forEach((cb) => cb(data));
    }
  }
}
