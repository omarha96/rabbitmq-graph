import { DEFAULTS } from "../../app";
import type { KnownNodeType } from "../../types";
import {
  HistoryManager,
  VHostManager,
  Viewport,
  DiagramState
} from "../Core Managers";
import {
  EdgeModel,
  NodeModel,
  VHostNodeModel,
} from "../Core Domain Models";
import { GraphUtils } from "./GraphUtils";

// import & export
export class IOManager {
  constructor(
    public state: DiagramState,
    public history: HistoryManager,
    public viewport: Viewport,
    public vhostManager: VHostManager,
  ) {}
  exportJSON() {
    const blob = new Blob(
      [
        JSON.stringify(
          {
            nodes: this.state.getNodes().map((n: any) => n.serialize()),
            edges: this.state.getEdges().map((e: any) => e.serialize()),
          },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "rabbitmq-diagram.json";
    a.click();
    URL.revokeObjectURL(a.href);
  }
  exportMarkdown() {
    const rows: string[][] = [];
    this.state
      .getNodes()
      .filter((n: any) => n.type === "message")
      .forEach((msg: any) => {
        GraphUtils.successors(this.state, msg.id)
          .map((id) => this.state.getNode(id))
          .filter((n: any) => n && n.type === "publisher")
          .forEach((pub: any) => {
            GraphUtils.successors(this.state, pub.id)
              .map((id) => this.state.getNode(id))
              .filter((n: any) => n && n.type === "exchange")
              .forEach((ex: any) => {
                GraphUtils.successors(this.state, ex.id)
                  .map((id) => this.state.getNode(id))
                  .filter((n: any) => n && n.type === "binding")
                  .forEach((bind: any) => {
                    const queues = GraphUtils.successors(this.state, bind.id)
                      .map((id) => this.state.getNode(id))
                      .filter((n: any) => n && n.type === "queue");
                    queues.forEach((q: any) => {
                      GraphUtils.successors(this.state, q.id)
                        .map((id) => this.state.getNode(id))
                        .filter((n: any) => n && n.type === "consumer")
                        .forEach((con: any) => {
                          rows.push([
                            `\`${msg.label}\``,
                            pub.label || "",
                            `\`${ex.label}\``,
                            `\`${bind.label}\``,
                            `\`${q.label || q.id}\``,
                            con.label || "",
                          ]);
                        });
                    });
                    if (queues.length === 0) {
                      GraphUtils.successors(this.state, bind.id)
                        .map((id) => this.state.getNode(id))
                        .filter((n: any) => n && n.type === "consumer")
                        .forEach((con: any) => {
                          rows.push([
                            `\`${msg.label}\``,
                            pub.label || "",
                            `\`${ex.label}\``,
                            `\`${bind.label}\``,
                            "`-`",
                            con.label || "",
                          ]);
                        });
                    }
                  });
                GraphUtils.successors(this.state, ex.id)
                  .map((id) => this.state.getNode(id))
                  .filter((n: any) => n && n.type === "queue")
                  .forEach((q: any) => {
                    GraphUtils.successors(this.state, q.id)
                      .map((id) => this.state.getNode(id))
                      .filter((n: any) => n && n.type === "consumer")
                      .forEach((con: any) => {
                        rows.push([
                          `\`${msg.label}\``,
                          pub.label || "",
                          `\`${ex.label}\``,
                          "`#`",
                          `\`${q.label || q.id}\``,
                          con.label || "",
                        ]);
                      });
                  });
              });
          });
      });
    const lines = [
      "| Message (Routing Key) | Publisher | Exchange Name (Domain-Hub) | Binding (Routing Key Pattern) | Queue | Consumer |",
      "| :--- | :--- | :--- | :--- | :--- | :--- |",
      ...rows.map((r) => "| " + r.join(" | ") + " |"),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/markdown" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "rabbitmq-routing.md";
    a.click();
    URL.revokeObjectURL(a.href);
  }
  importFromMarkdown(text: string) {
    const rows = text
      .split(/\n/)
      .map((l) => l.trim())
      .filter((l) => l.startsWith("|"))
      .filter((l) => !l.includes(":---"))
      .slice(1)
      .map((l) =>
        l
          .split("|")
          .slice(1, -1)
          .map((s) => s.trim().replace(/^`|`$/g, "").trim()),
      )
      .filter((r) => r.length >= 6);
    if (!rows.length) throw new Error("No data rows found");
    const domColors = [
      "#4f46e5",
      "#0891b2",
      "#dc2626",
      "#d97706",
      "#65a30d",
      "#ca8a04",
      "#0369a1",
      "#db2777",
      "#7c3aed",
      "#0d9488",
    ];
    const conColors = [
      "#15803d",
      "#7c3aed",
      "#0d9488",
      "#ca8a04",
      "#0369a1",
      "#64748b",
      "#94a3b8",
    ];
    const domainColorMap: Record<string, string> = {},
      conColorMap: Record<string, string> = {};
    let dci = 0,
      cci = 0;
    const getDomainColor = (key: string) => {
      if (!domainColorMap[key])
        domainColorMap[key] = domColors[dci++ % domColors.length];
      return domainColorMap[key];
    };
    const getConColor = (key: string) => {
      if (!conColorMap[key])
        conColorMap[key] = conColors[cci++ % conColors.length];
      return conColorMap[key];
    };
    const msgMap: Record<string, any> = {},
      pubMap: Record<string, any> = {},
      exMap: Record<string, any> = {},
      bindMap: Record<string, any> = {},
      qMap: Record<string, any> = {},
      conMap: Record<string, any> = {};
    const getOrCreate = (
      map: Record<string, any>,
      label: string,
      type: KnownNodeType,
      color: string,
    ) => {
      if (map[label]) return map[label];
      const d = DEFAULTS[type];
      const n = new NodeModel({
        id: this.state.generateId(),
        type,
        x: 0,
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
        sub: d.sub,
        color,
        rotate: 0,
        vhostId: null,
      });
      map[label] = n;
      return n;
    };
    rows.forEach(
      ([msgLabel, pubLabel, exLabel, bindLabel, qLabel, conLabel]) => {
        const domain = exLabel.split(".")[0];
        const msg = getOrCreate(
          msgMap,
          msgLabel,
          "message",
          getDomainColor(domain),
        );
        const pub = getOrCreate(
          pubMap,
          pubLabel,
          "publisher",
          getDomainColor(domain),
        );
        const ex = getOrCreate(
          exMap,
          exLabel,
          "exchange",
          getDomainColor(domain),
        );
        const bind = getOrCreate(
          bindMap,
          bindLabel + "__" + exLabel,
          "binding",
          getConColor(conLabel),
        );
        bind.label = bindLabel;
        const q = getOrCreate(qMap, qLabel, "queue", getConColor(conLabel));
        const con = getOrCreate(
          conMap,
          conLabel,
          "consumer",
          getConColor(conLabel),
        );
        this.state.addEdge(
          new EdgeModel({
            id: this.state.generateId("e"),
            src: msg.id,
            tgt: pub.id,
            cps: [],
          }),
        );
        this.state.addEdge(
          new EdgeModel({
            id: this.state.generateId("e"),
            src: pub.id,
            tgt: ex.id,
            cps: [],
          }),
        );
        this.state.addEdge(
          new EdgeModel({
            id: this.state.generateId("e"),
            src: ex.id,
            tgt: bind.id,
            cps: [],
          }),
        );
        this.state.addEdge(
          new EdgeModel({
            id: this.state.generateId("e"),
            src: bind.id,
            tgt: q.id,
            cps: [],
          }),
        );
        this.state.addEdge(
          new EdgeModel({
            id: this.state.generateId("e"),
            src: q.id,
            tgt: con.id,
            cps: [],
          }),
        );
      },
    );
    if (
      this.state.getNodes().filter((n: any) => n.type === "vhost").length === 0
    ) {
      const d = DEFAULTS.vhost;
      this.state.addNode(
        new VHostNodeModel({
          id: this.state.generateId(),
          x: 0,
          y: 0,
          w: d.w,
          h: d.h,
          label: "default.vhost",
          sub: "",
          color: "#64748b",
          rotate: 0,
          type: "vhost",
          vhostId: null,
        }),
      );
    }
    this.state.getNodes().forEach((n: any) => {
      if (n.type !== "vhost" && n.type !== "separator") {
        const vhost = this.state
          .getNodes()
          .find((x: any) => x.type === "vhost");
        if (vhost) n.vhostId = vhost.id;
      }
    });
    this.history.reset();
    this.viewport.fitToNodes(this.state.getNodes());
  }
  importDiagram(file: File) {
    const isMarkdown = file.name.endsWith(".md") || file.name.endsWith(".txt");
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        if (isMarkdown) {
          this.importFromMarkdown(e.target?.result as string);
        } else {
          const data = JSON.parse(e.target?.result as string);
          if (!data.nodes || !data.edges) throw new Error("Invalid format");
          this.state.load(data);
          if (
            this.state.getNodes().filter((n: any) => n.type === "vhost")
              .length === 0
          ) {
            const d = DEFAULTS.vhost;
            this.state.addNode(
              new VHostNodeModel({
                id: this.state.generateId(),
                x: 0,
                y: 0,
                w: d.w,
                h: d.h,
                label: "default.vhost",
                sub: "",
                color: "#64748b",
                rotate: 0,
                type: "vhost",
                vhostId: null,
              }),
            );
          }
          this.state.getNodes().forEach((n: any) => {
            if (n.type !== "vhost" && n.type !== "separator") {
              const vhost = this.state
                .getNodes()
                .find((x: any) => x.type === "vhost");
              if (vhost) n.vhostId = vhost.id;
            }
          });
          this.history.reset();
          this.viewport.fitToNodes(this.state.getNodes());
        }
      } catch (err: any) {
        alert("Import failed: " + err.message);
      }
    };
    reader.readAsText(file);
  }
}
