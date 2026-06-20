import {
  ConnectionManager,
  LayoutManager,
  SelectionManager,
  VHostManager,
  Viewport,
} from "../Core Managers";
import {
  AddEdgeCmd,
  BatchCmd,
  Command,
  RemoveEdgeCmd,
  RemoveNodeCmd,
  UpdateNodeCmd,
  UpdateEdgeCmd,
} from "../Core Domain Models";
import { DiagramState, GraphUtils, HistoryManager } from "../Core Managers";
import type { KnownNodeType } from "../../types";
import { Renderer } from "./Renderer";
import { UIManager } from "./UIManager";

export class InputHandler {
  public panning = false;
  public panStart = { x: 0, y: 0 };
  public panTool = false;
  public spacePan = false;
  public dragId: string | null = null;
  public dragMoved = false;
  public resId: string | null = null;
  public resStart: any = {};
  public rotId: string | null = null;
  public rotStart: any = {};
  public selStart: { x: number; y: number } | null = null;
  public selBox: HTMLDivElement | null = null;
  public pathDragState: any = null;
  public arrowKeys: Record<string, boolean> = {
    ArrowUp: false,
    ArrowDown: false,
    ArrowLeft: false,
    ArrowRight: false,
  };
  public arrowMoved = false;
  public ctrlHeld = false;
  public navRepeatTimeout: any = null;
  public navRepeatInterval: any = null;
  public moveRafId: any = null;
  public dragType: KnownNodeType | "vhost" | null = null;
  public didMove = false;
  public dragGhost: HTMLDivElement | null = null;
  public _focusThrottleTimer!: number | null;
  public _focusThrottlePending!: string | null;

