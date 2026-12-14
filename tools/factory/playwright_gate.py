import json
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173"
OUT = Path(sys.argv[2] if len(sys.argv) > 2 else "/tmp/civitas-gate")
OUT.mkdir(parents=True, exist_ok=True)


def check_non_blank_canvas(page) -> dict:
    return page.evaluate("""() => {
        const canvases = Array.from(document.querySelectorAll('canvas'));
        if (!canvases.length) return { ok: false, reason: 'no canvas element' };
        const c = canvases[0];
        const r = c.getBoundingClientRect();
        if (r.width < 200 || r.height < 200) return { ok: false, reason: 'tiny canvas', w: r.width, h: r.height };
        // Sample pixels cleanly via 2D copy so both 2D and WebGL preserveDrawingBuffer/live frame work
        const probe = document.createElement('canvas');
        probe.width = 64;
        probe.height = 64;
        const pctx = probe.getContext('2d');
        pctx.drawImage(c, 0, 0, 64, 64);
        const data = pctx.getImageData(0, 0, 64, 64).data;
        const colors = new Set();
        let nonDark = 0;
        for (let i = 0; i < data.length; i += 4) {
            const rgb = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
            colors.add(rgb);
            if (data[i] > 28 || data[i + 1] > 28 || data[i + 2] > 28) nonDark++;
        }
        return {
            ok: colors.size >= 8 && nonDark >= 20,
            distinctColors: colors.size,
            nonDarkPixels: nonDark,
            width: Math.round(r.width),
            height: Math.round(r.height),
        };
    }""")


def check_canvas_motion(page, delay_ms: int = 480) -> dict:
    return page.evaluate(f"""() => new Promise((resolve) => {{
        const c = document.querySelector('canvas');
        if (!c) return resolve({{ ok: false, reason: 'no canvas', changedPixels: 0 }});
        const sample = () => {{
            const p = document.createElement('canvas');
            p.width = 64;
            p.height = 64;
            const ctx = p.getContext('2d');
            ctx.drawImage(c, 0, 0, 64, 64);
            return ctx.getImageData(0, 0, 64, 64).data;
        }};
        const frameA = sample();
        setTimeout(() => {{
            const frameB = sample();
            let changed = 0;
            for (let i = 0; i < frameA.length; i += 4) {{
                const diff =
                    Math.abs(frameA[i] - frameB[i]) +
                    Math.abs(frameA[i + 1] - frameB[i + 1]) +
                    Math.abs(frameA[i + 2] - frameB[i + 2]);
                if (diff > 6) changed++;
            }}
            resolve({{ ok: changed >= 20, changedPixels: changed }});
        }}, {delay_ms});
    }})""")


def check_window_hud_overlaps(page) -> list[str]:
    return page.evaluate("""() => {
        const header = document.querySelector('header.hud-top');
        const dock = document.querySelector('footer.hud-dock');
        const warnings = [];
        if (header) {
            const hr = header.getBoundingClientRect();
            for (const win of document.querySelectorAll('.win-frame, .window-frame, .sheet')) {
                const wr = win.getBoundingClientRect();
                if (wr.width > 0 && wr.height > 0 && wr.top < hr.bottom - 2) {
                    warnings.push(`Window ${win.getAttribute('aria-label') || 'unnamed'} overlaps top HUD (${Math.round(wr.top)} < ${Math.round(hr.bottom)})`);
                }
                if (dock) {
                    const dr = dock.getBoundingClientRect();
                    if (wr.width > 0 && wr.height > 0 && wr.bottom > dr.top + 4 && wr.left < dr.right && wr.right > dr.left) {
                        warnings.push(`Window ${win.getAttribute('aria-label') || 'unnamed'} overlaps bottom dock (${Math.round(wr.bottom)} > ${Math.round(dr.top)})`);
                    }
                }
            }
        }
        const lens = document.querySelector('.lens-row');
        const catBtn = document.querySelector('.street-catalog-btn');
        if (lens && catBtn) {
            const lr = lens.getBoundingClientRect();
            const cr = catBtn.getBoundingClientRect();
            const intersect = cr.width > 0 && lr.width > 0 && cr.left < lr.right && cr.right > lr.left && cr.top < lr.bottom && cr.bottom > lr.top;
            if (intersect) warnings.push('Street Blueprint Rules button overlaps lens-row');
        }
        return warnings;
    }""")


