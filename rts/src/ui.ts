import { sound } from "./audio";
import { GameSim } from "./sim";
import { BUILDING_SPECS, BuildingKind, EVO_THRESHOLDS, Tier, UNIT_SPECS } from "./types";

export interface UiCallbacks {
  onBuildMode: (kind: BuildingKind) => void;
  onTrain: (tier: Tier) => void;
  onOrderAttack: () => void;
  onOrderRally: () => void;
  onOrderHome: () => void;
  onTogglePause: () => void;
  onRestart: () => void;
  onCameraSpeedChange: (spd: number) => void;
}

export class HudController {
  private elEssence = document.getElementById("stat-essence")!;
  private elCores = document.getElementById("stat-cores")!;
  private elArmy = document.getElementById("stat-army")!;
  private elEvoLabel = document.getElementById("evo-tier-label")!;
  private elEvoKills = document.getElementById("evo-kills-label")!;
  private elEvoFill = document.getElementById("evo-fill") as HTMLElement;
  private elFireWallFill = document.getElementById("fire-wall-fill") as HTMLElement;
  private elWaterWallFill = document.getElementById("water-wall-fill") as HTMLElement;
  private elFireWallNum = document.getElementById("fire-wall-num")!;
  private elWaterWallNum = document.getElementById("water-wall-num")!;
  private elClock = document.getElementById("match-clock")!;
  private elFps = document.getElementById("fps-chip")!;
  private elBanner = document.getElementById("event-banner")!;

  private elSelTitle = document.getElementById("sel-title")!;
  private elSelEmpty = document.getElementById("sel-empty")!;
  private elSelDetails = document.getElementById("sel-details")!;
  private elSelIcon = document.getElementById("sel-icon")!;
  private elSelName = document.getElementById("sel-name")!;
  private elSelSub = document.getElementById("sel-sub")!;
  private elSelHpFill = document.getElementById("sel-hp-fill") as HTMLElement;
  private elSelStats = document.getElementById("sel-stats")!;
  private elSelGrid = document.getElementById("sel-grid")!;

  private elPauseOverlay = document.getElementById("pause-overlay")!;
  private elEndOverlay = document.getElementById("end-overlay")!;
  private elEndTag = document.getElementById("end-tag")!;
  private elEndTitle = document.getElementById("end-title")!;
  private elEndSub = document.getElementById("end-sub")!;
  private elEndStats = document.getElementById("end-stats")!;

  private btnBuildRelay = document.getElementById("btn-build-relay") as HTMLButtonElement;
  private btnBuildTurret = document.getElementById("btn-build-turret") as HTMLButtonElement;
  private btnBuildConduit = document.getElementById("btn-build-conduit") as HTMLButtonElement;
  private btnTrainT1 = document.getElementById("btn-train-t1") as HTMLButtonElement;
  private btnTrainT2 = document.getElementById("btn-train-t2") as HTMLButtonElement;
  private btnTrainT3 = document.getElementById("btn-train-t3") as HTMLButtonElement;
  private btnOrderAttack = document.getElementById("btn-order-attack") as HTMLButtonElement;

  private endShown = false;

  constructor(private sim: GameSim, cb: UiCallbacks) {
    this.btnBuildRelay.onclick = () => cb.onBuildMode("relay");
    this.btnBuildTurret.onclick = () => cb.onBuildMode("turret");
    this.btnBuildConduit.onclick = () => cb.onBuildMode("conduit");
    this.btnTrainT1.onclick = () => cb.onTrain(1);
    this.btnTrainT2.onclick = () => cb.onTrain(2);
    this.btnTrainT3.onclick = () => cb.onTrain(3);
    this.btnOrderAttack.onclick = () => cb.onOrderAttack();
    document.getElementById("btn-order-rally")!.onclick = () => cb.onOrderRally();
    document.getElementById("btn-order-home")!.onclick = () => cb.onOrderHome();
    document.getElementById("btn-pause")!.onclick = () => cb.onTogglePause();
    document.getElementById("btn-resume")!.onclick = () => cb.onTogglePause();
    document.getElementById("btn-restart-pause")!.onclick = () => cb.onRestart();
    document.getElementById("btn-rematch")!.onclick = () => cb.onRestart();

    const vol = document.getElementById("set-volume") as HTMLInputElement;
    vol.oninput = () => {
      sound.volume = Number(vol.value) / 100;
    };

    const shake = document.getElementById("set-shake") as HTMLInputElement;
    shake.onchange = () => {
      this.sim.shakeEnabled = shake.checked;
    };

    const camSpd = document.getElementById("set-camspeed") as HTMLInputElement;
    camSpd.oninput = () => {
      cb.onCameraSpeedChange(Number(camSpd.value));
    };
  }

