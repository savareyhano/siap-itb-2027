"""Builds the plugin-free WordPress version of the SIAP ITB 2027 page (WPBakery Raw HTML + Raw JS).

GitHub Actions runs this on every push to master and attaches deploy/out as the "wordpress-page" artifact.
Local run:  python deploy/build.py
Then: paste out/content.txt into the page's Classic Mode > Text tab and click Update.
      out/media/ holds the files that must be in the Media library (only needed when images or the brochure change).
"""
import base64, re, shutil
from pathlib import Path
from urllib.parse import quote

HERE = Path(__file__).parent
REPO = HERE.parent
OUT = HERE / "out"
UPLOADS = "https://ditsama.itb.ac.id/wp-content/uploads/sites/51/2026/12/"
PAGE_ID = 5089
# The theme's base font is 10px, so rem must become px.
# Page-only layout fixes: the theme centres content in a 1140px container and clips it.
THEME_CSS = f"""
.page-id-{PAGE_ID} main.site-content-page {{ padding: 0; margin: 0; }}
.page-id-{PAGE_ID} main.site-content-page > .container {{ width: 100% !important; max-width: none !important; padding: 0 !important; margin: 0 !important; }}
.page-id-{PAGE_ID} main.site-content-page > .container > .row, .page-id-{PAGE_ID} main .vc_row {{ margin: 0; }}
.page-id-{PAGE_ID} .site-content-page-inner, .page-id-{PAGE_ID} main .vc_column-inner, .page-id-{PAGE_ID} main .vc_column_container {{ padding: 0; }}
.page-id-{PAGE_ID} main .wpb_content_element {{ margin: 0; }}
.page-id-{PAGE_ID} main .fullwidth {{ overflow: visible; }}
.page-id-{PAGE_ID} #wrapper-content {{ overflow: visible; overflow-x: clip; }}
/* the theme's footer is wider than phones, which lets the sticky index scroll away */
.page-id-{PAGE_ID} footer.main-footer-wrapper {{ overflow-x: clip; }}
/* theme styles off inside the page, then the page's own rules (all prefixed with #siap-root) apply */
#siap-root {{ letter-spacing: normal; word-spacing: normal; text-align: left; text-transform: none; }}
#siap-root :where(h1,h2,h3,h4,p,a,ul,ol,li,dl,dt,dd,figure,figcaption,blockquote,button,strong,span,time,details,summary,nav,section,aside,article,div,dialog) {{ all: revert !important; }}
#siap-root :where(*)::before, #siap-root :where(*)::after {{ content: none !important; }}
"""
STICKY = 72  # the theme's fixed header

def src(path):
    return (REPO / path).read_bytes().decode("utf-8").replace("\r\n", "\n")

def media(html):  # assets/img/x.jpg?v=2 -> <uploads>/siap-itb-2027-x.jpg
    return re.sub(r'assets/(?:img/)?([\w.-]+?\.(?:jpg|png|pdf))(?:\?v=\d+)?', lambda m: UPLOADS + name(m.group(1)), html)

def name(f):
    return "siap-itb-2027-brosur.pdf" if f.endswith(".pdf") else "siap-itb-2027-" + f

def scope(css):
    """Prefix every selector with #siap-root, leaving html rules, @media wrappers and @keyframes alone."""
    css = re.sub(r"/\*.*?\*/", "", css, flags=re.S)
    out, frames, boost = [], 0, ""
    for m in re.finditer(r"([^{}]*)([{}])", css):
        head, brace = m.groups(); sel = head.strip()
        if brace == "}":
            if sel and not frames and out[-1].startswith("#siap-root"):  # the theme uses !important on plain tags
                keep = "; ".join(d.strip() for d in sel.split(";") if "!important" in d)
                if keep:  # already important in the source: repeat it above the rules that only become so here
                    boost = out[-1].replace("#siap-root ", "#siap-root#siap-root ") + keep + "}"
                head = "; ".join(d.strip() + ("" if "!important" in d or d.strip().startswith("--") else " !important") for d in sel.split(";") if d.strip())
            out.append(head + "}" + boost); boost = ""; frames = max(0, frames - 1)
        elif sel.startswith("@keyframes"):
            out.append(head + "{"); frames = 1
        elif sel.startswith("@") or frames:
            out.append(head + "{"); frames += bool(frames)
        else:
            parts = [x.strip() for x in re.split(r",(?![^(]*\))", sel)]
            out.append(",".join(x if x == "html" else "#siap-root " + x for x in parts) + "{")
    return "\n".join(x.strip() for x in out)

html = src("index.html")
body = html[html.index('<svg width="0"'):html.index("<!-- Integration: remove this <footer>")].rstrip() + chr(10)
body = body.replace('<main id="isi">', '<div id="isi">').replace("</main>", "</div>")
css = re.sub(r"(\d*\.?\d+)rem", lambda m: f"{float(m.group(1)) * 16:g}px", src("assets/css/siap.css"))
css = scope(css).replace("--siap-sticky-top, 20px", f"--siap-sticky-top, {STICKY + 20}px").replace("scroll-padding-top: 24px", f"scroll-padding-top: {STICKY + 24}px")
js = src("assets/js/siap.js")
fonts = re.search(r'<link rel="stylesheet" href="https://fonts[^>]+>', html).group(0)
page = media(f'{fonts}\n<style>{THEME_CSS}{css}</style>\n<div id="siap-root"><div class="siap">{body}</div></div>')
# The theme's header turns fixed on scroll and shortens the page, so settle in-page jumps afterwards.
JUMP = """
document.querySelectorAll('#siap-root a[href^="#"]').forEach((a) => a.addEventListener("click", () => {
  const t = document.getElementById(a.hash.slice(1));
  if (t) setTimeout(() => t.scrollIntoView(), 900);
}));
"""
js += JUMP
script = media(f"<script>\n{js}</script>")
assert "rem" not in re.findall(r"[\d.](rem)\b", css) and "assets/" not in page + script and "base +" not in script and "<main" not in page

enc = lambda s: base64.b64encode(quote(s, safe="").encode()).decode()
OUT.mkdir(exist_ok=True)
(OUT / "content.txt").write_text(f"[vc_row][vc_column][vc_raw_html]{enc(page)}[/vc_raw_html][vc_raw_js]{enc(script)}[/vc_raw_js][/vc_column][/vc_row]", encoding="utf-8")
(OUT / "preview.html").write_text(page + script, encoding="utf-8")
used = set(re.findall(re.escape(UPLOADS) + r"([\w.-]+)", page + script))
shutil.rmtree(OUT / "media", ignore_errors=True); (OUT / "media").mkdir()
for f in [*(REPO / "assets/img").iterdir(), REPO / "assets/Brosur_SIAP_ITB_2027.pdf"]:
    if name(f.name) in used:
        shutil.copy(f, OUT / "media" / name(f.name)); used.discard(name(f.name))
assert not used, used
print((OUT / "content.txt").stat().st_size, "chars;", sorted(p.name for p in (OUT / "media").iterdir()))
