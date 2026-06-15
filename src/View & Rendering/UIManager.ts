import { CC, DC, DEFAULTS, PALETTE, X_POS } from "../../app";
import type { KnownNodeType, NodeProps, VHostManager } from "../../types";
import {
  AddNodeCmd,
  AddEdgeCmd,
  EdgeModel,
  NodeModel,
  VHostNodeModel,
  UpdateNodeCmd,
} from "../Core Domain Models";
import {
  DiagramState,
  SelectionManager,
  HistoryManager,
  LayoutManager,
  IOManager,
  GraphUtils,
} from "../Core Managers";

export class UIManager {
  public isDark = true;
  public toastT: any = null;
  constructor(
    public state: DiagramState,
    public selection: SelectionManager,
    public history: HistoryManager,
    public vhostManager: VHostManager,
    public layoutManager: LayoutManager,
    public ioManager: IOManager,
  ) {
    document
      .getElementById("btn-undo")
      ?.addEventListener("click", () => this.history.undo());
    document
      .getElementById("btn-redo")
      ?.addEventListener("click", () => this.history.redo());
    document
      .getElementById("btn-add-route")
      ?.addEventListener("click", () => this.openRouteModal());
    document
      .getElementById("btn-tidy")
      ?.addEventListener("click", () => this.layoutManager.tidyDiagram());
    document
      .getElementById("btn-export-json")
      ?.addEventListener("click", () => this.ioManager.exportJSON());
    document
      .getElementById("btn-export-md")
      ?.addEventListener("click", () => this.ioManager.exportMarkdown());
    document
      .getElementById("btn-import")
      ?.addEventListener("click", () =>
        document.getElementById("import-input")?.click(),
      );
    document
      .getElementById("import-input")
      ?.addEventListener("change", (e: Event) => {
        const target = e.target as HTMLInputElement;
        if (target.files && target.files[0]) {
          this.ioManager.importDiagram(target.files[0]);
          target.value = "";
        }
      });
    document.getElementById("btn-clear")?.addEventListener("click", () => {
      if (this.state.getNodes().length && confirm("Clear all?")) {
        this.state.clear();
        this.history.reset();
      }
    });
    document
      .getElementById("btn-theme")
      ?.addEventListener("click", () => this.toggleTheme());
    document
      .getElementById("vhost-filter")
      ?.addEventListener("change", (e: Event) =>
        this.vhostManager.setFilter((e.target as HTMLSelectElement).value),
      );
    document
      .getElementById("panel-close")
      ?.addEventListener("click", () => this.selection.clear());
    document
      .getElementById("zb-out")
      ?.addEventListener("click", () =>
        (window as any).app.viewport.zoom(-0.1),
      );
    document
      .getElementById("zb-in")
      ?.addEventListener("click", () => (window as any).app.viewport.zoom(0.1));
    document
      .getElementById("zb-fit")
      ?.addEventListener("click", () =>
        (window as any).app.viewport.fitToNodes(
          (window as any).app.state.getNodes(),
        ),
      );
    this.state.on("change", () => this.updateStats());
    this.selection.on("change", () => this.updatePanel());
    this.history.on("change", () => this.updateHistoryButtons());
    this.vhostManager.on("change", () => this.updateVhostFilter());
    this.setupRouteModal();
  }
  toggleTheme() {
    this.isDark = !this.isDark;
    document.body.classList.toggle("dark", this.isDark);
    const btn = document.getElementById("btn-theme");
    if (btn) {
      btn.innerHTML = this.isDark
        ? '<svg width="12" height="12" viewBox="0 0 12 12" fill="none"><circle cx="6" cy="6" r="2.5" stroke="currentColor" stroke-width="1.3"/><path d="M6 1v1M6 10v1M1 6h1M10 6h1M2.5 2.5l.7.7M8.8 8.8l.7.7M2.5 9.5l.7-.7M8.8 3.2l.7-.7" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg> Light'
        : '<svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M10 6.5A4.5 4.5 0 015.5 2c0-.28.03-.55.07-.82A4.5 4.5 0 1010 6.5z" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg> Dark';
    }
  }
  updateHistoryButtons() {
    const undoBtn = document.getElementById("btn-undo") as HTMLButtonElement,
      redoBtn = document.getElementById("btn-redo") as HTMLButtonElement;
    if (undoBtn) undoBtn.disabled = !this.history.canUndo();
    if (redoBtn) redoBtn.disabled = !this.history.canRedo();
  }
  updateVhostFilter() {
    const select = document.getElementById("vhost-filter") as HTMLSelectElement;
    if (!select) return;
    select.innerHTML = "";
    const vhosts = this.state
      .getNodes()
      .filter((n: any) => n.type === "vhost")
      .map((n: any) => n.serialize());
    if (vhosts.length === 1) {
      const opt = document.createElement("option");
      opt.value = vhosts[0].id;
      opt.textContent = vhosts[0].label || vhosts[0].id;
      select.appendChild(opt);
      select.value = vhosts[0].id;
    } else {
      const allOpt = document.createElement("option");
      allOpt.value = "all";
      allOpt.textContent = "All Vhosts";
      select.appendChild(allOpt);
      vhosts.forEach((v: any) => {
        const opt = document.createElement("option");
        opt.value = v.id;
        opt.textContent = v.label || v.id;
        select.appendChild(opt);
      });
      select.value =
        this.vhostManager.currentFilter === "all"
          ? "all"
          : vhosts.find((v: any) => v.id === this.vhostManager.currentFilter)
            ? this.vhostManager.currentFilter
            : "all";
    }
  }
  updateStats() {
    const panel = document.getElementById("stats-panel");
    if (!panel) return;
    if (document.getElementById("panel")?.classList.contains("visible")) {
      panel.style.display = "none";
      return;
    }
    panel.style.display = "block";
    let filteredNodes = this.state.getNodes();
    if (this.vhostManager.currentFilter !== "all")
      filteredNodes = filteredNodes.filter(
        (n: any) =>
          n.id === this.vhostManager.currentFilter ||
          n.vhostId === this.vhostManager.currentFilter,
      );
    const counts: Record<string, number> = {
      message: 0,
      publisher: 0,
      exchange: 0,
      binding: 0,
      queue: 0,
      consumer: 0,
      separator: 0,
      vhost: 0,
    };
    filteredNodes.forEach((n: any) => {
      if (counts[n.type] !== undefined) counts[n.type]++;
    });
    let paths = 0;
    const filteredIds = new Set(filteredNodes.map((n: any) => n.id));
    filteredNodes
      .filter((n: any) => n.type === "message")
      .forEach((msg: any) => {
        GraphUtils.successors(this.state, msg.id)
          .filter(
            (id) =>
              filteredIds.has(id) &&
              this.state.getNode(id)?.type === "publisher",
          )
          .forEach((pubId) => {
            GraphUtils.successors(this.state, pubId)
              .filter(
                (id) =>
                  filteredIds.has(id) &&
                  this.state.getNode(id)?.type === "exchange",
              )
              .forEach((exId) => {
                GraphUtils.successors(this.state, exId)
                  .filter(
                    (id) =>
                      filteredIds.has(id) &&
                      this.state.getNode(id)?.type === "binding",
                  )
                  .forEach((bId) => {
                    GraphUtils.successors(this.state, bId)
                      .filter(
                        (id) =>
                          filteredIds.has(id) &&
                          this.state.getNode(id)?.type === "queue",
                      )
                      .forEach((qId) => {
                        const cons = GraphUtils.successors(
                          this.state,
                          qId,
                        ).filter(
                          (id) =>
                            filteredIds.has(id) &&
                            this.state.getNode(id)?.type === "consumer",
                        );
                        paths += cons.length;
                      });
                  });
              });
          });
      });
    const typeColors: Record<string, string> = {
      message: "#db2877",
      publisher: "#4f46e5",
      exchange: "#d97706",
      binding: "#475569",
      queue: "#d97706",
      consumer: "#15803d",
      vhost: "#64748b",
    };
    const typeLabels: Record<string, string> = {
      message: "Messages",
      publisher: "Publishers",
      exchange: "Exchanges",
      binding: "Bindings",
      queue: "Queues",
      consumer: "Consumers",
      vhost: "VHosts",
    };
    let html = "";
    if (this.vhostManager.currentFilter !== "all") {
      const vhost = this.state.getNode(this.vhostManager.currentFilter);
      if (vhost)
        html += `<div class="stat-section">VHost: ${vhost.label || vhost.id}</div>`;
    }
    [
      "message",
      "publisher",
      "exchange",
      "binding",
      "queue",
      "consumer",
      "vhost",
    ].forEach((t) => {
      if (counts[t] !== 0)
        html += `<div class="stat-row"><span class="stat-label"><span class="stat-dot" style="background:${typeColors[t]}"></span>${typeLabels[t]}</span><span class="stat-val">${counts[t]}</span></div>`;
    });
    if (paths > 0)
      html += `<div class="stat-section">Routing</div><div class="stat-row"><span class="stat-label">Complete paths</span><span class="stat-val">${paths}</span></div>`;
    html += `<div class="stat-section">Canvas</div><div class="stat-row"><span class="stat-label">Total blocks</span><span class="stat-val">${filteredNodes.filter((n: any) => n.type !== "separator" && n.type !== "vhost").length}</span></div>`;
    const filteredEdges = this.state
      .getEdges()
      .filter((e: any) => filteredIds.has(e.src) && filteredIds.has(e.tgt));
    html += `<div class="stat-row"><span class="stat-label">Connections</span><span class="stat-val">${filteredEdges.length}</span></div>`;
    const contentEl = document.getElementById("stats-content");
    if (contentEl) contentEl.innerHTML = html;
  }
  updatePanel() {
    const id = this.selection.getSelected()[0];
    const panel = document.getElementById("panel");
    if (!id || !panel) {
      panel?.classList.remove("visible");
      return;
    }
    const n = this.state.getNode(id);
    if (!n) return;
    panel.classList.add("visible");
    const titleEl = document.getElementById("panel-title");
    if (titleEl)
      titleEl.textContent = n.type.charAt(0).toUpperCase() + n.type.slice(1);

    const f: NodeProps = {
      message: { label: true, sub: false, rotate: true, resize: true },
      publisher: { label: true, sub: false, rotate: true, resize: true },
      exchange: { label: true, sub: false, rotate: true, resize: true },
      binding: { label: true, sub: false, rotate: false, resize: true },
      queue: { label: true, sub: false, rotate: false, resize: true },
      consumer: { label: true, sub: false, rotate: true, resize: true },
      separator: { label: false, sub: false, rotate: false, resize: true },
      dlq: { label: false, sub: false, rotate: false, resize: true },
      vhost: { label: true, sub: false, rotate: false, resize: false },
    }[n.type];

    const setVis = (elId: string, show: boolean) => {
      const el = document.getElementById(elId);
      if (el && el.closest(".pr"))
        (el.closest(".pr") as HTMLElement).style.display = show ? "" : "none";
    };
    setVis("pp-label", f.label);
    setVis("pp-sub", f.sub);
    setVis("pp-rot", f.rotate);
    setVis("pp-w", f.resize);
    setVis("pp-h", f.resize);
    const vhostRow = document.getElementById("pr-vhost");
    if (n.type !== "separator" && n.type !== "vhost") {
      if (vhostRow) vhostRow.style.display = "";
      const select = document.getElementById("pp-vhost") as HTMLSelectElement;
      if (select) {
        select.innerHTML = "";
        this.state
          .getNodes()
          .filter((node: any) => node.type === "vhost")
          .forEach((v: any) => {
            const opt = document.createElement("option");
            opt.value = v.id;
            opt.textContent = v.label || v.id;
            if (v.id === n.vhostId) opt.selected = true;
            select.appendChild(opt);
          });
      }
    } else {
      if (vhostRow) vhostRow.style.display = "none";
    }
    if (f.label) {
      const el = document.getElementById("pp-label") as HTMLInputElement;
      if (el) el.value = n.label || "";
    }
    if (f.sub) {
      const el = document.getElementById("pp-sub") as HTMLInputElement;
      if (el) el.value = n.subLabel || "";
    }
    if (f.rotate) {
      const el = document.getElementById("pp-rot") as HTMLInputElement;
      const vrot = document.getElementById("vrot");
      if (el) el.value = String(n.rotation);
      if (vrot) vrot.textContent = n.rotation + "°";
    }
    if (f.resize) {
      const wEl = document.getElementById("pp-w") as HTMLInputElement;
      const vwEl = document.getElementById("vw");
      const hEl = document.getElementById("pp-h") as HTMLInputElement;
      const vhEl = document.getElementById("vh");
      if (wEl) wEl.value = String(n.w);
      if (vwEl) vwEl.textContent = Math.round(n.w).toString();
      if (hEl) hEl.value = String(n.h);
      if (vhEl) vhEl.textContent = Math.round(n.h).toString();
    }
    const c = document.getElementById("swatches");
    if (c) {
      c.innerHTML = "";
      PALETTE.forEach((col) => {
        const s = document.createElement("div");
        s.className = "sw" + (col === n.color ? " active" : "");
        s.style.background = col;
        s.addEventListener("click", () => {
          this.history.execute(
            new UpdateNodeCmd(this.state, id, { color: col }),
          );
          c.querySelectorAll(".sw").forEach((x) =>
            x.classList.remove("active"),
          );
          s.classList.add("active");
        });
        c.appendChild(s);
      });
    }
    const bindInput = (elId: string, prop: string) => {
      const el = document.getElementById(elId) as HTMLInputElement;
      if (!el) return;
      el.oninput = () => {
        const val =
          prop === "rotation" || prop === "w" || prop === "h"
            ? +el.value
            : el.value;
        this.history.execute(
          new UpdateNodeCmd(
            this.state,
            id,
            // { [prop]: (n as any)[prop] },
            { [prop]: val },
          ),
        );
        if (prop === "rotation") {
          const vrot = document.getElementById("vrot");
          if (vrot) vrot.textContent = val + "°";
        }
        if (prop === "w") {
          const vw = document.getElementById("vw");
          if (vw) vw.textContent = Math.round(val as number).toString();
        }
        if (prop === "h") {
          const vh = document.getElementById("vh");
          if (vh) vh.textContent = Math.round(val as number).toString();
        }
      };
    };
    bindInput("pp-label", "label");
    bindInput("pp-sub", "subLabel");
    bindInput("pp-rot", "rotation");
    bindInput("pp-w", "w");
    bindInput("pp-h", "h");
    const vhostSelect = document.getElementById(
      "pp-vhost",
    ) as HTMLSelectElement;
    if (vhostSelect) {
      vhostSelect.onchange = (e) => {
        const target = e.target as HTMLSelectElement;
        this.vhostManager.severCrossVHostEdges(id, target.value);
        this.history.execute(
          new UpdateNodeCmd(
            this.state,
            id,
            // { vhostId: n.vhostId },
            { vhostId: target.value },
          ),
        );
      };
    }
  }
  addNode(type: KnownNodeType | "vhost", x?: number, y?: number) {
    const d = DEFAULTS[type];
    const canvas = document.getElementById("canvas") as HTMLDivElement;
    const cx =
      x ??
      (canvas
        ? (canvas.clientWidth / 2 - (window as any).app.viewport.panX) /
          (window as any).app.viewport.scale
        : 0);
    const cy =
      y ??
      (canvas
        ? (canvas.clientHeight / 2 - (window as any).app.viewport.panY) /
          (window as any).app.viewport.scale
        : 0);
    const n = new NodeModel({
      id: this.state.generateId(),
      type,
      x: cx - d.w / 2 + (Math.random() - 0.5) * 80,
      y: cy - d.h / 2 + (Math.random() - 0.5) * 80,
      w: d.w,
      h: d.h,
      label: d.label,
      sub: d.sub,
      color: PALETTE[Math.floor(Math.random() * PALETTE.length)],
      rotate: 0,
      vhostId: null,
    });
    this.history.execute(new AddNodeCmd(this.state, n));
    this.vhostManager.reassignNode(n);
    if (type === "vhost") this.updateVhostFilter();
    this.selection.select(n.id as string);
  }
  toast(msg: string) {
    const t = document.getElementById("toast") as HTMLElement;
    if (!t) return;
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(this.toastT);
    this.toastT = setTimeout(() => t.classList.remove("show"), 2800);
  }
  openRouteModal() {
    const overlay = document.getElementById("route-modal-overlay");
    if (overlay) {
      overlay.style.display = "flex";
      setTimeout(() => {
        const pasteEl = document.getElementById("rm-paste") as HTMLInputElement;
        if (pasteEl) pasteEl.focus();
      }, 80);
    }
  }
  closeRouteModal() {
    const overlay = document.getElementById("route-modal-overlay");
    if (overlay) overlay.style.display = "none";
  }
  setupRouteModal() {
    document
      .getElementById("route-modal-overlay")
      ?.addEventListener("click", (e) => {
        if ((e.target as HTMLElement).id === "route-modal-overlay")
          this.closeRouteModal();
      });
    document
      .getElementById("route-modal")
      ?.addEventListener("click", (e) => e.stopPropagation());
    document.addEventListener("keydown", (e) => {
      const overlay = document.getElementById("route-modal-overlay");
      if (overlay && overlay.style.display === "flex") {
        if (e.key === "Escape") {
          e.preventDefault();
          this.closeRouteModal();
        }
        if (
          e.key === "Enter" &&
          !e.shiftKey &&
          document.activeElement?.tagName !== "TEXTAREA"
        ) {
          e.preventDefault();
          this.submitRoute();
        }
      }
    });
  }
  submitRoute() {
    const getVal = (id: string) =>
      (document.getElementById(id) as HTMLInputElement)?.value.trim() || "";
    const vals = {
      msg: getVal("rm-msg"),
      pub: getVal("rm-pub"),
      ex: getVal("rm-ex"),
      bind: getVal("rm-bind"),
      q: getVal("rm-q"),
      con: getVal("rm-con"),
    };
    if (
      !vals.msg ||
      !vals.pub ||
      !vals.ex ||
      !vals.bind ||
      !vals.q ||
      !vals.con
    ) {
      this.toast("Please fill all fields");
      return;
    }
    const domColor =
      (DC as any)[vals.ex.split(".")[0].toLowerCase()] ||
      PALETTE[Math.floor(Math.random() * PALETTE.length)];
    const conColor =
      (CC as any)[
        Object.keys(CC).find((k) =>
          vals.con.toLowerCase().includes(k),
        ) as keyof typeof CC
      ] || PALETTE[Math.floor(Math.random() * PALETTE.length)];
    const getOrMake = (
      type: KnownNodeType | "vhost",
      label: string,
      color: string,
    ) => {
      const existing = this.state
        .getNodes()
        .find(
          (n: any) =>
            n.type === type && n.label?.toLowerCase() === label.toLowerCase(),
        );
      if (existing) return existing;
      const d = DEFAULTS[type];
      const xPosMap: Record<string, string> = {
        message: "msg",
        publisher: "pub",
        exchange: "ex",
        binding: "bi",
        queue: "q",
        consumer: "con",
      };
      const n = new NodeModel({
        id: this.state.generateId(),
        type,
        x: (X_POS as any)[xPosMap[type]] || 0,
        y: 0,
        w: d.w,
        h: d.h,
        label:
          type === "publisher" || type === "consumer"
            ? label
                .split(/[-_\s]+/)
                .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
                .join(" ")
            : label,
        sub: "",
        color,
        rotate: 0,
        vhostId: null,
      });
      this.history.execute(new AddNodeCmd(this.state, n));
      return n;
    };
    const nMsg = getOrMake("message", vals.msg, domColor),
      nPub = getOrMake("publisher", vals.pub, domColor),
      nEx = getOrMake("exchange", vals.ex, domColor);
    const nBind = getOrMake("binding", vals.bind, conColor),
      nQ = getOrMake("queue", vals.q, conColor),
      nCon = getOrMake("consumer", vals.con, conColor);
    const linkIfNew = (s: any, t: any) => {
      if (
        !this.state
          .getEdges()
          .some((e: any) => e.src === s.id && e.tgt === t.id)
      )
        this.history.execute(
          new AddEdgeCmd(
            this.state,
            new EdgeModel({
              id: this.state.generateId("e"),
              src: s.id,
              tgt: t.id,
              cps: [],
            }),
          ),
        );
    };
    linkIfNew(nMsg, nPub);
    linkIfNew(nPub, nEx);
    linkIfNew(nEx, nBind);
    linkIfNew(nBind, nQ);
    linkIfNew(nQ, nCon);
    if (
      this.state.getNodes().filter((n: any) => n.type === "vhost").length === 0
    ) {
      const d = DEFAULTS.vhost;
      this.history.execute(
        new AddNodeCmd(
          this.state,
          new VHostNodeModel({
            id: this.state.generateId(),
            type: "vhost",
            x: 0,
            y: 0,
            w: d.w,
            h: d.h,
            label: "default.vhost",
            sub: "",
            color: "#64748b",
            rotate: 0,
            vhostId: null,
          }),
        ),
      );
    }
    [nMsg, nPub, nEx, nBind, nQ, nCon].forEach((n: any) => {
      const vhost = this.state.getNodes().find((x: any) => x.type === "vhost");
      if (vhost) n.vhostId = vhost.id;
    });
    this.layoutManager.equalizeAndNormalize();
    (window as any).app.viewport.fitToNodes(this.state.getNodes());
    this.closeRouteModal();
    this.toast("Route added");
  }
}