  constructor(
    public state: DiagramState,
    public history: HistoryManager,
    public viewport: Viewport,
    public selection: SelectionManager,
    public connectionManager: ConnectionManager,
    public vhostManager: VHostManager,
    public layoutManager: LayoutManager,
    public renderer: Renderer,
    public uiManager: UIManager,
  ) {
    const canvas = document.getElementById("canvas") as HTMLDivElement;
    canvas.addEventListener("pointerdown", this.onCanvasDown.bind(this));
    canvas.addEventListener("wheel", this.onWheel.bind(this), {
      passive: false,
    });
    document.addEventListener("pointermove", this.onPointerMove.bind(this));
    document.addEventListener("pointerup", this.onPointerUp.bind(this));
    document.addEventListener("keydown", this.onKeyDown.bind(this));
    document.addEventListener("keyup", this.onKeyUp.bind(this));

    document
      .querySelectorAll<HTMLButtonElement>(".block-btn")
      .forEach((btn) => {
        btn.addEventListener("pointerdown", (e: PointerEvent) => {
          if (e.button !== 0 && e.pointerType === "mouse") return;
          this.dragType =
            (btn.dataset.blockType as KnownNodeType | "vhost") || null;
          this.didMove = false;
          btn.classList.add("dragging");
          this.dragGhost = document.createElement("div");
          this.dragGhost.style.cssText = `position:fixed;pointer-events:none;z-index:9999;opacity:0.82;transform:translate(-50%,-50%);left:${e.clientX}px;top:${e.clientY}px;`;
          this.dragGhost.innerHTML = btn.querySelector("svg")?.outerHTML || "";
          document.body.appendChild(this.dragGhost);
          btn.setPointerCapture(e.pointerId);
          e.preventDefault();
        });
        btn.addEventListener("pointermove", (e: PointerEvent) => {
          if (!this.dragType || this.dragType !== btn.dataset.blockType) return;
          this.didMove = true;
          if (this.dragGhost) {
            this.dragGhost.style.left = e.clientX + "px";
            this.dragGhost.style.top = e.clientY + "px";
          }
        });
        btn.addEventListener("pointerup", (e: PointerEvent) => {
          if (!this.dragType || this.dragType !== btn.dataset.blockType) return;
          btn.classList.remove("dragging");
          if (this.dragGhost) {
            this.dragGhost.remove();
            this.dragGhost = null;
          }
          if (!this.didMove) {
            this.dragType = null;
            requestAnimationFrame(
              () =>
                this.dragType &&
                this.uiManager.addNode(
                  this.dragType || btn.dataset.blockType || "",
                ),
            );
            return;
          }
          const rect = canvas.getBoundingClientRect();
          if (
            e.clientX >= rect.left &&
            e.clientX <= rect.right &&
            e.clientY >= rect.top &&
            e.clientY <= rect.bottom
          ) {
            this.uiManager.addNode(
              btn.dataset.blockType || "",
              (e.clientX - rect.left - this.viewport.panX) /
              this.viewport.scale,
              (e.clientY - rect.top - this.viewport.panY) / this.viewport.scale,
            );
          }
          this.dragType = null;
          this.renderer.clearHoverState();
        });
      });

    const resizer = document.getElementById("sidebar-resizer");
    let resizerActive = false,
      resizerStartX = 0,
      resizerStartW = 0;
    if (resizer) {
      resizer.addEventListener("pointerdown", (e: PointerEvent) => {
        resizerActive = true;
        resizerStartX = e.clientX;
        resizerStartW = (document.getElementById("sidebar") as HTMLElement)
          .offsetWidth;
        resizer.classList.add("dragging");
        resizer.setPointerCapture(e.pointerId);
        e.preventDefault();
      });
      resizer.addEventListener("pointermove", (e: PointerEvent) => {
        if (!resizerActive) return;
        const dx = resizerStartX - e.clientX;
        const raw = resizerStartW + dx;
        const newW = raw < 36 ? 0 : Math.min(280, Math.max(72, raw));
        const sidebar = document.getElementById("sidebar") as HTMLElement;
        sidebar.style.width = newW + "px";
        sidebar.style.overflow = newW === 0 ? "hidden" : "";
      });
      resizer.addEventListener("pointerup", () => {
        resizerActive = false;
        document
          .getElementById("sidebar-resizer")
          ?.classList.remove("dragging");
      });
    }
  }
  isPanActive() {
    return this.panTool || this.spacePan;
  }
  clearActiveInteractions() {
    this.panning = false;
    (document.getElementById("canvas") as HTMLElement).classList.remove(
      "panning",
    );
    this.dragId = null;
    this.resId = null;
    this.rotId = null;
    this.pathDragState = null;
    this.selStart = null;
    if (this.selBox) {
      this.selBox.remove();
      this.selBox = null;
    }
    this.renderer.clearHoverState();
  }
  // represents the start of a drag on a node, edge, or empty canvas. handles selection logic and initiates drag state
  onNodeDown(e: PointerEvent, id: string) {
    this.clearActiveInteractions();
    // console.log("onNodeDown", id, e.pointerType, e.button);
    // ignore right click for mouse, but allow all touches (including stylus pen right click)
    if (e.button !== 0) return;
    // for touch, if not already connecting or panning, start dragging immediately without changing selection (to allow quick dragging from sidebar)
    if (
      e.pointerType === "touch" &&
      !this.connectionManager.isConnecting &&
      !this.isPanActive()
    ) {
      e.stopPropagation();
      this.dragMoved = false;
      this.dragId = id;
      // const node = this.state.getNode(id);
      // if (node)
      //   node.dragOffset = {
      //     x: (e.clientX - this.viewport.panX) / this.viewport.scale - node.x,
      //     y: (e.clientY - this.viewport.panY) / this.viewport.scale - node.y,
      //   };
      return;
    }

    // for mouse, always handle selection on pointer down, and then decide whether to start dragging or panning
    e.stopPropagation();
    this.dragMoved = false;
    this.clearActiveInteractions();
    if (e.shiftKey || e.ctrlKey) {
      const nodeEl = document.getElementById(id);
      // toggle selection of the node
      if (nodeEl) {
        if (this.selection.isSelected(id)) {
          // if already selected, deselect it
          nodeEl.classList.remove("selected");
          this.selection.deselect(id);
        } else {
          // if not selected, select it
          nodeEl.classList.add("selected");
          this.selection.select(id, true);
        }
      }
    }
    // if not holding shift or ctrl, select the node if it's not already the only selected node
    if (!this.selection.isSelected(id)) this.selection.select(id);
    // if the node is already the only selected node, do nothing (prevents deselecting and reselecting the same node which can cause issues with some interactions)
    else if (this.selection.getSelected().length === 1)
      this.uiManager.updatePanel();

    // if pan tool is active, start panning instead of dragging the node
    if (this.isPanActive()) {
      this.panning = true;
      this.panStart = {
        x: e.clientX - this.viewport.panX,
        y: e.clientY - this.viewport.panY,
      };
      (document.getElementById("canvas") as HTMLElement).classList.add(
        "panning",
      );
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }

    // if already connecting, allow dragging the node without changing selection (to allow quick dragging of new nodes onto connections)
    if (this.connectionManager.isConnecting) {
      this.dragId = id;
      return;
    }
    this.dragId = id;

    // store the offset of the pointer from the top-left corner of each selected node, to allow smooth dragging without jumpiness
    this.selection.getSelected().forEach((selId) => {
      const node = this.state.getNode(selId);
      if (node) {
        (node as any).dragOffset = {
          x: (e.clientX - this.viewport.panX) / this.viewport.scale - node.x,
          y: (e.clientY - this.viewport.panY) / this.viewport.scale - node.y,
        };
        (node as any)._preDragX = node.x; // store for undo
        (node as any)._preDragY = node.y;
      }
    });
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  startResize(e: PointerEvent, id: string) {
    e.stopPropagation();
    e.preventDefault();
    this.clearActiveInteractions();
    const n = this.state.getNode(id);
    if (!n) return;
    this.resId = id;
    this.resStart = { cx: e.clientX, cy: e.clientY, w: n.w, h: n.h };
    this.dragMoved = false;
    const el = document.getElementById(id);
    if (el) el.classList.add("resizing");
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  }
  startRotate(e: PointerEvent, id: string) {
    // console.log("startRotate", id, e.pointerType, e.button);
    e.stopPropagation();
    e.preventDefault();
    this.clearActiveInteractions();
    const n = this.state.getNode(id);
    if (!n) return;
    const el = document.getElementById(id);
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2,
      cy = rect.top + rect.height / 2;
    this.rotId = id;
    this.rotStart = {
      cx,
      cy,
      startAngle: Math.atan2(e.clientY - cy, e.clientX - cx) * (180 / Math.PI),
      startRot: n.rotation || 0,
    };
    el.classList.add("rotating");
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  }
  onCanvasDown(e: PointerEvent) {
    console.log("onCanvasDown", e.pointerType, e.button);
    this.clearActiveInteractions(); // <-- Added to clear previous states
    this.renderer.clearHoverState();
    // middle click or left click + alt or when pan tool is active
    if (
      e.button === 1 ||
      (e.button === 0 && (e.altKey || this.isPanActive()))
    ) {
      this.panning = true;
      this.panStart = {
        x: e.clientX - this.viewport.panX,
        y: e.clientY - this.viewport.panY,
      };
      (document.getElementById("canvas") as HTMLElement).classList.add(
        "panning",
      );
      e.preventDefault();
      return;
    }
    // only start selection box if clicked on empty area, not on nodes or edges
    if (e.button === 0) {
      const canvas = document.getElementById("canvas") as HTMLElement;
      const isEmpty =
        e.target === canvas ||
        e.target === document.getElementById("world") ||
        e.target === document.getElementById("svg-layer") ||
        ((e.target as HTMLElement).closest &&
          (e.target as HTMLElement).closest("#svg-layer") &&
          !(e.target as HTMLElement).closest(".node-wrap"));
      if (isEmpty) {
        if (
          !this.connectionManager.isConnecting &&
          !this.panTool &&
          !this.spacePan &&
          e.pointerType !== "touch"
        ) {
          const rect = canvas.getBoundingClientRect();
          this.selStart = { x: e.clientX - rect.left, y: e.clientY - rect.top };
          if (!(e as MouseEvent).ctrlKey && !(e as MouseEvent).shiftKey)
            this.selection.clear();
          e.preventDefault();
          return;
        }
        if (this.connectionManager.isConnecting && this.connectionManager.src)
          this.connectionManager.cancel();
        else this.selection.clear();
      }
    }
  }
  onWheel(e: WheelEvent) {
    e.preventDefault();
    const r = (
      document.getElementById("canvas") as HTMLElement
    ).getBoundingClientRect();
    this.viewport.zoom(
      e.deltaY > 0 ? -0.08 : 0.08,
      e.clientX - r.left,
      e.clientY - r.top,
    );
  }
  onPointerMove(e: PointerEvent) {
    // if selection box is active, update its size and the selection of nodes within it
    if (this.selStart && !this.panning) {
      const rect = (
        document.getElementById("canvas") as HTMLElement
      ).getBoundingClientRect();
      const curX = e.clientX - rect.left,
        curY = e.clientY - rect.top;
      if (!this.selBox) {
        this.selBox = document.createElement("div");
        this.selBox.className = "selection-box";
        (document.getElementById("canvas") as HTMLElement).appendChild(
          this.selBox,
        );
      }
      const left = Math.min(this.selStart.x, curX),
        top = Math.min(this.selStart.y, curY),
        width = Math.abs(curX - this.selStart.x),
        height = Math.abs(curY - this.selStart.y);
      this.selBox.style.cssText = `left:${left}px;top:${top}px;width:${width}px;height:${height}px;display:block`;
      const selWL = (left - this.viewport.panX) / this.viewport.scale,
        selWT = (top - this.viewport.panY) / this.viewport.scale;
      const selWR = (left + width - this.viewport.panX) / this.viewport.scale,
        selWB = (top + height - this.viewport.panY) / this.viewport.scale;
      this.selection.selectedIds.clear();
      this.state.getNodes().forEach((n: any) => {
        const el = document.getElementById(n.id);
        if (!el) return;
        const intersects =
          n.x < selWR && n.x + n.w > selWL && n.y < selWB && n.y + n.h > selWT;
        el.classList.toggle("selected", intersects);
        if (intersects) this.selection.selectedIds.add(n.id);
      });
      this.selection.emit("change", {
        type: "selectionBox",
        box: { left, top, width, height },
      });
      return;
    }

    // if dragging a control point of an edge, update the position of that control point (and create it if it doesn't exist yet because we just started dragging)
    if (this.pathDragState) {
      this.dragMoved = true;
      e.preventDefault();
      const dist = Math.hypot(
        e.clientX - (this.pathDragState.startX ?? e.clientX),
        e.clientY - (this.pathDragState.startY ?? e.clientY),
      );
      if (dist > 4 || this.pathDragState.spawned) {
        const r = (
          document.getElementById("canvas") as HTMLElement
        ).getBoundingClientRect();
        const wx =
          (e.clientX - r.left - this.viewport.panX) / this.viewport.scale,
          wy = (e.clientY - r.top - this.viewport.panY) / this.viewport.scale;
        const edgeObj = this.state
          .getEdges()
          .find((x: any) => x.id === this.pathDragState.edgeId);
        if (!edgeObj) return;

        if (this.pathDragState.spawned) {
          if (edgeObj.cps[this.pathDragState.cpIdx] !== undefined)
            edgeObj.cps[this.pathDragState.cpIdx] = { x: wx, y: wy };
        } else {
          this.pathDragState.spawned = true;
          edgeObj.cps.splice(this.pathDragState.insertIdx, 0, {
            x: wx,
            y: wy,
          });
          this.pathDragState.cpIdx = this.pathDragState.insertIdx;
        }
        this.renderer.renderEdges();
        // this.state.emit("change", { type: "updateEdge", edge: edgeObj });
      }
      return;
    }

    // if middle-click dragging or space+left-click dragging, pan the viewport
    if (this.panning) {
      this.viewport.pan(
        e.clientX - this.panStart.x - this.viewport.panX,
        e.clientY - this.panStart.y - this.viewport.panY,
      );
      return;
    }

    // if dragging a rotate handle, calculate the new rotation based on the angle between the center of the node and the current pointer position, and update the node's rotation
    if (this.rotId) {
      this.dragMoved = true;
      const n = this.state.getNode(this.rotId);
      if (!n) return;
      const a =
        Math.atan2(e.clientY - this.rotStart.cy, e.clientX - this.rotStart.cx) *
        (180 / Math.PI);
      let r = this.rotStart.startRot + (a - this.rotStart.startAngle);
      if ((e as MouseEvent).shiftKey) r = Math.round(r / 15) * 15;
      n.rotation = Math.round(r); // mutate directly, no event
      this.renderer.posNode(n); // update DOM directly
      this.renderer.renderEdges();
      return;
    }

    // if dragging a resize handle, calculate the new width and height based on the distance dragged from the original pointer down position, and update the node's size
    if (this.resId) {
      this.dragMoved = true;
      const n = this.state.getNode(this.resId);
      if (!n) return;
      const dx = (e.clientX - this.resStart.cx) / this.viewport.scale;
      const dy = (e.clientY - this.resStart.cy) / this.viewport.scale;
      if (n.type === "separator") n.h = Math.max(20, this.resStart.h + dy);
      else {
        n.w = Math.max(60, this.resStart.w + dx);
        n.h = Math.max(30, this.resStart.h + dy);
      }
      // Rebuild SVG shape since dimensions changed
      const el = document.getElementById(this.resId);
      if (el) {
        const svgWrap = el.querySelector(".node-svg") as HTMLElement;
        if (svgWrap) {
          svgWrap.innerHTML = "";
          svgWrap.appendChild(
            this.renderer.buildShape(n.type, n.w, n.h, n.color || "#000"),
          );
        }
        el.style.width = n.w + "px";
        el.style.height = n.h + "px";
      }
      this.renderer.renderEdges();
      return;
    }

    // if dragging a node, update the position of all selected nodes based on the distance dragged from the original pointer down position, maintaining the offset of the pointer from each node to allow smooth dragging without jumpiness. if currently connecting, also update the potential connection line to follow the dragged node
    if (this.dragId && !this.connectionManager.isConnecting) {
      this.dragMoved = true;
      this.selection.getSelected().forEach((id) => {
        const node = this.state.getNode(id);
        if (node) {
          if (!(node as any).dragOffset)
            (node as any).dragOffset = {
              x:
                (e.clientX - this.viewport.panX) / this.viewport.scale - node.x,
              y:
                (e.clientY - this.viewport.panY) / this.viewport.scale - node.y,
            };
          node.x =
            (e.clientX - this.viewport.panX) / this.viewport.scale -
            (node as any).dragOffset.x;
          node.y =
            (e.clientY - this.viewport.panY) / this.viewport.scale -
            (node as any).dragOffset.y;
          this.renderer.posNode(node); // direct DOM, no event, no re-render
        }
      });
      this.renderer.renderEdges();
      return;
    }
  }

  onPointerUp(e: PointerEvent) {
    // clear any active interactions (dragging, resizing, rotating, selection box)
    if (this.dragId || this.resId || this.rotId || this.pathDragState)
      this.renderer.clearHoverState();

    // represents the end of dragging a control point of an edge. if it was moved enough to count as a drag, save the new position. if it was newly created for this drag and not moved enough to count as a drag, remove it
    if (this.pathDragState) {
      if (!this.pathDragState.spawned) {
        this.history.execute(
          new RemoveEdgeCmd(this.state, this.pathDragState.edgeId),
        );
      } else {
        const edge = this.state
          .getEdges()
          .find((e) => e.id === this.pathDragState.edgeId);
        if (edge) {
          this.history.execute(
            new UpdateEdgeCmd(this.state, edge.id, { cps: edge.cps }),
          );
        }
      }
      this.pathDragState = null;
      return;
    }

    // if selection box is active, clear it and finalize the selection of nodes within it
    if (this.selStart && e.button === 0) {
      if (this.selBox) {
        this.selBox.remove();
        this.selBox = null;
      }
      this.selStart = null;
      return;
    }

    // ignore if released a different button than we started dragging with (e.g. right click release after left click drag),
    if (e.button !== 0 && e.button !== 1) return;

    // if middle-click dragging or space+left-click dragging, end panning
    if (this.panning) {
      this.panning = false;
      (document.getElementById("canvas") as HTMLElement).classList.remove(
        "panning",
      );
      this.dragId = null;
      this.resId = null;
      return;
    }

    // if dragging a rotate handle but didn't move enough to count as a drag, revert the rotation to avoid small accidental rotations from misclicks. otherwise save the new rotation
    if (this.rotId) {
      if (this.dragMoved) {
        const n = this.state.getNode(this.rotId);
        if (n) {
          // oldData captured in UpdateNodeCmd constructor = current value = pre-mutation
          // but we already mutated n.rotation directly, so we pass it as newData
          // and manually set oldData via the pre-drag value stored in rotStart
          const cmd = new UpdateNodeCmd(this.state, this.rotId, {
            rotation: n.rotation,
          });
          // Override oldData with the actual pre-drag value
          (cmd as any).oldData = { rotation: this.rotStart.startRot };
          this.history.execute(cmd);
        }
      } else {
        // No movement — revert the rotation to pre-drag value
        const n = this.state.getNode(this.rotId);
        if (n) {
          n.rotation = this.rotStart.startRot;
          this.renderer.posNode(n);
        }
      }
      const el = document.getElementById(this.rotId);
      if (el) el.classList.remove("rotating");
      this.rotId = null;
      return;
    }

    // if dragging a resize handle but didn't move enough to count as a drag, revert the size to avoid small accidental resizes from misclicks. otherwise save the new size
    if (this.resId) {
      if (this.dragMoved) {
        const n = this.state.getNode(this.resId);
        if (n) {
          const cmd = new UpdateNodeCmd(this.state, this.resId, {
            w: n.w,
            h: n.h,
          });
          (cmd as any).oldData = { w: this.resStart.w, h: this.resStart.h };
          this.history.execute(cmd);
        }
      } else {
        // Revert
        const n = this.state.getNode(this.resId);
        if (n) {
          n.w = this.resStart.w;
          n.h = this.resStart.h;
          const el = document.getElementById(this.resId);
          if (el) {
            const svgWrap = el.querySelector(".node-svg") as HTMLElement;
            if (svgWrap) {
              svgWrap.innerHTML = "";
              svgWrap.appendChild(
                this.renderer.buildShape(n.type, n.w, n.h, n.color || "#000"),
              );
            }
            el.style.width = n.w + "px";
            el.style.height = n.h + "px";
          }
        }
      }
      const el = document.getElementById(this.resId!);
      if (el) el.classList.remove("resizing");
      this.resId = null;
      return;
    }

    // if we were dragging to connect nodes and ended on another node, validate and create the connection if valid, otherwise cancel the connection. if we were dragging to connect nodes but ended on empty space, cancel the connection.
    if (this.connectionManager.isConnecting && this.dragId) {
      if (!this.dragMoved) {
        const res = this.connectionManager.validateAndCreate(this.dragId);
        if (!res)
          this.uiManager.toast("Cannot connect blocks in different vhosts!");
        else if (res) this.history.execute(new AddEdgeCmd(this.state, res));
      }
      this.dragId = null;
      return;
    }

    // if dragging a node but didn't move enough to count as a drag, just select that node without changing the position. if we were dragging a node and did move it enough to count as a drag, save the new position. in either case, end the drag.
    if (this.dragId) {
      if (this.dragMoved) {
        if (this.connectionManager.isConnecting)
          this.connectionManager.cancel();
        const cmds: Command[] = [];
        this.selection.getSelected().forEach((id) => {
          const n = this.state.getNode(id);
          if (n) {
            delete (n as any).dragOffset;
            const preX = (n as any)._preDragX ?? n.x;
            const preY = (n as any)._preDragY ?? n.y;
            const cmd = new UpdateNodeCmd(this.state, id, { x: n.x, y: n.y });
            (cmd as any).oldData = { x: preX, y: preY };
            delete (n as any)._preDragX;
            delete (n as any)._preDragY;
            cmds.push(cmd);
            // Collect vhost reassign cmds into the same batch instead of separate history entries
            const center = { x: n.x + n.w / 2, y: n.y + n.h / 2 };
            const vhosts = this.state
              .getNodes()
              .filter((v: any) => v.type === "vhost");
            let newVhostId: string | null = null;
            for (const v of vhosts) {
              if (
                center.x >= v.x &&
                center.x <= v.x + v.w &&
                center.y >= v.y &&
                center.y <= v.y + v.h
              ) {
                newVhostId = v.id as string;
                break;
              }
            }
            if (!newVhostId && vhosts.length > 0) {
              let minD = Infinity;
              for (const v of vhosts) {
                const d = Math.hypot(
                  center.x - (v.x + v.w / 2),
                  center.y - (v.y + v.h / 2),
                );
                if (d < minD) {
                  minD = d;
                  newVhostId = v.id as string;
                }
              }
            }
            if (newVhostId && newVhostId !== n.vhostId) {
              // Sever cross-vhost edges
              this.state.getEdges().forEach((edge: any) => {
                const other =
                  edge.src === id
                    ? this.state.getNode(edge.tgt)
                    : edge.tgt === id
                      ? this.state.getNode(edge.src)
                      : null;
                if (other && other.vhostId !== newVhostId)
                  cmds.push(new RemoveEdgeCmd(this.state, edge.id));
              });
              cmds.push(
                new UpdateNodeCmd(this.state, id, { vhostId: newVhostId }),
              );
            }
          }
        });
        if (cmds.length > 0)
          this.history.execute(new BatchCmd(cmds, this.state));
      } else {
        this.selection.select(this.dragId);
      }
      this.dragId = null;
    }
  }

  onKeyDown(e: KeyboardEvent) {
    if (e.repeat) return;
    const typing =
      document.activeElement?.tagName === "INPUT" ||
      document.activeElement?.tagName === "TEXTAREA";
    if (e.key === "Escape") {
      this.renderer.clearHoverState();
      if (this.connectionManager.isConnecting) this.connectionManager.cancel();
      else this.selection.clear();
    }
    if (!typing && e.key === " " && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      this.spacePan = true;
      document.body.classList.add("space-pan");
    }
    if (!typing && e.key.toLowerCase() === "h" && !e.ctrlKey && !e.metaKey) {
      this.panTool = !this.panTool;
      document
        .getElementById("btn-pan")
        ?.classList.toggle("active", this.panTool);
      (document.getElementById("canvas") as HTMLElement).classList.toggle(
        "pan-tool",
        this.panTool,
      );
    }
    if (!typing && e.key.toLowerCase() === "c" && !e.ctrlKey && !e.metaKey) {
      if (this.connectionManager.isConnecting) this.connectionManager.cancel();
      else {
        this.connectionManager.start(
          this.selection.keyboardNavId || this.selection.getSelected()[0],
        );
        this.uiManager.toast(
          "Click source node → click target node. ESC to cancel.",
        );
      }
    }
    if (!typing && e.key.toLowerCase() === "t" && !e.ctrlKey && !e.metaKey)
      this.layoutManager.tidyDiagram();
    if (!typing && e.key === "0" && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      this.viewport.fitToNodes(this.state.getNodes());
    }
    if (!typing && e.key.toLowerCase() === "e" && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      this.uiManager.ioManager.exportJSON();
    }
    if (!typing && e.key.toLowerCase() === "m" && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      this.uiManager.ioManager.exportMarkdown();
    }
    if (!typing && e.key.toLowerCase() === "a" && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      this.uiManager.openRouteModal();
    }
    if (!typing && e.key.toLowerCase() === "i" && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      document.getElementById("import-input")?.click();
    }
    if (!typing && e.key.toLowerCase() === "s" && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      this.uiManager.toggleTheme();
    }
    if (!typing && (e.key === "+" || e.key === "=")) {
      e.preventDefault();
      this.viewport.zoom(0.1);
    }
    if (!typing && e.key === "-") {
      e.preventDefault();
      this.viewport.zoom(-0.1);
    }
    if (e.key === "Tab" && !typing) {
      e.preventDefault();
      const sb = document.getElementById("sidebar") as HTMLElement;
      const collapsed =
        sb.style.width === "0px" || parseInt(sb.style.width || "92") < 10;
      sb.style.width = collapsed ? "92px" : "0px";
      sb.style.overflow = collapsed ? "" : "hidden";
    }
    if (
      !typing &&
      (e.key === "Delete" || e.key === "Backspace") &&
      this.selection.getSelected().length > 0
    ) {
      e.preventDefault();
      const cmds: Command[] = [];
      this.selection
        .getSelected()
        .forEach((id) =>
          cmds.push(new RemoveNodeCmd(this.state, id, this.history)),
        );
      this.history.execute(new BatchCmd(cmds, this.state));
      this.selection.clear();
      return;
    }
    if (e.ctrlKey || e.metaKey) {
      if (!this.ctrlHeld) {
        this.ctrlHeld = true;
        if (this.selection.keyboardNavId && !this.selection.lockedPathId)
          this.selection.lockedPathId = this.selection.keyboardNavId;
      }
      if (!e.shiftKey && e.key.toLowerCase() === "z") {
        e.preventDefault();
        this.history.undo();
      }
      if (
        e.key.toLowerCase() === "y" ||
        (e.key.toLowerCase() === "z" && e.shiftKey)
      ) {
        e.preventDefault();
        this.history.redo();
      }
    }
    if (
      !typing &&
      ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)
    ) {
      e.preventDefault();
      if (!this.arrowKeys[e.key]) {
        this.renderer.clearHoverState();
        this.arrowKeys[e.key] = true;
        this.startMovement();
      }
    }
    if (!typing && (e.key === "PageUp" || e.key === "PageDown")) {
      e.preventDefault();
      const select = document.getElementById(
        "vhost-filter",
      ) as HTMLSelectElement;
      if (!select) return;
      const options = Array.from(select.options);
      const currentIndex = select.selectedIndex;
      select.selectedIndex =
        e.key === "PageDown"
          ? (currentIndex + 1) % options.length
          : (currentIndex - 1 + options.length) % options.length;
      this.vhostManager.setFilter(select.value);
    }
  }
  onKeyUp(e: KeyboardEvent) {
    if (!e.ctrlKey && !e.metaKey) {
      this.ctrlHeld = false;
      this.selection.lockedPathId = null;
    }
    if (e.key === " ") {
      this.spacePan = false;
      document.body.classList.remove("space-pan");
      if (this.panning && !this.panTool) {
        this.panning = false;
        (document.getElementById("canvas") as HTMLElement).classList.remove(
          "panning",
        );
      }
    }
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) {
      this.arrowKeys[e.key] = false;
      if (
        !this.arrowKeys.ArrowUp &&
        !this.arrowKeys.ArrowDown &&
        !this.arrowKeys.ArrowLeft &&
        !this.arrowKeys.ArrowRight
      )
        this.stopMovement();
    }
  }

  focusNode(id: string) {
    // Throttle: if called rapidly, only execute the last call after 80ms
    this._focusThrottlePending = id;
    if (this._focusThrottleTimer) return;
    this._focusThrottleTimer = setTimeout(() => {
      this._focusThrottleTimer = null;
      const fid = this._focusThrottlePending;
      this._focusThrottlePending = null;
      fid && this._focusNodeImmediate(fid);
    }, 80);
  }
  _focusNodeImmediate(id: string) {
    // Move the 'focused' ring to the new node
    if (this.selection.keyboardNavId) {
      const prevEl = document.getElementById(this.selection.keyboardNavId);
      if (prevEl) prevEl.classList.remove("focused");
    }

    this.selection.keyboardNavId = id;
    this.renderer.hoveredId = null;

    const el = document.getElementById(id);
    if (!el) return;
    el.classList.add("focused");

    if (this.ctrlHeld && this.selection.lockedPathId) {
      // Ctrl is held: path is LOCKED to lockedPathId.
      // Only move the focused ring; keep existing dimming intact.
      // Re-highlight using the locked anchor so dimming doesn't reset.
      const connected = GraphUtils.getSmartConnected(
        this.state,
        this.selection.lockedPathId,
      );
      this.viewport.worldEl.classList.add("hover-active");
      this.state.getNodes().forEach((n) => {
        const nel = document.getElementById(n.id);
        if (!nel) return;
        if (connected.has(n.id)) {
          nel.classList.remove("dimmed");
          nel.classList.add("highlighted");
        } else {
          nel.classList.add("dimmed");
          nel.classList.remove("highlighted");
        }
      });
      this.viewport.svgEl
        .querySelectorAll<HTMLElement>(".edge-path")
        .forEach((p) => {
          const e = this.state.getEdges().find((x) => x.id === p.dataset.eid);
          if (!e) return;
          const rel = connected.has(e.src) && connected.has(e.tgt);
          p.classList.toggle("edge-dimmed", !rel);
          p.classList.toggle("edge-highlighted", rel);
        });
    } else {
      // Normal (no Ctrl): clear old state and compute fresh highlight
      this.state.getNodes().forEach((n) => {
        const nel = document.getElementById(n.id);
        if (nel) nel.classList.remove("dimmed", "highlighted");
      });
      this.viewport.svgEl
        .querySelectorAll<HTMLElement>(".edge-path")
        .forEach((p) => {
          p.classList.remove("edge-dimmed", "edge-highlighted");
          p.style.opacity = "";
        });
      this.viewport.worldEl.classList.add("hover-active");
      const connected = GraphUtils.getSmartConnected(this.state, id);
      this.state.getNodes().forEach((n) => {
        const nel = document.getElementById(n.id);
        if (!nel) return;
        if (connected.has(n.id)) {
          nel.classList.remove("dimmed");
          nel.classList.add("highlighted");
        } else {
          nel.classList.add("dimmed");
          nel.classList.remove("highlighted");
        }
      });
      this.viewport.svgEl
        .querySelectorAll<HTMLElement>(".edge-path")
        .forEach((p) => {
          const e = this.state.getEdges().find((x) => x.id === p.dataset.eid);
          if (!e) return;
          const rel = connected.has(e.src) && connected.has(e.tgt);
          p.classList.toggle("edge-dimmed", !rel);
          p.classList.toggle("edge-highlighted", rel);
        });
    }
  }

  findNearestNodeInDirection(currentId: string, direction: string) {
    const current = this.state.getNodes().find((n) => n.id === currentId);
    if (!current) return null;

    const cx = current.x + current.w / 2;
    const cy = current.y + current.h / 2;

    let candidates = this.state.getNodes().filter((n) => n.id !== currentId);
    const tolerance = 60;

    if (direction === "up" || direction === "down") {
      let verticalCandidates = candidates.filter(
        (n) => Math.abs(n.x + n.w / 2 - cx) < tolerance,
      );
      if (verticalCandidates.length === 0) verticalCandidates = candidates;

      if (direction === "up") {
        verticalCandidates = verticalCandidates.filter(
          (n) => n.y + n.h / 2 < cy,
        );
        verticalCandidates.sort((a, b) => b.y + b.h / 2 - (a.y + a.h / 2));
      } else {
        verticalCandidates = verticalCandidates.filter(
          (n) => n.y + n.h / 2 > cy,
        );
        verticalCandidates.sort((a, b) => a.y + a.h / 2 - (b.y + b.h / 2));
      }

      if (verticalCandidates.length > 0) return verticalCandidates[0];

      let loopCandidates = candidates.filter(
        (n) => Math.abs(n.x + n.w / 2 - cx) < tolerance,
      );
      if (loopCandidates.length === 0) loopCandidates = candidates;
      if (direction === "up") {
        loopCandidates.sort((a, b) => b.y + b.h / 2 - (a.y + a.h / 2));
      } else {
        loopCandidates.sort((a, b) => a.y + a.h / 2 - (b.y + b.h / 2));
      }
      return loopCandidates[0];
    } else {
      let horizontalCandidates = candidates.filter(
        (n) => Math.abs(n.y + n.h / 2 - cy) < tolerance,
      );
      if (horizontalCandidates.length === 0) horizontalCandidates = candidates;

      if (direction === "left") {
        horizontalCandidates = horizontalCandidates.filter(
          (n) => n.x + n.w / 2 < cx,
        );
        horizontalCandidates.sort((a, b) => b.x + b.w / 2 - (a.x + a.w / 2));
      } else {
        horizontalCandidates = horizontalCandidates.filter(
          (n) => n.x + n.w / 2 > cx,
        );
        horizontalCandidates.sort((a, b) => a.x + a.w / 2 - (b.x + b.w / 2));
      }

      if (horizontalCandidates.length > 0) return horizontalCandidates[0];

      let loopCandidates = candidates.filter(
        (n) => Math.abs(n.y + n.h / 2 - cy) < tolerance,
      );
      if (loopCandidates.length === 0) loopCandidates = candidates;
      if (direction === "left") {
        loopCandidates.sort((a, b) => b.x + b.w / 2 - (a.x + a.w / 2));
      } else {
        loopCandidates.sort((a, b) => a.x + a.w / 2 - (b.x + b.w / 2));
      }
      return loopCandidates[0];
    }
  }
  startMovement() {
    this.performMovementStep();
    if (this.selection.getSelected().length > 0) {
      if (!this.moveRafId)
        this.moveRafId = requestAnimationFrame(this.animateMovement.bind(this));
    } else {
      this.clearNavTimers();
      this.navRepeatTimeout = setTimeout(() => {
        this.navRepeatInterval = setInterval(
          this.performMovementStep.bind(this),
          150,
        );
      }, 400);
    }
  }
  animateMovement() {
    this.performMovementStep();
    if (
      this.arrowKeys.ArrowUp ||
      this.arrowKeys.ArrowDown ||
      this.arrowKeys.ArrowLeft ||
      this.arrowKeys.ArrowRight
    )
      this.moveRafId = requestAnimationFrame(this.animateMovement.bind(this));
  }
  stopMovement() {
    this.clearNavTimers();
    // this.renderer.clearHoverState();
    if (this.moveRafId) {
      cancelAnimationFrame(this.moveRafId);
      this.moveRafId = null;
    }
    if (this.arrowMoved) {
      console.log("Arrow moved, saving positions to history");
      const cmds: Command[] = [];
      this.selection.getSelected().forEach((id) => {
        const n = this.state.getNode(id);
        // Use current x/y as new data; old data captured in cmd constructor
        cmds.push(new UpdateNodeCmd(this.state, id, { x: n.x, y: n.y }));
      });
      if (cmds.length > 0) {
        this.history.execute(new BatchCmd(cmds, this.state));
      }
      this.arrowMoved = false;
    }
  }
  clearNavTimers() {
    if (this.navRepeatTimeout) {
      clearTimeout(this.navRepeatTimeout);
      this.navRepeatTimeout = null;
    }
    if (this.navRepeatInterval) {
      clearInterval(this.navRepeatInterval);
      this.navRepeatInterval = null;
    }
  }
  performMovementStep() {
    let dx = 0,
      dy = 0;
    const step = 2;
    if (this.arrowKeys.ArrowLeft) dx -= step;
    if (this.arrowKeys.ArrowRight) dx += step;
    if (this.arrowKeys.ArrowUp) dy -= step;
    if (this.arrowKeys.ArrowDown) dy += step;
    if (dx === 0 && dy === 0) return;
    if (this.selection.getSelected().length > 0) {
      this.arrowMoved = true;
      this.selection.getSelected().forEach((id) => {
        const n = this.state.getNode(id);
        if (n) {
          n.x += dx;
          n.y += dy;
          this.renderer.posNode(n); // direct DOM update, no event
          this.renderer.renderEdges(); // update edges connected to this node
        }
      });
    } else {
      let dir: string | null = null;
      if (dx !== 0 && dy !== 0)
        dir =
          Math.abs(dx) >= Math.abs(dy)
            ? dx < 0
              ? "left"
              : "right"
            : dy < 0
              ? "up"
              : "down";
      else if (dx !== 0) dir = dx < 0 ? "left" : "right";
      else dir = dy < 0 ? "up" : "down";
      const q = this.state.getNodes();
      if (!q) return;
      if (!this.selection.keyboardNavId && q.length > 0) {
        let best = q[0];
        for (const n of q) {
          if (
            n.x + n.w / 2 > best.x + best.w / 2 ||
            (Math.abs(n.x + n.w / 2 - (best.x + best.w / 2)) < 10 &&
              n.y < best.y)
          )
            best = n;
        }
        this.selection.keyboardNavId = best.id as string;
        this.focusNode(best.id as string);
        // const el = document.getElementById(this.selection.keyboardNavId);
        // if (el) el.classList.add("focused");
      }
      if (this.selection.keyboardNavId) {
        if (this.ctrlHeld) {
          const anchor =
            this.selection.lockedPathId || this.selection.keyboardNavId;
          const connected = GraphUtils.getSmartConnected(this.state, anchor);
          const connectedNodes = this.state
            .getNodes()
            .filter(
              (n: any) =>
                connected.has(n.id) &&
                n.id !== this.selection.keyboardNavId &&
                n.type !== "separator",
            );
          const cur = this.state.getNode(this.selection.keyboardNavId);
          if (!cur) return;
          let best: any = null,
            bestScore = Infinity;
          connectedNodes.forEach((n: any) => {
            const nx = n.x + n.w / 2,
              ny = n.y + n.h / 2,
              cx = cur.x + cur.w / 2,
              cy = cur.y + cur.h / 2,
              ddx = nx - cx,
              ddy = ny - cy;
            let score = Infinity;
            if (dir === "right" && ddx > 10) score = ddx + Math.abs(ddy) * 0.4;
            if (dir === "left" && ddx < -10) score = -ddx + Math.abs(ddy) * 0.4;
            if (dir === "down" && ddy > 10) score = ddy + Math.abs(ddx) * 0.4;
            if (dir === "up" && ddy < -10) score = -ddy + Math.abs(ddx) * 0.4;
            if (score < bestScore) {
              bestScore = score;
              best = n;
            }
          });
          if (best) {
            this.focusNode(best.id);
            // const prevEl = document.getElementById(
            //   this.selection.keyboardNavId,
            // );
            // if (prevEl) prevEl.classList.remove("focused");
            // this.selection.keyboardNavId = best.id;
            // const el = document.getElementById(best.id);
            // if (el) el.classList.add("focused");
          }
        } else {
          const newNode = this.findNearestNodeInDirection(
            this.selection.keyboardNavId,
            dir,
          );
          if (newNode && newNode.id !== this.selection.keyboardNavId) {
            this.focusNode(newNode.id);
          }
        }
      }
    }
  }
}
