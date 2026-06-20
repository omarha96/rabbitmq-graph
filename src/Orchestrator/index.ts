import { CC, DC, DEFAULTS } from "../../app";
import type { KnownNodeType } from "../../types";
import {
  AddEdgeCmd,
  AddNodeCmd,
  BatchCmd,
  Command,
  EdgeModel,
  NodeModel,
  VHostNodeModel,
} from "../Core Domain Models";
import {
  ConnectionManager,
  DiagramState,
  HistoryManager,
  IOManager,
  LayoutManager,
  SelectionManager,
  VHostManager,
  Viewport,
} from "../Core Managers";
import { InputHandler, Renderer, UIManager } from "../View & Rendering";

export class DiagramApp {
  public state: DiagramState;
  public history: HistoryManager;
  public viewport: Viewport;
  public selection: SelectionManager;
  public vhostManager: VHostManager;
  public connectionManager: ConnectionManager;
  public layoutManager: LayoutManager;
  public ioManager: IOManager;
  public renderer!: Renderer;
  public uiManager!: UIManager;
  public inputHandler!: InputHandler;

  constructor() {
    this.state = new DiagramState();
    this.history = new HistoryManager();
    this.viewport = new Viewport(
      document.getElementById("canvas") as HTMLDivElement,
      document.getElementById("world") as HTMLDivElement,
      document.getElementById("svg-layer") as unknown as SVGSVGElement,
      document.getElementById("zlbl") as HTMLDivElement,
    );
    this.selection = new SelectionManager();
    this.vhostManager = new VHostManager(this.state, this.history);
    this.connectionManager = new ConnectionManager(
      this.state,
      this.vhostManager,
    );
    this.layoutManager = new LayoutManager(
      this.state,
      this.history,
      this.viewport,
      this.vhostManager,
    );
    this.ioManager = new IOManager(
      this.state,
      this.history,
      this.viewport,
      this.vhostManager,
    );
    this.uiManager = new UIManager(
      this.state,
      this.selection,
      this.history,
      this.vhostManager,
      this.layoutManager,
      this.ioManager,
    );
    this.renderer = new Renderer(
      this.state,
      this.selection,
      this.viewport,
      this.vhostManager,
      this.history,
    );
    this.inputHandler = new InputHandler(
      this.state,
      this.history,
      this.viewport,
      this.selection,
      this.connectionManager,
      this.vhostManager,
      this.layoutManager,
      this.renderer,
      this.uiManager,
    );
    this.renderer.inputHandler = this.inputHandler;
    this.initDefaultDiagram();
  }
  initDefaultDiagram() {
    const formatServiceName = (s: string) =>
      s
        .split(/[-_\s]+/)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(" ");

    const mkN = (
      type: KnownNodeType | "vhost",
      x: number,
      y: number,
      label: string,
      sub: string,
      color: string,
    ) => {
      const d = DEFAULTS[type];
      return new NodeModel({
        id: this.state.generateId(),
        type,
        x,
        y,
        w: d.w,
        h: d.h,
        label:
          type === "publisher" || type === "consumer"
            ? formatServiceName(label)
            : label,
        sub,
        color,
        rotate: 0,
        vhostId: null,
      });
    };
    const mkE = (s: any, t: any) =>
      new EdgeModel({
        id: this.state.generateId("e"),
        src: s.id,
        tgt: t.id,
        cps: [],
      });

    const m1 = mkN("message", -253, 0, "iam.user.created", "", (DC as any).iam),
      m2 = mkN(
        "message",
        -253,
        0,
        "iam.user.role.changed",
        "",
        (DC as any).iam,
      ),
      m3 = mkN(
        "message",
        -253,
        0,
        "system.client.registered",
        "",
        (DC as any).system,
      );
    const m4 = mkN(
        "message",
        -253,
        0,
        "policy.access.denied",
        "",
        (DC as any).policy,
      ),
      m5 = mkN("message", -253, 0, "org.facility.created", "", (DC as any).org),
      m6 = mkN(
        "message",
        -253,
        0,
        "catalog.drug.created",
        "",
        (DC as any).catalog,
      );
    const m7 = mkN(
        "message",
        -253,
        0,
        "inventory.stock.changed",
        "",
        (DC as any).inventory,
      ),
      m8 = mkN(
        "message",
        -253,
        0,
        "inventory.low-stock.detected",
        "",
        (DC as any).inventory,
      ),
      m9 = mkN(
        "message",
        -253,
        0,
        "warehouse.transfer.approved",
        "",
        (DC as any).warehouse,
      );
    const m10 = mkN(
      "message",
      -253,
      0,
      "dispensing.medication.dispensed",
      "",
      (DC as any).dispensing,
    );
    const pub1 = mkN("publisher", 50, 0, "iam-service", "", (DC as any).iam),
      pub2 = mkN("publisher", 50, 0, "system-registry", "", (DC as any).system),
      pub3 = mkN("publisher", 50, 0, "policy-service", "", (DC as any).policy);
    const pub4 = mkN("publisher", 50, 0, "org-service", "", (DC as any).org),
      pub5 = mkN(
        "publisher",
        50,
        0,
        "drug-catalog-service",
        "",
        (DC as any).catalog,
      ),
      pub6 = mkN(
        "publisher",
        50,
        0,
        "inventory-service",
        "",
        (DC as any).inventory,
      );
    const pub7 = mkN(
        "publisher",
        50,
        0,
        "warehouse-service",
        "",
        (DC as any).warehouse,
      ),
      pub8 = mkN(
        "publisher",
        50,
        0,
        "dispensing-service",
        "",
        (DC as any).dispensing,
      );
    const sep1 = mkN("separator", -33, 0, "", "", "#64748b88");
    const ex_iam = mkN("exchange", 325, 0, "iam.exchange", "", (DC as any).iam),
      ex_sys = mkN(
        "exchange",
        325,
        0,
        "system.exchange",
        "",
        (DC as any).system,
      ),
      ex_pol = mkN(
        "exchange",
        325,
        0,
        "policy.exchange",
        "",
        (DC as any).policy,
      );
    const ex_org = mkN("exchange", 325, 0, "org.exchange", "", (DC as any).org),
      ex_cat = mkN(
        "exchange",
        325,
        0,
        "catalog.exchange",
        "",
        (DC as any).catalog,
      ),
      ex_inv = mkN(
        "exchange",
        325,
        0,
        "inventory.exchange",
        "",
        (DC as any).inventory,
      );
    const ex_wh = mkN(
        "exchange",
        325,
        0,
        "warehouse.exchange",
        "",
        (DC as any).warehouse,
      ),
      ex_disp = mkN(
        "exchange",
        325,
        0,
        "dispensing.exchange",
        "",
        (DC as any).dispensing,
      );
    const b1_1 = mkN("binding", 710, 0, "#", "", (CC as any).audit),
      b1_2 = mkN(
        "binding",
        710,
        0,
        "iam.user.created",
        "",
        (CC as any).notification,
      ),
      b3 = mkN("binding", 710, 0, "#", "", (CC as any).audit);
    const b4_1 = mkN("binding", 710, 0, "#", "", (CC as any).audit),
      b4_2 = mkN(
        "binding",
        710,
        0,
        "policy.access.denied",
        "",
        (CC as any).security,
      ),
      b5_1 = mkN("binding", 710, 0, "#", "", (CC as any).audit);
    const b5_2 = mkN(
        "binding",
        710,
        0,
        "org.facility.created",
        "",
        (CC as any).reporting,
      ),
      b6_1 = mkN("binding", 710, 0, "#", "", (CC as any).audit),
      b6_2 = mkN(
        "binding",
        710,
        0,
        "catalog.drug.created",
        "",
        (CC as any).reporting,
      );
    const b6_3 = mkN(
        "binding",
        710,
        0,
        "catalog.drug.created",
        "",
        (CC as any).inventory,
      ),
      b7_1 = mkN("binding", 710, 0, "#", "", (CC as any).audit),
      b7_2 = mkN("binding", 710, 0, "inventory.#", "", (CC as any).reporting);
    const b7_3 = mkN(
        "binding",
        710,
        0,
        "inventory.#",
        "",
        (CC as any).notification,
      ),
      b8_3 = mkN(
        "binding",
        710,
        0,
        "inventory.low-stock.detected",
        "",
        (CC as any).warehouse,
      ),
      b9_1 = mkN(
        "binding",
        710,
        0,
        "warehouse.transfer.approved",
        "",
        (CC as any).inventory,
      );
    const b9_2 = mkN("binding", 710, 0, "#", "", (CC as any).audit),
      b9_3 = mkN(
        "binding",
        710,
        0,
        "warehouse.transfer.approved",
        "",
        (CC as any).notification,
      ),
      b10_1 = mkN("binding", 710, 0, "#", "", (CC as any).audit);
    const b10_2 = mkN(
        "binding",
        710,
        0,
        "dispensing.medication.dispensed",
        "",
        (CC as any).reporting,
      ),
      b10_3 = mkN(
        "binding",
        710,
        0,
        "dispensing.medication.dispensed",
        "",
        (CC as any).integration,
      );
    const q_aud = mkN(
        "queue",
        995,
        0,
        "audit-service.queue",
        "",
        (CC as any).audit,
      ),
      q_not = mkN(
        "queue",
        995,
        0,
        "notification-service.queue",
        "",
        (CC as any).notification,
      ),
      q_rep = mkN(
        "queue",
        995,
        0,
        "reporting-service.queue",
        "",
        (CC as any).reporting,
      );
    const q_inv = mkN(
        "queue",
        995,
        0,
        "inventory-service.queue",
        "",
        (CC as any).inventory,
      ),
      q_wh = mkN(
        "queue",
        995,
        0,
        "warehouse-service.queue",
        "",
        (CC as any).warehouse,
      ),
      q_sec = mkN(
        "queue",
        995,
        0,
        "security-service.queue",
        "",
        (CC as any).security,
      );
    const q_int = mkN(
      "queue",
      995,
      0,
      "integration-service.queue",
      "",
      (CC as any).integration,
    );
    const c_aud = mkN(
        "consumer",
        1500,
        0,
        "audit-service",
        "",
        (CC as any).audit,
      ),
      c_not = mkN(
        "consumer",
        1500,
        0,
        "notification-service",
        "",
        (CC as any).notification,
      ),
      c_rep = mkN("consumer", 1500, 0, "Reporting", "", (CC as any).reporting);
    const c_inv = mkN(
        "consumer",
        1500,
        0,
        "inventory-service",
        "",
        (CC as any).inventory,
      ),
      c_wh = mkN(
        "consumer",
        1500,
        0,
        "warehouse-service",
        "",
        (CC as any).warehouse,
      ),
      c_sec = mkN(
        "consumer",
        1500,
        0,
        "Security Monitoring",
        "",
        (CC as any).security,
      );
    const c_int = mkN(
      "consumer",
      1500,
      0,
      "Integration Adapters",
      "",
      (CC as any).integration,
    );
    const defaultVhost = new VHostNodeModel({
      id: this.state.generateId(),
      type: "vhost",
      x: -300,
      y: -100,
      w: 600,
      h: 400,
      label: "default.vhost",
      sub: "",
      color: "#64748b",
      rotate: 0,
      vhostId: null,
    });
    const uniqueNodes = [
      m1,
      m2,
      m3,
      m4,
      m5,
      m6,
      m7,
      m8,
      m9,
      m10,
      pub1,
      pub2,
      pub3,
      pub4,
      pub5,
      pub6,
      pub7,
      pub8,
      sep1,
      ex_iam,
      ex_sys,
      ex_pol,
      ex_org,
      ex_cat,
      ex_inv,
      ex_wh,
      ex_disp,
      b1_1,
      b1_2,
      b3,
      b4_1,
      b4_2,
      b5_1,
      b5_2,
      b6_1,
      b6_2,
      b6_3,
      b7_1,
      b7_2,
      b7_3,
      b8_3,
      b9_1,
      b9_2,
      b9_3,
      b10_1,
      b10_2,
      b10_3,
      q_aud,
      q_not,
      q_rep,
      q_inv,
      q_wh,
      q_sec,
      q_int,
      c_aud,
      c_not,
      c_rep,
      c_inv,
      c_wh,
      c_sec,
      c_int,
      defaultVhost,
    ];
    const cmds: Command[] = [];

    cmds.push(...uniqueNodes.map((n: any) => new AddNodeCmd(this.state, n)));
    uniqueNodes.forEach((n: any) => {
      if (n.type !== "vhost" && n.type !== "separator")
        n.vhostId = defaultVhost.id;
    });
    cmds.push(
      ...[
        mkE(m1, pub1),
        mkE(m2, pub1),
        mkE(m3, pub2),
        mkE(m4, pub3),
        mkE(m5, pub4),
        mkE(m6, pub5),
        mkE(m7, pub6),
        mkE(m8, pub6),
        mkE(m9, pub7),
        mkE(m10, pub8),
        mkE(pub1, ex_iam),
        mkE(pub2, ex_sys),
        mkE(pub3, ex_pol),
        mkE(pub4, ex_org),
        mkE(pub5, ex_cat),
        mkE(pub6, ex_inv),
        mkE(pub7, ex_wh),
        mkE(pub8, ex_disp),
        mkE(ex_iam, b1_1),
        mkE(ex_iam, b1_2),
        mkE(ex_sys, b3),
        mkE(ex_pol, b4_1),
        mkE(ex_pol, b4_2),
        mkE(ex_org, b5_1),
        mkE(ex_org, b5_2),
        mkE(ex_cat, b6_1),
        mkE(ex_cat, b6_2),
        mkE(ex_cat, b6_3),
        mkE(ex_inv, b7_1),
        mkE(ex_inv, b7_2),
        mkE(ex_inv, b7_3),
        mkE(ex_inv, b8_3),
        mkE(ex_wh, b9_1),
        mkE(ex_wh, b9_2),
        mkE(ex_wh, b9_3),
        mkE(ex_disp, b10_1),
        mkE(ex_disp, b10_2),
        mkE(ex_disp, b10_3),
        mkE(b1_1, q_aud),
        mkE(b1_2, q_not),
        mkE(b3, q_aud),
        mkE(b4_1, q_aud),
        mkE(b4_2, q_sec),
        mkE(b5_1, q_aud),
        mkE(b5_2, q_rep),
        mkE(b6_1, q_aud),
        mkE(b6_2, q_rep),
        mkE(b6_3, q_inv),
        mkE(b7_1, q_aud),
        mkE(b7_2, q_rep),
        mkE(b7_3, q_not),
        mkE(b8_3, q_wh),
        mkE(b9_1, q_inv),
        mkE(b9_2, q_aud),
        mkE(b9_3, q_not),
        mkE(b10_1, q_aud),
        mkE(b10_2, q_rep),
        mkE(b10_3, q_int),
        mkE(q_aud, c_aud),
        mkE(q_not, c_not),
        mkE(q_rep, c_rep),
        mkE(q_inv, c_inv),
        mkE(q_wh, c_wh),
        mkE(q_sec, c_sec),
        mkE(q_int, c_int),
      ].map((e: any) => new AddEdgeCmd(this.state, e)),
    );
    this.history.execute(new BatchCmd(cmds, this.state));

    this.uiManager.updateVhostFilter();
    this.layoutManager.equalizeAndNormalize(false);
    this.viewport.fitToNodes(this.state.getNodes());
  }
}
