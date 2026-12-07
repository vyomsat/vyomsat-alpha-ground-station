<p align="center">
  <a href="https://www.vyomsat.com">
    <img src="assets/img/logo/vyomsat-logo-icon.png" width="84" alt="VyomSat logo">
  </a>
</p>

<h1 align="center">VyomSat Alpha Ground Station Basic</h1>

<p align="center">
  A browser-based mission console for live USB telemetry, spacecraft commands,
  parsed health data, and GPS visualization for VyomSat Alpha
</p>

<p align="center">
  <a href="LICENSE.txt"><img src="https://img.shields.io/badge/license-Apache%202.0-FF6D00" alt="Apache License 2.0"></a>
  <img src="https://img.shields.io/badge/edition-Basic-00A3FF" alt="Basic edition">
  <img src="https://img.shields.io/badge/interface-Web%20Serial-00A3FF" alt="Web Serial API">
  <img src="https://img.shields.io/badge/application-static%20HTML-3ECF8E" alt="Static HTML application">
  <a href="https://github.com/vyomsat/vyomsat-alpha"><img src="https://img.shields.io/badge/platform-VyomSat%20Alpha-B39BFF" alt="VyomSat Alpha"></a>
</p>

## Overview

VyomSat Alpha Ground Station Basic is a responsive web application that communicates directly with a USB serial device through the browser's Web Serial API. It is designed for the transparent XBee radio link used by the [VyomSat Alpha](https://github.com/vyomsat/vyomsat-alpha) educational CubeSat platform.

The application connects to a ground XBee module through an XBee Explorer USB adapter, displays incoming serial data, sends the one-character commands supported by the VyomSat Alpha firmware, parses `TEL` telemetry packets, and presents the latest spacecraft health and location data in a full-screen mission dashboard.

No application server, package manager, framework, compilation step, or backend database is required.

> [!IMPORTANT]
> This software is intended for education, development, and laboratory testing. It is not certified for operational spacecraft control, safety-critical systems, or flight operations.

## Contents

