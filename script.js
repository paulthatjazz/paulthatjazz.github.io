(() => {
    const canvas = document.getElementById("starfield");
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const PALETTE = [
        { r: 62, g: 224, b: 255 },   // cyan
        { r: 255, g: 78, b: 205 },    // magenta
        { r: 184, g: 245, b: 74 },    // lime
        { r: 255, g: 184, b: 77 },    // amber
        { r: 155, g: 123, b: 255 },   // violet
        { r: 236, g: 236, b: 240 },   // soft white
    ];

    const HOVER_RADIUS = 180;
    const LINK_RADIUS = 130;
    const MAX_LINKS_PER_STAR = 4;

    let stars = [];
    let dust = [];
    let shootingStars = [];
    let nextShootAt = 0;
    let width = 0;
    let height = 0;
    let dpr = 1;
    let mouse = { x: 0, y: 0, active: false };
    let targetMouse = { x: 0, y: 0, active: false };
    let rafId = null;
    let lastTime = 0;

    function starCount() {
        const area = width * height;
        return Math.min(220, Math.max(80, Math.floor(area / 9000)));
    }

    function dustCount() {
        const area = width * height;
        return Math.min(900, Math.max(320, Math.floor(area / 1800)));
    }

    function createStar() {
        const color = PALETTE[Math.floor(Math.random() * PALETTE.length)];
        const layer = Math.random();
        return {
            x: Math.random() * width,
            y: Math.random() * height,
            z: 0.35 + layer * 0.65,
            radius: 0.4 + Math.random() * 1.8,
            color,
            twinkleSpeed: 0.4 + Math.random() * 1.8,
            twinklePhase: Math.random() * Math.PI * 2,
            driftX: (Math.random() - 0.5) * 0.015,
            driftY: (Math.random() - 0.5) * 0.01,
            pulse: Math.random() > 0.88,
            activation: 0,
            screenX: 0,
            screenY: 0,
        };
    }

    function createDust() {
        const color = PALETTE[Math.floor(Math.random() * PALETTE.length)];
        const depth = Math.random();
        return {
            x: Math.random() * width,
            y: Math.random() * height,
            z: 0.15 + depth * 0.7,
            radius: 0.15 + Math.random() * 0.85,
            color,
            alpha: 0.08 + Math.random() * 0.28,
            twinkleSpeed: 0.2 + Math.random() * 1.2,
            twinklePhase: Math.random() * Math.PI * 2,
            driftX: (Math.random() - 0.5) * 0.04,
            driftY: 0.008 + Math.random() * 0.035,
            wobble: Math.random() * Math.PI * 2,
            soft: Math.random() > 0.55,
        };
    }

    function initStars() {
        stars = Array.from({ length: starCount() }, createStar);
    }

    function initDust() {
        dust = Array.from({ length: dustCount() }, createDust);
    }

    function spawnShootingStar() {
        const color = PALETTE[Math.floor(Math.random() * PALETTE.length)];
        const fromLeft = Math.random() > 0.35;
        const angle = fromLeft
            ? Math.PI * 0.12 + Math.random() * 0.35
            : Math.PI * 0.55 + Math.random() * 0.3;
        const speed = 0.55 + Math.random() * 0.75;
        const length = 80 + Math.random() * 140;

        let x;
        let y;
        if (fromLeft) {
            x = -40 - Math.random() * 80;
            y = Math.random() * height * 0.55;
        } else {
            x = Math.random() * width * 0.7;
            y = -30 - Math.random() * 60;
        }

        shootingStars.push({
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            length,
            life: 1,
            decay: 0.004 + Math.random() * 0.006,
            width: 1.2 + Math.random() * 1.8,
            color,
            sparkle: Math.random() > 0.4,
        });
    }

    function scheduleNextShoot(now) {
        nextShootAt = now + 1800 + Math.random() * 4200;
    }

    function updateShootingStars(dt, now) {
        if (now >= nextShootAt && shootingStars.length < 3) {
            spawnShootingStar();
            // Occasional double streak
            if (Math.random() > 0.78) {
                spawnShootingStar();
            }
            scheduleNextShoot(now);
        }

        for (let i = shootingStars.length - 1; i >= 0; i--) {
            const s = shootingStars[i];
            s.x += s.vx * dt;
            s.y += s.vy * dt;
            s.life -= s.decay * (dt / 16);

            if (
                s.life <= 0 ||
                s.x > width + 200 ||
                s.y > height + 200 ||
                s.x < -200
            ) {
                shootingStars.splice(i, 1);
            }
        }
    }

    function drawShootingStars() {
        for (const s of shootingStars) {
            const { r, g, b } = s.color;
            const speed = Math.hypot(s.vx, s.vy) || 1;
            const tx = (s.vx / speed) * s.length;
            const ty = (s.vy / speed) * s.length;
            const fade = Math.min(1, s.life * 1.4);
            const headX = s.x;
            const headY = s.y;
            const tailX = s.x - tx;
            const tailY = s.y - ty;

            const gradient = ctx.createLinearGradient(tailX, tailY, headX, headY);
            gradient.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0)`);
            gradient.addColorStop(0.45, `rgba(${r}, ${g}, ${b}, ${0.35 * fade})`);
            gradient.addColorStop(0.85, `rgba(255, 255, 255, ${0.75 * fade})`);
            gradient.addColorStop(1, `rgba(255, 255, 255, ${fade})`);

            ctx.beginPath();
            ctx.strokeStyle = gradient;
            ctx.lineWidth = s.width * fade;
            ctx.lineCap = "round";
            ctx.moveTo(tailX, tailY);
            ctx.lineTo(headX, headY);
            ctx.stroke();

            // Bright head glow
            const glow = 6 + s.width * 3;
            const headGlow = ctx.createRadialGradient(headX, headY, 0, headX, headY, glow);
            headGlow.addColorStop(0, `rgba(255, 255, 255, ${0.9 * fade})`);
            headGlow.addColorStop(0.35, `rgba(${r}, ${g}, ${b}, ${0.55 * fade})`);
            headGlow.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
            ctx.beginPath();
            ctx.fillStyle = headGlow;
            ctx.arc(headX, headY, glow, 0, Math.PI * 2);
            ctx.fill();

            if (s.sparkle) {
                ctx.beginPath();
                ctx.fillStyle = `rgba(255, 255, 255, ${fade})`;
                ctx.arc(headX, headY, 1.4, 0, Math.PI * 2);
                ctx.fill();
            }
        }
    }

    function resize() {
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        width = window.innerWidth;
        height = window.innerHeight;
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        initStars();
        initDust();
        shootingStars = [];
    }

    function updateActivation(parallaxX, parallaxY) {
        const hoverR = HOVER_RADIUS * (Math.min(width, height) / 900 + 0.55);

        for (const star of stars) {
            star.screenX = star.x + parallaxX * star.z;
            star.screenY = star.y + parallaxY * star.z;

            let target = 0;
            if (mouse.active) {
                const dx = star.screenX - mouse.x;
                const dy = star.screenY - mouse.y;
                const dist = Math.hypot(dx, dy);
                if (dist < hoverR) {
                    // Soft falloff — closer stars light up more
                    target = Math.pow(1 - dist / hoverR, 1.35);
                }
            }

            star.activation += (target - star.activation) * 0.14;
            if (star.activation < 0.002) star.activation = 0;
        }
    }

    function drawNeuralNetwork() {
        const active = stars
            .filter((s) => s.activation > 0.04)
            .sort((a, b) => b.activation - a.activation);

        if (active.length < 2) return;

        // Hub spokes from cursor to the nearest activated nodes
        if (mouse.active) {
            const hubCount = Math.min(8, active.length);
            for (let i = 0; i < hubCount; i++) {
                const star = active[i];
                const alpha = star.activation * 0.45;
                const { r, g, b } = star.color;

                ctx.beginPath();
                ctx.moveTo(mouse.x, mouse.y);
                ctx.lineTo(star.screenX, star.screenY);
                ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${alpha})`;
                ctx.lineWidth = 0.8 + star.activation * 1.2;
                ctx.stroke();
            }
        }

        // Node-to-node links among activated stars (neural mesh)
        for (let i = 0; i < active.length; i++) {
            const a = active[i];
            const neighbors = [];

            for (let j = 0; j < active.length; j++) {
                if (i === j) continue;
                const b = active[j];
                const dist = Math.hypot(a.screenX - b.screenX, a.screenY - b.screenY);
                if (dist < LINK_RADIUS) {
                    neighbors.push({ star: b, dist, index: j });
                }
            }

            neighbors.sort((x, y) => x.dist - y.dist);

            for (let k = 0; k < Math.min(MAX_LINKS_PER_STAR, neighbors.length); k++) {
                const { star: b, dist, index: j } = neighbors[k];
                // Draw each pair once
                if (j < i) continue;

                const strength = Math.min(a.activation, b.activation) * (1 - dist / LINK_RADIUS);
                if (strength < 0.03) continue;

                const t = a.activation / (a.activation + b.activation || 1);
                const r = Math.round(a.color.r * (1 - t) + b.color.r * t);
                const g = Math.round(a.color.g * (1 - t) + b.color.g * t);
                const bl = Math.round(a.color.b * (1 - t) + b.color.b * t);

                ctx.beginPath();
                ctx.moveTo(a.screenX, a.screenY);
                ctx.lineTo(b.screenX, b.screenY);
                ctx.strokeStyle = `rgba(${r}, ${g}, ${bl}, ${strength * 0.75})`;
                ctx.lineWidth = 0.5 + strength * 1.6;
                ctx.stroke();

                // Small synapse node at midpoint
                const mx = (a.screenX + b.screenX) / 2;
                const my = (a.screenY + b.screenY) / 2;
                ctx.beginPath();
                ctx.fillStyle = `rgba(${r}, ${g}, ${bl}, ${strength * 0.9})`;
                ctx.arc(mx, my, 1 + strength * 1.5, 0, Math.PI * 2);
                ctx.fill();
            }
        }
    }

    function drawAmbientLinks(time) {
        const maxDist = Math.min(110, width * 0.09);
        const candidates = stars.filter((s) => s.z > 0.6);

        for (let i = 0; i < candidates.length; i++) {
            const a = candidates[i];
            if (a.activation > 0.2) continue;

            for (let j = i + 1; j < candidates.length; j++) {
                const b = candidates[j];
                if (b.activation > 0.2) continue;

                const dx = a.screenX - b.screenX;
                const dy = a.screenY - b.screenY;
                const dist = Math.hypot(dx, dy);
                if (dist > maxDist || dist < 20) continue;
                // Sparse ambient constellation — only a fraction of pairs
                if ((a.twinklePhase + b.twinklePhase) % 1 > 0.18) continue;

                const alpha = (1 - dist / maxDist) * 0.06;
                const pulse = 0.5 + 0.5 * Math.sin(time * 0.00035 + a.twinklePhase);
                const r = Math.round(a.color.r * 0.5 + b.color.r * 0.5);
                const g = Math.round(a.color.g * 0.5 + b.color.g * 0.5);
                const bl = Math.round(a.color.b * 0.5 + b.color.b * 0.5);

                ctx.beginPath();
                ctx.moveTo(a.screenX, a.screenY);
                ctx.lineTo(b.screenX, b.screenY);
                ctx.strokeStyle = `rgba(${r}, ${g}, ${bl}, ${alpha * pulse})`;
                ctx.lineWidth = 0.5;
                ctx.stroke();
            }
        }
    }

    function draw(time) {
        const dt = Math.min(32, time - lastTime || 16);
        lastTime = time;

        mouse.x += (targetMouse.x - mouse.x) * 0.18;
        mouse.y += (targetMouse.y - mouse.y) * 0.18;
        mouse.active = targetMouse.active;

        const parallaxX = mouse.active ? ((mouse.x / width) - 0.5) * 24 : 0;
        const parallaxY = mouse.active ? ((mouse.y / height) - 0.5) * 16 : 0;

        ctx.clearRect(0, 0, width, height);

        // Space dust — dense fine grain behind the stars
        for (const mote of dust) {
            if (!prefersReducedMotion) {
                mote.wobble += 0.012 * (dt / 16);
                mote.x += (mote.driftX + Math.sin(mote.wobble) * 0.02) * mote.z * (dt / 16);
                mote.y += mote.driftY * mote.z * (dt / 16);

                if (mote.x < -10) mote.x = width + 10;
                if (mote.x > width + 10) mote.x = -10;
                if (mote.y > height + 10) {
                    mote.y = -10;
                    mote.x = Math.random() * width;
                }
                if (mote.y < -10) mote.y = height + 10;
            }

            const px = mote.x + parallaxX * mote.z * 0.45;
            const py = mote.y + parallaxY * mote.z * 0.45;
            const flicker = prefersReducedMotion
                ? 1
                : 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(time * 0.0008 * mote.twinkleSpeed + mote.twinklePhase));

            let nearBoost = 0;
            if (mouse.active) {
                const dist = Math.hypot(px - mouse.x, py - mouse.y);
                if (dist < HOVER_RADIUS * 1.1) {
                    nearBoost = (1 - dist / (HOVER_RADIUS * 1.1)) * 0.55;
                }
            }

            const { r, g, b } = mote.color;
            const alpha = Math.min(0.85, mote.alpha * flicker + nearBoost);
            const size = mote.radius * (0.7 + mote.z * 0.6) * (1 + nearBoost * 0.8);

            if (mote.soft) {
                const glow = size * (2.5 + nearBoost * 3);
                const gradient = ctx.createRadialGradient(px, py, 0, px, py, glow);
                gradient.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${alpha * 0.55})`);
                gradient.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
                ctx.beginPath();
                ctx.fillStyle = gradient;
                ctx.arc(px, py, glow, 0, Math.PI * 2);
                ctx.fill();
            }

            ctx.beginPath();
            ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha})`;
            ctx.arc(px, py, size, 0, Math.PI * 2);
            ctx.fill();
        }

        for (const star of stars) {
            if (!prefersReducedMotion) {
                star.x += star.driftX * star.z * (dt / 16);
                star.y += star.driftY * star.z * (dt / 16);

                if (star.x < -20) star.x = width + 20;
                if (star.x > width + 20) star.x = -20;
                if (star.y < -20) star.y = height + 20;
                if (star.y > height + 20) star.y = -20;
            }
        }

        updateActivation(parallaxX, parallaxY);

        if (!prefersReducedMotion) {
            drawAmbientLinks(time);
            drawNeuralNetwork();
        }

        for (const star of stars) {
            const twinkle = prefersReducedMotion
                ? 0.75
                : 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * 0.001 * star.twinkleSpeed + star.twinklePhase));

            const boost = star.activation;
            const brightness = Math.min(1, twinkle * (1 - boost * 0.35) + boost * 1.15);
            const { r, g, b } = star.color;
            const radius = star.radius * star.z * (1 + boost * 1.8);
            const px = star.screenX;
            const py = star.screenY;

            // Ambient pulse glow
            if ((star.pulse || boost > 0.05) && !prefersReducedMotion) {
                const glow = radius * (2.2 + twinkle + boost * 4);
                const gradient = ctx.createRadialGradient(px, py, 0, px, py, glow);
                gradient.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${(0.28 + boost * 0.55) * brightness})`);
                gradient.addColorStop(0.45, `rgba(${r}, ${g}, ${b}, ${boost * 0.2})`);
                gradient.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
                ctx.beginPath();
                ctx.fillStyle = gradient;
                ctx.arc(px, py, glow, 0, Math.PI * 2);
                ctx.fill();
            }

            ctx.beginPath();
            ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${brightness})`;
            ctx.arc(px, py, radius, 0, Math.PI * 2);
            ctx.fill();

            // Hot core when strongly activated
            if (boost > 0.25) {
                ctx.beginPath();
                ctx.fillStyle = `rgba(255, 255, 255, ${boost * 0.85})`;
                ctx.arc(px, py, radius * 0.4, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        if (!prefersReducedMotion) {
            updateShootingStars(dt, time);
            drawShootingStars();
            rafId = requestAnimationFrame(draw);
        }
    }

    function setPointer(clientX, clientY, active) {
        targetMouse.x = clientX;
        targetMouse.y = clientY;
        targetMouse.active = active;
        if (!mouse.x && !mouse.y) {
            mouse.x = clientX;
            mouse.y = clientY;
        }
    }

    function onPointerMove(event) {
        setPointer(event.clientX, event.clientY, true);
    }

    function onPointerLeave() {
        targetMouse.active = false;
    }

    function onTouchMove(event) {
        if (!event.touches.length) return;
        setPointer(event.touches[0].clientX, event.touches[0].clientY, true);
    }

    function onTouchEnd() {
        targetMouse.active = false;
    }

    function setupPanels() {
        const order = ["home", "about", "projects", "publications"];
        const panels = document.querySelectorAll(".panel");
        const triggers = document.querySelectorAll("[data-panel]");
        const navButtons = document.querySelectorAll(".nav-btn");
        const dots = document.querySelectorAll(".panel-dots .dot");
        const prevBtn = document.getElementById("panel-prev");
        const nextBtn = document.getElementById("panel-next");
        const main = document.querySelector("main");
        const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        let current = "home";
        let transitioning = false;
        let firstShow = true;

        function syncChrome(id) {
            const index = order.indexOf(id);
            navButtons.forEach((btn) => {
                btn.classList.toggle("active", btn.dataset.panel === id);
            });
            dots.forEach((dot) => {
                dot.classList.toggle("active", dot.dataset.dot === id);
            });
            if (prevBtn) prevBtn.disabled = index === 0;
            if (nextBtn) nextBtn.disabled = index === order.length - 1;
        }

        function applyPanel(id) {
            panels.forEach((panel) => {
                const isActive = panel.id === id;
                panel.classList.toggle("active", isActive);
                if (isActive) {
                    panel.removeAttribute("hidden");
                } else {
                    panel.setAttribute("hidden", "");
                }
            });
        }

        function showPanel(id, { glitch = true } = {}) {
            if (!order.includes(id) || (id === current && !firstShow) || transitioning) return;

            const previous = current;
            const isBoot = firstShow;
            current = id;
            syncChrome(id);

            if (!glitch || prefersReducedMotion) {
                firstShow = false;
                applyPanel(id);
                return;
            }

            transitioning = true;
            const outgoing = isBoot ? null : document.getElementById(previous);
            const incoming = document.getElementById(id);
            const shell = document.querySelector(".shell");
            const starfield = document.getElementById("starfield");
            firstShow = false;

            if (isBoot) {
                shell?.classList.add("is-booting");
                starfield?.classList.add("is-booting");
                main?.classList.add("is-glitching");
                applyPanel(id);
                incoming?.classList.add("glitch-boot");

                window.setTimeout(() => {
                    incoming?.classList.remove("glitch-boot");
                    shell?.classList.remove("is-booting");
                    starfield?.classList.remove("is-booting");
                    main?.classList.remove("is-glitching");
                    transitioning = false;
                }, 1150);
                return;
            }

            main?.classList.add("is-glitching");
            outgoing?.classList.add("glitch-out");

            window.setTimeout(() => {
                applyPanel(id);
                outgoing?.classList.remove("glitch-out");
                incoming?.classList.add("glitch-in");

                window.setTimeout(() => {
                    incoming?.classList.remove("glitch-in");
                    main?.classList.remove("is-glitching");
                    transitioning = false;
                }, 460);
            }, 220);
        }

        function step(delta) {
            const next = order.indexOf(current) + delta;
            if (next < 0 || next >= order.length) return;
            showPanel(order[next]);
        }

        triggers.forEach((el) => {
            el.addEventListener("click", () => {
                const id = el.dataset.panel;
                if (id) showPanel(id);
            });
        });

        prevBtn?.addEventListener("click", () => step(-1));
        nextBtn?.addEventListener("click", () => step(1));

        window.addEventListener("keydown", (event) => {
            if (event.target.matches("input, textarea, select, [contenteditable]")) return;
            if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
                event.preventDefault();
                step(-1);
            } else if (event.key === "ArrowRight" || event.key === "ArrowDown") {
                event.preventDefault();
                step(1);
            }
        });

        // Start empty, then pause briefly before glitch-zoom boot
        panels.forEach((panel) => {
            panel.classList.remove("active");
            panel.setAttribute("hidden", "");
        });
        current = "";
        syncChrome("home");
        window.setTimeout(() => {
            showPanel("home");
        }, 1000);

        return { step };
    }

    const detailControllers = [];

    function setupGlitchDetail({
        items,
        triggerAttr,
        listViewId,
        detailViewId,
        titleId,
        bodyId,
        footerId,
        backId,
        fillExtra,
    }) {
        const listView = document.getElementById(listViewId);
        const detailView = document.getElementById(detailViewId);
        const titleEl = document.getElementById(titleId);
        const bodyEl = document.getElementById(bodyId);
        const footerEl = document.getElementById(footerId);
        const backBtn = document.getElementById(backId);
        const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        let showingDetail = false;
        let transitioning = false;
        let lastFocus = null;

        function fillDetail(item) {
            titleEl.textContent = item.title;
            bodyEl.innerHTML = "";

            if (fillExtra) {
                fillExtra(bodyEl, item);
            } else {
                bodyEl.innerHTML = item.body.map((p) => `<p>${p}</p>`).join("");
            }

            footerEl.innerHTML = "";

            if (item.link) {
                const link = document.createElement("a");
                link.href = item.link.href;
                link.target = "_blank";
                link.rel = "noopener";
                link.className = "text-link";
                link.innerHTML = `${item.link.label} <i class="fas fa-arrow-up-right-from-square"></i>`;
                footerEl.appendChild(link);
            }

            if (item.status) {
                const status = document.createElement("span");
                status.className = "status";
                status.textContent = item.status;
                footerEl.appendChild(status);
            }
        }

        function swapViews(fromView, toView, after) {
            if (prefersReducedMotion) {
                fromView.classList.remove("is-active");
                fromView.setAttribute("hidden", "");
                toView.classList.add("is-active");
                toView.removeAttribute("hidden");
                after?.();
                transitioning = false;
                return;
            }

            fromView.classList.add("glitch-out");

            window.setTimeout(() => {
                fromView.classList.remove("is-active", "glitch-out");
                fromView.setAttribute("hidden", "");
                toView.classList.add("is-active", "glitch-in");
                toView.removeAttribute("hidden");

                window.setTimeout(() => {
                    toView.classList.remove("glitch-in");
                    after?.();
                    transitioning = false;
                }, 460);
            }, 220);
        }

        function openDetail(id) {
            const item = items[id];
            if (!item || !listView || !detailView || transitioning || showingDetail) return;

            transitioning = true;
            showingDetail = true;
            lastFocus = document.activeElement;
            fillDetail(item);
            swapViews(listView, detailView, () => backBtn?.focus());
        }

        function closeDetail() {
            if (!showingDetail || transitioning || !listView || !detailView) return;

            transitioning = true;
            showingDetail = false;
            swapViews(detailView, listView, () => {
                if (lastFocus && typeof lastFocus.focus === "function") {
                    lastFocus.focus();
                }
            });
        }

        document.querySelectorAll(`[${triggerAttr}]`).forEach((btn) => {
            btn.addEventListener("click", () => openDetail(btn.getAttribute(triggerAttr)));
        });

        backBtn?.addEventListener("click", closeDetail);

        window.addEventListener("keydown", (event) => {
            if (event.key === "Escape" && showingDetail) {
                event.preventDefault();
                closeDetail();
            }
        });

        detailControllers.push({
            isOpen: () => showingDetail,
            close: closeDetail,
        });
    }

    function setupSwipe(step) {
        const shell = document.querySelector(".shell");
        if (!shell) return;

        const THRESHOLD = 56;
        let startX = 0;
        let startY = 0;
        let tracking = false;
        let axis = null;

        function openDetailController() {
            return detailControllers.find((controller) => controller.isOpen());
        }

        shell.addEventListener(
            "touchstart",
            (event) => {
                if (event.touches.length !== 1) return;
                const touch = event.touches[0];
                startX = touch.clientX;
                startY = touch.clientY;
                tracking = true;
                axis = null;
            },
            { passive: true }
        );

        shell.addEventListener(
            "touchmove",
            (event) => {
                if (!tracking || event.touches.length !== 1) return;
                const touch = event.touches[0];
                const dx = touch.clientX - startX;
                const dy = touch.clientY - startY;

                if (axis === null && (Math.abs(dx) > 10 || Math.abs(dy) > 10)) {
                    axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
                }

                // Keep horizontal swipes from fighting the page; allow vertical scroll
                if (axis === "x" && event.cancelable) {
                    event.preventDefault();
                }
            },
            { passive: false }
        );

        function endSwipe(event) {
            if (!tracking) return;
            tracking = false;

            if (axis !== "x") return;

            const touch = event.changedTouches[0];
            if (!touch) return;

            const dx = touch.clientX - startX;
            const dy = touch.clientY - startY;
            if (Math.abs(dx) < THRESHOLD || Math.abs(dx) < Math.abs(dy) * 1.15) return;

            const openDetail = openDetailController();

            if (dx > 0) {
                // swipe right → back
                if (openDetail) openDetail.close();
                else step(-1);
            } else if (!openDetail) {
                // swipe left → next panel
                step(1);
            }
        }

        shell.addEventListener("touchend", endSwipe, { passive: true });
        shell.addEventListener("touchcancel", () => {
            tracking = false;
            axis = null;
        }, { passive: true });
    }

    function setupProjectDetail() {
        setupGlitchDetail({
            items: {
                limmma: {
                    title: "LIMMMA",
                    body: [
                        "Landscapes Integrative Mapping and Modelling for Multifunctional Analysis — a tool and platform for multifunctional landscape analysis.",
                        "Built at the Predictive Analytics Lab (PAL) to support integrative mapping and modelling across landscape functions.",
                    ],
                    link: {
                        href: "https://wearepal.ai/projects/ssrp",
                        label: "More about LIMMMA",
                    },
                },
                hum19: {
                    title: "HUM19",
                    body: [
                        "HUM19 is a standalone collection of 19th-century literature that draws on the same linguistic methodology developed for Hansard at Huddersfield.",
                        "Using tools such as word frequency analysis, KWIC displays, and visualisations like word clouds, HUM19 allows users to explore patterns of language and meaning in literary texts from the period.",
                    ],
                    status: "Currently unavailable",
                },
                hansard: {
                    title: "Hansard at Huddersfield",
                    body: [
                        "Hansard at Huddersfield is a web-based interface that applies linguistic functions to the Hansard corpus, sourced from parliamentary records.",
                        "It includes features such as word frequency analysis, visualisations like word clouds, and key-word-in-context (KWIC) displays.",
                    ],
                    status: "Currently unavailable",
                },
            },
            triggerAttr: "data-project",
            listViewId: "project-list-view",
            detailViewId: "project-detail-view",
            titleId: "project-detail-title",
            bodyId: "project-detail-body",
            footerId: "project-detail-footer",
            backId: "project-back",
        });
    }

    function setupPublicationDetail() {
        setupGlitchDetail({
            items: {
                "national-targets": {
                    title: "National targets, local landscapes: Challenges and possibilities for sustainable multifunctional land use planning in England",
                    authors: "Izabela Delabre, Fiona Marshall, Viola King Forbes, Paul Crossley, Novi Quadrianto and Jeremy Reffin",
                    venue: "Environmental Impact Assessment Review, 2026",
                    body: [
                        "Examines challenges in achieving sustainable multifunctional landscapes in England — including mitigation hierarchy gaps, national–local misalignment, and fragmented spatial analysis — through a Wealden District case study, and explores possibilities such as participatory planning and open-access spatial modelling platforms like LIMMMA.",
                    ],
                    link: {
                        href: "https://www.sciencedirect.com/science/article/pii/S019592552600185X?via%3Dihub",
                        label: "View publication",
                    },
                },
                "hansard-ijhac": {
                    title: "Hansard at Huddersfield: Adapting Corpus Linguistic Methods for Non-Specialist Use",
                    authors: "Alexander von Lünen, Lesley Jeffries, Fransina Stradling, Hugo Sanjurjo González and Paul Crossley",
                    venue: "International Journal of Humanities and Arts Computing, 2023",
                    body: [
                        "This paper describes how corpus linguistic methods developed for Hansard at Huddersfield were adapted for non-specialist audiences, making parliamentary language data more approachable through accessible interfaces and visualisations.",
                    ],
                    link: {
                        href: "https://www.euppublishing.com/doi/10.3366/ijhac.2023.0298",
                        label: "View publication",
                    },
                },
            },
            triggerAttr: "data-publication",
            listViewId: "pub-list-view",
            detailViewId: "pub-detail-view",
            titleId: "pub-detail-title",
            bodyId: "pub-detail-body",
            footerId: "pub-detail-footer",
            backId: "pub-back",
            fillExtra(bodyEl, item) {
                const meta = document.createElement("p");
                meta.className = "pub-meta";
                meta.innerHTML = `${item.authors} — <em>${item.venue}</em>`;
                bodyEl.appendChild(meta);
                item.body.forEach((text) => {
                    const p = document.createElement("p");
                    p.textContent = text;
                    bodyEl.appendChild(p);
                });
            },
        });
    }

    const yearEl = document.getElementById("year");
    if (yearEl) yearEl.textContent = String(new Date().getFullYear());

    resize();
    const panelNav = setupPanels();
    setupProjectDetail();
    setupPublicationDetail();
    setupSwipe(panelNav.step);
    document.querySelectorAll(".about-copy mark").forEach((mark) => {
        const duration = 11 + Math.random() * 10;
        const delay = -Math.random() * duration;
        mark.style.setProperty("--hl-duration", `${duration.toFixed(2)}s`);
        mark.style.setProperty("--hl-delay", `${delay.toFixed(2)}s`);
    });
    setupPaperclipRain();
    scheduleNextShoot(performance.now() + 800);
    draw(performance.now());

    window.addEventListener("resize", () => {
        cancelAnimationFrame(rafId);
        resize();
        lastTime = 0;
        draw(performance.now());
    });

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerleave", onPointerLeave);
    document.addEventListener("mouseleave", onPointerLeave);
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("touchend", onTouchEnd);
    window.addEventListener("touchcancel", onTouchEnd);
})();

