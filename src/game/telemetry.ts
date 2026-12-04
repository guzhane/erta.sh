import {
  type StreetZone,
  streetZoneForX,
  streetZoneIndex,
  TELEMETRY_ENDPOINT_PATH,
  TELEMETRY_MAX_EVENTS_PER_BATCH,
  type TelemetryEvent,
  type TelemetryMeta,
} from "../lib/telemetry-schema.ts";

type Scene = "outside" | "office" | "sky" | "sky2" | "sky3" | "roke";
type Input = "keyboard" | "touch";
type Options = {
  now?: () => number;
  send?: (body: string) => void;
  randomId?: () => string;
  enabled?: boolean;
  input?: Input;
  viewport?: "mobile" | "desktop";
  initialScene: Scene;
};

export function shouldDisableTelemetry(loc?: { hostname?: string; search?: string }, nav?: { webdriver?: boolean }): boolean {
  const host = loc?.hostname ?? "";
  const search = loc?.search ?? "";
  return (
    ["", "localhost", "127.0.0.1", "[::1]"].includes(host) ||
    nav?.webdriver === true ||
    /\?(?:[^#]*&)?(?:x=|y=|miso=mock(?:&|$))/.test(search)
  );
}

function makeId(): string {
  try {
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  } catch {
    /* crypto can be unavailable in restricted contexts */
  }
  return Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
}

export function createTelemetry(options: Options) {
  const now = options.now ?? Date.now;
  const started = now();
  const visitId = (options.randomId ?? makeId)();
  const enabled = options.enabled ?? true;
  const input = options.input ?? "keyboard";
  const viewport = options.viewport ?? "desktop";
  let inputMode = input;
  const queue: TelemetryEvent[] = [];
  let maxX = 0;
  let maxZone: StreetZone = "start";
  let treatsFound = 0;
  const zones = new Set<StreetZone>();
  const scenes = new Set<Scene>();
  const stops = new Set<string>(),
    treats = new Set<string>(),
    quests = new Set<string>(),
    windows = new Set<string>(),
    posts = new Set<string>(),
    links = new Set<string>();
  const misoUnique = new Set<string>(),
    radioStates = new Set<string>();
  let firstMove = false,
    desktopOpened = false,
    ended = false;
  const emit = (type: TelemetryEvent["type"], target?: string, meta?: TelemetryMeta) => {
    if (!enabled) return;
    queue.push({
      type,
      ...(target ? { target } : {}),
      ...(meta ? { meta } : {}),
      offsetMs: Math.max(0, Math.min(86_400_000, Math.floor(now() - started))),
    });
    if (queue.length >= Math.min(12, TELEMETRY_MAX_EVENTS_PER_BATCH)) flush(false);
  };
  function flush(isEnd = false) {
    if (isEnd && !ended) {
      ended = true;
      emit("session_end", undefined, {
        duration_s: Math.floor((now() - started) / 1000),
        max_x: maxX,
        max_zone: maxZone,
        input: inputMode,
        viewport,
        treats_found: treatsFound,
        scenes_visited: [...scenes].sort().join(","),
      });
    }
    if (!enabled || queue.length === 0) return;
    const events = queue.splice(0, TELEMETRY_MAX_EVENTS_PER_BATCH);
    try {
      options.send?.(JSON.stringify({ visitId, events }));
    } catch {
      /* telemetry must never interrupt the game */
    }
  }
  emit("session_start", undefined, { input, viewport, scene: options.initialScene });
  scenes.add(options.initialScene);
  return {
    visitId,
    flush,
    trackFirstMove(dir: "left" | "right" | "jump") {
      if (!firstMove) {
        firstMove = true;
        emit("first_move", dir);
      }
    },
    trackStreetX(x: number) {
      maxX = Math.max(maxX, Math.round(x));
      const zone = streetZoneForX(x);
      if (streetZoneIndex(zone) > streetZoneIndex(maxZone)) maxZone = zone;
      if (!zones.has(zone)) {
        zones.add(zone);
        emit("zone_reached", zone);
      }
    },
    trackScene(scene: Scene) {
      if (!scenes.has(scene)) {
        scenes.add(scene);
        emit("scene_enter", scene);
      }
    },
    trackStopOpen(id: string) {
      if (!stops.has(id)) {
        stops.add(id);
        emit("stop_open", id);
      }
    },
    trackTreatFound(id: string) {
      if (!treats.has(id)) {
        treats.add(id);
        treatsFound++;
        emit("treat_found", id);
      }
    },
    trackQuest(target: string) {
      if (!quests.has(target)) {
        quests.add(target);
        emit("quest_event", target);
      }
    },
    trackMiso(target: "wake_empty" | "wake_treats" | "open_dialog" | "ask_sent" | "action_click", meta?: TelemetryMeta) {
      if ((target === "wake_empty" || target === "wake_treats") && misoUnique.has(target)) return;
      misoUnique.add(target);
      emit("miso_event", target, meta);
    },
    trackRadio(playing: boolean) {
      const target = playing ? "on" : "off";
      if (!radioStates.has(target)) {
        radioStates.add(target);
        emit("radio_toggle", target);
      }
    },
    trackDesktopOpen() {
      if (!desktopOpened) {
        desktopOpened = true;
        emit("desktop_open", "computer");
      }
    },
    trackDesktopWindow(id: string) {
      if (!windows.has(id)) {
        windows.add(id);
        emit("desktop_window", id);
      }
    },
    trackDesktopBlogPost(slug: string) {
      if (!posts.has(slug)) {
        posts.add(slug);
        emit("desktop_blog_post", slug);
      }
    },
    trackDesktopLink(target: string) {
      if (!links.has(target)) {
        links.add(target);
        emit("desktop_link", target);
      }
    },
    setInputMode(mode: Input) {
      inputMode = mode;
    },
  };
}

export function createBrowserTelemetry(initialScene: Scene) {
  const input: Input = window.matchMedia("(pointer: coarse)").matches ? "touch" : "keyboard";
  const telemetry = createTelemetry({
    initialScene,
    input,
    viewport: window.innerWidth < 768 ? "mobile" : "desktop",
    enabled: !shouldDisableTelemetry(window.location, window.navigator),
    send(body) {
      try {
        if (navigator.sendBeacon) {
          navigator.sendBeacon(TELEMETRY_ENDPOINT_PATH, new Blob([body], { type: "application/json" }));
          return;
        }
        void fetch(TELEMETRY_ENDPOINT_PATH, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body,
          keepalive: true,
        }).catch(() => {});
      } catch {
        /* best effort only */
      }
    },
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") telemetry.flush(true);
  });
  window.addEventListener("pagehide", () => telemetry.flush(true));
  window.setInterval(() => telemetry.flush(false), 30_000);
  return telemetry;
}
