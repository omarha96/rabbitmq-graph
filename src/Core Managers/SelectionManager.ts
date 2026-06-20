import { EventEmitter } from "../Core Domain Models";

export class SelectionManager extends EventEmitter {
  public selectedIds: Set<string>;
  public keyboardNavId: string | null;
  public lockedPathId: string | null;

  constructor() {
    super();
    this.selectedIds = new Set();
    this.keyboardNavId = null;
    this.lockedPathId = null;
  }

  select(id: string, additive = false) {
    if (!additive) this.selectedIds.clear();
    this.selectedIds.add(id);
    this.keyboardNavId = id;
    this.emit("change", {
      type: "selection",
      selectedIds: Array.from(this.selectedIds),
    });
  }
  deselect(id: string) {
    this.selectedIds.delete(id);
    this.emit("change", {
      type: "unselection",
      unselectedIds: Array.from(this.selectedIds),
    });
  }
  clear() {
    this.selectedIds.clear();
    this.keyboardNavId = null;
    this.lockedPathId = null;
    this.emit("change", { type: "clearSelection" });
  }
  toggle(id: string) {
    if (this.selectedIds.has(id)) this.selectedIds.delete(id);
    else this.selectedIds.add(id);
    this.emit("change", {
      type: "selection",
      selectedIds: Array.from(this.selectedIds),
    });
  }
  getSelected() {
    return Array.from(this.selectedIds);
  }
  isSelected(id: string) {
    return this.selectedIds.has(id);
  }
}