- [Key features](#key-features)
- [System architecture](#system-architecture)
- [Requirements](#requirements)
- [Default serial configuration](#default-serial-configuration)
- [Quick start](#quick-start)
- [Hosting](#hosting)
- [Using the ground station](#using-the-ground-station)
- [Supported commands](#supported-commands)
- [Telemetry packet format](#telemetry-packet-format)
- [GPS map and address behavior](#gps-map-and-address-behavior)
- [Connection settings](#connection-settings)
- [Terminal and log behavior](#terminal-and-log-behavior)
- [Responsive interface](#responsive-interface)
- [Privacy and external services](#privacy-and-external-services)
- [Frequently asked questions](#frequently-asked-questions)
- [Troubleshooting](#troubleshooting)
- [Code organization](#code-organization)
- [Development and testing](#development-and-testing)
- [Contributing](#contributing)
- [Possible future extensions](#possible-future-extensions)
- [License](#license)

## Key features

- Direct USB serial communication using the Web Serial API
- Transparent XBee serial link support with configurable serial parameters
- Live color-coded terminal for received data, transmitted commands, acknowledgements, system messages, and errors
- Quick-command sidebar divided into Operations and Tests categories
- Manual one-character command entry with configurable line endings
- Automatic CR+LF parser synchronization after connection
- Latest parsed telemetry cards for battery, power, GPS status, satellite count, coordinates, altitude, and mission cycle
- Satellite imagery map centered on the latest valid coordinates
- Approximate address lookup from received latitude and longitude
- Movement and time thresholds that prevent unnecessary map reloads
- CSV log download with ISO timestamps, direction, and raw data
- Configurable terminal formatting, line buffering, character delay, line delay, local echo, wake lock, and connection notifications
- Optional serial control-line display and BREAK signaling
- Responsive dashboard with collapsible desktop navigation and mobile slide-out panels
- Accessible labels, keyboard behavior, ellipsis handling, and custom high-contrast tooltips

## System architecture

The ground station uses the XBee modules as a transparent serial bridge. The browser communicates with the ground XBee through USB. The corresponding remote XBee passes the serial data to and from VyomSat Alpha.

```mermaid
flowchart TD
    A["VyomSat Alpha firmware"] <--> B["Remote XBee"]
    B <--> C["RF link"]
    C <--> D["Ground XBee and Explorer"]
    D <--> E["Browser Web Serial API"]
    E --> F["Terminal and TEL parser"]
    F --> G["Telemetry cards and GPS map"]
    H["Command interface"] --> E
```

### Receive path

1. VyomSat Alpha generates serial telemetry or command responses
2. The remote XBee transmits the serial stream over the configured RF link
3. The XBee Explorer exposes the ground radio as a USB serial device
4. The browser reads byte chunks and decodes them using the selected character set
5. The line-framing service separates CR, LF, or CR+LF terminated messages
6. Every complete line is shown in the terminal
7. Lines containing the `TEL,` prefix are parsed into telemetry fields
8. Relevant fields update the telemetry cards, map coordinates, marker location, and approximate address

### Command path

1. The operator selects a quick command or enters one character manually.
2. The application validates that the command contains exactly one character.
3. The selected send suffix is appended. CR+LF is the VyomSat default.
4. The complete payload is written through one managed Web Serial writer lock.
5. When local echo is enabled, the transmitted command appears as a `TX` terminal line.

## Requirements

### Hardware

- VyomSat Alpha with compatible firmware
- A remote XBee radio connected to the VyomSat Alpha serial interface
- A ground XBee radio configured for the same network and transparent serial link
- XBee Explorer or another compatible USB serial adapter
- A data-capable USB cable
- For a mobile device, a compatible USB OTG adapter and USB host support

### Browser and hosting

- A Chromium-based browser with Web Serial support and USB device access
- The page must normally be served through HTTPS or `localhost`
- JavaScript must be enabled
- Internet access is required for Google Fonts, the embedded Google satellite map, and OpenStreetMap-based address lookup

The serial terminal and command functions do not require a backend service. Browser and operating-system support for Web Serial can vary, particularly on mobile devices.

## Default serial configuration

The application starts with the parameters used by the VyomSat Alpha setup guide:

| Parameter | Default |
|---|---:|
| Baud rate | 9600 |
| Data bits | 8 |
| Parity | None |
| Stop bits | 1 |
| Flow control | None |
| Web Serial buffer | 65,536 bytes |
| Character set | UTF-8 |
| Receive newline | Auto |
| Send newline | CR+LF |
| Local echo | Enabled |
| Auto-scroll | Enabled |
| Timestamps | Enabled |

If the XBee modules or firmware use different settings, update them through the gear icon before connecting. Changes to the serial format or character set require disconnection and reconnection.

## Quick start

### 1. Clone the repository

```bash
git clone https://github.com/vyomsat/vyomsat-alpha-ground-station.git
cd vyomsat-alpha-ground-station
```

### 2. Check the folder structure

```text
vyomsat-alpha-ground-station/
├── index.html              this documentation (the home page), rendered from README.md
├── console/
│   └── index.html          the mission console page
├── assets/
│   ├── css/
│   │   ├── README.md       how the stylesheets are organised
│   │   ├── src/            stylesheet sources, one folder per cascade layer
│   │   ├── vendor.min.css  Bootstrap and Phosphor icons for the documentation
│   │   ├── vyomsat.min.css  vyomsat.com header, footer, buttons and tokens
│   │   ├── page-docs.min.css  documentation styles
│   │   └── console.min.css  console styles
│   ├── js/
│   │   ├── console.js      console runtime
│   │   ├── chrome.js       vyomsat.com header menus and mobile drawer
│   │   ├── docs.js         README renderer for the documentation
│   │   └── docs-hero.js    3D ground station in the documentation header
│   └── img/                favicon, logo and share images
├── tools/
│   └── bundle-css.js       builds the stylesheets (npm run build:css)
├── site.webmanifest        app name, icons and colours for install
├── robots.txt
├── sitemap.xml
├── README.md
├── LICENSE.txt
└── package.json            start script for hosting with serve, and the stylesheet build
```

### 3. Start a local web server

Using Node.js:

```bash
npx serve .
```

Or using Python:

```bash
python -m http.server 8000
```

Then open the address the server prints, for example:

```text
http://localhost:8000
```

The documentation opens at `http://localhost:8000/` and the console at `http://localhost:8000/console/`. You may also use a static-server extension such as Live Server in Visual Studio Code.

> [!NOTE]
> Opening the HTML file directly with a `file://` address prevents Web Serial, notifications, wake lock and saved settings from working correctly, and the documentation page cannot load the README. Use HTTPS or `localhost`.

## Hosting

The documentation is the home page at **https://station.vyomsat.com/** and the live console runs at **https://station.vyomsat.com/console/**.

Any static host that serves HTTPS works. The repository includes a `package.json` for hosts that run `npm start`:

```bash
npm install
PORT=3000 npm start
```

The start script runs `serve` on the port given in the `PORT` environment variable. Keep it without the `-s` (single-page) flag: that flag sends every unknown address to a page instead of returning "not found".

Keep `robots.txt`, `sitemap.xml` and `site.webmanifest` at the root of the domain: they tell search engines which pages to index and give the console its name, icons and colours when it is installed as an app.

### GitHub Pages copy

The same files are also published with GitHub Pages:

1. Push the whole repository, including the `assets` and `console` folders, to the `main` branch
2. Open the repository on GitHub and select **Settings**
3. Select **Pages** under **Code and automation**
4. Under **Build and deployment**, choose **Deploy from a branch**
5. Select the `main` branch and the `/ (root)` folder, then save

The copy is served at:

```text
https://vyomsat.github.io/vyomsat-alpha-ground-station/
https://vyomsat.github.io/vyomsat-alpha-ground-station/console/
```

Both pages carry canonical links to station.vyomsat.com, so search engines treat that address as the main one.

HTTPS provides the secure context required by Web Serial. The operator must still explicitly select and authorize the USB serial device.

## Using the ground station

1. Configure and pair the two XBee radios
2. Connect the ground XBee to the XBee Explorer
3. Connect the Explorer to the computer or compatible mobile device
4. Power on VyomSat Alpha and its remote XBee
5. Open the console at `/console/`, or select **Open the console** on the documentation home page
6. If required, select the gear icon and verify the serial configuration
7. Select the green **Connect** button
8. Choose the XBee Explorer or corresponding USB serial device from the browser chooser
9. Confirm that the top status shows the connected baud rate
10. Observe incoming data in the terminal and parsed values in the telemetry widget
11. Select an Operations or Tests command from the sidebar, or enter one character and select **Send**
12. Select **Disconnect** before unplugging the USB device

On mobile layouts, the command sidebar closes automatically after a command is successfully transmitted. It remains open when a confirmation is cancelled or the serial write fails.

The book icon in the top menu opens this documentation in a new tab.

## Supported commands

The quick commands mirror the current VyomSat Alpha firmware command table. Commands are sent as one lower-case character followed by the configured suffix.

### Operations commands

| Character | Command | Purpose |
|:---:|---|---|
| `a` | IMU Attitude | Request the attitude and IMU report. |
| `b` | Battery Read | Request the battery-voltage report. |
| `c` | Camera Capture | Capture and store an image. |
| `g` | GPS Report | Request position and GPS diagnostics. |
| `h` | System Health | Request the subsystem health summary. |
| `i` | IMU Calibration | Start IMU calibration. Keep the spacecraft still. |
| `r` | System Reset | Reset the controller. The interface requests confirmation. |
| `s` | SD Data Log | Start sensor logging to the SD card. |

### Tests commands

| Character | Command | Purpose |
|:---:|---|---|
| `t` | ADCS Sensing | Run the ADCS sensing test. |
| `u` | Camera Test | Run the camera capture test. |
| `v` | GPS Sensing | Run the GPS sensing test. |
| `w` | SD Card Test | Run the SD write, read, and checksum test. |
| `x` | Integrated Mission | Run the full integrated mission test. The interface requests confirmation. |

> [!CAUTION]
> Reset, calibration, camera, storage, and integrated-test commands can change hardware state or start longer operations. Verify that the spacecraft and test setup are in a safe condition before transmitting them.

### Customising commands

The **Command Customisation** dialog, opened from the gear icon beside **Ops Commands** or **Test Commands**, lets you edit command names, descriptions and trigger characters, remove commands, or add mission-specific commands to either group. Each trigger must be exactly one visible character and unique across both groups. **Restore current tab defaults** brings back the firmware table for the open group. Customised commands are saved in the browser.

Command availability and responses depend on the firmware version installed on VyomSat Alpha. If the firmware command table changes, update `DEFAULT_COMMANDS` in `assets/js/console.js` and this README.

## Telemetry packet format

The dashboard recognizes lines containing the `TEL,` prefix followed by comma-separated `KEY=VALUE` fields.

Example:

```text
TEL,TS=2679600,BAT=3.78,PWR=NORMAL,GPS=FIX,LAT=25.196933,LON=55.275152,ALT=11.5,NSAT=9,N=581
```

### Parsed fields

| Field | Example | Dashboard use |
|---|---|---|
| `TEL` | `TEL` | Identifies a telemetry packet. |
| `TS` | `2679600` | Firmware-provided timestamp or elapsed-time field. It remains visible in the raw terminal line. |
| `BAT` | `3.78` | Battery voltage in volts and battery-status coloring. |
| `PWR` | `NORMAL` | Power-system state. |
| `GPS` | `FIX` | GPS fix state. |
| `LAT` | `25.196933` | Latitude in decimal degrees. |
| `LON` | `55.275152` | Longitude in decimal degrees. |
| `ALT` | `11.5` | Altitude in metres. |
| `NSAT` | `9` | Number of satellites used or reported by the GPS subsystem. |
| `N` | `581` | Mission or telemetry cycle counter. |

Unknown fields remain visible in the raw terminal line and downloaded log even when no dashboard widget consumes them.

### Terminal timestamp versus firmware timestamp

The timestamp shown in the left terminal column is generated by the browser when the line is received. It is separate from the firmware-provided `TS` field inside the telemetry packet.

On compact screens, the terminal displays a shortened `SS.SSS` timestamp to conserve width. The complete timestamp remains available through the tooltip, on larger screens, and in the downloaded CSV log.

## GPS map and address behavior

When a valid `LAT` and `LON` pair is received:

- The coordinate text and Google Maps link update immediately
- The embedded map uses satellite imagery
- The first valid position loads the map
- Later map and address refreshes wait until the position has moved by the movement threshold
- Embedded-map refreshes are limited by the minimum refresh interval
- Address lookup coordinates are grouped to four decimal places for caching
- Reverse-geocoding requests are limited to no more than once every 30 seconds
- Up to 50 recent address results are retained in the in-memory cache

The **Map Settings** dialog, opened from the gear icon on the Satellite Location panel, sets these values:

| Setting | Default | Range |
|---|---|---|
| Movement threshold | 10 m | 1 to 100 m |
| Satellite map zoom | 15 | 10 to 20 |
| Minimum refresh interval | 6 s | 1 to 60 s |

These controls prevent every telemetry packet from reloading the complete map or repeatedly requesting the same address

The displayed address is approximate and should not be treated as a navigation, safety, recovery, or regulatory reference

## Connection settings

Select the gear icon in the top menu to open the settings dialog.

### Serial

| Setting | Available values or range |
|---|---|
| Baud rate | 300 to 3,000,000 baud |
| Data bits | 7 or 8 |
| Parity | None, even, or odd |
| Stop bits | 1 or 2 |
| Flow control | None or hardware RTS/CTS |
| Web Serial buffer | 255 to 16,777,216 bytes |
| BREAK duration | 1 to 10,000 ms |
| Control lines | Optional CTS, DCD, DSR, and RI display |

The dialog also provides **Send BREAK** and **Refresh control lines** actions when supported by the selected serial device.

### Terminal

| Setting | Available values |
|---|---|
| Font size | 9 to 28 px |
| Font style | Normal or bold |
| Character set | UTF-8, Windows-1252, or ISO-8859-1 |
| Display mode | Text or hexadecimal for received data |
| Timestamp format | `HH:mm:ss.SSS` or `HH:mm:ss` |
| Displayed line buffer | Unlimited, 1,000, 2,500, 5,000, or 10,000 lines |
| Auto-scroll | Enabled or disabled |
| Connection messages | Enabled or disabled |
| Timestamps | Enabled or disabled |

### Receive and send

| Setting | Available values |
|---|---|
| Receive newline | Auto, CR+LF, LF, or CR |
| Send newline | CR+LF, same as receive, LF, CR, or none |
| Edit mode | Text |
| Line delay | 0 to 60,000 ms |
| Character delay | 0 to 10,000 ms |
| Local echo | Enabled or disabled |
| Clear input after send | Enabled or disabled |

### Miscellaneous

- Keep the screen awake while connected
- Show a browser connection notification when permission is available

Settings are stored in browser `localStorage`. Selecting **Restore VyomSAT defaults** repopulates the form with the defaults. Select **Save settings** to apply and persist them.

## Terminal and log behavior

### Line categories

| Label | Meaning |
|---|---|
| `RX` | Data received from the serial device |
| `TX` | A locally echoed transmitted command |
| `SYS` | Ground Station status, synchronization, or error messages |

Acknowledgements, negative acknowledgements, system messages, telemetry, and errors use distinct theme colors for faster scanning.

### Toolbar actions

- **Sample data** adds representative telemetry and response lines for interface testing
- **Clear** removes the terminal content, in-memory log, parsed telemetry, and current map state
- **Download log** exports a CSV file containing ISO timestamp, direction, and raw data

These actions are enabled only while a serial connection is active. The downloadable log retains up to 20,000 entries in memory. The terminal display has its own configurable line limit.

## Responsive interface

The application is designed as a full-screen mission dashboard rather than a vertically scrolling document

- On wide screens, commands remain in the left sidebar and mission visualizations remain in the right column
- The left sidebar can collapse to icon-only mode
- On smaller screens, commands open through the left menu button
- Mission panels open through the rightmost top-menu button
- The book icon in the top menu opens this documentation
- Widget headers use compact spacing, icons, single-line titles, and ellipsis handling
- Terminal timestamps and typography are reduced on compact displays
- A successfully transmitted mobile quick command closes the command drawer automatically

## Privacy and external services

The Ground Station has no application backend and does not upload raw serial telemetry or command logs to a VyomSat server.

### Stored locally

- Ground Station preferences, customised commands and the sidebar state are stored in browser `localStorage`
- Terminal entries are retained in memory until the page is refreshed or the terminal is cleared
- CSV files are generated locally in the browser
- The VyomSat logo, favicon and share image are served from this repository's `assets` folder

### External network requests

The application currently loads or contacts:

- Google Fonts for the interface typefaces
- Google Maps for satellite imagery and map links
- OpenStreetMap Nominatim for approximate reverse-geocoded addresses

The documentation page also loads its Markdown, diagram, code-colouring and 3D libraries from jsDelivr, and its icons from unpkg.

When the map and address functions are used, the received coordinates are included in requests to the respective mapping services. Other raw telemetry fields and command logs are not sent by the application.

Organizations with strict privacy, offline-lab, or network-isolation requirements should self-host the fonts and libraries and disable or replace external map and reverse-geocoding services.

## Frequently asked questions

**Do I need VyomSat Alpha to try the console?**

You need a USB serial device to connect, such as the ground XBee radio on its XBee Explorer adapter. Once connected, **Sample data** fills the terminal and telemetry cards without waiting for the satellite. For live telemetry and commands, VyomSat Alpha must be powered on with its remote XBee.

**Which browsers can connect?**

Chrome, Edge or another Chromium-based browser with Web Serial support, on a page served through HTTPS or `localhost`. In other browsers the console opens but cannot connect, and it asks you to switch to Chrome or Edge.

**Does it work on a phone or tablet?**

On some devices. A phone or tablet needs USB host support, a USB OTG adapter and a browser with Web Serial, and support varies by device and operating system. The layout adapts to small screens, so test your device before a class or demonstration.

**Is anything installed, and does my data leave my computer?**

Nothing is installed: the console is a static web page. Settings and customised commands stay in your browser's local storage, the terminal stays in memory and CSV logs are made on your computer. The map and address lookup send the received coordinates to Google Maps and OpenStreetMap, and the fonts load from Google Fonts.

**Can I host my own copy?**

Yes. Any static web server works: run `python -m http.server 8000` in the repository folder and open `http://localhost:8000/`, or publish it with GitHub Pages as described under [Hosting](#hosting). Open it through a server rather than straight from the folder, or Web Serial and this documentation page will not work.

**Can I change the quick commands?**

Yes. Open the command settings to rename a command, change its trigger character or add your own, and the changes are saved in this browser. Keep the triggers in step with the firmware, which acts on one character per command.

**What is the difference between Basic and Advanced?**

Basic works with the VyomSat Alpha basic firmware over `TEL` lines at 9600 baud, with telemetry cards, one-key commands and a satellite map. [Ground Station Advanced](https://station-v2.vyomsat.com/) works with the advanced firmware and adds a live 3D attitude view, a GPS dashboard with a sky map, and power and health monitoring. The advanced firmware is available on request from contact@vyomsat.com.

**Can I use it to fly a real spacecraft?**

No. It is built for education, development and laboratory testing, and it is not certified for operational spacecraft control or flight operations. Use it to learn how a ground segment works and to test VyomSat Alpha on the bench.

## Troubleshooting

| Problem | Checks and corrective actions |
|---|---|
| Connect button is unavailable | Use a browser with Web Serial support. Serve the page through HTTPS or `localhost`. Confirm that JavaScript and USB access are allowed. |
| USB device does not appear | Use a data-capable cable, reconnect the XBee Explorer, check USB or OTG support, and close other serial-terminal applications that may own the port. |
| Connected but no telemetry appears | Verify VyomSat power, both XBee modules, matching network settings, transparent mode, UART wiring, radio association, and 9600 baud configuration. |
| Telemetry is unreadable | Confirm baud rate, data bits, parity, stop bits, character set, and that no other application is reading the same port. |
| Telemetry works but commands do not | Keep the send newline set to CR+LF, verify the firmware command parser, confirm the remote XBee serial path, and look for `ACK`, `NAK`, or firmware response lines. |
| Command drawer does not close on mobile | It closes only after a successful serial write. Cancelled confirmation dialogs and failed transmissions intentionally leave it open. |
| Telemetry cards do not update | Confirm that lines contain the exact `TEL,` prefix and comma-separated `KEY=VALUE` fields. |
| Map remains blank | Confirm that valid numeric `LAT` and `LON` fields are present and that the browser can access Google Maps. |
| Map does not refresh for small movements | This is intentional. Movement below the threshold (10 m by default) does not reload the embedded map, and reloads are limited by the minimum refresh interval (6 s by default). Change both in Map Settings. |
| Address remains unavailable | Check internet access and content restrictions. The address service is rate-limited and the coordinates remain authoritative even when lookup fails. |
| Control lines are unavailable | Not every browser, operating system, driver, or USB serial adapter exposes control-line status. |
| Settings do not persist | Use HTTPS or `localhost`, and confirm that browser privacy settings permit local storage. |
| Documentation page does not load | Open it through the web server, not from the folder. It reads `README.md` from the server. |

## Code organization

The console is three files: `console/index.html` holds the markup, `assets/css/src/pages/console.css` the styles (built into `assets/css/console.min.css`) and `assets/js/console.js` the runtime. Within them, the code is organized into clearly documented responsibilities:

1. **Design tokens and CSS components** define the visual system and responsive behavior
2. **Application configuration** centralizes breakpoints, storage keys, terminal limits, map thresholds, and protocol constants
3. **DOM composition and registry** moves reusable panels into their dashboard positions and validates required elements
4. **State containers** isolate serial, terminal, telemetry, map, and browser-integration state
5. **Tooltip service** converts relevant native titles into consistent themed tooltips
6. **Persistence and layout** manage saved preferences and responsive panels
7. **Terminal protocol** performs timestamping, line framing, display classification, logging, and command-suffix handling
8. **Telemetry and map services** parse `TEL` packets, update widgets, calculate movement, throttle the map, and resolve addresses
9. **Browser integrations** manage wake lock, notifications, control lines, and BREAK signaling
10. **Web Serial transport** manages connection, read loops, writer locks, command transmission, and disconnection cleanup
11. **Event binding and bootstrap** register interface events and initialize the application in a predictable order

The documentation is the root `index.html`, with its styles in `assets/css/src/pages/docs.css`, the README renderer in `assets/js/docs.js` and the 3D header in `assets/js/docs-hero.js`. It carries the vyomsat.com header, drawer and footer, with the same markup and stylesheets as vyomsat.com, and `assets/js/chrome.js` runs their menus. The stylesheets are organised in cascade layers, as on vyomsat.com; `assets/css/README.md` explains where each style goes, and `npm run build:css` rebuilds them. The documentation files and every stylesheet except the console's are the same in Ground Station Advanced, so a fix made in one repository can be copied to the other unchanged.

### Coding conventions

- Immutable constants use `UPPER_SNAKE_CASE`
- Functions, state, and DOM references use `camelCase`
- One-time setup functions begin with `initialize`
- Event callbacks begin with `handle`
- Interface synchronization functions begin with `render`, `update`, or `set`
- Mutable state is grouped by responsibility and sealed to prevent accidental shape changes
- Serial writer ownership is centralized so writer locks are always released
- Required DOM elements fail early with descriptive errors
- Comments explain protocol constraints and design decisions rather than restating individual statements
- Semantic HTML, ARIA labels, keyboard behavior, and responsive focus management should be preserved

## Development and testing

There is no build step. Edit `console/index.html`, the root `index.html` or the files in `assets`, start a local server, and reload the page. Once connected, **Sample data** adds representative lines without waiting for live telemetry.

Each page links its CSS and JavaScript with a `?v=` value, for example `assets/js/console.js?v=72af18cbe6`. After changing one of those files, change its `?v=` value in the page as well, so browsers fetch the new copy instead of a cached one.

### Recommended regression checklist

Before submitting a change, verify:

- [ ] The page loads without console errors
- [ ] Connect displays the browser serial-device chooser
- [ ] The default port opens at 9600 baud, 8-N-1, with no flow control
- [ ] Received CR, LF, and CR+LF lines are framed correctly
- [ ] A command such as `a` is transmitted as `a\r\n` with default settings
- [ ] Multi-character manual commands are rejected
- [ ] Operations and Tests commands match the current firmware
- [ ] Caution commands still request confirmation
- [ ] Mobile quick commands close the sidebar only after successful transmission
- [ ] `TEL` packets update every relevant telemetry field
- [ ] Invalid coordinates do not update the map
- [ ] Map reloads respect the movement threshold and minimum refresh interval
- [ ] Address lookup respects caching and request throttling
- [ ] Clear resets terminal, log, telemetry, and map state
- [ ] Download log creates a valid CSV file
- [ ] Settings persist after reload and serial changes request reconnection
- [ ] Desktop, tablet, and mobile layouts remain usable without horizontal page overflow
- [ ] Keyboard focus and tooltips remain available for interactive controls
- [ ] The home page renders this README
- [ ] **Open the console** opens `/console/`, and the console's book icon opens this documentation
- [ ] Every edited CSS or JavaScript file has a new `?v=` value in the page that loads it

### Suggested commit prefixes

```text
feat:      add a new operator capability
fix:       correct behavior or a regression
refactor:  improve code without changing behavior
docs:      update documentation
style:     change visual presentation without changing logic
test:      add or update validation
chore:     repository maintenance
```

## Contributing

Contributions that improve reliability, accessibility, documentation, testing, telemetry visualization, or compatibility are welcome.

1. Fork the repository
2. Create a focused branch:

   ```bash
   git checkout -b feat/short-description
   ```

3. Make the smallest coherent change
4. Preserve the default VyomSat serial settings and one-character command protocol unless the firmware changes
5. Complete the regression checklist
6. Commit with a clear message
7. Push the branch and open a pull request

Pull requests should explain:

- What changed
- Why the change is required
- Which browser and operating system were tested
- Which XBee Explorer or USB serial adapter was used, when applicable
- Whether the change affects the firmware command table or telemetry schema
- Screenshots for visual changes

Please use the [issue tracker](https://github.com/vyomsat/vyomsat-alpha-ground-station/issues) for reproducible bugs and focused feature proposals. Do not post private coordinates, serial logs containing sensitive data, or security credentials.

## Possible future extensions

- Live Sky Map using received location and time data
- Configurable telemetry alarms and threshold notifications
- Historical charts for battery, altitude, GPS quality, and mission cycles
- Packet recording and replay for classroom demonstrations
- Firmware-version-aware command profiles
- Self-hosted libraries and fonts with optional offline map support
- Progressive Web App packaging for supported devices
- Automated browser tests with a mock Web Serial transport

These items describe possible directions and are not committed release dates

## Related projects

- [VyomSat Alpha](https://github.com/vyomsat/vyomsat-alpha): hardware, firmware, documentation and educational context for the spacecraft
- [VyomSat Alpha Ground Station Advanced](https://station-v2.vyomsat.com/): the full console with a live 3D attitude view, a GPS dashboard, and power and health monitoring, for firmware that sends ATT, GPS, PWR and HLT sentences
- [VyomSat website](https://www.vyomsat.com)

## License

This project is released under the [Apache License, Version 2.0](LICENSE.txt).

Copyright (c) 2026 VyomSat. All rights reserved except as granted under the Apache License, Version 2.0.
