import { Command, EventEmitter } from "../Core Domain Models";

export class HistoryManager extends EventEmitter {
  public stack: Command[] = [];
  public currentIndex: number = -1;
  public isUndoing: boolean = false;

  constructor() {
    super();
    this.stack = [];
    this.currentIndex = -1;
    this.isUndoing = false;
  }

  execute(cmd: Command) {
    if (!this.isUndoing) {
      this.stack = this.stack.slice(0, this.currentIndex + 1);
      cmd.execute();
      this.stack.push(cmd);
      this.currentIndex++;
      if (this.stack.length > 100) {
        this.stack.shift();
        this.currentIndex--;
      }
      this.emit("change", { type: "history do" });
    }
  }
  undo() {
    if (this.currentIndex >= 0) {
      this.isUndoing = true;
      this.stack[this.currentIndex].undo();
      this.currentIndex--;
      this.isUndoing = false;
      this.emit("change", { type: "history undo" });
    }
  }
  redo() {
    if (this.currentIndex < this.stack.length - 1) {
      this.isUndoing = true;
      this.currentIndex++;
      this.stack[this.currentIndex].execute();
      this.isUndoing = false;
      this.emit("change", { type: "history redo" });
    }
  }
  canUndo() {
    return this.currentIndex >= 0;
  }
  canRedo() {
    return this.currentIndex < this.stack.length - 1;
  }
  reset() {
    this.stack = [];
    this.currentIndex = -1;
    this.emit("change", { type: "history reset" });
  }
}