  public resetOverlays(): void {
    this.endShown = false;
    this.elEndOverlay.classList.add("hidden");
    this.elPauseOverlay.classList.add("hidden");
  }

  public update(fps: number, buildMode: BuildingKind | null, attackMode: boolean): void {
    const pf = this.sim.playerFaction;
    const fs = this.sim.factions[pf];

    this.elEssence.textContent = String(Math.floor(fs.essence));
    this.elCores.textContent = this.sim.countCores(pf) + "/5";
    this.elArmy.textContent = this.sim.countUnits(pf) + "/56";
    this.elFps.textContent = Math.round(fps) + " FPS";

    // Evolution bar
    const curSpec = UNIT_SPECS[pf][fs.tier];
    this.elEvoLabel.textContent = "TIER " + fs.tier + " · " + curSpec.name.toUpperCase();
    if (fs.tier < 3) {
      const nextTier = (fs.tier + 1) as Tier;
      const prevTh = EVO_THRESHOLDS[fs.tier];
      const nextTh = EVO_THRESHOLDS[nextTier];
      const pct = Math.max(0, Math.min(100, ((fs.evoPoints - prevTh) / (nextTh - prevTh)) * 100));
      this.elEvoKills.textContent = Math.floor(fs.evoPoints) + " / " + nextTh + " EVO";
      this.elEvoFill.style.width = pct.toFixed(1) + "%";
    } else {
      this.elEvoKills.textContent = "MAX TIER";
      this.elEvoFill.style.width = "100%";
    }

    // Walls
    const fw = this.sim.walls.fire;
    const ww = this.sim.walls.water;
    this.elFireWallFill.style.width = ((fw.hp / fw.maxHp) * 100).toFixed(1) + "%";
    this.elWaterWallFill.style.width = ((ww.hp / ww.maxHp) * 100).toFixed(1) + "%";
    this.elFireWallNum.textContent = String(Math.ceil(fw.hp));
    this.elWaterWallNum.textContent = String(Math.ceil(ww.hp));

    // Clock
    const mins = Math.floor(this.sim.time / 60);
    const secs = Math.floor(this.sim.time % 60);
    this.elClock.textContent = String(mins).padStart(2, "0") + ":" + String(secs).padStart(2, "0");

    // Banner
    if (this.sim.bannerTimer > 0 && this.sim.bannerText) {
      this.elBanner.textContent = this.sim.bannerText;
      this.elBanner.classList.remove("hidden");
    } else {
      this.elBanner.classList.add("hidden");
    }

    // Command button states
    this.btnBuildRelay.disabled = fs.essence < BUILDING_SPECS.relay.cost;
    this.btnBuildTurret.disabled = fs.essence < BUILDING_SPECS.turret.cost;
    this.btnBuildConduit.disabled = fs.essence < BUILDING_SPECS.conduit.cost;
    this.btnBuildRelay.classList.toggle("active", buildMode === "relay");
    this.btnBuildTurret.classList.toggle("active", buildMode === "turret");
    this.btnBuildConduit.classList.toggle("active", buildMode === "conduit");

    this.btnTrainT1.disabled = fs.essence < UNIT_SPECS[pf][1].cost;
    this.btnTrainT2.disabled = fs.tier < 2 || fs.essence < UNIT_SPECS[pf][2].cost;
    this.btnTrainT3.disabled = fs.tier < 3 || fs.essence < UNIT_SPECS[pf][3].cost;
    this.btnOrderAttack.classList.toggle("active", attackMode);

    // Selection panel
    const selUnits = this.sim.units.filter((u) => u.selected && u.faction === pf);
    const selBldg = this.sim.buildings.find((b) => b.selected && b.faction === pf);

    if (selUnits.length > 0) {
      this.elSelEmpty.classList.add("hidden");
      this.elSelDetails.classList.remove("hidden");
      const lead = selUnits.slice().sort((a, b) => b.tier - a.tier || b.kills - a.kills)[0];
      const spec = UNIT_SPECS[lead.faction][lead.tier];
      this.elSelTitle.textContent =
        selUnits.length === 1 ? "UNIT SELECTED" : selUnits.length + " UNITS SELECTED";
      this.elSelIcon.textContent = "T" + lead.tier;
      this.elSelName.textContent = spec.name;
      this.elSelSub.textContent = spec.role;
      this.elSelHpFill.style.width = ((lead.hp / lead.maxHp) * 100).toFixed(0) + "%";
      this.elSelStats.textContent =
        "HP " + Math.ceil(lead.hp) + "/" + lead.maxHp +
        " · DMG " + spec.damage +
        " · KILLS " + lead.kills +
        (lead.group ? " · GRP " + lead.group : "");

      this.elSelGrid.innerHTML = selUnits
        .slice(0, 18)
        .map((u) => {
          const pct = Math.max(4, Math.round((u.hp / u.maxHp) * 100));
          return '<div class="sel-pip"><span>T' + u.tier + '</span><div class="sel-pip-bar" style="width:' + pct + '%"></div></div>';
        })
        .join("");
    } else if (selBldg) {
      this.elSelEmpty.classList.add("hidden");
      this.elSelDetails.classList.remove("hidden");
      const spec = BUILDING_SPECS[selBldg.kind];
      this.elSelTitle.textContent = "STRUCTURE SELECTED";
      this.elSelIcon.textContent = selBldg.kind[0].toUpperCase();
      this.elSelName.textContent = spec.name;
      this.elSelSub.textContent = spec.desc;
      this.elSelHpFill.style.width = ((selBldg.hp / selBldg.maxHp) * 100).toFixed(0) + "%";
      this.elSelStats.textContent = "HP " + Math.ceil(selBldg.hp) + "/" + selBldg.maxHp;
      this.elSelGrid.innerHTML = "";
    } else {
      this.elSelTitle.textContent = "COMMAND READY";
      this.elSelEmpty.classList.remove("hidden");
      this.elSelDetails.classList.add("hidden");
    }

    // Pause overlay
    this.elPauseOverlay.classList.toggle("hidden", !this.sim.paused || this.sim.winner !== null);

    // Victory / Defeat overlay
    if (this.sim.winner && !this.endShown) {
      this.endShown = true;
      const won = this.sim.winner === pf;
      this.elEndTag.textContent = won ? "ENEMY WALL SHATTERED" : "DEFENSE BREACHED";
      this.elEndTitle.textContent = won ? "VICTORY" : "DEFEAT";
      this.elEndSub.textContent = won
        ? "The Water Wall has fallen. Fire claims the sector."
        : "The Fire Wall has fallen. Water holds the sector.";

      const rows = [
        ["MATCH TIME", this.elClock.textContent || "00:00"],
        ["TOTAL KILLS", String(fs.kills)],
        ["EVOLUTIONS", String(fs.evolutions)],
        ["PEAK TIER", "TIER " + fs.tier],
        ["STRUCTURES BUILT", String(fs.buildingsBuilt)],
        ["CORES HELD", this.sim.countCores(pf) + " / 5"],
      ];
      this.elEndStats.innerHTML = rows
        .map(
          ([lbl, val]) =>
            '<div class="end-stat"><div class="end-stat-lbl">' +
            lbl +
            '</div><div class="end-stat-val">' +
            val +
            "</div></div>"
        )
        .join("");
      this.elEndOverlay.classList.remove("hidden");
    }
  }
}
