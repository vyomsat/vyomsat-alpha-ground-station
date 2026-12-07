/*
 * VyomSat Alpha Ground Station: documentation hero
 * Shared by the Basic and Advanced editions. Keep both copies identical; the label on the
 * live link comes from data-link-label on .hero-viz.
 * A ground station dish tracking VyomSat Alpha across the sky.
 * Classic script, so it also runs when index.html is opened straight from a folder.
 * Three.js 0.160.0 (as on vyomsat.com) is loaded from the CDN as a module with import().
 */
(function () {
  "use strict";
  var THREE_URL = "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";
  if (!document.querySelector(".hero-viz")) return;
  import(THREE_URL).then(main).catch(function () { /* no 3D header without the library; the page still works */ });

  function main(THREE) {
    const host = document.querySelector(".hero-viz");
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ORANGE = 0xff6d00, BLUE = 0x00a3ff, SIGNAL = 0x2bd9a0;
    let started = false;

    function glowTexture(rgb) {
      const c = document.createElement("canvas"); c.width = c.height = 128;
      const g = c.getContext("2d"), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, `rgba(${rgb},1)`); gr.addColorStop(0.25, `rgba(${rgb},.45)`); gr.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    }
    function glow(color, size, rgb, behind) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(rgb), color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      s.scale.set(size, size, 1);
      if (behind) { s.material.depthTest = false; s.renderOrder = -10; }
      return s;
    }
    function gridTexture(cols, rows, bg, line) {
      const c = document.createElement("canvas"); c.width = 256; c.height = Math.round(256 * rows / cols);
      const g = c.getContext("2d"); g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
      g.strokeStyle = line; g.lineWidth = 2;
      for (let i = 0; i <= cols; i++) { g.beginPath(); g.moveTo(i * c.width / cols, 0); g.lineTo(i * c.width / cols, c.height); g.stroke(); }
      for (let j = 0; j <= rows; j++) { g.beginPath(); g.moveTo(0, j * c.height / rows); g.lineTo(c.width, j * c.height / rows); g.stroke(); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    }
    const lineMat = (color, opacity, dashed) => dashed
      ? new THREE.LineDashedMaterial({ color, transparent: true, opacity, dashSize: 0.16, gapSize: 0.12 })
      : new THREE.LineBasicMaterial({ color, transparent: true, opacity });
    function edges(geo, color, opacity, angle = 20) { return new THREE.LineSegments(new THREE.EdgesGeometry(geo, angle), lineMat(color, opacity)); }
    function ring(r, y, color, opacity, dashed, seg = 160) {
      const pts = []; for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r)); }
      const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat(color, opacity, dashed));
      if (dashed) l.computeLineDistances(); return l;
    }
    function strut(a, b, r, mat) {
      const d = new THREE.Vector3().subVectors(b, a), len = d.length();
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), mat);
      m.position.copy(a).addScaledVector(d, 0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
      return m;
    }
    const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

    function start() {
      if (started || !host) return;
      started = true;
      let renderer;
      try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" }); }
      catch (e) { return; }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
      host.prepend(renderer.domElement);
      renderer.domElement.setAttribute("aria-hidden", "true");

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
      const LOOK = new THREE.Vector3(-0.4, 2.15, -1.2);

      /* lights, as on vyomsat.com */
      scene.add(new THREE.AmbientLight(0xffffff, 0.55));
      const sun = new THREE.DirectionalLight(0xfff1e0, 2.2); sun.position.set(4, 7, 5); scene.add(sun);
      const rim = new THREE.PointLight(BLUE, 34, 30); rim.position.set(-5, 3, -3); scene.add(rim);
      const warm = new THREE.PointLight(ORANGE, 20, 30); warm.position.set(4, -1, 4); scene.add(warm);

      /* backdrop glows and stars */
      const g1 = glow(BLUE, 7.5, "0,163,255", true); g1.position.set(-0.3, 2.4, -3); g1.material.opacity = 0.3; scene.add(g1);
      const g2 = glow(ORANGE, 4.5, "255,109,0", true); g2.position.set(2.2, 0.4, -1.5); g2.material.opacity = 0.2; scene.add(g2);
      {
        const n = 320, pos = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) {
          const r = 28 + Math.random() * 30, th = Math.random() * Math.PI * 2, ph = Math.acos(Math.random() * 1.6 - 0.6);
          pos[i * 3] = r * Math.sin(ph) * Math.cos(th); pos[i * 3 + 1] = r * Math.cos(ph) + 4; pos[i * 3 + 2] = -Math.abs(r * Math.sin(ph) * Math.sin(th)) - 6;
        }
        const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
        scene.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xcfe6ff, size: 0.11, sizeAttenuation: true, transparent: true, opacity: 0.8, depthWrite: false })));
      }

      /* materials */
      const metal = new THREE.MeshStandardMaterial({ color: 0x8a96a3, metalness: 0.85, roughness: 0.3 });
      const body = new THREE.MeshStandardMaterial({ color: 0x22303f, metalness: 0.6, roughness: 0.38, emissive: 0x0b1c33, emissiveIntensity: 0.55 });
      const dark = new THREE.MeshStandardMaterial({ color: 0x141c26, metalness: 0.45, roughness: 0.6, emissive: 0x06101c, emissiveIntensity: 0.5 });
      const dishMat = new THREE.MeshStandardMaterial({ color: 0xc9d4df, metalness: 0.5, roughness: 0.34, side: THREE.DoubleSide, emissive: 0x0b1a2c, emissiveIntensity: 0.35 });
      const orangeLit = new THREE.MeshBasicMaterial({ color: ORANGE });

      const station = new THREE.Group(); scene.add(station);

      /* pad with an azimuth ring */
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 2.9, 0.16, 72), dark); pad.position.y = 0.08; station.add(pad);
      station.add(ring(2.7, 0.165, BLUE, 0.55));
      station.add(ring(3.7, 0.02, BLUE, 0.22, true));
      station.add(ring(4.8, 0.0, BLUE, 0.1, true));
      {
        const pts = [];
        for (let i = 0; i < 72; i++) {
          const a = i / 72 * Math.PI * 2, r0 = i % 6 === 0 ? 2.3 : 2.46;
          pts.push(new THREE.Vector3(Math.cos(a) * r0, 0.17, Math.sin(a) * r0), new THREE.Vector3(Math.cos(a) * 2.62, 0.17, Math.sin(a) * 2.62));
        }
        station.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), lineMat(BLUE, 0.4)));
      }
      const azPivot = new THREE.Group(); station.add(azPivot);
      const azMark = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 3), orangeLit);
      azMark.rotation.x = Math.PI / 2; azMark.position.set(0, 0.2, 2.05); azPivot.add(azMark);

      /* pedestal */
      const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.95, 0.2, 48), body); flange.position.y = 0.26; station.add(flange);
      const colGeo = new THREE.CylinderGeometry(0.42, 0.56, 1.5, 48);
      const column = new THREE.Mesh(colGeo, body); column.position.y = 1.11; station.add(column);
      { const e = edges(colGeo, BLUE, 0.35, 40); e.position.copy(column.position); station.add(e); }
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.028, 10, 48), orangeLit); band.rotation.x = Math.PI / 2; band.position.y = 1.42; station.add(band);

      /* azimuth head and elevation yoke */
      const head = new THREE.Group(); head.position.y = 1.92; station.add(head);
      head.add(new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.2, 48), metal));
      /* the elevation axle sits high enough, and the dish far enough forward of it, for the dish to clear the head and column at every elevation */
      const AX = 0.8;
      for (const x of [-0.52, 0.52]) {
        const armGeo = new THREE.BoxGeometry(0.12, AX + 0.17, 0.36);
        const arm = new THREE.Mesh(armGeo, body); arm.position.set(x, (AX + 0.28) / 2, 0); head.add(arm);
        const ae = edges(armGeo, BLUE, 0.5); ae.position.copy(arm.position); head.add(ae);
      }
      const elev = new THREE.Group(); elev.position.y = AX; head.add(elev);
      const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.2, 16), metal); axle.rotation.z = Math.PI / 2; elev.add(axle);

      /* parabolic dish opening along +Z */
      const R = 1.3, F = 0.74, Z0 = 0.46, DEPTH = R * R / (4 * F);
      const prof = []; for (let i = 0; i <= 28; i++) { const r = R * i / 28; prof.push(new THREE.Vector2(r, r * r / (4 * F))); }
      const dishGeo = new THREE.LatheGeometry(prof, 72); dishGeo.rotateX(Math.PI / 2); dishGeo.translate(0, 0, Z0);
      elev.add(new THREE.Mesh(dishGeo, dishMat));
      for (let k = 0; k < 12; k++) {
        const a = k / 12 * Math.PI * 2, pts = [];
        for (let i = 2; i <= 28; i++) { const r = R * i / 28 * 1.003; pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, r * r / (4 * F) + Z0 + 0.004)); }
        elev.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat(BLUE, 0.32)));
      }
      const rimMesh = new THREE.Mesh(new THREE.TorusGeometry(R, 0.035, 10, 96), metal); rimMesh.position.z = DEPTH + Z0; elev.add(rimMesh);
      const rimGlow = ring(R + 0.03, 0, BLUE, 0.85, false, 120); rimGlow.rotation.x = Math.PI / 2; rimGlow.position.z = DEPTH + Z0 + 0.01; elev.add(rimGlow);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.34, 24), body); hub.rotation.x = Math.PI / 2; hub.position.z = Z0 - 0.12; elev.add(hub);
      const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, Z0 - 0.2, 20), body); boom.rotation.x = Math.PI / 2; boom.position.z = (Z0 - 0.3) / 2; elev.add(boom);
      const FOCUS = new THREE.Vector3(0, 0, F + Z0);
      for (let k = 0; k < 3; k++) {
        const a = Math.PI / 2 + k * Math.PI * 2 / 3, r = R * 0.94;
        elev.add(strut(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, r * r / (4 * F) + Z0), FOCUS.clone().setZ(F + Z0 + 0.12), 0.016, metal));
      }
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.24, 24), metal); horn.rotation.x = -Math.PI / 2; horn.position.set(0, 0, F + Z0 + 0.1); elev.add(horn);
      const feed = new THREE.Object3D(); feed.position.copy(FOCUS); elev.add(feed);
      const feedGlow = glow(BLUE, 0.6, "77,193,255"); feedGlow.position.copy(FOCUS); elev.add(feedGlow);
      /* signal rings leaving the dish */
      const waves = [0, 1, 2].map(() => {
        const m = new THREE.Mesh(new THREE.RingGeometry(0.96, 1.0, 72), new THREE.MeshBasicMaterial({ color: BLUE, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
        elev.add(m); return m;
      });

      /* equipment cabinet with the VyomSat logo and status lights */
      const cab = new THREE.Group(); cab.position.set(-1.75, 0.16, 0.85); cab.rotation.y = 0.55; station.add(cab);
      const cabGeo = new THREE.BoxGeometry(0.9, 1.05, 0.6);
      const cabinet = new THREE.Mesh(cabGeo, body); cabinet.position.y = 0.525; cab.add(cabinet);
      { const e = edges(cabGeo, BLUE, 0.55); e.position.copy(cabinet.position); cab.add(e); }
      const vents = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.22), new THREE.MeshStandardMaterial({ map: gridTexture(8, 3, "#0c141e", "#2f5f8a"), metalness: 0.4, roughness: 0.6 }));
      vents.position.set(0, 0.24, 0.302); cab.add(vents);
      new THREE.TextureLoader().load("assets/img/logo/vyomsat-logo-192.png", (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        const logo = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.36), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }));
        logo.position.set(0, 0.7, 0.303); cab.add(logo);
      });
      const leds = [SIGNAL, SIGNAL, BLUE, ORANGE].map((c, i) => {
        const l = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 10), new THREE.MeshBasicMaterial({ color: c, transparent: true }));
        l.position.set(-0.24 + i * 0.16, 0.46, 0.31); cab.add(l); return l;
      });
      const cableCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(-1.45, 0.2, 0.62), new THREE.Vector3(-1.0, 0.19, 0.45), new THREE.Vector3(-0.6, 0.2, 0.25), new THREE.Vector3(-0.5, 0.34, 0.12)]);
      station.add(new THREE.Mesh(new THREE.TubeGeometry(cableCurve, 24, 0.035, 8), dark));

      /* VyomSat Alpha CubeSat on an inclined orbit */
      const sat = new THREE.Group(); scene.add(sat);
      {
        const s = 0.5;
        const boxGeo = new THREE.BoxGeometry(s, s * 1.1, s);
        sat.add(new THREE.Mesh(boxGeo, new THREE.MeshStandardMaterial({ color: 0x33465e, metalness: 0.55, roughness: 0.35, emissive: 0x0b1c33, emissiveIntensity: 0.6 })));
        sat.add(edges(boxGeo, BLUE, 0.9));
        const panelTex = gridTexture(4, 3, "#08213d", "#2f8fd6");
        for (const side of [-1, 1]) {
          const pg = new THREE.BoxGeometry(s * 1.5, s * 0.04, s * 0.9);
          const p = new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ map: panelTex, metalness: 0.5, roughness: 0.35, emissive: 0x062038, emissiveIntensity: 0.5 }));
          p.position.x = side * s * 1.28; sat.add(p);
          const pe = edges(pg, BLUE, 0.7); pe.position.copy(p.position); sat.add(pe);
        }
        const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, s * 0.8, 6), metal); ant.position.set(s * 0.25, s * 0.95, 0); sat.add(ant);
        const tip = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 10), orangeLit); tip.position.set(s * 0.25, s * 1.35, 0); sat.add(tip);
        sat.add(glow(BLUE, 1.1, "77,193,255"));
      }
      /* a pass that rises on the right, climbs high behind the station and sets on the left */
      const ORBIT_C = new THREE.Vector3(0, -4, -2), ORBIT_R = 8.2;
      const ORBIT_U = new THREE.Vector3(1, 0, 0), ORBIT_V = new THREE.Vector3(0, 0.94, -0.34).normalize();
      const orbitPos = (a, out) => out.copy(ORBIT_C).addScaledVector(ORBIT_U, Math.cos(a) * ORBIT_R).addScaledVector(ORBIT_V, Math.sin(a) * ORBIT_R);
      {
        const pts = []; for (let i = 0; i <= 200; i++) pts.push(orbitPos(i / 200 * Math.PI * 2, new THREE.Vector3()));
        const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat(BLUE, 0.34, true)); line.computeLineDistances(); scene.add(line);
      }

      /* link beam and data pulses: telemetry down in blue, commands up in orange */
      const beamMat = new THREE.MeshBasicMaterial({ color: BLUE, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1, 8, 1, true), beamMat); scene.add(beam);
      const pulses = [0, 1, 2, 3].map(i => { const p = i === 3 ? glow(ORANGE, 0.36, "255,170,90") : glow(BLUE, 0.32, "120,205,255"); scene.add(p); return p; });

      /* floating labels that follow the CubeSat, the station and the live link */
      const layer = document.createElement("div"); layer.className = "viz-labels"; host.appendChild(layer);
      const label = (text, color) => { const l = document.createElement("span"); l.className = "viz-label"; l.textContent = text; l.style.setProperty("--c", color); layer.appendChild(l); return l; };
      const labSat = label("VyomSat Alpha", "#00A3FF"), labStation = label("Ground station", "#FF6D00"), labLink = label(host.getAttribute("data-link-label") || "Telemetry link", "#2BD9A0");
      labLink.classList.add("below");
      const STATION_TAG = new THREE.Vector3(-2.35, 1.3, 1.1), proj = new THREE.Vector3(), mid = new THREE.Vector3();
      function place(lab, pos, show) {
        proj.copy(pos).project(camera);
        lab.style.transform = `translate(${((proj.x * 0.5 + 0.5) * host.clientWidth).toFixed(1)}px, ${((-proj.y * 0.5 + 0.5) * host.clientHeight).toFixed(1)}px)`;
        lab.style.opacity = show && proj.z < 1 ? "1" : "0";
      }

      /* tracking state */
      const pivot = new THREE.Vector3(), feedW = new THREE.Vector3(), satW = new THREE.Vector3(), v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
      let az = 1.1, el = 0.3, link = 0, orbitA = 0.75;
      const RISE = orbitPos(0.6, new THREE.Vector3());

      let px = 0, py = 0, tx = 0, ty = 0;
      const heroEl = host.closest(".hero");
      heroEl.addEventListener("pointermove", (e) => { const r = heroEl.getBoundingClientRect(); tx = (e.clientX - r.left) / r.width * 2 - 1; ty = (e.clientY - r.top) / r.height * 2 - 1; });
      heroEl.addEventListener("pointerleave", () => { tx = 0; ty = 0; });

      function step(t, dt) {
        /* camera: slow drift plus a little pointer parallax */
        px += (tx - px) * 0.04; py += (ty - py) * 0.04;
        const ca = 0.95 + Math.sin(t * 0.05) * 0.07 + px * 0.07;
        camera.position.set(Math.sin(ca) * 15.2, 4.4 - py * 0.5, Math.cos(ca) * 15.2);
        camera.lookAt(LOOK);

        /* satellite: slow across the sky, quick round the far side of the orbit */
        elev.getWorldPosition(pivot);
        orbitPos(orbitA, sat.position);
        v.subVectors(sat.position, pivot);
        const tAz = Math.atan2(v.x, v.z), tEl = Math.atan2(v.y, Math.hypot(v.x, v.z));
        const visible = tEl > 0.1;
        orbitA += dt * (visible ? 0.15 : 0.95);
        sat.rotation.set(0.25, -orbitA + Math.PI / 2, 0.2 + Math.sin(t * 0.5) * 0.1);
        sat.scale.setScalar(THREE.MathUtils.clamp((tEl + 0.05) * 6, 0.001, 1));

        /* dish tracks the satellite while it is above the horizon, then parks facing the next rise */
        let goalAz = tAz, goalEl = Math.min(tEl, 1.45);
        if (!visible) { v.subVectors(RISE, pivot); goalAz = Math.atan2(v.x, v.z); goalEl = 0.22; }
        const k = Math.min(1, dt * (visible ? 5 : 1.1));
        az += wrap(goalAz - az) * k;
        el += (goalEl - el) * k;
        head.rotation.y = az; elev.rotation.x = -el; azPivot.rotation.y = az;
        const locked = visible && Math.abs(wrap(tAz - az)) < 0.2 && Math.abs(tEl - el) < 0.2;
        link += ((locked ? 1 : 0) - link) * Math.min(1, dt * 3);

        /* beam from the feed to the satellite */
        feed.getWorldPosition(feedW); satW.copy(sat.position);
        v.subVectors(satW, feedW); const len = v.length();
        beam.position.copy(feedW).addScaledVector(v, 0.5); beam.scale.set(1, len, 1);
        beam.quaternion.setFromUnitVectors(up, v.normalize());
        beamMat.opacity = link * 0.55;
        pulses.forEach((p, i) => {
          const u = (t * 0.55 + i / pulses.length) % 1;
          if (i === 3) p.position.lerpVectors(feedW, satW, u); else p.position.lerpVectors(satW, feedW, u);
          p.material.opacity = link * Math.sin(u * Math.PI);
        });
        waves.forEach((w, i) => {
          const u = (t * 0.45 + i / waves.length) % 1;
          w.position.z = DEPTH + Z0 + 0.1 + u * 1.8; w.scale.setScalar(1 + u * 0.9);
          w.material.opacity = link * 0.45 * (1 - u);
        });
        feedGlow.material.opacity = 0.5 + link * 0.5;
        place(labSat, sat.position, visible);
        place(labStation, STATION_TAG, true);
        place(labLink, mid.lerpVectors(feedW, satW, 0.5), link > 0.5);

        /* cabinet lights */
        leds[1].material.opacity = link > 0.5 ? (Math.sin(t * 14) > 0 ? 1 : 0.25) : 0.25;
        leds[2].material.opacity = Math.sin(t * 9 + 1) > -0.2 ? 1 : 0.3;
        leds[3].material.opacity = Math.sin(t * 2.2) > 0.6 ? 1 : 0.35;
      }

      function resize() {
        const w = host.clientWidth || 600, h = host.clientHeight || 500;
        renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
      }
      resize(); new ResizeObserver(resize).observe(host);

      let onScreen = true, raf = 0, last = performance.now(), t = 0;
      function loop(now) {
        cancelAnimationFrame(raf);
        if (!onScreen || document.hidden) return;
        const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
        step(t, dt); renderer.render(scene, camera);
        raf = requestAnimationFrame(loop);
      }
      if (reduce) {
        /* one still frame with the dish locked on */
        for (let i = 0; i < 420; i++) step(i / 60, 1 / 60);
        renderer.render(scene, camera);
        return;
      }
      new IntersectionObserver((es) => { onScreen = es[0].isIntersecting; if (onScreen) { last = performance.now(); loop(last); } }, { threshold: 0.01 }).observe(host);
      document.addEventListener("visibilitychange", () => { if (!document.hidden) { last = performance.now(); loop(last); } });
      loop(performance.now());
    }

    if (host) start();
  }
})();
