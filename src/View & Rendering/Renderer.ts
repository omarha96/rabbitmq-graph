import { FILL_OP } from "../../app";
import { RemoveNodeCmd } from "../Core Domain Models";
import {
  GraphUtils,
  DiagramState,
  HistoryManager,
  SelectionManager,
  VHostManager,
  Viewport,
} from "../Core Managers";
import { InputHandler } from "./InputHandler";

export class Renderer {
  public inputHandler!: InputHandler;
  public hoveredId: string | null = null;
  public _hoverRaf: number | null = null;
  public _hoverPendingId: string | null = null;
  public history: HistoryManager;

  constructor(
    public state: DiagramState,
    public selection: SelectionManager,
    public viewport: Viewport,
    public vhostManager: VHostManager,
    history: HistoryManager,
  ) {
    this.state.on("change", () => this.render());
    // this.state.on("update", ({ id }: { id: string }) => this.renderNode(id));
    this.selection.on("change", () => this.updateSelection());
    this.vhostManager.on("change", () => this.render());
    this.history = history;
  }
  buildShape(type: string, w: number, h: number, color: string) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("width", String(w));
    svg.setAttribute("height", String(h));
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    svg.style.cssText = "display:block;overflow:visible";
    const mk = (t: string) => document.createElementNS(ns, t);
    const fill = color + FILL_OP;
    let shape: SVGElement;
    if (type === "publisher" || type === "consumer") {
      const t = Math.min(15, h * 0.26);
      const pts =
        type === "publisher"
          ? [
              [0, 0],
              [w - t, 0],
              [w, h / 2],
              [w - t, h],
              [0, h],
            ]
          : [
              [t, 0],
              [w, 0],
              [w, h],
              [t, h],
              [0, h / 2],
            ];
      const r = Math.min(8, Math.max(2, h * 0.06));
      const off = (a: number[], b: number[], dv: number) => {
        const vx = b[0] - a[0],
          vy = b[1] - a[1],
          L = Math.hypot(vx, vy) || 1;
        return [a[0] + (vx / L) * dv, a[1] + (vy / L) * dv];
      };
      let d = "";
      for (let i = 0; i < pts.length; i++) {
        const cur = pts[i],
          prev = pts[(i - 1 + pts.length) % pts.length],
          next = pts[(i + 1) % pts.length];
        const start = off(cur, prev, r),
          end = off(cur, next, r);
        if (i === 0) d += `M ${start[0].toFixed(2)},${start[1].toFixed(2)}`;
        else d += ` L ${start[0].toFixed(2)},${start[1].toFixed(2)}`;
        d += ` Q ${cur[0].toFixed(2)},${cur[1].toFixed(2)} ${end[0].toFixed(2)},${end[1].toFixed(2)}`;
      }
      d += " Z";
      shape = mk("path");
      shape.setAttribute("d", d);
      shape.setAttribute("stroke-linejoin", "round");
      shape.setAttribute("stroke-linecap", "round");
    } else if (type === "separator") {
      shape = mk("line");
      shape.setAttribute("x1", String(w / 2));
      shape.setAttribute("x2", String(w / 2));
      shape.setAttribute("y1", "1");
      shape.setAttribute("y2", String(h - 1));
      shape.setAttribute("stroke-linecap", "round");
      shape.setAttribute("stroke-dasharray", "6 5");
    } else if (type === "binding") {
      shape = mk("rect");
      shape.setAttribute("x", "1");
      shape.setAttribute("y", "1");
      shape.setAttribute("width", String(w - 2));
      shape.setAttribute("height", String(h - 2));
      shape.setAttribute("rx", "3");
      shape.setAttribute("stroke-dasharray", "5 3");
    } else if (type === "vhost") {
      shape = mk("rect");
      shape.setAttribute("x", "1");
      shape.setAttribute("y", "1");
      shape.setAttribute("width", String(w - 2));
      shape.setAttribute("height", String(h - 2));
      shape.setAttribute("rx", "8");
      shape.setAttribute("fill", color);
      shape.setAttribute("fill-opacity", "0.03");
      shape.setAttribute("stroke", color);
      shape.setAttribute("stroke-width", "2");
      shape.setAttribute("stroke-dasharray", "8 4");
    } else {
      shape = mk("rect");
      shape.setAttribute("x", "1");
      shape.setAttribute("y", "1");
      shape.setAttribute("width", String(w - 2));
      shape.setAttribute("height", String(h - 2));
      shape.setAttribute(
        "rx",
        type === "exchange"
          ? String(h / 3)
          : type === "queue"
            ? String((h - 2) / 2)
            : "4",
      );
    }
    if (type !== "vhost") {
      shape.setAttribute("fill", type === "separator" ? "none" : fill);
      shape.setAttribute("stroke", color);
      shape.setAttribute("stroke-width", "1.5");
    }
    shape.classList.add("node-svg-shape");
    const ring = shape.cloneNode() as SVGElement;
    ring.setAttribute("fill", "none");
    ring.setAttribute("stroke", "#2563eb");
    ring.setAttribute("stroke-width", "2");
    ring.removeAttribute("stroke-dasharray");
    ring.classList.add("sel-ring");
    svg.appendChild(shape);
    svg.appendChild(ring);
    return svg;
  }
  renderNode(n: any) {
    const wrap = document.createElement("div");
    wrap.className = "node-wrap";
    wrap.id = n.id;
    wrap.dataset.type = n.type;
    wrap.style.cssText = `left:${n.x}px;top:${n.y}px;width:${n.w}px;height:${n.h}px;position:absolute;transform:rotate(${n.rotation}deg) scale(0.88);opacity:0;transition:opacity .14s,transform .14s`;
    requestAnimationFrame(() => {
      wrap.style.transform = `rotate(${n.rotation}deg) scale(1)`;
      wrap.style.opacity = "1";
      // setTimeout(() => {
      //   wrap.style.opacity = "";
      //   wrap.style.transition = "";
      // }, 160);
    });
    if (n.type === "vhost") {
      wrap.style.cursor = "default";
      wrap.style.zIndex = "0";
    } else if (n.type === "separator") {
      wrap.style.cursor = "grab";
    }
    const svgWrap = document.createElement("div");
    svgWrap.className = "node-svg";
    svgWrap.appendChild(this.buildShape(n.type, n.w, n.h, n.color || "#000"));
    wrap.appendChild(svgWrap);
    const lw = document.createElement("div");
    lw.className = "node-lbl";
    lw.style.color = n.color || "#000";
    if (n.type === "vhost") {
      lw.style.justifyContent = "flex-start";
      lw.style.alignItems = "flex-start";
      lw.style.padding = "12px 16px";
      lw.style.fontWeight = "600";
      lw.style.fontSize = "13px";
      lw.style.opacity = "0.7";
      lw.style.pointerEvents = "none";
    }
    if (n.type !== "separator" && n.type !== "vhost") {
      const lm = document.createElement("div");
      lm.className = "node-lbl-main";
      lm.textContent = n.label || "";
      lw.appendChild(lm);
      if (n.subLabel) {
        const ls = document.createElement("div");
        ls.className = "node-lbl-sub";
        ls.textContent = n.subLabel;
        lw.appendChild(ls);
      }
    } else if (n.type === "vhost") {
      const lm = document.createElement("div");
      lm.className = "node-lbl-main";
      lm.textContent = n.label || "";
      lw.appendChild(lm);
    }
    wrap.appendChild(lw);
    const handleContainer = document.createElement("div");
    handleContainer.style.cssText =
      "position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:25";
    wrap.appendChild(handleContainer);
    if (n.type === "separator" || n.type === "vhost") {
      if (n.type === "separator") {
        const rh = document.createElement("div");
        rh.className = "resize-handle sep-resize";
        rh.style.pointerEvents = "all";
        rh.style.position = "absolute";
        rh.addEventListener("pointerdown", (e) =>
          this.inputHandler.startResize(e, n.id),
        );
        handleContainer.appendChild(rh);
      }
    } else {
      const del = document.createElement("div");
      del.className = "delete-btn";
      del.textContent = "✕";
      del.style.pointerEvents = "all";
      del.style.position = "absolute";
      del.style.top = "-8px";
      del.style.right = "-8px";
      del.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
        this.inputHandler.history.execute(
          new RemoveNodeCmd(this.inputHandler.state, n.id, this.history),
        );
      });
      handleContainer.appendChild(del);
      const rh = document.createElement("div");
      rh.className = "resize-handle";
      rh.style.bottom = "-5px";
      rh.style.right = "-5px";
      rh.style.pointerEvents = "all";
      rh.style.position = "absolute";
      rh.addEventListener("pointerdown", (e) =>
        this.inputHandler.startResize(e, n.id),
      );
      handleContainer.appendChild(rh);
      const rot = document.createElement("div");
      rot.className = "rotate-handle";
      rot.innerHTML = "↻";
      rot.title = "Drag to rotate";
      rot.style.pointerEvents = "all";
      rot.style.position = "absolute";
      rot.style.top = "-10px";
      rot.style.left = "50%";
      rot.style.transform = "translateX(-50%)";
      rot.addEventListener("pointerdown", (e) => {
        // console.log("rotate")
        this.inputHandler.startRotate(e, n.id);
      });
      handleContainer.appendChild(rot);
    }
    wrap.addEventListener("pointerdown", (e) =>
      this.inputHandler.onNodeDown(e, n.id),
    );
    wrap.addEventListener("pointerenter", () => this.onHoverEnter(n.id));
    wrap.addEventListener("pointerleave", () => this.onHoverLeave());
    const worldEl = document.getElementById("world") as HTMLDivElement;
    if (n.type === "vhost") worldEl.insertBefore(wrap, worldEl.firstChild);
    else worldEl.appendChild(wrap);
    if (this.selection.isSelected(n.id)) wrap.classList.add("selected");
    return wrap;
  }
  render() {
    const worldEl = document.getElementById("world") as HTMLDivElement;
    const svgEl = document.querySelector<SVGSVGElement>("#svg-layer");
    if (!worldEl || !svgEl) return;
    worldEl.querySelectorAll(".node-wrap").forEach((e) => e.remove());
    svgEl
      .querySelectorAll(".edge-path,.edge-hit,.edge-cp-group")
      .forEach((e) => e.remove());
    const filter = this.vhostManager.currentFilter;
    this.state.getNodes().forEach((n: any) => {
      if (filter === "all" || n.id === filter || n.vhostId === filter)
        this.renderNode(n);
    });
    this.renderEdges();
  }
  renderEdges() {
    const svgEl = document.querySelector<SVGSVGElement>("#svg-layer");
    if (!svgEl) return;
    const ns = "http://www.w3.org/2000/svg";
    const filter = this.vhostManager.currentFilter;
    this.state.getEdges().forEach((edge: any) => {
      const src = this.state.getNode(edge.src),
        tgt = this.state.getNode(edge.tgt);
      if (!src || !tgt) return;
      if (
        filter !== "all" &&
        ((src.id !== filter && src.vhostId !== filter) ||
          (tgt.id !== filter && tgt.vhostId !== filter))
      )
        return;
      const sc = { x: src.x + src.w / 2, y: src.y + src.h / 2 },
        tc = { x: tgt.x + tgt.w / 2, y: tgt.y + tgt.h / 2 };
      const horiz = tgt.x > src.x + src.w * 0.5;
      const sp = {
        x: src.x + (horiz ? src.w : src.w / 2),
        y: src.y + (horiz ? src.h / 2 : tc.y > src.y + src.h / 2 ? src.h : 0),
      };
      const ep = {
        x: tgt.x + (horiz ? 0 : tgt.w / 2),
        y: tgt.y + (horiz ? tgt.h / 2 : sc.y > tgt.y + tgt.h / 2 ? tgt.h : 0),
      };
      const dx = ep.x - sp.x,
        dy = ep.y - sp.y,
        tx = Math.max(Math.abs(dx) * 0.5, 60);
      const c1x = sp.x + (horiz ? tx : 0),
        c1y = sp.y + (horiz ? 0 : dy >= 0 ? 40 : -40);
      const c2x = ep.x - (horiz ? tx : 0),
        c2y = ep.y + (horiz ? 0 : dy >= 0 ? -40 : 40);
      const d = `M${sp.x},${sp.y} C${c1x},${c1y} ${c2x},${c2y} ${ep.x},${ep.y}`;
      const path = document.createElementNS(ns, "path");
      path.setAttribute("d", d);
      path.setAttribute("fill", "none");
      path.setAttribute("stroke", src.color || "#000");
      path.setAttribute("stroke-width", "1.5");
      path.setAttribute("stroke-opacity", "0.72");
      path.setAttribute("marker-end", "url(#arr)");
      path.classList.add("edge-path");
      (path as any).dataset.eid = edge.id;
      const hit = document.createElementNS(ns, "path");
      hit.setAttribute("d", d);
      hit.setAttribute("fill", "none");
      hit.setAttribute("stroke", "transparent");
      hit.setAttribute("stroke-width", "14");
      hit.classList.add("edge-hit");
      (hit as any).dataset.eid = edge.id;
      hit.style.cssText = "cursor:pointer;pointer-events:stroke";
      svgEl.appendChild(path);
      svgEl.appendChild(hit);
      hit.addEventListener("mouseenter", () => {
        path.setAttribute("stroke-width", "2.5");
        path.setAttribute("stroke-opacity", "1");
        path.setAttribute("marker-end", "url(#arr-hi)");
      });
      hit.addEventListener("mouseleave", () => {
        path.setAttribute("stroke-width", "1.5");
        path.setAttribute("stroke-opacity", "0.72");
        path.setAttribute("marker-end", "url(#arr)");
      });
      if (edge.controlPoints.length > 0) {
        const g = document.createElementNS(ns, "g");
        g.classList.add("edge-cp-group");
        edge.controlPoints.forEach((cp: any, ci: number) => {
          const c = document.createElementNS(ns, "circle");
          c.setAttribute("cx", String(cp.x));
          c.setAttribute("cy", String(cp.y));
          c.setAttribute("r", "5");
          c.setAttribute("fill", "#fff");
          c.setAttribute("stroke", "#2563eb");
          c.setAttribute("stroke-width", "1.3");
          c.classList.add("edge-cp");
          c.style.pointerEvents = "all";
          g.appendChild(c);
        });
        svgEl.appendChild(g);
      }
    });
  }
  updateSelection() {
    this.state.getNodes().forEach((n: any) => {
      const el = document.getElementById(n.id);
      if (el) el.classList.toggle("selected", this.selection.isSelected(n.id));
    });
  }
  clearHoverState() {
    if (this._hoverRaf) {
      cancelAnimationFrame(this._hoverRaf);
      this._hoverRaf = null;
    }
    this._hoverPendingId = null;
    this.hoveredId = null;
    const worldEl = document.getElementById("world");
    if (worldEl) worldEl.classList.remove("hover-active");
    this.state.getNodes().forEach((n: any) => {
      const el = document.getElementById(n.id);
      if (el) el.classList.remove("dimmed", "highlighted");
      // if (el) el.classList.add("focused");
    });
    document.querySelectorAll(".edge-path").forEach((p) => {
      p.classList.remove("edge-dimmed", "edge-highlighted");
      (p as SVGPathElement).style.opacity = "";
    });
  }
  onHoverEnter(id: string) {
    const n = this.state.getNode(id);
    if (n && n.type === "vhost") return;
    this._hoverPendingId = id;
    if (this._hoverRaf) return;
    this._hoverRaf = requestAnimationFrame(() => {
      this._hoverRaf = null;
      const tgt = this._hoverPendingId;
      this._hoverPendingId = null;
      if (!tgt) return;
      this.hoveredId = tgt;
      if (
        this.selection.keyboardNavId &&
        this.selection.keyboardNavId !== tgt
      ) {
        const prevEl = document.getElementById(this.selection.keyboardNavId);
        if (prevEl) prevEl.classList.remove("focused");
        this.selection.keyboardNavId = null;
      }
      const connected = GraphUtils.getSmartConnected(this.state, tgt);
      const worldEl = document.getElementById("world");
      if (worldEl) worldEl.classList.add("hover-active");
      this.state.getNodes().forEach((node: any) => {
        if (node.type === "vhost") return;
        const el = document.getElementById(node.id);
        if (el) {
          if (connected.has(node.id)) {
            el.classList.remove("dimmed");
            el.classList.add("highlighted");
          } else {
            el.classList.add("dimmed");
            el.classList.remove("highlighted");
          }
        }
      });
      document.querySelectorAll(".edge-path").forEach((p) => {
        const e = this.state
          .getEdges()
          .find((x: any) => x.id === (p as any).dataset.eid);
        if (!e) return;
        const rel = connected.has(e.src) && connected.has(e.tgt);
        p.classList.toggle("edge-dimmed", !rel);
        p.classList.toggle("edge-highlighted", rel);
      });
    });
  }
  onHoverLeave() {
    if (this.selection.keyboardNavId) {
      const worldEl = document.getElementById("world");
      if (worldEl) worldEl.classList.add("hover-active");
      const connected = GraphUtils.getSmartConnected(
        this.state,
        this.selection.keyboardNavId,
      );
      this.state.getNodes().forEach((n: any) => {
        if (n.type === "vhost") return;
        const el = document.getElementById(n.id);
        if (el) {
          if (connected.has(n.id)) {
            el.classList.remove("dimmed");
            el.classList.add("highlighted");
          } else {
            el.classList.add("dimmed");
            el.classList.remove("highlighted");
          }
        }
      });
      document.querySelectorAll(".edge-path").forEach((p) => {
        const e = this.state
          .getEdges()
          .find((x: any) => x.id === (p as any).dataset.eid);
        if (!e) return;
        const rel = connected.has(e.src) && connected.has(e.tgt);
        p.classList.toggle("edge-dimmed", !rel);
        p.classList.toggle("edge-highlighted", rel);
      });
      return;
    }
    this.clearHoverState();
  }
}
