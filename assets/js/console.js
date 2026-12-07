/*
 * VyomSat Alpha Ground Station Basic: console runtime
 * Classic script loaded at the end of <body>.
 *
 * Maintenance architecture
 * ------------------------
 * The console is a static page (console/index.html) with this script and
 * assets/css/console.css, so any static host can serve it. The runtime is
 * organized into responsibility-focused sections inside one
 * private closure: configuration, DOM registry, UI state,
 * terminal/protocol handling, telemetry/map services, browser integrations,
 * serial transport, event binding, and application bootstrap.
 *
 * Conventions:
 * - UPPER_SNAKE_CASE names are immutable constants.
 * - camelCase names hold mutable state, functions, and DOM references.
 * - initialize* functions perform one-time setup; handle* functions are event
 *   callbacks; render* and update* functions synchronize state with the interface.
 * - Serial writes return an explicit success result so UI actions occur only
 *   after the browser accepts the complete command payload.
 */

(() => {
  "use strict";

  // ---------------------------------------------------------------------
  // Configuration and protocol constants
  // ---------------------------------------------------------------------

  const APP_CONFIG = Object.freeze({
    mediaQueries: Object.freeze({
      mobile: "(max-width: 760px)",
      dockOverlay: "(max-width: 1100px)"
    }),
    storageKeys: Object.freeze({
      settings: "vyomsat-alpha-ground-station-settings-v2",
      commands: "vyomsat-alpha-ground-station-commands-v1",
      sidebarCollapsed: "vyomsat-alpha-dashboard-sidebar-collapsed-v1"
    }),
    terminal: Object.freeze({
      maxLogEntries: 20000,
      sampleLineDelayMs: 110
    }),
    map: Object.freeze({
      earthRadiusMeters: 6371008.8,
      movementThresholdMinimumMeters: 1,
      movementThresholdMaximumMeters: 100,
      zoomMinimum: 10,
      zoomMaximum: 20,
      refreshIntervalMinimumSeconds: 1,
      refreshIntervalMaximumSeconds: 60,
      reverseGeocoderEndpoint: "https://nominatim.openstreetmap.org/reverse",
      reverseGeocodeMinimumIntervalMs: 30000,
      reverseGeocodeCacheLimit: 50
    })
  });

  const NEWLINE_SEQUENCES = Object.freeze({
    crlf: "\r\n",
    lf: "\n",
    cr: "\r",
    none: ""
  });

  const NUMERIC_SETTING_KEYS = new Set([
    "baudRate", "dataBits", "stopBits", "serialBuffer", "breakDuration",
    "fontSize", "maxTerminalLines", "lineDelay", "characterDelay",
    "mapMovementThresholdMeters", "mapZoom", "mapMinimumRefreshIntervalSeconds"
  ]);

  const SAMPLE_TERMINAL_LINES = Object.freeze([
    "TEL,TS=202444,BAT=3.90,PWR=NORMAL,GPS=FIX,LAT=25.197197,LON=55.274376,ALT=54.3,NSAT=3,N=36",
    "ACK: IMU Attitude 'a' command received",
    "IMU,ACC,X=-0.531,Y=0.042,Z=9.910,TOTAL=9.924",
    "IMU,ATT,YAW=349.2,PITCH=0.42,ROLL=3.11,HDG=349.2",
    "DONE: IMU Attitude 'a' command completed",
    "TEL,TS=211312,BAT=3.90,PWR=NORMAL,GPS=FIX,LAT=25.197185,LON=55.274396,ALT=53.0,NSAT=3,N=38"
  ]);

  const DEFAULT_SETTINGS = Object.freeze({
    baudRate: 9600,
    dataBits: 8,
    stopBits: 1,
    parity: "none",
    flowControl: "none",
    serialBuffer: 65536,
    breakDuration: 100,
    showControlLines: false,
    fontSize: 14,
    fontStyle: "normal",
    charset: "utf-8",
    displayMode: "text",
    timestampFormat: "milliseconds",
    maxTerminalLines: 0,
    autoScroll: true,
    connectionMessages: true,
    showTimestamps: true,
    receiveNewline: "auto",
    transmitSuffix: "crlf",
    editMode: "text",
    lineDelay: 0,
    characterDelay: 0,
    localEcho: true,
    clearInput: false,
    mapMovementThresholdMeters: 10,
    mapZoom: 15,
    mapMinimumRefreshIntervalSeconds: 6,
    keepScreenAwake: true,
    connectionNotification: false
  });

  const DEFAULT_COMMANDS = Object.freeze({
    ops: Object.freeze([
      Object.freeze({ id: "ops-imu-attitude", name: "IMU Attitude", description: "Attitude and IMU report", trigger: "a", icon: "icon-compass", tone: "blue" }),
      Object.freeze({ id: "ops-battery-read", name: "Battery Read", description: "Battery voltage report", trigger: "b", icon: "icon-battery", tone: "green" }),
      Object.freeze({ id: "ops-camera-capture", name: "Camera Capture", description: "Capture and store image", trigger: "c", icon: "icon-camera", tone: "violet" }),
      Object.freeze({ id: "ops-gps-report", name: "GPS Report", description: "Position and diagnostics", trigger: "g", icon: "icon-location", tone: "teal" }),
      Object.freeze({ id: "ops-system-health", name: "System Health", description: "Subsystem health summary", trigger: "h", icon: "icon-telemetry", tone: "green" }),
      Object.freeze({ id: "ops-imu-calibration", name: "IMU Calibration", description: "Keep the spacecraft still", trigger: "i", icon: "icon-calibrate", tone: "gold" }),
      Object.freeze({ id: "ops-system-reset", name: "System Reset", description: "Reset the controller", trigger: "r", icon: "icon-power", tone: "rose", caution: true, confirm: "Reset the VyomSAT controller now?" }),
      Object.freeze({ id: "ops-sd-data-log", name: "SD Data Log", description: "Start sensor logging", trigger: "s", icon: "icon-storage", tone: "orange" })
    ]),
    tests: Object.freeze([
      Object.freeze({ id: "test-adcs-sensing", name: "ADCS Sensing", description: "Run ADCS sensing test", trigger: "t", icon: "icon-compass", tone: "blue" }),
      Object.freeze({ id: "test-camera", name: "Camera Test", description: "Run capture test", trigger: "u", icon: "icon-camera", tone: "violet" }),
      Object.freeze({ id: "test-gps-sensing", name: "GPS Sensing", description: "Run GPS sensing test", trigger: "v", icon: "icon-location", tone: "teal" }),
      Object.freeze({ id: "test-sd-card", name: "SD Card Test", description: "Write, read, and checksum", trigger: "w", icon: "icon-storage", tone: "orange" }),
      Object.freeze({ id: "test-integrated-mission", name: "Integrated Mission", description: "Run full mission test", trigger: "x", icon: "icon-mission", tone: "rose", caution: true, confirm: "Run the integrated mission test sequence?" })
    ])
  });

  const COMMAND_CATEGORIES = Object.freeze(["ops", "tests"]);
  const COMMAND_CATEGORY_LABELS = Object.freeze({ ops: "Ops", tests: "Test" });
  const COMMAND_EDITOR_PANEL_IDS = Object.freeze({
    ops: "opsCommandEditorPanel",
    tests: "testCommandEditorPanel"
  });
  const COMMAND_ICON_IDS = new Set([
    "icon-compass", "icon-battery", "icon-camera", "icon-location",
    "icon-telemetry", "icon-calibrate", "icon-power", "icon-storage",
    "icon-mission", "icon-test"
  ]);
  const COMMAND_TONES = new Set(["blue", "green", "orange", "gold", "violet", "rose", "teal"]);

  function getRequiredElement(id) {
    const element = document.getElementById(id);
    if (!element) throw new Error(`Required interface element #${id} was not found.`);
    return element;
  }

  function getRequiredMatch(selector) {
    const element = document.querySelector(selector);
    if (!element) throw new Error(`Required interface element ${selector} was not found.`);
    return element;
  }

  function getElements(selector) {
    return Array.from(document.querySelectorAll(selector));
  }

  function describeError(error) {
    return error instanceof Error ? error.message : String(error);
  }

  function isMobileLayout() {
    return window.matchMedia(APP_CONFIG.mediaQueries.mobile).matches;
  }

  function usesDockOverlay() {
    return window.matchMedia(APP_CONFIG.mediaQueries.dockOverlay).matches;
  }

  // ---------------------------------------------------------------------
  // DOM composition and registry
  // ---------------------------------------------------------------------

  /**
   * Moves reusable panels into their dashboard regions before references
   * are cached. Keeping a single source node avoids duplicated command and
   * telemetry markup between desktop and responsive layouts.
   */
  function mountDashboardPanels() {
    const commandPanel = getRequiredMatch(".quick-command-panel");
    const commandMount = getRequiredElement("sidebarCommandMount");
    commandMount.appendChild(commandPanel);

    for (const panel of getElements(".command-tab-panel")) {
      panel.hidden = false;
      panel.classList.add("active");
    }

    const telemetryCard = getRequiredMatch(".telemetry-card");
    const telemetryDock = getRequiredElement("telemetryDock");
    telemetryDock.appendChild(telemetryCard);
  }

  mountDashboardPanels();
  let settings = loadSettings();
  let commandConfiguration = loadCommandConfiguration();

  const elements = {
    dashboardShell: getRequiredElement("dashboardShell"),
    commandSidebar: getRequiredElement("commandSidebar"),
    sidebarToggleBtn: getRequiredElement("sidebarToggleBtn"),
    mobileSidebarBtn: getRequiredElement("mobileSidebarBtn"),
    rightDock: getRequiredElement("rightDock"),
    dockToggleBtn: getRequiredElement("dockToggleBtn"),
    dockCloseBtn: getRequiredElement("dockCloseBtn"),
    panelBackdrop: getRequiredElement("panelBackdrop"),
    designerTooltip: getRequiredElement("designerTooltip"),
    connectionPill: getRequiredElement("connectionPill"),
    connectionText: getRequiredElement("connectionText"),
    connectionTextCompact: getRequiredElement("connectionTextCompact"),
    supportNotice: getRequiredElement("supportNotice"),
    connectBtn: getRequiredElement("connectBtn"),
    disconnectBtn: getRequiredElement("disconnectBtn"),
    settingsBtn: getRequiredElement("settingsBtn"),
    mapSettingsBtn: getRequiredElement("mapSettingsBtn"),
    deviceTitle: getRequiredElement("deviceTitle"),
    deviceDetail: getRequiredElement("deviceDetail"),
    controlLineStatus: getRequiredElement("controlLineStatus"),
    terminal: getRequiredElement("terminal"),
    terminalPlaceholder: getRequiredElement("terminalPlaceholder"),
    commandForm: getRequiredElement("commandForm"),
    commandInput: getRequiredElement("commandInput"),
    sendBtn: getRequiredElement("sendBtn"),
    clearBtn: getRequiredElement("clearBtn"),
    downloadBtn: getRequiredElement("downloadBtn"),
    sampleBtn: getRequiredElement("sampleBtn"),
    quickCommandPanel: getRequiredMatch(".quick-command-panel"),
    quickTabs: getElements("[data-command-tab]"),
    commandPanels: getElements(".command-tab-panel"),
    commandLists: {
      ops: getRequiredElement("opsCommandList"),
      tests: getRequiredElement("testCommandList")
    },
    commandSettingsButtons: getElements("[data-open-command-settings]"),
    settingsDialog: getRequiredElement("settingsDialog"),
    settingsForm: getRequiredElement("settingsForm"),
    settingsCloseBtn: getRequiredElement("settingsCloseBtn"),
    cancelSettingsBtn: getRequiredElement("cancelSettingsBtn"),
    resetSettingsBtn: getRequiredElement("resetSettingsBtn"),
    settingsTabs: getElements("[data-settings-tab]"),
    settingsPanels: getElements(".settings-panel"),
    mapSettingsDialog: getRequiredElement("mapSettingsDialog"),
    mapSettingsForm: getRequiredElement("mapSettingsForm"),
    mapSettingsCloseBtn: getRequiredElement("mapSettingsCloseBtn"),
    cancelMapSettingsBtn: getRequiredElement("cancelMapSettingsBtn"),
    resetMapSettingsBtn: getRequiredElement("resetMapSettingsBtn"),
    commandSettingsDialog: getRequiredElement("commandSettingsDialog"),
    commandSettingsForm: getRequiredElement("commandSettingsForm"),
    commandSettingsCloseBtn: getRequiredElement("commandSettingsCloseBtn"),
    cancelCommandSettingsBtn: getRequiredElement("cancelCommandSettingsBtn"),
    resetCommandSettingsBtn: getRequiredElement("resetCommandSettingsBtn"),
    commandSettingsTabs: getElements("[data-command-settings-tab]"),
    commandSettingsPanels: getElements(".command-editor-panel"),
    addCommandButtons: getElements("[data-add-command]"),
    commandSettingsNotice: getRequiredElement("commandSettingsNotice"),
    commandEditorLists: {
      ops: getRequiredElement("opsCommandEditorList"),
      tests: getRequiredElement("testCommandEditorList")
    },
    commandEditorSummaries: {
      ops: getRequiredElement("opsCommandEditorSummary"),
      tests: getRequiredElement("testCommandEditorSummary")
    },
    sendBreakBtn: getRequiredElement("sendBreakBtn"),
    refreshSignalsBtn: getRequiredElement("refreshSignalsBtn"),
    dialogControlStatus: getRequiredElement("dialogControlStatus"),
    packetSummary: getRequiredElement("packetSummary"),
    metricBattery: getRequiredElement("metricBattery"),
    metricPower: getRequiredElement("metricPower"),
    metricGps: getRequiredElement("metricGps"),
    metricSatellites: getRequiredElement("metricSatellites"),
    metricLatitude: getRequiredElement("metricLatitude"),
    metricLongitude: getRequiredElement("metricLongitude"),
    metricAltitude: getRequiredElement("metricAltitude"),
    metricCycle: getRequiredElement("metricCycle"),
    mapFrame: getRequiredElement("mapFrame"),
    mapPlaceholder: getRequiredElement("mapPlaceholder"),
    mapStatus: getRequiredElement("mapStatus"),
    mapCoordinates: getRequiredElement("mapCoordinates"),
    mapAddress: getRequiredElement("mapAddress"),
    openMapLink: getRequiredElement("openMapLink"),
    mapRefreshSummary: getRequiredElement("mapRefreshSummary"),
    settingMapMovementThresholdValue: getRequiredElement("settingMapMovementThresholdValue"),
    settingMapZoomValue: getRequiredElement("settingMapZoomValue"),
    settingMapMinimumRefreshIntervalValue: getRequiredElement("settingMapMinimumRefreshIntervalValue"),
    settingFields: {
      baudRate: getRequiredElement("settingBaudRate"),
      dataBits: getRequiredElement("settingDataBits"),
      parity: getRequiredElement("settingParity"),
      stopBits: getRequiredElement("settingStopBits"),
      flowControl: getRequiredElement("settingFlowControl"),
      serialBuffer: getRequiredElement("settingSerialBuffer"),
      breakDuration: getRequiredElement("settingBreakDuration"),
      showControlLines: getRequiredElement("settingShowControlLines"),
      fontSize: getRequiredElement("settingFontSize"),
      fontStyle: getRequiredElement("settingFontStyle"),
      charset: getRequiredElement("settingCharset"),
      displayMode: getRequiredElement("settingDisplayMode"),
      timestampFormat: getRequiredElement("settingTimestampFormat"),
      maxTerminalLines: getRequiredElement("settingMaxTerminalLines"),
      autoScroll: getRequiredElement("settingAutoScroll"),
      connectionMessages: getRequiredElement("settingConnectionMessages"),
      showTimestamps: getRequiredElement("settingShowTimestamps"),
      receiveNewline: getRequiredElement("settingReceiveNewline"),
      transmitSuffix: getRequiredElement("settingTransmitSuffix"),
      editMode: getRequiredElement("settingEditMode"),
      lineDelay: getRequiredElement("settingLineDelay"),
      characterDelay: getRequiredElement("settingCharacterDelay"),
      localEcho: getRequiredElement("settingLocalEcho"),
      clearInput: getRequiredElement("settingClearInput"),
      mapMovementThresholdMeters: getRequiredElement("settingMapMovementThreshold"),
      mapZoom: getRequiredElement("settingMapZoom"),
      mapMinimumRefreshIntervalSeconds: getRequiredElement("settingMapMinimumRefreshInterval"),
      keepScreenAwake: getRequiredElement("settingKeepScreenAwake"),
      connectionNotification: getRequiredElement("settingConnectionNotification")
    }
  };

  const MAP_SETTING_KEYS = Object.freeze([
    "mapMovementThresholdMeters",
    "mapZoom",
    "mapMinimumRefreshIntervalSeconds"
  ]);

  const mapSettingFields = Object.freeze(Object.fromEntries(
    MAP_SETTING_KEYS.map(key => [key, elements.settingFields[key]])
  ));

  const connectionSettingFields = Object.freeze(Object.fromEntries(
    Object.entries(elements.settingFields).filter(([key]) => !MAP_SETTING_KEYS.includes(key))
  ));

  const connectionOnlyControls = [
    elements.commandInput,
    elements.sendBtn,
    elements.sendBreakBtn,
    elements.refreshSignalsBtn,
    elements.sampleBtn,
    elements.clearBtn,
    elements.downloadBtn
  ];

  const telemetryMetricElements = [
    elements.metricBattery,
    elements.metricPower,
    elements.metricGps,
    elements.metricSatellites,
    elements.metricLatitude,
    elements.metricLongitude,
    elements.metricAltitude,
    elements.metricCycle
  ];

  // Mutable state is grouped by responsibility. This keeps transport,
  // presentation, telemetry, and browser integrations independently usable.
  const serialState = Object.seal({
    port: null,
    reader: null,
    readTask: null,
    keepReading: false,
    isDisconnecting: false
  });

  const terminalState = Object.seal({
    pendingText: "",
    lineCount: 0,
    logEntries: []
  });

  const telemetryState = Object.seal({
    packetCount: 0
  });

  const browserIntegrationState = Object.seal({
    wakeLock: null,
    connectionNotification: null
  });

  // ---------------------------------------------------------------------
  // Designer tooltip service
  // ---------------------------------------------------------------------

  function initializeDesignerTooltips() {
    const tooltip = elements.designerTooltip;
    if (!tooltip) return;

    let activeTarget = null;
    let hideTimer = null;

    function absorbNativeTitle(element) {
      if (!(element instanceof Element) || !element.hasAttribute("title")) return;
      const title = element.getAttribute("title")?.trim();
      if (title) element.dataset.tooltip = title;
      element.removeAttribute("title");
      if (activeTarget === element && title) {
        tooltip.textContent = title;
        positionTooltip();
      }
    }

    function migrateTitles(root) {
      if (root instanceof Element) absorbNativeTitle(root);
      root.querySelectorAll?.("[title]").forEach(absorbNativeTitle);
    }

    function tooltipTargetFrom(node) {
      return node instanceof Element ? node.closest("[data-tooltip]") : null;
    }

    function positionTooltip() {
      if (!activeTarget || tooltip.hidden) return;

      const targetRect = activeTarget.getBoundingClientRect();
      const tooltipRect = tooltip.getBoundingClientRect();
      const viewportPadding = 8;
      const targetGap = 10;
      let side = activeTarget.dataset.tooltipPlacement === "bottom" ? "bottom" : "top";

      if (side === "top" && targetRect.top - tooltipRect.height - targetGap < viewportPadding) side = "bottom";
      if (side === "bottom" && targetRect.bottom + tooltipRect.height + targetGap > window.innerHeight - viewportPadding) side = "top";

      const idealLeft = targetRect.left + targetRect.width / 2 - tooltipRect.width / 2;
      const left = Math.min(
        window.innerWidth - tooltipRect.width - viewportPadding,
        Math.max(viewportPadding, idealLeft)
      );
      const top = side === "top"
        ? targetRect.top - tooltipRect.height - targetGap
        : targetRect.bottom + targetGap;
      const targetCenter = targetRect.left + targetRect.width / 2;
      const arrowX = Math.min(tooltipRect.width - 12, Math.max(12, targetCenter - left));

      tooltip.dataset.side = side;
      tooltip.style.left = `${Math.round(left)}px`;
      tooltip.style.top = `${Math.round(Math.max(viewportPadding, top))}px`;
      tooltip.style.setProperty("--tooltip-arrow-x", `${Math.round(arrowX)}px`);
    }

    function showTooltip(target) {
      const text = target?.dataset.tooltip?.trim();
      if (!text) return;

      if (hideTimer) window.clearTimeout(hideTimer);
      const tooltipHost = target.closest("dialog") || document.body;
      if (tooltip.parentElement !== tooltipHost) tooltipHost.appendChild(tooltip);
      activeTarget = target;
      tooltip.textContent = text;
      tooltip.hidden = false;
      tooltip.classList.remove("visible");
      positionTooltip();
      window.requestAnimationFrame(() => {
        if (activeTarget !== target) return;
        positionTooltip();
        tooltip.classList.add("visible");
      });
    }

    function hideTooltip(immediate = false) {
      activeTarget = null;
      tooltip.classList.remove("visible");
      if (hideTimer) window.clearTimeout(hideTimer);
      if (immediate) {
        tooltip.hidden = true;
        return;
      }
      hideTimer = window.setTimeout(() => { tooltip.hidden = true; }, 130);
    }

    migrateTitles(document);

    document.addEventListener("pointerover", (event) => {
      const target = tooltipTargetFrom(event.target);
      if (target && target !== activeTarget) showTooltip(target);
    });

    document.addEventListener("pointerout", (event) => {
      if (!activeTarget) return;
      const nextTarget = tooltipTargetFrom(event.relatedTarget);
      if (nextTarget === activeTarget) return;
      hideTooltip();
    });

    document.addEventListener("focusin", (event) => {
      const target = tooltipTargetFrom(event.target);
      if (target) showTooltip(target);
    });

    document.addEventListener("focusout", (event) => {
      if (tooltipTargetFrom(event.target)) hideTooltip();
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") hideTooltip(true);
    });

    window.addEventListener("scroll", () => hideTooltip(true), true);
    window.addEventListener("resize", () => hideTooltip(true));

    const titleObserver = new MutationObserver(records => {
      for (const record of records) {
        if (record.type === "attributes") {
          absorbNativeTitle(record.target);
        } else {
          for (const node of record.addedNodes) {
            if (node instanceof Element) migrateTitles(node);
          }
        }
      }
    });
    titleObserver.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["title"]
    });
  }
  const mapState = Object.seal({
    lastLocationKey: "",
    lastLatitude: null,
    lastLongitude: null,
    lastMapUpdateAt: 0,
    pendingMapLocation: null,
    mapUpdateTimer: null,
    lastReverseGeocodeAt: 0,
    lastReverseGeocodeKey: "",
    currentReverseGeocodeKey: "",
    pendingReverseLocation: null,
    reverseGeocodeTimer: null,
    reverseGeocodeRequestToken: 0,
    reverseGeocodeCache: new Map()
  });

  const commandEditorState = Object.seal({
    activeCategory: "ops",
    draft: null
  });

  // ---------------------------------------------------------------------
  // Persistence and dashboard layout
  // ---------------------------------------------------------------------

  function normalizeSettings(candidate) {
    const normalized = { ...DEFAULT_SETTINGS };
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) return normalized;

    for (const [key, defaultValue] of Object.entries(DEFAULT_SETTINGS)) {
      if (typeof candidate[key] === typeof defaultValue) normalized[key] = candidate[key];
    }
    normalized.mapMovementThresholdMeters = Math.min(
      APP_CONFIG.map.movementThresholdMaximumMeters,
      Math.max(APP_CONFIG.map.movementThresholdMinimumMeters, Math.round(normalized.mapMovementThresholdMeters))
    );
    normalized.mapZoom = Math.min(
      APP_CONFIG.map.zoomMaximum,
      Math.max(APP_CONFIG.map.zoomMinimum, Math.round(normalized.mapZoom))
    );
    normalized.mapMinimumRefreshIntervalSeconds = Math.min(
      APP_CONFIG.map.refreshIntervalMaximumSeconds,
      Math.max(APP_CONFIG.map.refreshIntervalMinimumSeconds, Math.round(normalized.mapMinimumRefreshIntervalSeconds))
    );
    return normalized;
  }

  function loadSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem(APP_CONFIG.storageKeys.settings) || "null");
      return normalizeSettings(saved);
    } catch (_) {
      return { ...DEFAULT_SETTINGS };
    }
  }

  function saveSettings() {
    try {
      localStorage.setItem(APP_CONFIG.storageKeys.settings, JSON.stringify(settings));
    } catch (_) {
      // Some file:// and privacy modes do not expose persistent storage.
    }
  }

  function cloneCommandConfiguration(source = DEFAULT_COMMANDS) {
    return Object.fromEntries(
      COMMAND_CATEGORIES.map(category => [
        category,
        source[category].map(command => ({ ...command }))
      ])
    );
  }

  function createCommandId(category) {
    const uniquePart = globalThis.crypto?.randomUUID?.()
      || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    return `${category}-${uniquePart}`;
  }

  function normalizeCommandConfiguration(candidate) {
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
      return cloneCommandConfiguration();
    }

    const normalized = {};
    const usedIds = new Set();
    const usedTriggers = new Set();

    for (const category of COMMAND_CATEGORIES) {
      const sourceCommands = Array.isArray(candidate[category])
        ? candidate[category]
        : DEFAULT_COMMANDS[category];
      normalized[category] = [];

      for (const sourceCommand of sourceCommands) {
        if (!sourceCommand || typeof sourceCommand !== "object" || Array.isArray(sourceCommand)) continue;

        const name = typeof sourceCommand.name === "string" ? sourceCommand.name.trim().slice(0, 60) : "";
        const description = typeof sourceCommand.description === "string" ? sourceCommand.description.trim().slice(0, 120) : "";
        const trigger = typeof sourceCommand.trigger === "string" ? sourceCommand.trigger.trim() : "";
        if (!name || !description || Array.from(trigger).length !== 1 || usedTriggers.has(trigger)) continue;

        const requestedId = typeof sourceCommand.id === "string" && /^[a-zA-Z0-9_-]{1,100}$/.test(sourceCommand.id)
          ? sourceCommand.id
          : createCommandId(category);
        const id = usedIds.has(requestedId) ? createCommandId(category) : requestedId;
        const defaultCommand = DEFAULT_COMMANDS[category].find(command => command.id === id);
        const fallbackIcon = category === "ops" ? "icon-mission" : "icon-test";
        const fallbackTone = category === "ops" ? "blue" : "violet";

        normalized[category].push({
          id,
          name,
          description,
          trigger,
          icon: COMMAND_ICON_IDS.has(sourceCommand.icon) ? sourceCommand.icon : (defaultCommand?.icon || fallbackIcon),
          tone: COMMAND_TONES.has(sourceCommand.tone) ? sourceCommand.tone : (defaultCommand?.tone || fallbackTone),
          caution: Boolean(defaultCommand?.caution),
          confirm: defaultCommand?.confirm || ""
        });
        usedIds.add(id);
        usedTriggers.add(trigger);
      }
    }

    return normalized;
  }

  function loadCommandConfiguration() {
    try {
      const saved = JSON.parse(localStorage.getItem(APP_CONFIG.storageKeys.commands) || "null");
      return saved ? normalizeCommandConfiguration(saved) : cloneCommandConfiguration();
    } catch (_) {
      return cloneCommandConfiguration();
    }
  }

  function saveCommandConfiguration() {
    try {
      localStorage.setItem(APP_CONFIG.storageKeys.commands, JSON.stringify(commandConfiguration));
    } catch (_) {
      // Custom commands remain active for this page session.
    }
  }

  function savedSidebarCollapsed() {
    try {
      return localStorage.getItem(APP_CONFIG.storageKeys.sidebarCollapsed) === "1";
    } catch (_) {
      return false;
    }
  }

  function setSidebarCollapsed(collapsed, persist = true) {
    elements.dashboardShell.classList.toggle("sidebar-collapsed", collapsed);
    elements.sidebarToggleBtn.setAttribute("aria-expanded", String(!collapsed));
    elements.sidebarToggleBtn.setAttribute("aria-label", collapsed ? "Expand command menu" : "Collapse command menu");
    elements.sidebarToggleBtn.title = collapsed ? "Expand menu" : "Collapse menu";
    if (!persist) return;
    try {
      localStorage.setItem(APP_CONFIG.storageKeys.sidebarCollapsed, collapsed ? "1" : "0");
    } catch (_) {
      // Layout preference remains active for this page session.
    }
  }

  function setMobileSidebarOpen(open) {
    elements.dashboardShell.classList.toggle("sidebar-open", open);
    elements.mobileSidebarBtn.setAttribute("aria-expanded", String(open));
    if (open) {
      elements.dashboardShell.classList.remove("dock-open");
      elements.dockToggleBtn.setAttribute("aria-expanded", "false");
    }
  }

  function setDockOpen(open) {
    elements.dashboardShell.classList.toggle("dock-open", open);
    elements.dockToggleBtn.setAttribute("aria-expanded", String(open));
    if (open) {
      elements.dashboardShell.classList.remove("sidebar-open");
      elements.mobileSidebarBtn.setAttribute("aria-expanded", "false");
    }
  }

  function closeOverlayPanels() {
    setMobileSidebarOpen(false);
    setDockOpen(false);
  }

  function initializeDashboardState() {
    setSidebarCollapsed(savedSidebarCollapsed(), false);
    setMobileSidebarOpen(false);
    setDockOpen(false);
  }

  function showNotice(message) {
    elements.supportNotice.textContent = message;
    elements.supportNotice.classList.toggle("visible", Boolean(message));
  }

  // ---------------------------------------------------------------------
  // Quick command rendering and customisation
  // ---------------------------------------------------------------------

  function createCommandIcon(iconId) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    use.setAttribute("href", `#${iconId}`);
    svg.appendChild(use);
    return svg;
  }

  function createQuickCommandButton(command) {
    const button = document.createElement("button");
    button.className = `command-button${command.caution ? " command-caution" : ""}`;
    button.type = "button";
    button.dataset.command = command.trigger;
    button.dataset.commandId = command.id;
    if (command.confirm) button.dataset.confirm = command.confirm;
    button.disabled = !serialState.port;
    button.title = `${command.name} (${command.trigger})`;
    button.setAttribute("aria-label", `${command.name}, command ${command.trigger}`);

    const label = document.createElement("span");
    label.className = "command-label";

    const icon = document.createElement("span");
    icon.className = `command-icon command-icon-${command.tone}`;
    icon.setAttribute("aria-hidden", "true");
    icon.appendChild(createCommandIcon(command.icon));

    const copy = document.createElement("span");
    copy.className = "command-copy";
    copy.append(command.name);

    const description = document.createElement("span");
    description.className = "command-description";
    description.textContent = command.description;
    copy.appendChild(description);

    const trigger = document.createElement("kbd");
    trigger.textContent = command.trigger;
    label.append(icon, copy);
    button.append(label, trigger);
    return button;
  }

  function renderQuickCommandCategory(category) {
    const list = elements.commandLists[category];
    const commands = commandConfiguration[category];
    const fragment = document.createDocumentFragment();

    if (!commands.length) {
      const empty = document.createElement("div");
      empty.className = "sidebar-command-empty";
      empty.textContent = `No ${COMMAND_CATEGORY_LABELS[category]} commands configured.`;
      fragment.appendChild(empty);
    } else {
      for (const command of commands) fragment.appendChild(createQuickCommandButton(command));
    }

    list.replaceChildren(fragment);
  }

  function renderQuickCommands() {
    for (const category of COMMAND_CATEGORIES) renderQuickCommandCategory(category);
  }

  function createCommandEditorField(labelText, fieldName, command, className, maxLength) {
    const label = document.createElement("label");
    label.className = `command-editor-field ${className}`;

    const labelCopy = document.createElement("span");
    labelCopy.textContent = labelText;

    const input = document.createElement("input");
    input.type = "text";
    input.value = command[fieldName];
    input.maxLength = maxLength;
    input.autocomplete = "off";
    input.dataset.commandEditorField = fieldName;
    input.dataset.commandId = command.id;
    input.dataset.commandCategory = command.category;
    input.placeholder = fieldName === "trigger" ? "a" : fieldName === "name" ? "Command name" : "What this command does";
    if (fieldName === "trigger") {
      input.inputMode = "text";
      input.setAttribute("aria-label", `Trigger for ${command.name || "new command"}`);
    }

    label.append(labelCopy, input);
    return label;
  }

  function createCommandEditorRow(category, command) {
    const editorCommand = { ...command, category };
    const row = document.createElement("div");
    row.className = "command-editor-row";
    row.dataset.commandId = command.id;
    row.dataset.commandCategory = category;

    row.appendChild(createCommandEditorField("Command name", "name", editorCommand, "command-editor-name", 60));
    row.appendChild(createCommandEditorField("Description", "description", editorCommand, "command-editor-description", 120));
    row.appendChild(createCommandEditorField("Trigger", "trigger", editorCommand, "command-editor-trigger", 1));

    const removeButton = document.createElement("button");
    removeButton.className = "icon-button command-editor-remove";
    removeButton.type = "button";
    removeButton.dataset.removeCommand = command.id;
    removeButton.dataset.commandCategory = category;
    removeButton.title = `Remove ${command.name || "command"}`;
    removeButton.setAttribute("aria-label", `Remove ${command.name || "command"}`);
    removeButton.appendChild(createCommandIcon("icon-close"));
    row.appendChild(removeButton);
    return row;
  }

  function renderCommandEditorCategory(category) {
    const commands = commandEditorState.draft?.[category] || [];
    const fragment = document.createDocumentFragment();

    if (!commands.length) {
      const empty = document.createElement("div");
      empty.className = "command-editor-empty";
      empty.textContent = `No ${COMMAND_CATEGORY_LABELS[category]} commands. Select Add command to create one.`;
      fragment.appendChild(empty);
    } else {
      for (const command of commands) fragment.appendChild(createCommandEditorRow(category, command));
    }

    elements.commandEditorLists[category].replaceChildren(fragment);
    const count = commands.length;
    elements.commandEditorSummaries[category].textContent = `${count} ${COMMAND_CATEGORY_LABELS[category]} ${count === 1 ? "command" : "commands"}`;
  }

  function renderAllCommandEditors() {
    for (const category of COMMAND_CATEGORIES) renderCommandEditorCategory(category);
  }

  function showCommandSettingsNotice(message = "", kind = "error") {
    elements.commandSettingsNotice.textContent = message;
    elements.commandSettingsNotice.hidden = !message;
    elements.commandSettingsNotice.classList.toggle("info", Boolean(message) && kind === "info");
  }

  function activateCommandSettingsCategory(category) {
    if (!COMMAND_CATEGORIES.includes(category)) return;
    commandEditorState.activeCategory = category;
    activateTabs(
      elements.commandSettingsTabs,
      elements.commandSettingsPanels,
      COMMAND_EDITOR_PANEL_IDS[category],
      "commandSettingsTab"
    );
  }

  function openCommandSettings(category) {
    commandEditorState.draft = cloneCommandConfiguration(commandConfiguration);
    showCommandSettingsNotice();
    renderAllCommandEditors();
    activateCommandSettingsCategory(category);
    if (isMobileLayout()) setMobileSidebarOpen(false);
    elements.commandSettingsDialog.showModal();
  }

  function addCommandToDraft(category) {
    if (!commandEditorState.draft || !COMMAND_CATEGORIES.includes(category)) return;
    const command = {
      id: createCommandId(category),
      name: "",
      description: "",
      trigger: "",
      icon: category === "ops" ? "icon-mission" : "icon-test",
      tone: category === "ops" ? "blue" : "violet",
      caution: false,
      confirm: ""
    };
    commandEditorState.draft[category].push(command);
    showCommandSettingsNotice();
    renderCommandEditorCategory(category);

    const rows = elements.commandEditorLists[category].querySelectorAll(".command-editor-row");
    rows[rows.length - 1]?.querySelector('[data-command-editor-field="name"]')?.focus();
  }

  function removeCommandFromDraft(category, commandId) {
    if (!commandEditorState.draft || !COMMAND_CATEGORIES.includes(category)) return;
    commandEditorState.draft[category] = commandEditorState.draft[category]
      .filter(command => command.id !== commandId);
    showCommandSettingsNotice();
    renderCommandEditorCategory(category);
  }

  function updateCommandDraftField(input) {
    const category = input.dataset.commandCategory;
    const commandId = input.dataset.commandId;
    const field = input.dataset.commandEditorField;
    const command = commandEditorState.draft?.[category]?.find(item => item.id === commandId);
    if (!command || !["name", "description", "trigger"].includes(field)) return;
    command[field] = input.value;
    input.closest(".command-editor-row")?.classList.remove("invalid");
    showCommandSettingsNotice();
  }

  function validateCommandDraft() {
    const usedTriggers = new Map();
    const configuration = cloneCommandConfiguration(commandEditorState.draft);

    for (const category of COMMAND_CATEGORIES) {
      for (const command of configuration[category]) {
        command.name = command.name.trim();
        command.description = command.description.trim();
        command.trigger = command.trigger.trim();

        if (!command.name) {
          return { error: "Enter a name for every command.", category, commandId: command.id, field: "name" };
        }
        if (!command.description) {
          return { error: `Enter a description for ${command.name}.`, category, commandId: command.id, field: "description" };
        }
        if (Array.from(command.trigger).length !== 1 || /\s/.test(command.trigger)) {
          return { error: `Enter exactly one visible trigger character for ${command.name}.`, category, commandId: command.id, field: "trigger" };
        }
        if (usedTriggers.has(command.trigger)) {
          return {
            error: `Trigger ${command.trigger} is already assigned to ${usedTriggers.get(command.trigger)}. Choose a unique character.`,
            category,
            commandId: command.id,
            field: "trigger"
          };
        }
        usedTriggers.set(command.trigger, command.name);
      }
    }

    return { configuration };
  }

  function focusInvalidCommand(validation) {
    activateCommandSettingsCategory(validation.category);
    const rows = Array.from(elements.commandEditorLists[validation.category].querySelectorAll(".command-editor-row"));
    const row = rows.find(candidate => candidate.dataset.commandId === validation.commandId);
    row?.classList.add("invalid");
    row?.querySelector(`[data-command-editor-field="${validation.field}"]`)?.focus();
  }

  function restoreCurrentCommandDefaults() {
    const category = commandEditorState.activeCategory;
    if (!commandEditorState.draft || !COMMAND_CATEGORIES.includes(category)) return;
    commandEditorState.draft[category] = DEFAULT_COMMANDS[category].map(command => ({ ...command }));
    renderCommandEditorCategory(category);
    showCommandSettingsNotice(
      `${COMMAND_CATEGORY_LABELS[category]} command defaults restored in the editor. Select Save commands to apply them.`,
      "info"
    );
  }

  // ---------------------------------------------------------------------
  // Terminal rendering and line-oriented serial protocol
  // ---------------------------------------------------------------------

  function formatTimestamp(date = new Date()) {
    const hours = String(date.getHours()).padStart(2, "0");
    const minutes = String(date.getMinutes()).padStart(2, "0");
    const seconds = String(date.getSeconds()).padStart(2, "0");
    const milliseconds = String(date.getMilliseconds()).padStart(3, "0");
    const base = `${hours}:${minutes}:${seconds}`;
    return settings.timestampFormat === "seconds" ? base : `${base}.${milliseconds}`;
  }

  function formatCompactTimestamp(date = new Date()) {
    const minutes = String(date.getMinutes()).padStart(2, "0");
    const seconds = String(date.getSeconds()).padStart(2, "0");
    const milliseconds = String(date.getMilliseconds()).padStart(3, "0");
    return settings.timestampFormat === "seconds" ? `${minutes}:${seconds}` : `${seconds}.${milliseconds}`;
  }

  function updateTimestampElement(element, timestamp) {
    const fullTimestamp = formatTimestamp(timestamp);
    const compactTimestamp = formatCompactTimestamp(timestamp);

    const full = document.createElement("span");
    full.className = "terminal-time-full";
    full.textContent = fullTimestamp;

    const compact = document.createElement("span");
    compact.className = "terminal-time-compact";
    compact.textContent = compactTimestamp;

    element.replaceChildren(full, compact);
    element.dataset.tooltip = fullTimestamp;
    element.setAttribute("aria-label", fullTimestamp);
  }

  function classifyLine(text, direction) {
    if (direction === "TX") return "line-tx";

    const normalized = text.trim().toUpperCase();
    if (normalized.startsWith("NAK") || normalized.includes("UNKNOWN COMMAND")) return "line-nak";
    if (normalized.startsWith("ACK")) return "line-ack";
    if (normalized.startsWith("SYSTEM:") || normalized.startsWith("INFO")) return "line-system";
    if (normalized.startsWith("ERROR") || normalized.startsWith("ERR")) return "line-error";
    return "line-rx";
  }

  function terminalDisplayText(text, direction) {
    if (settings.displayMode !== "hex" || direction !== "RX") return text;
    return Array.from(new TextEncoder().encode(text), byte => byte.toString(16).padStart(2, "0").toUpperCase()).join(" ");
  }

  function appendTerminal(text, direction = "RX", timestamp = new Date(), record = true) {
    const safeText = String(text).replaceAll("\u0000", "");
    if (!safeText.length) return;

    if (elements.terminalPlaceholder?.isConnected) {
      elements.terminalPlaceholder.remove();
    }

    const row = document.createElement("div");
    row.className = `terminal-line ${classifyLine(safeText, direction)}`;
    row.dataset.timestamp = timestamp.toISOString();
    row.dataset.rawText = safeText;
    row.dataset.direction = direction;

    const time = document.createElement("span");
    time.className = "terminal-time";
    updateTimestampElement(time, timestamp);

    const label = document.createElement("span");
    label.className = "terminal-direction";
    label.textContent = direction;

    const content = document.createElement("span");
    content.className = "terminal-text";
    content.textContent = terminalDisplayText(safeText, direction);

    row.append(time, label, content);
    elements.terminal.appendChild(row);
    terminalState.lineCount += 1;

    while (settings.maxTerminalLines > 0 && terminalState.lineCount > settings.maxTerminalLines && elements.terminal.firstElementChild) {
      elements.terminal.firstElementChild.remove();
      terminalState.lineCount -= 1;
    }

    if (record) {
      terminalState.logEntries.push({
        time: timestamp.toISOString(),
        direction,
        text: safeText
      });
      if (terminalState.logEntries.length > APP_CONFIG.terminal.maxLogEntries) {
        terminalState.logEntries.shift();
      }
    }

    if (settings.autoScroll) {
      elements.terminal.scrollTop = elements.terminal.scrollHeight;
    }

    if (direction === "RX") parseTelemetry(safeText);
  }

  function consumeIncomingText(chunk) {
    terminalState.pendingText += chunk;

    if (settings.receiveNewline === "auto") {
      const lines = terminalState.pendingText.split(/\r\n|\n|\r/);
      terminalState.pendingText = lines.pop() ?? "";
      for (const line of lines) appendTerminal(line, "RX");
      return;
    }

    const separator = NEWLINE_SEQUENCES[settings.receiveNewline] || NEWLINE_SEQUENCES.crlf;
    let separatorIndex = terminalState.pendingText.indexOf(separator);
    while (separatorIndex >= 0) {
      let line = terminalState.pendingText.slice(0, separatorIndex);
      terminalState.pendingText = terminalState.pendingText.slice(separatorIndex + separator.length);
      if (settings.receiveNewline === "lf") line = line.replace(/\r$/, "");
      if (settings.receiveNewline === "cr") {
        terminalState.pendingText = terminalState.pendingText.replace(/^\n/, "");
      }
      appendTerminal(line, "RX");
      separatorIndex = terminalState.pendingText.indexOf(separator);
    }
  }

  function flushPendingText() {
    if (!terminalState.pendingText) return;
    appendTerminal(terminalState.pendingText, "RX");
    terminalState.pendingText = "";
  }

  function applyTerminalSettings() {
    elements.terminal.style.fontSize = `${settings.fontSize}px`;
    elements.terminal.style.fontWeight = settings.fontStyle === "bold" ? "700" : "400";
    elements.terminal.classList.toggle("no-timestamps", !settings.showTimestamps);

    for (const row of elements.terminal.querySelectorAll(".terminal-line")) {
      const timestamp = new Date(row.dataset.timestamp);
      const time = row.querySelector(".terminal-time");
      const content = row.querySelector(".terminal-text");
      if (time && !Number.isNaN(timestamp.valueOf())) updateTimestampElement(time, timestamp);
      if (content) content.textContent = terminalDisplayText(row.dataset.rawText || "", row.dataset.direction || "RX");
    }

    if (settings.autoScroll) elements.terminal.scrollTop = elements.terminal.scrollHeight;
  }

  function delay(milliseconds) {
    return new Promise(resolve => window.setTimeout(resolve, milliseconds));
  }

  function resolvedTransmitSuffix() {
    let suffix = settings.transmitSuffix;
    if (suffix === "same") suffix = settings.receiveNewline === "auto" ? "crlf" : settings.receiveNewline;
    return NEWLINE_SEQUENCES[suffix] ?? NEWLINE_SEQUENCES.crlf;
  }

  function transmitSuffixLabel() {
    const suffix = resolvedTransmitSuffix();
    return suffix === "\r\n" ? "CR+LF" : suffix === "\n" ? "LF" : suffix === "\r" ? "CR" : "no suffix";
  }

  function setTextWithTooltip(element, value) {
    const text = String(value ?? "--");
    element.textContent = text;
    element.title = text;
  }

  function setMetric(element, value, state = "") {
    setTextWithTooltip(element, value);
    element.classList.remove("good", "warn", "bad");
    if (state) element.classList.add(state);
  }

  // ---------------------------------------------------------------------
  // Telemetry parsing, map refresh throttling, and reverse geocoding
  // ---------------------------------------------------------------------

  /** Returns the great-circle distance between two WGS84 coordinates. */
  function distanceBetweenCoordinates(latitudeA, longitudeA, latitudeB, longitudeB) {
    const toRadians = degrees => degrees * Math.PI / 180;
    const latitudeDelta = toRadians(latitudeB - latitudeA);
    const longitudeDelta = toRadians(longitudeB - longitudeA);
    const startLatitude = toRadians(latitudeA);
    const endLatitude = toRadians(latitudeB);
    const haversine = Math.sin(latitudeDelta / 2) ** 2
      + Math.cos(startLatitude) * Math.cos(endLatitude) * Math.sin(longitudeDelta / 2) ** 2;
    return 2 * APP_CONFIG.map.earthRadiusMeters * Math.asin(Math.min(1, Math.sqrt(haversine)));
  }

  function formatReverseAddress(result) {
    const address = result && result.address ? result.address : {};
    const street = [address.house_number, address.road || address.pedestrian || address.path]
      .filter(Boolean)
      .join(" ");
    const locality = address.neighbourhood || address.suburb || address.quarter || address.city_district;
    const city = address.city || address.town || address.village || address.municipality;
    const parts = [street, locality, city, address.state, address.postcode, address.country]
      .filter(Boolean)
      .filter((part, index, values) => values.indexOf(part) === index);
    return parts.join(", ") || result.display_name || "No nearby named address found.";
  }

  function cacheReverseAddress(locationKey, addressText) {
    mapState.reverseGeocodeCache.set(locationKey, addressText);
    if (mapState.reverseGeocodeCache.size > APP_CONFIG.map.reverseGeocodeCacheLimit) {
      mapState.reverseGeocodeCache.delete(mapState.reverseGeocodeCache.keys().next().value);
    }
  }

  async function performReverseGeocode() {
    mapState.reverseGeocodeTimer = null;
    if (!mapState.pendingReverseLocation) return;

    const { latitude, longitude, locationKey } = mapState.pendingReverseLocation;
    mapState.pendingReverseLocation = null;
    const cachedAddress = mapState.reverseGeocodeCache.get(locationKey);
    if (cachedAddress) {
      if (locationKey === mapState.currentReverseGeocodeKey) setTextWithTooltip(elements.mapAddress, cachedAddress);
      return;
    }

    mapState.lastReverseGeocodeAt = Date.now();
    mapState.lastReverseGeocodeKey = locationKey;
    const requestToken = ++mapState.reverseGeocodeRequestToken;
    if (locationKey === mapState.currentReverseGeocodeKey) {
      setTextWithTooltip(elements.mapAddress, "Resolving approximate address…");
    }

    const url = new URL(APP_CONFIG.map.reverseGeocoderEndpoint);
    url.search = new URLSearchParams({
      format: "jsonv2",
      lat: String(latitude),
      lon: String(longitude),
      zoom: "18",
      addressdetails: "1",
      layer: "address",
      "accept-language": "en"
    }).toString();

    try {
      const response = await fetch(url, {
        headers: { Accept: "application/json" },
        credentials: "omit",
        referrerPolicy: "strict-origin-when-cross-origin"
      });
      if (!response.ok) throw new Error(`Address lookup returned HTTP ${response.status}`);
      const result = await response.json();
      const addressText = formatReverseAddress(result);
      cacheReverseAddress(locationKey, addressText);
      if (requestToken === mapState.reverseGeocodeRequestToken && locationKey === mapState.currentReverseGeocodeKey) {
        setTextWithTooltip(elements.mapAddress, addressText);
      }
    } catch (error) {
      const fallback = "Address lookup unavailable. Coordinates remain valid.";
      cacheReverseAddress(locationKey, fallback);
      if (requestToken === mapState.reverseGeocodeRequestToken && locationKey === mapState.currentReverseGeocodeKey) {
        setTextWithTooltip(elements.mapAddress, fallback);
      }
      console.warn("Reverse geocoding failed:", error);
    }
  }

  function scheduleReverseGeocode(latitude, longitude) {
    const locationKey = `${Number(latitude).toFixed(4)},${Number(longitude).toFixed(4)}`;
    mapState.currentReverseGeocodeKey = locationKey;

    const cachedAddress = mapState.reverseGeocodeCache.get(locationKey);
    if (cachedAddress) {
      setTextWithTooltip(elements.mapAddress, cachedAddress);
      return;
    }

    setTextWithTooltip(elements.mapAddress, "Resolving approximate address…");
    if (locationKey === mapState.lastReverseGeocodeKey && !mapState.pendingReverseLocation) return;
    mapState.pendingReverseLocation = { latitude, longitude, locationKey };

    const elapsed = Date.now() - mapState.lastReverseGeocodeAt;
    if (!mapState.lastReverseGeocodeAt || elapsed >= APP_CONFIG.map.reverseGeocodeMinimumIntervalMs) {
      if (mapState.reverseGeocodeTimer) window.clearTimeout(mapState.reverseGeocodeTimer);
      performReverseGeocode();
    } else if (!mapState.reverseGeocodeTimer) {
      mapState.reverseGeocodeTimer = window.setTimeout(
        performReverseGeocode,
        APP_CONFIG.map.reverseGeocodeMinimumIntervalMs - elapsed
      );
    }
  }

  function mapRefreshIntervalMs() {
    return settings.mapMinimumRefreshIntervalSeconds * 1000;
  }

  function renderMapFrame(latitude, longitude) {
    const query = encodeURIComponent(`${latitude},${longitude}`);
    elements.mapFrame.src = `https://maps.google.com/maps?q=${query}&z=${settings.mapZoom}&t=k&output=embed`;
    elements.mapFrame.hidden = false;
    elements.mapPlaceholder.hidden = true;
  }

  function renderPendingMapLocation() {
    mapState.mapUpdateTimer = null;
    if (!mapState.pendingMapLocation) return;

    const { latitude, longitude, locationKey } = mapState.pendingMapLocation;
    mapState.pendingMapLocation = null;
    if (locationKey === mapState.lastLocationKey) return;

    renderMapFrame(latitude, longitude);
    mapState.lastLocationKey = locationKey;
    mapState.lastLatitude = Number(latitude);
    mapState.lastLongitude = Number(longitude);
    mapState.lastMapUpdateAt = Date.now();
    scheduleReverseGeocode(mapState.lastLatitude, mapState.lastLongitude);
  }

  function schedulePendingMapRefresh() {
    if (!mapState.pendingMapLocation) return;
    if (mapState.mapUpdateTimer) window.clearTimeout(mapState.mapUpdateTimer);

    const elapsed = Date.now() - mapState.lastMapUpdateAt;
    const remainingDelay = Math.max(0, mapRefreshIntervalMs() - elapsed);
    if (!mapState.lastMapUpdateAt || remainingDelay === 0) {
      renderPendingMapLocation();
    } else {
      mapState.mapUpdateTimer = window.setTimeout(renderPendingMapLocation, remainingDelay);
    }
  }

  function clearPendingMapRefresh() {
    mapState.pendingMapLocation = null;
    if (mapState.mapUpdateTimer) window.clearTimeout(mapState.mapUpdateTimer);
    mapState.mapUpdateTimer = null;
  }

  function pendingMapLocationMeetsThreshold() {
    if (!mapState.pendingMapLocation) return false;
    if (mapState.lastLatitude === null || mapState.lastLongitude === null) return true;

    const { latitude, longitude } = mapState.pendingMapLocation;
    return distanceBetweenCoordinates(
      mapState.lastLatitude,
      mapState.lastLongitude,
      latitude,
      longitude
    ) >= settings.mapMovementThresholdMeters;
  }

  /**
   * Updates coordinates immediately, but refreshes the embedded map only
   * after meaningful movement and the configured minimum interval.
   */
  function updateSatelliteMap(latitudeValue, longitudeValue) {
    const latitude = Number(latitudeValue);
    const longitude = Number(longitudeValue);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return;
    if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return;

    const latitudeText = latitude.toFixed(6);
    const longitudeText = longitude.toFixed(6);
    const locationKey = `${latitudeText},${longitudeText}`;
    const mapsQuery = encodeURIComponent(`${latitudeText},${longitudeText}`);

    setTextWithTooltip(elements.mapCoordinates, `LAT ${latitudeText}  LON ${longitudeText}`);
    elements.openMapLink.href = `https://www.google.com/maps/search/?api=1&query=${mapsQuery}`;
    elements.openMapLink.setAttribute("aria-disabled", "false");
    setTextWithTooltip(elements.mapStatus, "GPS position");
    elements.mapStatus.classList.add("connected");

    const movementMeters = mapState.lastLatitude === null || mapState.lastLongitude === null
      ? Number.POSITIVE_INFINITY
      : distanceBetweenCoordinates(mapState.lastLatitude, mapState.lastLongitude, latitude, longitude);
    if (movementMeters < settings.mapMovementThresholdMeters) {
      clearPendingMapRefresh();
      return;
    }

    mapState.pendingMapLocation = { latitude, longitude, locationKey };
    schedulePendingMapRefresh();
  }

  function resetSatelliteMap() {
    if (mapState.mapUpdateTimer) window.clearTimeout(mapState.mapUpdateTimer);
    if (mapState.reverseGeocodeTimer) window.clearTimeout(mapState.reverseGeocodeTimer);
    mapState.mapUpdateTimer = null;
    mapState.reverseGeocodeTimer = null;
    mapState.pendingMapLocation = null;
    mapState.pendingReverseLocation = null;
    mapState.lastLocationKey = "";
    mapState.lastLatitude = null;
    mapState.lastLongitude = null;
    mapState.lastMapUpdateAt = 0;
    mapState.lastReverseGeocodeAt = 0;
    mapState.lastReverseGeocodeKey = "";
    mapState.currentReverseGeocodeKey = "";
    mapState.reverseGeocodeRequestToken += 1;
    elements.mapFrame.removeAttribute("src");
    elements.mapFrame.hidden = true;
    elements.mapPlaceholder.hidden = false;
    setTextWithTooltip(elements.mapStatus, "Waiting for GPS");
    elements.mapStatus.classList.remove("connected");
    setTextWithTooltip(elements.mapCoordinates, "LAT --   LON --");
    setTextWithTooltip(elements.mapAddress, "Waiting for GPS coordinates.");
    elements.openMapLink.href = "#";
    elements.openMapLink.setAttribute("aria-disabled", "true");
  }

  /**
   * Converts a firmware TEL line into a normalized key/value record.
   * Unknown fields are retained so later widgets can consume them without
   * changing the protocol parser.
   */
  function extractTelemetryFields(rawLine) {
    const telIndex = rawLine.indexOf("TEL,");
    if (telIndex < 0) return null;

    const telemetry = rawLine.slice(telIndex).trim();
    const fields = {};
    for (const token of telemetry.split(",").slice(1)) {
      const separator = token.indexOf("=");
      if (separator <= 0) continue;
      const key = token.slice(0, separator).trim().toUpperCase();
      const value = token.slice(separator + 1).trim();
      fields[key] = value;
    }
    return fields;
  }

  function updateTelemetryPacketSummary() {
    const { packetCount } = telemetryState;
    elements.packetSummary.textContent = `${packetCount} ${packetCount === 1 ? "packet" : "packets"}`;
    elements.packetSummary.title = `Total telemetry packets received: ${packetCount}`;
  }

  function batteryStateForVoltage(voltage) {
    if (!Number.isFinite(voltage)) return "";
    if (voltage >= 3.7) return "good";
    if (voltage >= 3.4) return "warn";
    return "bad";
  }

  function parseTelemetry(rawLine) {
    const fields = extractTelemetryFields(rawLine);
    if (!fields) return;

    telemetryState.packetCount += 1;
    updateTelemetryPacketSummary();

    if (fields.BAT !== undefined) {
      const battery = Number(fields.BAT);
      const batteryLabel = Number.isFinite(battery) ? `${battery.toFixed(2)} V` : fields.BAT;
      setMetric(elements.metricBattery, batteryLabel, batteryStateForVoltage(battery));
    }

    if (fields.PWR !== undefined) {
      setMetric(elements.metricPower, fields.PWR, fields.PWR.toUpperCase() === "NORMAL" ? "good" : "warn");
    }

    if (fields.GPS !== undefined) {
      setMetric(elements.metricGps, fields.GPS, fields.GPS.toUpperCase() === "FIX" ? "good" : "warn");
    }

    if (fields.NSAT !== undefined) setMetric(elements.metricSatellites, fields.NSAT);
    if (fields.LAT !== undefined) setMetric(elements.metricLatitude, fields.LAT);
    if (fields.LON !== undefined) setMetric(elements.metricLongitude, fields.LON);
    if (fields.LAT !== undefined && fields.LON !== undefined) updateSatelliteMap(fields.LAT, fields.LON);
    if (fields.ALT !== undefined) setMetric(elements.metricAltitude, `${fields.ALT} m`);
    if (fields.N !== undefined) setMetric(elements.metricCycle, fields.N);
  }

  function resetTelemetry() {
    telemetryState.packetCount = 0;
    updateTelemetryPacketSummary();
    for (const metric of telemetryMetricElements) setMetric(metric, "--");
    resetSatelliteMap();
  }

  // ---------------------------------------------------------------------
  // Settings form and reusable tab behavior
  // ---------------------------------------------------------------------

  function populateSettingFields(fields, source) {
    for (const [key, field] of Object.entries(fields)) {
      if (field.type === "checkbox") field.checked = Boolean(source[key]);
      else field.value = String(source[key]);
    }
  }

  function populateConnectionSettingsForm(source = settings) {
    populateSettingFields(connectionSettingFields, source);
  }

  function updateMapSettingOutputs() {
    elements.settingMapMovementThresholdValue.value = `${elements.settingFields.mapMovementThresholdMeters.value} m`;
    elements.settingMapZoomValue.value = elements.settingFields.mapZoom.value;
    elements.settingMapMinimumRefreshIntervalValue.value = `${elements.settingFields.mapMinimumRefreshIntervalSeconds.value} s`;
  }

  function populateMapSettingsForm(source = settings) {
    populateSettingFields(mapSettingFields, source);
    updateMapSettingOutputs();
  }

  function readSettingFields(form, fields) {
    if (!form.reportValidity()) return null;

    const values = {};

    for (const [key, field] of Object.entries(fields)) {
      if (field.type === "checkbox") values[key] = field.checked;
      else if (NUMERIC_SETTING_KEYS.has(key)) values[key] = Number(field.value);
      else values[key] = field.value;
    }
    return values;
  }

  function updateMapRefreshSummary() {
    const threshold = settings.mapMovementThresholdMeters;
    const interval = settings.mapMinimumRefreshIntervalSeconds;
    setTextWithTooltip(elements.mapRefreshSummary, `Satellite view • refreshes after ${threshold} m movement`);
    elements.mapRefreshSummary.title = `Movement threshold: ${threshold} m; minimum refresh interval: ${interval} s; zoom: ${settings.mapZoom}`;
  }

  function activateTabs(buttons, panels, targetId, dataKey) {
    for (const button of buttons) {
      const active = button.dataset[dataKey] === targetId;
      button.classList.toggle("active", active);
      button.setAttribute("aria-selected", String(active));
    }
    for (const panel of panels) {
      const active = panel.id === targetId;
      panel.classList.toggle("active", active);
      panel.hidden = !active;
    }
  }

  function serialSettingsSignature(source) {
    return [
      source.baudRate, source.dataBits, source.stopBits, source.parity,
      source.flowControl, source.serialBuffer, source.charset
    ].join("|");
  }

  function openSettings() {
    populateConnectionSettingsForm();
    activateTabs(elements.settingsTabs, elements.settingsPanels, "serialSettings", "settingsTab");
    elements.dialogControlStatus.textContent = serialState.port
      ? "Select Refresh control lines to read CTS / DCD / DSR / RI."
      : "Connect to read CTS / DCD / DSR / RI.";
    elements.settingsDialog.showModal();
  }

  function openMapSettings() {
    populateMapSettingsForm();
    elements.mapSettingsDialog.showModal();
  }

  // ---------------------------------------------------------------------
  // Browser integrations and serial control signals
  // ---------------------------------------------------------------------

  async function updateControlSignals(forceDialog = false) {
    const showInCard = settings.showControlLines;
    elements.controlLineStatus.hidden = !showInCard;

    if (!serialState.port || typeof serialState.port.getSignals !== "function") {
      const message = serialState.port
        ? "Control-line status is unavailable for this device."
        : "Connect to read CTS / DCD / DSR / RI.";
      elements.dialogControlStatus.textContent = message;
      if (showInCard) elements.controlLineStatus.textContent = message;
      return;
    }

    if (!showInCard && !forceDialog) return;

    try {
      const signals = await serialState.port.getSignals();
      const value = state => state ? "1" : "0";
      const summary = `CTS=${value(signals.clearToSend)} | DCD=${value(signals.dataCarrierDetect)} | DSR=${value(signals.dataSetReady)} | RI=${value(signals.ringIndicator)}`;
      elements.dialogControlStatus.textContent = summary;
      if (showInCard) elements.controlLineStatus.textContent = summary;
    } catch (error) {
      const message = `Unable to read control lines: ${describeError(error)}`;
      elements.dialogControlStatus.textContent = message;
      if (showInCard) elements.controlLineStatus.textContent = message;
    }
  }

  async function sendBreakSignal() {
    if (!serialState.port || typeof serialState.port.setSignals !== "function") return;
    const duration = Number(elements.settingFields.breakDuration.value) || settings.breakDuration;
    elements.sendBreakBtn.disabled = true;
    try {
      await serialState.port.setSignals({ break: true });
      await delay(duration);
      await serialState.port.setSignals({ break: false });
      appendTerminal(`SYSTEM: BREAK asserted for ${duration} ms.`, "SYS");
    } catch (error) {
      showNotice(`Unable to send BREAK: ${describeError(error)}`);
      try { await serialState.port.setSignals({ break: false }); } catch (_) { /* Best effort. */ }
    } finally {
      elements.sendBreakBtn.disabled = !serialState.port;
    }
  }

  async function requestWakeLockIfNeeded() {
    if (
      !settings.keepScreenAwake
      || !serialState.port
      || document.visibilityState !== "visible"
      || !("wakeLock" in navigator)
      || browserIntegrationState.wakeLock
    ) return;
    try {
      browserIntegrationState.wakeLock = await navigator.wakeLock.request("screen");
      browserIntegrationState.wakeLock.addEventListener("release", () => {
        browserIntegrationState.wakeLock = null;
      });
    } catch (_) {
      browserIntegrationState.wakeLock = null;
    }
  }

  async function releaseWakeLock() {
    if (!browserIntegrationState.wakeLock) return;
    const currentLock = browserIntegrationState.wakeLock;
    browserIntegrationState.wakeLock = null;
    try { await currentLock.release(); } catch (_) { /* Already released. */ }
  }

  async function showConnectionNotificationIfNeeded() {
    if (!settings.connectionNotification || !("Notification" in window)) return;
    try {
      let permission = Notification.permission;
      if (permission === "default") permission = await Notification.requestPermission();
      if (permission === "granted") {
        browserIntegrationState.connectionNotification?.close();
        browserIntegrationState.connectionNotification = new Notification("VyomSAT Alpha connected", {
          body: `Ground station connected at ${settings.baudRate} baud.`
        });
      }
    } catch (_) {
      // Notifications may be blocked on file:// or non-secure origins.
    }
  }

  function closeConnectionNotification() {
    browserIntegrationState.connectionNotification?.close();
    browserIntegrationState.connectionNotification = null;
  }

  function describePort(selectedPort) {
    const info = typeof selectedPort.getInfo === "function" ? selectedPort.getInfo() : {};
    const vendor = info.usbVendorId === undefined
      ? "unknown"
      : `0x${info.usbVendorId.toString(16).padStart(4, "0").toUpperCase()}`;
    const product = info.usbProductId === undefined
      ? "unknown"
      : `0x${info.usbProductId.toString(16).padStart(4, "0").toUpperCase()}`;
    return { vendor, product };
  }

  // ---------------------------------------------------------------------
  // Connection UI and Web Serial transport
  // ---------------------------------------------------------------------

  function setConnectedUi(connected) {
    const fullStatus = connected ? `Connected at ${settings.baudRate} baud` : "Disconnected";
    const compactStatus = connected ? `${settings.baudRate} baud` : "Disconnected";
    elements.connectionPill.classList.toggle("connected", connected);
    elements.connectionText.textContent = fullStatus;
    elements.connectionTextCompact.textContent = compactStatus;
    elements.connectionPill.title = fullStatus;
    elements.connectBtn.hidden = connected;
    elements.disconnectBtn.hidden = !connected;
    elements.connectBtn.disabled = connected;
    elements.disconnectBtn.disabled = !connected;
    elements.connectBtn.title = connected ? "Connected" : "Connect";
    elements.disconnectBtn.title = connected ? "Disconnect" : "Disconnected";
    for (const control of connectionOnlyControls) control.disabled = !connected;
    for (const commandButton of getElements("[data-command]")) commandButton.disabled = !connected;
  }

  function serialOptions() {
    return {
      baudRate: settings.baudRate,
      dataBits: settings.dataBits,
      stopBits: settings.stopBits,
      parity: settings.parity,
      flowControl: settings.flowControl,
      bufferSize: settings.serialBuffer
    };
  }

  function dataFormatLabel() {
    const parity = settings.parity === "none" ? "N" : settings.parity.charAt(0).toUpperCase();
    return `${settings.dataBits}-${parity}-${settings.stopBits}`;
  }

  function resetSerialState() {
    serialState.port = null;
    serialState.reader = null;
    serialState.readTask = null;
    serialState.keepReading = false;
    serialState.isDisconnecting = false;
  }

  /**
   * Acquires and always releases the Web Serial writer lock.
   * Centralizing lock ownership prevents one write path from blocking
   * subsequent commands or parser synchronization.
   */
  async function withSerialWriter(writeOperation) {
    if (!serialState.port?.writable) throw new Error("The serial port is not writable.");
    const writer = serialState.port.writable.getWriter();
    try {
      return await writeOperation(writer);
    } finally {
      writer.releaseLock();
    }
  }

  async function connectSerial() {
    if (!("serial" in navigator)) {
      showNotice("Web Serial is not available in this browser. Open this page in a current version of Google Chrome or Microsoft Edge on a supported device.");
      return;
    }

    if (serialState.port) return;
    elements.connectBtn.disabled = true;
    showNotice("");

    try {
      const selectedPort = await navigator.serial.requestPort();
      await selectedPort.open(serialOptions());
      serialState.port = selectedPort;
      serialState.keepReading = true;
      terminalState.pendingText = "";

      const { vendor, product } = describePort(selectedPort);
      const flowLabel = settings.flowControl === "hardware" ? "hardware flow control" : "no flow control";
      elements.deviceTitle.textContent = "USB serial device connected";
      elements.deviceDetail.textContent = `Vendor ${vendor} | Product ${product} | ${settings.baudRate} baud | ${dataFormatLabel()} | ${flowLabel}`;
      setConnectedUi(true);
      if (settings.connectionMessages) {
        appendTerminal(`SYSTEM: Ground station connection opened at ${settings.baudRate} baud, ${dataFormatLabel()}, ${flowLabel}.`, "SYS");
      }
      serialState.readTask = readSerialLoop();
      await synchronizeCommandParser();
      await updateControlSignals();
      await requestWakeLockIfNeeded();
      await showConnectionNotificationIfNeeded();
    } catch (error) {
      elements.connectBtn.disabled = false;
      if (error?.name !== "NotFoundError") {
        showNotice(`Unable to open the selected device: ${describeError(error)}`);
      }
    }
  }

  /** Continuously decodes byte chunks and delegates complete lines. */
  async function readSerialLoop() {
    const decoder = new TextDecoder(settings.charset);

    try {
      while (serialState.keepReading && serialState.port?.readable) {
        serialState.reader = serialState.port.readable.getReader();
        try {
          while (serialState.keepReading) {
            const { value, done } = await serialState.reader.read();
            if (done) break;
            if (value?.byteLength) consumeIncomingText(decoder.decode(value, { stream: true }));
          }
        } finally {
          serialState.reader.releaseLock();
          serialState.reader = null;
        }
      }
    } catch (error) {
      if (serialState.keepReading) {
        appendTerminal(`ERROR: Serial read failed: ${describeError(error)}`, "SYS");
        showNotice("The connection stopped unexpectedly. Check the cable and reconnect the ground station device.");
      }
    } finally {
      const finalText = decoder.decode();
      if (finalText) consumeIncomingText(finalText);
      flushPendingText();
      if (!serialState.isDisconnecting && serialState.port) await closePortAfterReadFailure();
    }
  }

  async function closePortAfterReadFailure() {
    serialState.keepReading = false;
    try {
      if (serialState.port?.readable || serialState.port?.writable) await serialState.port.close();
    } catch (_) {
      // The operating system may already have closed a removed USB device.
    }
    resetSerialState();
    await releaseWakeLock();
    closeConnectionNotification();
    setConnectedUi(false);
    elements.deviceTitle.textContent = "USB serial device disconnected";
    elements.deviceDetail.textContent = "Reconnect the ground station device to resume telemetry.";
    elements.controlLineStatus.hidden = true;
  }

  async function disconnectSerial() {
    if (!serialState.port || serialState.isDisconnecting) return;
    serialState.isDisconnecting = true;
    serialState.keepReading = false;
    elements.disconnectBtn.disabled = true;

    try {
      if (serialState.reader) await serialState.reader.cancel();
      if (serialState.readTask) await serialState.readTask;
      if (serialState.port?.readable || serialState.port?.writable) await serialState.port.close();
    } catch (error) {
      showNotice(`The device closed with a warning: ${describeError(error)}`);
    } finally {
      flushPendingText();
      await releaseWakeLock();
      closeConnectionNotification();
      resetSerialState();
      setConnectedUi(false);
      elements.deviceTitle.textContent = "No USB serial device selected";
      elements.deviceDetail.textContent = "Connect the ground XBee S2C through the XBee Explorer USB adapter.";
      elements.controlLineStatus.hidden = true;
      if (settings.connectionMessages) appendTerminal("SYSTEM: Ground station connection closed.", "SYS");
    }
  }

  /**
   * Sends exactly one firmware command plus the configured line suffix.
   * @returns {Promise<boolean>} true only when the complete payload was written.
   */
  async function sendCommand(command) {
    if (!serialState.port?.writable) {
      showNotice("Connect the ground station before sending a command.");
      return false;
    }

    if (typeof command !== "string" || Array.from(command).length !== 1) {
      showNotice("VyomSAT commands must contain exactly one character.");
      return false;
    }

    showNotice("");
    try {
      const wireCommand = `${command}${resolvedTransmitSuffix()}`;
      const encoder = new TextEncoder();
      await withSerialWriter(async writer => {
        if (settings.characterDelay > 0) {
          for (const character of wireCommand) {
            await writer.write(encoder.encode(character));
            await delay(settings.characterDelay);
          }
        } else {
          await writer.write(encoder.encode(wireCommand));
        }
        if (settings.lineDelay > 0) await delay(settings.lineDelay);
      });
      if (settings.localEcho) {
        appendTerminal(`${command}  [${transmitSuffixLabel()}]`, "TX");
      }
      return true;
    } catch (error) {
      showNotice(`Unable to send the command: ${describeError(error)}`);
      return false;
    }
  }

  async function synchronizeCommandParser() {
    if (!serialState.port?.writable) return;

    try {
      // An empty CR+LF safely clears any unfinished command that may have
      // remained in the firmware buffer after a previous terminal session.
      await withSerialWriter(writer => writer.write(new TextEncoder().encode(NEWLINE_SEQUENCES.crlf)));
      if (settings.connectionMessages) appendTerminal("SYSTEM: Firmware command parser synchronized with CR+LF.", "SYS");
    } catch (error) {
      showNotice(`Connected, but command synchronization failed: ${describeError(error)}`);
    }
  }

  function clearTerminal() {
    elements.terminal.replaceChildren();
    terminalState.lineCount = 0;
    terminalState.pendingText = "";
    terminalState.logEntries.length = 0;
    resetTelemetry();

    const placeholder = document.createElement("div");
    placeholder.id = "terminalPlaceholder";
    placeholder.className = "terminal-placeholder";
    placeholder.innerHTML = "<div><strong>Terminal cleared</strong>New telemetry will appear here.</div>";
    elements.terminal.appendChild(placeholder);
    elements.terminalPlaceholder = placeholder;
  }

  function csvEscape(value) {
    return `"${String(value).replaceAll('"', '""')}"`;
  }

  function downloadLog() {
    if (!terminalState.logEntries.length) {
      showNotice("There is no terminal data to download yet.");
      return;
    }

    const rows = ["timestamp,direction,data"];
    for (const entry of terminalState.logEntries) {
      rows.push([entry.time, entry.direction, entry.text].map(csvEscape).join(","));
    }

    const blob = new Blob([rows.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const stamp = new Date().toISOString().replaceAll(":", "-").replace(".", "-");
    link.href = url;
    link.download = `vyomsat-alpha-ground-station-${stamp}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function showSampleData() {
    SAMPLE_TERMINAL_LINES.forEach((sample, index) => {
      window.setTimeout(
        () => appendTerminal(sample, "RX"),
        index * APP_CONFIG.terminal.sampleLineDelayMs
      );
    });
  }

  // ---------------------------------------------------------------------
  // Event handlers
  // ---------------------------------------------------------------------

  function handleSidebarToggle() {
    if (isMobileLayout()) {
      setMobileSidebarOpen(false);
    } else {
      setSidebarCollapsed(!elements.dashboardShell.classList.contains("sidebar-collapsed"));
    }
  }

  async function handleSettingsSubmit(event) {
    event.preventDefault();
    const connectionValues = readSettingFields(elements.settingsForm, connectionSettingFields);
    if (!connectionValues) return;

    const nextSettings = normalizeSettings({ ...settings, ...connectionValues });

    const reconnectRequired = serialSettingsSignature(settings) !== serialSettingsSignature(nextSettings);
    settings = nextSettings;
    saveSettings();
    applyTerminalSettings();
    elements.settingsDialog.close();

    if (settings.keepScreenAwake) await requestWakeLockIfNeeded();
    else await releaseWakeLock();

    if (settings.connectionNotification) await showConnectionNotificationIfNeeded();
    else closeConnectionNotification();

    await updateControlSignals();
    if (serialState.port && reconnectRequired) {
      showNotice("Settings saved. Disconnect and reconnect to apply the device or charset changes.");
    } else {
      showNotice("");
    }
  }

  function handleMapSettingsSubmit(event) {
    event.preventDefault();
    const mapValues = readSettingFields(elements.mapSettingsForm, mapSettingFields);
    if (!mapValues) return;

    const previousSettings = settings;
    settings = normalizeSettings({ ...settings, ...mapValues });
    saveSettings();
    updateMapRefreshSummary();
    elements.mapSettingsDialog.close();

    if (mapState.pendingMapLocation && !pendingMapLocationMeetsThreshold()) {
      clearPendingMapRefresh();
    }

    if (settings.mapZoom !== previousSettings.mapZoom) {
      if (mapState.pendingMapLocation) {
        renderPendingMapLocation();
      } else if (mapState.lastLatitude !== null && mapState.lastLongitude !== null) {
        renderMapFrame(mapState.lastLatitude, mapState.lastLongitude);
        mapState.lastMapUpdateAt = Date.now();
      }
    } else if (mapState.pendingMapLocation) {
      schedulePendingMapRefresh();
    }

    showNotice("");
  }

  function handleCommandSettingsSubmit(event) {
    event.preventDefault();
    const validation = validateCommandDraft();
    if (validation.error) {
      showCommandSettingsNotice(validation.error);
      focusInvalidCommand(validation);
      return;
    }

    commandConfiguration = normalizeCommandConfiguration(validation.configuration);
    saveCommandConfiguration();
    renderQuickCommands();
    elements.commandSettingsDialog.close();
    showNotice("Command customisations saved in this browser.");
  }

  async function handleManualCommandSubmit(event) {
    event.preventDefault();
    const command = elements.commandInput.value;
    if (!command) {
      showNotice("Enter one command character before selecting Send.");
      return;
    }
    await sendCommand(command);
    if (settings.clearInput) elements.commandInput.value = "";
    else elements.commandInput.select();
  }

  async function handleQuickCommand(button) {
    if (button.dataset.confirm && !window.confirm(button.dataset.confirm)) return;
    const sent = await sendCommand(button.dataset.command);
    if (sent && isMobileLayout()) {
      setMobileSidebarOpen(false);
      elements.mobileSidebarBtn.focus({ preventScroll: true });
    }
  }

  function handleViewportResize() {
    if (!isMobileLayout()) setMobileSidebarOpen(false);
    if (!usesDockOverlay()) setDockOpen(false);
  }

  function bindTabEvents(buttons, panels, dataKey) {
    for (const button of buttons) {
      button.addEventListener("click", () => {
        activateTabs(buttons, panels, button.dataset[dataKey], dataKey);
      });
    }
  }

  function bindEventHandlers() {
    elements.connectBtn.addEventListener("click", connectSerial);
    elements.disconnectBtn.addEventListener("click", disconnectSerial);
    elements.settingsBtn.addEventListener("click", openSettings);
    elements.mapSettingsBtn.addEventListener("click", openMapSettings);
    for (const button of elements.commandSettingsButtons) {
      button.addEventListener("click", () => openCommandSettings(button.dataset.openCommandSettings));
    }
    elements.sidebarToggleBtn.addEventListener("click", handleSidebarToggle);
    elements.mobileSidebarBtn.addEventListener("click", () => {
      setMobileSidebarOpen(!elements.dashboardShell.classList.contains("sidebar-open"));
    });
    elements.dockToggleBtn.addEventListener("click", () => {
      setDockOpen(!elements.dashboardShell.classList.contains("dock-open"));
    });
    elements.dockCloseBtn.addEventListener("click", () => setDockOpen(false));
    elements.panelBackdrop.addEventListener("click", closeOverlayPanels);
    elements.clearBtn.addEventListener("click", clearTerminal);
    elements.downloadBtn.addEventListener("click", downloadLog);
    elements.sampleBtn.addEventListener("click", showSampleData);
    elements.settingsCloseBtn.addEventListener("click", () => elements.settingsDialog.close());
    elements.cancelSettingsBtn.addEventListener("click", () => elements.settingsDialog.close());
    elements.resetSettingsBtn.addEventListener("click", () => populateConnectionSettingsForm(DEFAULT_SETTINGS));
    elements.mapSettingsCloseBtn.addEventListener("click", () => elements.mapSettingsDialog.close());
    elements.cancelMapSettingsBtn.addEventListener("click", () => elements.mapSettingsDialog.close());
    elements.resetMapSettingsBtn.addEventListener("click", () => populateMapSettingsForm(DEFAULT_SETTINGS));
    elements.commandSettingsCloseBtn.addEventListener("click", () => elements.commandSettingsDialog.close());
    elements.cancelCommandSettingsBtn.addEventListener("click", () => elements.commandSettingsDialog.close());
    elements.resetCommandSettingsBtn.addEventListener("click", restoreCurrentCommandDefaults);
    for (const button of elements.addCommandButtons) {
      button.addEventListener("click", () => addCommandToDraft(button.dataset.addCommand));
    }
    for (const tab of elements.commandSettingsTabs) {
      tab.addEventListener("click", () => activateCommandSettingsCategory(tab.dataset.commandCategory));
    }
    for (const field of Object.values(mapSettingFields)) {
      field.addEventListener("input", updateMapSettingOutputs);
    }
    elements.sendBreakBtn.addEventListener("click", sendBreakSignal);
    elements.refreshSignalsBtn.addEventListener("click", () => updateControlSignals(true));
    elements.settingsForm.addEventListener("submit", handleSettingsSubmit);
    elements.mapSettingsForm.addEventListener("submit", handleMapSettingsSubmit);
    elements.commandSettingsForm.addEventListener("submit", handleCommandSettingsSubmit);
    elements.commandSettingsForm.addEventListener("input", event => {
      if (event.target instanceof Element && event.target.matches("[data-command-editor-field]")) {
        updateCommandDraftField(event.target);
      }
    });
    elements.commandSettingsForm.addEventListener("click", event => {
      const removeButton = event.target instanceof Element
        ? event.target.closest("[data-remove-command]")
        : null;
      if (removeButton) removeCommandFromDraft(removeButton.dataset.commandCategory, removeButton.dataset.removeCommand);
    });
    elements.commandForm.addEventListener("submit", handleManualCommandSubmit);

    elements.settingsDialog.addEventListener("click", event => {
      if (event.target === elements.settingsDialog) elements.settingsDialog.close();
    });
    elements.mapSettingsDialog.addEventListener("click", event => {
      if (event.target === elements.mapSettingsDialog) elements.mapSettingsDialog.close();
    });
    elements.commandSettingsDialog.addEventListener("click", event => {
      if (event.target === elements.commandSettingsDialog) elements.commandSettingsDialog.close();
    });

    elements.quickCommandPanel.addEventListener("click", event => {
      const button = event.target instanceof Element ? event.target.closest("[data-command]") : null;
      if (button && elements.quickCommandPanel.contains(button)) handleQuickCommand(button);
    });

    bindTabEvents(elements.quickTabs, elements.commandPanels, "commandTab");
    bindTabEvents(elements.settingsTabs, elements.settingsPanels, "settingsTab");

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") requestWakeLockIfNeeded();
    });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape") closeOverlayPanels();
    });
    window.addEventListener("resize", handleViewportResize);
  }

  function initializeSerialSupport() {
    if (!("serial" in navigator)) {
      elements.connectBtn.disabled = true;
      showNotice("Web Serial is not available in this browser. Open this page in a current version of Google Chrome or Microsoft Edge.");
      return;
    }

    navigator.serial.addEventListener("disconnect", (event) => {
      if (event.target === serialState.port && !serialState.isDisconnecting) {
        if (settings.connectionMessages) appendTerminal("SYSTEM: The ground station device was disconnected.", "SYS");
      }
    });
  }

  // ---------------------------------------------------------------------
  // Application bootstrap
  // ---------------------------------------------------------------------

  function initializeApplication() {
    bindEventHandlers();
    renderQuickCommands();
    populateConnectionSettingsForm();
    populateMapSettingsForm();
    updateMapRefreshSummary();
    applyTerminalSettings();
    initializeDashboardState();
    setConnectedUi(false);
    initializeDesignerTooltips();
    initializeSerialSupport();
  }

  initializeApplication();
})();