function setupPaperclipRain() {
    const trigger = document.getElementById("paperclip-trigger");
    if (!trigger) return;

    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raining = false;
    let rainId = 0;
    let active = 0;
    const MAX_ACTIVE = 40;

    function spawnClip() {
        if (active >= MAX_ACTIVE) return;

        const rect = trigger.getBoundingClientRect();
        const clip = document.createElement("span");
        clip.className = "falling-paperclip";
        clip.textContent = "📎";
        clip.setAttribute("aria-hidden", "true");

        const startX = rect.left + rect.width / 2 + (Math.random() - 0.5) * 10;
        const startY = rect.top + rect.height / 2;
        const drift = (Math.random() - 0.5) * 140;
        const duration = 1.6 + Math.random() * 1.6;
        const spinStart = (Math.random() - 0.5) * 40;
        const spinEnd = spinStart + (Math.random() > 0.5 ? 1 : -1) * (180 + Math.random() * 420);
        const fallDistance = window.innerHeight - startY + 40 + Math.random() * 60;
        const size = 0.85 + Math.random() * 0.55;

        clip.style.left = `${startX}px`;
        clip.style.top = `${startY}px`;
        clip.style.fontSize = `${size}rem`;
        clip.style.setProperty("--drift", `${drift.toFixed(1)}px`);
        clip.style.setProperty("--fall-distance", `${fallDistance.toFixed(1)}px`);
        clip.style.setProperty("--fall-duration", `${duration.toFixed(2)}s`);
        clip.style.setProperty("--spin-start", `${spinStart.toFixed(1)}deg`);
        clip.style.setProperty("--spin-end", `${spinEnd.toFixed(1)}deg`);

        document.body.appendChild(clip);
        active += 1;

        clip.addEventListener(
            "animationend",
            () => {
                clip.remove();
                active = Math.max(0, active - 1);
            },
            { once: true }
        );
    }

    function startRain() {
        if (prefersReducedMotion || raining) return;
        raining = true;

        const burst = () => {
            const count = 2 + Math.floor(Math.random() * 3);
            for (let i = 0; i < count; i++) {
                window.setTimeout(spawnClip, i * 40);
            }
        };

        burst();
        rainId = window.setInterval(burst, 120);
    }

    function stopRain() {
        raining = false;
        window.clearInterval(rainId);
    }

    trigger.addEventListener("pointerenter", startRain);
    trigger.addEventListener("pointerleave", stopRain);
    // Touch: brief shower on tap
    trigger.addEventListener("click", () => {
        if (prefersReducedMotion) return;
        for (let i = 0; i < 10; i++) {
            window.setTimeout(spawnClip, i * 50);
        }
    });
}