def main():
    report = {"url": URL, "viewports": {}, "passed": True}
    with sync_playwright() as p:
        browser = p.chromium.launch(
            headless=True,
            args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"],
        )

        # 1. Desktop 1280x800
        ctx = browser.new_context(viewport={"width": 1280, "height": 800})
        page = ctx.new_page()
        console_errors, page_errors = [], []
        page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: page_errors.append(str(e)))

        page.goto(URL, wait_until="networkidle", timeout=30000)
        page.wait_for_timeout(1200)
        iso_canvas = check_non_blank_canvas(page)
        iso_motion = check_canvas_motion(page, 480)
        wasm_ok = page.locator("text=WASM").count() > 0
        overflow = page.evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth")
        page.screenshot(path=str(OUT / "desktop_iso.png"))

        # Check non-blocking Audit + Treasury windows side-by-side
        audit_btn = page.locator("header button:has-text('Audit')").first
        if audit_btn.count() > 0:
            audit_btn.click()
            page.wait_for_timeout(350)
        overlaps = check_window_hud_overlaps(page)
        page.screenshot(path=str(OUT / "desktop_windows.png"))

        # Test Esc closes topmost unpinned Audit window cleanly before entering Street 3D
        page.keyboard.press("Escape")
        page.wait_for_timeout(250)

        street_btn = page.locator("button:has-text('Street 3D')").first
        street_ok = False
        street_canvas = {"ok": False}
        if street_btn.count() > 0:
            street_btn.click()
            page.wait_for_timeout(900)
            page.keyboard.down("KeyW")
            page.wait_for_timeout(350)
            page.keyboard.up("KeyW")
            page.wait_for_timeout(300)
            street_canvas = check_non_blank_canvas(page)
            street_motion = check_canvas_motion(page, 450)
            street_ok = street_canvas.get("ok", False)
            page.screenshot(path=str(OUT / "desktop_street3d.png"))

        report["viewports"]["desktop"] = {
            "wasm_ok": wasm_ok,
            "overflow": overflow,
            "iso_canvas": iso_canvas,
            "iso_motion": iso_motion,
            "street_ok": street_ok,
            "street_canvas": street_canvas,
            "street_motion": street_motion if street_ok else {"ok": False, "changedPixels": 0},
            "overlaps": overlaps,
            "console_errors": console_errors,
            "page_errors": page_errors,
        }
        if not wasm_ok or overflow or overlaps or not iso_canvas.get("ok") or not iso_motion.get("ok") or not street_ok or console_errors or page_errors:
            report["passed"] = False
        ctx.close()

        # 2. Tablet 1024x768
        tctx = browser.new_context(viewport={"width": 1024, "height": 768})
        tpage = tctx.new_page()
        t_errs = []
        tpage.on("pageerror", lambda e: t_errs.append(str(e)))
        tpage.goto(URL, wait_until="networkidle", timeout=30000)
        tpage.wait_for_timeout(900)
        t_over = tpage.evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth")
        tpage.screenshot(path=str(OUT / "tablet_iso.png"))
        report["viewports"]["tablet"] = {"overflow": t_over, "page_errors": t_errs}
        if t_over or t_errs:
            report["passed"] = False
        tctx.close()

        # 3. Mobile 390x844
        mctx = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, device_scale_factor=2)
        mpage = mctx.new_page()
        m_errs = []
        mpage.on("pageerror", lambda e: m_errs.append(str(e)))
        mpage.goto(URL, wait_until="networkidle", timeout=30000)
        mpage.wait_for_timeout(1000)
        m_over = mpage.evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth")
        mpage.screenshot(path=str(OUT / "mobile_iso.png"))
        m_street_btn = mpage.locator("button:has-text('Street 3D')").first
        if m_street_btn.count() > 0:
            m_street_btn.click()
            mpage.wait_for_timeout(700)
            mpage.screenshot(path=str(OUT / "mobile_street3d.png"))
        report["viewports"]["mobile"] = {"overflow": m_over, "page_errors": m_errs}
        if m_over or m_errs:
            report["passed"] = False
        mctx.close()
        browser.close()

    (OUT / "gate_report.json").write_text(json.dumps(report, indent=2))
    print(json.dumps(report, indent=2))
    sys.exit(0 if report["passed"] else 1)


if __name__ == "__main__":
    main()
