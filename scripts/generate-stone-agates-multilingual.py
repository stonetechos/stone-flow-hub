#!/usr/bin/env python3
"""
scripts/generate-stone-sculptures-multilingual.py

Compiles the Stone Tech Atelier — Semi-Precious Stone Agates & Gemstone Slabs Catalogue (2026-2027)
in three luxury vector editions (Landscape A4: 297mm x 210mm, Turquoise Luxury Theme):
  - English:  public/catalogues/StoneTech_Stone_Agates_Catalogue_English.pdf
              (mirrored to public/catalogues/StoneTech_Stone_Agates_Catalogue_2026.pdf)
  - Hindi:    public/catalogues/StoneTech_Stone_Agates_Catalogue_Hindi.pdf
  - Gujarati: public/catalogues/StoneTech_Stone_Agates_Catalogue_Gujarati.pdf

Reads directly from:
  - src/data/stone-agates-catalog.json
  - src/data/stone-agates-i18n.json
  - public/catalogues/stone-agates-assets/

Uses NotoSansDevanagari & NotoSansGujarati embedded Base64 TTFs + headless Chrome for
zero tofu glyphs, crisp Devanagari/Gujarati conjuncts, and native Indic numerals.
"""

import json
import os
import shutil
import subprocess
import sys
import time

REPO_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
sys.path.append(os.path.join(REPO_DIR, "scripts"))

from catalogue_translations import (
    COMMON_I18N,
    GU_BOLD_B64,
    GU_REG_B64,
    HI_BOLD_B64,
    HI_REG_B64,
    get_fonts_css,
    to_indic,
)

CATALOG_JSON = os.path.join(REPO_DIR, "src/data/stone-agates-catalog.json")
I18N_JSON = os.path.join(REPO_DIR, "src/data/stone-agates-i18n.json")
ASSETS_DIR = os.path.join(REPO_DIR, "public/catalogues/stone-agates-assets")
BRANDING_DIR = os.path.join(REPO_DIR, "public/branding")
EMBLEM_PATH = os.path.join(BRANDING_DIR, "stone-tech-emblem-hq.png")

with open(CATALOG_JSON, "r", encoding="utf-8") as f:
    SCULPTURES = json.load(f)["items"]
for _i, _it in enumerate(SCULPTURES, 1):
    _it.setdefault("index", _i)
    _it.setdefault("sizes", _it.get("dimensions", "Custom Sizes Available"))
    _it.setdefault("material", _it.get("stoneMaterial", "Natural Sandstone Relief"))
    _it.setdefault("stoneType", _it.get("stoneMaterial", "Natural Sandstone Relief"))
    _it.setdefault("placement", _it.get("application", "Feature Walls & Foyers"))
    _it.setdefault("subCategory", _it.get("orientation", "Portrait"))
    _it.setdefault("baseMaterial", _it.get("stoneMaterial", "Natural Sandstone Relief"))
    _it.setdefault("desc", _it.get("application", "Feature Walls & Foyers"))
    _it.setdefault("color", _it.get("stoneMaterial", "Natural Sandstone"))
    _it.setdefault("packaging", "Export-Grade Wooden Crating")

with open(I18N_JSON, "r", encoding="utf-8") as f:
    SCULPTURES_I18N = json.load(f).get("items", {})

PDF_IMG_CACHE = "/tmp/stone_agates_pdf_imgs"


def get_pdf_img_src(idx_num):
    """Return a print-resolution (max 760px, quality=84) JPEG path so 96+ page PDFs stay well under Cloudflare 25 MiB limit."""
    orig_path = os.path.join(ASSETS_DIR, f"sa-{idx_num:03d}.jpg")
    os.makedirs(PDF_IMG_CACHE, exist_ok=True)
    cached_path = os.path.join(PDF_IMG_CACHE, f"sa-{idx_num:03d}.jpg")
    if (
        not os.path.exists(cached_path)
        or os.path.getmtime(cached_path) < os.path.getmtime(orig_path)
    ):
        try:
            from PIL import Image, ImageOps

            with Image.open(orig_path) as im:
                im = ImageOps.exif_transpose(im).convert("RGB")
                im.thumbnail((760, 760), Image.Resampling.LANCZOS)
                im.save(cached_path, format="JPEG", quality=84, optimize=True)
        except Exception:
            return f"file://{orig_path}"
    return f"file://{cached_path}"


def get_chrome_executable():
    paths = [
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        "/Applications/Chromium.app/Contents/MacOS/Chromium",
        shutil.which("google-chrome"),
        shutil.which("chromium"),
        shutil.which("chrome"),
    ]
    for p in paths:
        if p and os.path.exists(p):
            return p
    return None


def localize_sizes(text, lang="en"):
    if lang == "en":
        return text
    s = str(text)
    if lang == "hi":
        s = (
            s.replace("Custom", "कस्टम साइज़")
            .replace("Set of 2", "२ नग सेट")
            .replace("(Custom Available)", "(कस्टम उपलब्ध)")
            .replace("Dia", "व्यास")
            .replace("Width", "चौड़ाई")
            .replace("Height", "ऊंचाई")
            .replace("ft", "फीट")
            .replace("H", "ऊंचाई")
        )
        return to_indic(s, "hi")
    elif lang == "gu":
        s = (
            s.replace("Custom", "કસ્ટમ સાઇઝ")
            .replace("Set of 2", "૨ નંગ સેટ")
            .replace("(Custom Available)", "(કસ્ટમ ઉપલબ્ધ)")
            .replace("Dia", "વ્યાસ")
            .replace("Width", "પહોળાઈ")
            .replace("Height", "ઊંચાઈ")
            .replace("ft", "ફૂટ")
            .replace("H", "ઊંચાઈ")
        )
        return to_indic(s, "gu")
    return s


def get_sculptures_fonts_css(lang="en"):
    if lang == "hi":
        reg = HI_REG_B64
        bold = HI_BOLD_B64
        fam = "CatalogHindiFont"
        fallback = "'Kohinoor Devanagari', -apple-system, sans-serif"
    elif lang == "gu":
        reg = GU_REG_B64
        bold = GU_BOLD_B64
        fam = "CatalogGujaratiFont"
        fallback = "'Kohinoor Gujarati', -apple-system, sans-serif"
    else:
        return get_fonts_css("en")

    rules = []
    for w in ["100", "200", "300", "400", "500", "normal"]:
        rules.append(
            f"@font-face {{ font-family: '{fam}'; src: url('data:font/ttf;base64,{reg}') format('truetype'); font-weight: {w}; font-style: normal; }}"
        )
    for w in ["600", "700", "800", "900", "bold"]:
        rules.append(
            f"@font-face {{ font-family: '{fam}'; src: url('data:font/ttf;base64,{bold}') format('truetype'); font-weight: {w}; font-style: normal; }}"
        )
    rules.append(
        f"body {{ font-family: '{fam}', {fallback} !important; }}"
    )
    rules.append(
        "html[lang='hi'], html[lang='hi'] *, html[lang='gu'], html[lang='gu'] * { letter-spacing: 0 !important; font-kerning: normal; font-variant-ligatures: normal; text-transform: none !important; }"
    )
    return "\n".join(rules)


def generate_css(lang="en"):
    font_css = get_sculptures_fonts_css(lang)
    base_css = """
@page {
  size: 297mm 210mm;
  margin: 0;
}
* {
  box-sizing: border-box;
  -webkit-font-smoothing: antialiased;
}
body {
  margin: 0;
  padding: 0;
  background: #011f2c;
  color: #f0fdfa;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}
.page {
  width: 297mm;
  height: 210mm;
  page-break-after: always;
  position: relative;
  overflow: hidden;
  background: #011f2c;
}
.page:last-child {
  page-break-after: auto;
}

/* -------------------------------------------------------------------------
   COVER PAGE (SIGNATURE STONE TECH TURQUOISE)
------------------------------------------------------------------------- */
.cover-page {
  background: radial-gradient(circle at 50% 25%, #015474 0%, #012b3c 55%, #011822 100%);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 9mm 12mm;
}
.cover-border {
  width: 100%;
  height: 100%;
  border: 1.4mm solid #0891b2;
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 8mm 12mm;
}
.cover-inner-border {
  position: absolute;
  top: 1.6mm;
  left: 1.6mm;
  right: 1.6mm;
  bottom: 1.6mm;
  border: 0.35mm solid #67e8f9;
  opacity: 0.65;
  pointer-events: none;
}
.cover-header {
  text-align: center;
  position: relative;
  z-index: 2;
}
.cover-medallion {
  width: 22mm;
  height: 22mm;
  margin: 0 auto 3mm;
  background: #ffffff;
  border: 0.9mm solid #22d3ee;
  border-radius: 4mm;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1.5mm;
}
.cover-medallion img {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
}
.cover-brand {
  font-size: 23pt;
  font-weight: 800;
  letter-spacing: 3px;
  color: #67e8f9;
  margin-bottom: 1mm;
}
.cover-subbrand {
  font-size: 9pt;
  font-weight: 600;
  letter-spacing: 3.5px;
  color: #bae6fd;
  text-transform: uppercase;
}
.cover-body {
  text-align: center;
  margin: auto 0;
  position: relative;
  z-index: 2;
}
.cover-title {
  font-size: 26pt;
  font-weight: 800;
  line-height: 1.18;
  color: #ffffff;
  letter-spacing: 1.5px;
  margin-bottom: 3.5mm;
  text-transform: uppercase;
}
.cover-title span {
  color: #67e8f9;
}
.cover-subtitle {
  font-size: 10.5pt;
  font-weight: 400;
  line-height: 1.45;
  color: #e0f2fe;
  max-width: 232mm;
  margin: 0 auto 5mm;
}
.cover-pills {
  display: flex;
  justify-content: center;
  gap: 3mm;
  margin-top: 3mm;
  flex-wrap: wrap;
}
.cover-pill {
  padding: 1.6mm 4mm;
  background: rgba(8, 145, 178, 0.28);
  border: 0.35mm solid #22d3ee;
  border-radius: 20mm;
  font-size: 8pt;
  font-weight: 700;
  letter-spacing: 1.2px;
  color: #cffafe;
  text-transform: uppercase;
}
.cover-footer {
  border-top: 0.35mm solid rgba(103, 232, 249, 0.35);
  padding-top: 3mm;
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: 6mm;
  font-size: 7.5pt;
  color: #bae6fd;
  letter-spacing: 0.8px;
}
.cover-footer > div:nth-child(2) {
  white-space: nowrap;
  flex-shrink: 0;
}
.cover-footer strong {
  color: #67e8f9;
}

/* -------------------------------------------------------------------------
   RUNNING HEADER & FOOTER
------------------------------------------------------------------------- */
.prod-header-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 3.2mm 10mm 2.4mm;
  border-bottom: 0.45mm solid #0891b2;
  background: #012b3c;
}
.prod-header-left {
  display: flex;
  align-items: center;
  gap: 3mm;
}
.prod-brand-mini {
  font-size: 9.5pt;
  font-weight: 800;
  letter-spacing: 1.4px;
  color: #67e8f9;
}
.prod-cat-badge {
  font-size: 7pt;
  font-weight: 700;
  letter-spacing: 1px;
  text-transform: uppercase;
  background: #015474;
  color: #e0f1f5;
  padding: 0.8mm 2.6mm;
  border-radius: 1mm;
  border: 0.25mm solid #22d3ee;
}
.prod-header-right {
  font-size: 7pt;
  font-weight: 600;
  letter-spacing: 1.3px;
  color: #bae6fd;
  text-transform: uppercase;
}
.prod-footer-bar {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 2mm 10mm;
  border-top: 0.35mm solid #00506b;
  background: #011a24;
  font-size: 6.8pt;
  color: #99d6e4;
  letter-spacing: 0.7px;
}

/* -------------------------------------------------------------------------
   PAGE 2 & PAGE 10 OVERVIEW / TECHNICAL GRIDS
------------------------------------------------------------------------- */
.overview-grid {
  padding: 5mm 10mm;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4mm;
  height: calc(210mm - 20mm);
}
.overview-card {
  background: #012b3c;
  border: 0.35mm solid #006788;
  border-radius: 2mm;
  padding: 3.5mm 4.5mm;
  display: flex;
  flex-direction: column;
  text-align: left;
}
.overview-title {
  font-size: 9.5pt;
  font-weight: 800;
  letter-spacing: 1.1px;
  color: #67e8f9;
  text-transform: uppercase;
  margin-bottom: 2mm;
  border-bottom: 0.3mm solid #00506b;
  padding-bottom: 1.5mm;
  text-align: left;
}
.overview-body {
  font-size: 7.2pt;
  line-height: 1.55;
  color: #e0f1f5;
  text-align: left;
}
.overview-body strong {
  color: #ffffff;
}
.grading-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 7pt;
  margin-top: 2mm;
}
.grading-table th {
  background: #015474;
  color: #cffafe;
  padding: 1.3mm 2mm;
  text-align: left;
  font-weight: 700;
  border: 0.25mm solid #0891b2;
}
.grading-table td {
  padding: 1.2mm 2mm;
  border: 0.2mm solid #00506b;
  color: #e2f5f9;
}

/* -------------------------------------------------------------------------
   PRODUCT SHOWCASE GRID (4 ITEMS PER PAGE)
------------------------------------------------------------------------- */
.product-grid {
  padding: 4mm 9mm;
  display: grid;
  grid-template-columns: 1fr 1fr;
  grid-template-rows: 1fr 1fr;
  gap: 3.5mm;
  height: calc(210mm - 20mm);
}
.product-card {
  background: #012b3c;
  border: 0.35mm solid #006788;
  border-radius: 2mm;
  padding: 2.8mm 3.4mm;
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 3.4mm;
  box-shadow: 0 2px 6px rgba(0,0,0,0.35);
  overflow: hidden;
}
.product-img-box {
  width: 67mm;
  height: 67mm;
  flex-shrink: 0;
  background: #011923;
  border: 0.45mm solid #22d3ee;
  border-radius: 1.5mm;
  padding: 1.5mm;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
}
.product-img-box img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  border-radius: 1mm;
  display: block;
}
.product-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 1mm;
  overflow: hidden;
}
.product-meta-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1.5mm;
  margin-bottom: 0.3mm;
}
.prod-code-badge {
  font-size: 7pt;
  font-weight: 800;
  letter-spacing: 0.8px;
  color: #012b3c;
  background: #67e8f9;
  padding: 0.5mm 2mm;
  border-radius: 1mm;
  flex-shrink: 0;
}
.prod-cat-pill {
  font-size: 5.8pt;
  font-weight: 700;
  letter-spacing: 0.35px;
  color: #7dd3fc;
  text-transform: uppercase;
  text-align: right;
  line-height: 1.15;
}
.product-name {
  font-size: 10.2pt;
  font-weight: 800;
  letter-spacing: 0.4px;
  color: #ffffff;
  line-height: 1.16;
}
.product-finish {
  font-size: 6.9pt;
  font-weight: 600;
  color: #67e8f9;
  letter-spacing: 0.25px;
}
.product-spec-line {
  font-size: 6.5pt;
  color: #bae6fd;
  line-height: 1.28;
}
.product-spec-line strong {
  color: #ffffff;
}
.product-desc {
  font-size: 6.35pt;
  color: #e0f2fe;
  line-height: 1.3;
  margin-top: 0.5mm;
  border-top: 0.25mm solid #00506b;
  padding-top: 0.8mm;
}

/* Feature card on balanced final grid page */
.feature-spec-card {
  background: linear-gradient(135deg, #01435e 0%, #012433 100%);
  border: 0.45mm solid #22d3ee;
  border-radius: 2mm;
  padding: 4.5mm 5.5mm;
  display: flex;
  flex-direction: column;
  justify-content: center;
  text-align: left;
  gap: 2mm;
}
.feature-spec-title {
  font-size: 10pt;
  font-weight: 800;
  letter-spacing: 1px;
  color: #67e8f9;
  text-transform: uppercase;
  border-bottom: 0.3mm solid rgba(103, 232, 249, 0.35);
  padding-bottom: 1.5mm;
}
.feature-spec-desc {
  font-size: 7.2pt;
  color: #e0f2fe;
  line-height: 1.5;
}
.feature-spec-desc strong {
  color: #ffffff;
}

/* -------------------------------------------------------------------------
   TECHNICAL & BACK COVER
------------------------------------------------------------------------- */
.tech-grid {
  padding: 5mm 10mm;
  display: grid;
  grid-template-columns: 1.05fr 0.95fr;
  gap: 4mm;
  height: calc(210mm - 20mm);
}
.tech-card {
  background: #012b3c;
  border: 0.35mm solid #006788;
  border-radius: 2mm;
  padding: 3.8mm 4.8mm;
  display: flex;
  flex-direction: column;
}
.tech-title {
  font-size: 9.2pt;
  font-weight: 800;
  letter-spacing: 1px;
  color: #67e8f9;
  text-transform: uppercase;
  margin-bottom: 2.2mm;
  border-bottom: 0.3mm solid #00506b;
  padding-bottom: 1.3mm;
}
.back-page {
  background: radial-gradient(circle at 50% 45%, #015474 0%, #012b3c 60%, #011822 100%);
  padding: 9mm 12mm;
}
.back-border {
  width: 100%;
  height: 100%;
  border: 1.4mm solid #0891b2;
  position: relative;
  padding: 8mm 12mm;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}
.back-header {
  text-align: center;
}
.studio-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 5mm;
  margin: auto 0;
}
.studio-card {
  background: rgba(1, 31, 44, 0.85);
  border: 0.4mm solid #0891b2;
  border-radius: 2mm;
  padding: 4.5mm 5.5mm;
  font-size: 7.5pt;
  line-height: 1.55;
  color: #e0f2fe;
}
.studio-card strong {
  color: #ffffff;
}
.studio-card-title {
  font-size: 9.5pt;
  font-weight: 800;
  letter-spacing: 1px;
  color: #67e8f9;
  text-transform: uppercase;
  margin-bottom: 2mm;
  border-bottom: 0.3mm solid #00506b;
  padding-bottom: 1.5mm;
}
"""
    return font_css + "\n" + base_css


def generate_html(lang="en"):
    total_products = len(SCULPTURES)
    items_per_page = 4
    num_product_pages = (total_products + items_per_page - 1) // items_per_page
    total_pages = 1 + 1 + num_product_pages + 1 + 1

    doc_title = (
        "Stone Tech Atelier — Semi-Precious Stone Agates & Gemstone Slabs Catalogue (2026-2027)"
        if lang == "en"
        else "स्टोन टेक एटेलियर — पाषाण मूर्तियां एवं सजावटी कलाकृतियां कैटलॉग (२०२६-२०२७)"
        if lang == "hi"
        else "સ્ટોન ટેક એટેલિયર — પથ્થરની મૂર્તિઓ અને સુશોભન કલાકૃતિઓ કેટલોગ (૨૦૨૬-૨૦૨૭)"
    )

    emblem_src = f"file://{EMBLEM_PATH}" if os.path.exists(EMBLEM_PATH) else ""

    if lang == "hi":
        cover_brand = "स्टोन टेक एटेलियर"
        cover_subbrand = "विशिष्ट हस्तनिर्मित पाषाण मूर्तियां एवं वास्तुशिल्पीय कलाकृतियां · २०२६-२०२७ संस्करण"
        c_title = "पाषाण मूर्तियां एवं<br><span>सजावटी कलाकृतियां</span>"
        c_sub = "हस्त-नक्काशीदार मकराना संगमरमर मूर्तियां, अमूर्त समकालीन कलाकृतियां, पवित्र देवालय प्रतिमाएं, बलुआ पत्थर जल फव्वारे, जालीदार आसन, उद्यान लालटेन एवं मोनोलिथ प्लांटर्स"
        pills = [
            f"{to_indic(total_products, 'hi')} क्युरेटेड कलाकृतियां",
            "१००% हस्त-तराशा प्राकृतिक पाषाण",
            "मूर्तियां · फव्वारे · बेंच · लालटेन",
            "कस्टम साइज़ एवं वैश्विक निर्यात",
        ]
        c_corp = "स्टोन टेक प्राइवेट लिमिटेड · वास्तुशिल्पीय विनिर्देश कैटलॉग २०२६-२०२७"
        c_enq = "अहमदाबाद एक्सपीरियंस सेंटर · प्रत्यक्ष फैक्टरी पूछताछ: +91 97844 52998 / +91 77420 90866"
        c_exp = "WWW.STONETECH.IN · मुंद्रा एवं जेएनपीटी पोर्ट निर्यात"
        prod_contact_footer = "WWW.STONETECH.IN · प्रत्यक्ष पूछताछ: +91 97844 52998 / +91 77420 90866"
    elif lang == "gu":
        cover_brand = "સ્ટોન ટેક એટેલિયર"
        cover_subbrand = "વિશિષ્ટ હસ્તનિર્મિત પાષાણ મૂર્તિઓ અને સુશોભન કલાકૃતિઓ · ૨૦૨૬-૨૦૨૭ આવૃત્તિ"
        c_title = "પથ્થરની મૂર્તિઓ અને<br><span>સુશોભન કલાકૃતિઓ</span>"
        c_sub = "હાથ-કોતરણીદાર મકરાણા આરસ શિલ્પો, અમૂર્ત આધુનિક કલાકૃતિઓ, પવિત્ર મૂર્તિઓ, સેન્ડસ્ટોન જળ ફુવારા, જાળીદાર બેઠકો, બગીચાના ફાનસ અને મોનોલિથ પ્લાન્ટર્સ"
        pills = [
            f"{to_indic(total_products, 'gu')} ક્યુરેટેડ કલાકૃતિઓ",
            "૧૦૦% હાથ-કોતરણીદાર કુદરતી પથ્થર",
            "મૂર્તિઓ · ફુવારા · બેન્ચ · ફાનસ",
            "કસ્ટમ સાઇઝ અને વૈશ્વિક નિકાસ",
        ]
        c_corp = "સ્ટોન ટેક પ્રાઇવેટ લિમિટેડ · વાસ્તુશિલ્પીય વિશિષ્ટતા કેટલોગ ૨૦૨૬-૨૦૨૭"
        c_enq = "અમદાવાદ એક્સપિરિયન્સ સેન્ટર · સીધી ફેક્ટરી પૂછપરછ: +91 97844 52998 / +91 77420 90866"
        c_exp = "WWW.STONETECH.IN · મુન્દ્રા અને જેએનપીટી પોર્ટ નિકાસ"
        prod_contact_footer = "WWW.STONETECH.IN · સીધી પૂછપરછ: +91 97844 52998 / +91 77420 90866"
    else:
        cover_brand = "STONE TECH ATELIER"
        cover_subbrand = "Architectural Sculptures &amp; Decorative Stone Articles · Master 2026 Edition"
        c_title = "STONE AGATES &amp;<br><span>DECORATIVE ARTICLES</span>"
        c_sub = "Hand-Carved Makrana Marble Figurines, Modernist Monolith Art, Sacred Vastu Murtis, Tiered Sandstone Fountains, Pierced Jaali Benches, Courtyard Lanterns &amp; Custom Boulder Planters"
        pills = [
            f"{total_products} Curated Designs",
            "100% Hand-Carved Natural Stone",
            "Sculptures · Fountains · Benches · Planters",
            "Custom Sizes & Global Export",
        ]
        c_corp = "STONE TECH PRIVATE LIMITED · ARCHITECTURAL SPECIFICATION CATALOGUE 2026-2027"
        c_enq = "AHMEDABAD EXPERIENCE CENTER · DIRECT FACTORY ENQUIRIES: +91 97844 52998 / +91 77420 90866"
        c_exp = "WWW.STONETECH.IN · MUNDRA &amp; JNPT EXPORTS"
        prod_contact_footer = "WWW.STONETECH.IN · DIRECT FACTORY ENQUIRIES: +91 97844 52998 / +91 77420 90866"

    parts = [
        "<!DOCTYPE html>",
        f"<html lang='{lang}'>",
        "<head>",
        "<meta charset='utf-8'>",
        f"<title>{doc_title}</title>",
        "<style>",
        generate_css(lang),
        "</style>",
        "</head>",
        "<body>",
    ]

    # =========================================================================
    # PAGE 1: COVER PAGE
    # =========================================================================
    parts.append(f"""
<div class="page cover-page">
  <div class="cover-border">
    <div class="cover-inner-border"></div>

    <div class="cover-header">
      <div class="cover-medallion">
        <img src="{emblem_src}" alt="Stone Tech Emblem">
      </div>
      <div class="cover-brand">{cover_brand}</div>
      <div class="cover-subbrand">{cover_subbrand}</div>
    </div>

    <div class="cover-body">
      <div class="cover-title">{c_title}</div>
      <div class="cover-subtitle">{c_sub}</div>
      <div class="cover-pills">
        <div class="cover-pill">{pills[0]}</div>
        <div class="cover-pill">{pills[1]}</div>
        <div class="cover-pill">{pills[2]}</div>
        <div class="cover-pill">{pills[3]}</div>
      </div>
    </div>

    <div class="cover-footer">
      <div><strong>{c_corp}</strong><br>{c_enq}</div>
      <div>{COMMON_I18N['page_x_of_y'][lang](1, total_pages, lang)}</div>
      <div>{c_exp}</div>
    </div>
  </div>
</div>
""")

    # =========================================================================
    # PAGE 2: MATERIALITY & ARTISANSHIP OVERVIEW
    # =========================================================================
    current_page = 2
    if lang == "hi":
        p2_bar_cat = "शिल्पकला एवं सामग्री समीक्षा"
        p2_bar_right = "प्राकृतिक पाषाण प्रकार · कस्टम आकार · वास्तुशिल्पीय अनुप्रयोग"
        p2_c1_title = "प्राकृतिक पाषाण चयन एवं कारीगरी"
        p2_c1_body = """स्टोन टेक एटेलियर भारतीय कारीगरी की सदियों पुरानी परंपरा को समकालीन वास्तुकला के साथ जोड़ते हुए अखंड पाषाण खंडों से कलात्मक मूर्तियां एवं सजावटी कृतियां तैयार करता है।<br><br>
        <strong>१. मकराना एवं उदयपुर संगमरमर:</strong> क्रिस्टलीय चमक वाला शुद्ध सफेद, क्रीम आइवरी और प्राकृतिक धारीदार गुलाबी संगमरमर जो सैटिन और उच्च-पॉलिश फिनिश लेता है।<br><br>
        <strong>२. बंसी पहाड़पुर, धौलपुर एवं जैसलमेरी बलुआ पत्थर:</strong> बाहरी उद्यानों, फव्वारों, लालटेन और जालीदार बेंचों के लिए हर मौसम में टिकाऊ प्राकृतिक रेत-पाषाण।<br><br>
        <strong>३. ज्वालामुखीय कृष्ण बेसाल्ट (ब्लैक बेसाल्ट):</strong> उच्च घनत्व वाला चारकोल-काला पाषाण जो सूक्ष्म छेनी नक्काशी और एंटीक पेटिना फिनिश हेतु आदर्श है।<br><br>
        <strong>४. संयुक्त लकड़ी एवं पाषाण आधार:</strong> चुनिंदा आधुनिक कलाकृतियों पर सीज़न्ड ठोस सागवान लकड़ी या विपरीत रंग के संगमरमर के प्लिंथ लगाए गए हैं।"""
        p2_c2_title = "कस्टम आकार एवं संग्रह वर्गीकरण"
        p2_c2_intro = "प्रत्येक मूर्ति को आपके इंटीरियर या लैंडस्केप प्रोजेक्ट के अनुपात के अनुसार कस्टम ऊंचाई एवं पत्थर में तराशा जा सकता है।"
        p2_rows = [
            ("टेबलटॉप एवं कंसोल कलाकृतियां", "१०\" – २४\" ऊंचाई", "लिविंग कंसोल, स्टडी डेस्क, होटल सुइट्स"),
            ("पवित्र देव एवं ध्यान मूर्तियां", "१८\" – ४८\"+ ऊंचाई", "पूजा मंदिर, वास्तु प्रवेश फ़ोयर, ज़ेन आंगन"),
            ("नक्काशीदार जल फव्वारे", "५ फीट – ८ फीट+", "विला ड्राइववे, रिसॉर्ट पूलसाइड, एट्रियम"),
            ("जालीदार बेंच, लालटेन एवं प्लांटर्स", "कस्टम प्रोजेक्ट माप", "बगीचे, बरामदे, विला गेट नेमप्लेट"),
        ]
        p2_th = ("श्रेणी", "मानक एवं कस्टम रेंज", "अनुशंसित स्थान")
        p2_c3_title = "सतह फिनिश एवं वास्तु लाभ"
        p2_c3_body = """<strong>• वेलवेट सैटिन होन्ड:</strong> मुलायम मैट-सैटिन स्पर्श जो प्राकृतिक संगमरमर की नसों को उभारता है।<br><br>
        <strong>• मिरर हाई-ग्लॉस पॉलिश:</strong> आधुनिक अमूर्त कृतियों हेतु डायमंड बफ़िंग द्वारा प्राप्त शीशे जैसी चमक।<br><br>
        <strong>• हैंड-चिज़ेल्ड एंटीक मैट:</strong> मंदिर प्रतिमाओं एवं बेसाल्ट कृतियों के लिए पारंपरिक छेनी टेक्सचर।<br><br>
        <strong>• कस्टम ब्रांडिंग एवं उत्कीर्णन:</strong> मोनोलिथ प्लांटर्स और वाणिज्यिक प्रवेश शिलाओं पर लेज़र-कट धातु नाम एवं घर नंबर की सुविधा।"""
    elif lang == "gu":
        p2_bar_cat = "શિલ્પકલા અને સામગ્રી ઝાંખી"
        p2_bar_right = "કુદરતી પથ્થર પ્રકારો · કસ્ટમ સાઇઝ · વાસ્તુશિલ્પીય ઉપયોગ"
        p2_c1_title = "કુદરતી પથ્થર પસંદગી અને કારીગરી"
        p2_c1_body = """સ્ટોન ટેક એટેલિયર પરંપરાગત ભારતીય શિલ્પકલાને સમકાલીન આર્કિટેક્ચર સાથે જોડી અખંડ પાષાણ ખંડોમાંથી અનોખી મૂર્તિઓ અને સુશોભન કલાકૃતિઓ તૈયાર કરે છે.<br><br>
        <strong>૧. મકરાણા અને ઉદયપુર આરસપહાણ:</strong> ક્રિસ્ટલાઇન ચમક ધરાવતો શુદ્ધ સફેદ, ક્રીમ આઇવરી અને કુદરતી નસોવાળો ગુલાબી આરસ જે સેટિન અને હાઇ-પોલિશ ફિનિશ આપે છે.<br><br>
        <strong>૨. બંસી પહાડપુર, ધોલપુર અને જેસલમેરી સેન્ડસ્ટોન:</strong> બગીચાના ફુવારા, દીપ સ્તંભો અને જાળીદાર બેન્ચ માટે દરેક હવામાનમાં ટકાઉ કુદરતી પથ્થર.<br><br>
        <strong>૩. જ્વાળામુખી કૃષ્ણ બેસાલ્ટ:</strong> બારીક ટાંકણા કોતરણી અને એન્ટિક પેટિના ફિનિશ માટે ઉચ્ચ ઘનતા ધરાવતો ઘેરો કાળો પથ્થર.<br><br>
        <strong>૪. સાગ અને વિપરીત આરસ આધાર:</strong> પસંદ કરેલા આધુનિક શિલ્પો પર સીઝન્ડ સાગનું લાકડું અથવા કોન્ટ્રાસ્ટ આરસના પેડસ્ટલ લગાવેલ છે."""
        p2_c2_title = "કસ્ટમ સાઇઝ અને સંગ્રહ વર્ગીકરણ"
        p2_c2_intro = "દરેક શિલ્પને તમારા ઇન્ટિરિયર કે લેન્ડસ્કેપ પ્રોજેક્ટના પ્રમાણ મુજબ કસ્ટમ ઊંચાઈ અને પથ્થરમાં બનાવી શકાય છે."
        p2_rows = [
            ("ટેબલટોપ અને કન્સોલ શિલ્પો", "૧૦\" – ૨૪\" ઊંચાઈ", "લિવિંગ કન્સોલ, સ્ટડી ડેસ્ક, હોટેલ સ્યુટ્સ"),
            ("પવિત્ર દેવ અને ધ્યાન મૂર્તિઓ", "૧૮\" – ૪૮\"+ ઊંચાઈ", "પૂજા મંદિર, વાસ્તુ પ્રવેશ ફોયર, ઝેન આંગણું"),
            ("કોતરણીદાર જળ ફુવારા", "૫ ફૂટ – ૮ ફૂટ+", "વિલા ડ્રાઇવવે, રિસોર્ટ પૂલસાઇડ, એટ્રિયમ"),
            ("જાળી બેન્ચ, ફાનસ અને પ્લાન્ટર્સ", "કસ્ટમ પ્રોજેક્ટ માપ", "બગીચા, વરંડો, વિલા ગેટ નેમપ્લેટ"),
        ]
        p2_th = ("શ્રેણી", "માનક અને કસ્ટમ રેન્જ", "સૂચવેલ સ્થાન")
        p2_c3_title = "સપાટી ફિનિશ અને વિશેષ સુવિધાઓ"
        p2_c3_body = """<strong>• વેલ્વેટ સેટિન હોન્ડ:</strong> કુદરતી આરસની નસોને ઉજાગર કરતી મૃદુ મેટ-સેટિન સપાટી.<br><br>
        <strong>• મિરર હાઇ-ગ્લોસ પોલિશ:</strong> આધુનિક અમૂર્ત શિલ્પો માટે ડાયમંડ બફિંગ દ્વારા કાચ જેવી ચમક.<br><br>
        <strong>• હેન્ડ-ચિઝેલ્ડ એન્ટિક મેટ:</strong> મંદિર મૂર્તિઓ અને બેસાલ્ટ શિલ્પો માટે પરંપરાગત ટાંકણા ટેક્સચર.<br><br>
        <strong>• કસ્ટમ નેમપ્લેટ અને કોતરણી:</strong> મોનોલિથ પ્લાન્ટર્સ અને વિલા પ્રવેશ પથ્થરો પર લેઝર-કટ ધાતુના નામ અને નંબરની સુવિધા."""
    else:
        p2_bar_cat = "CRAFT & MATERIALITY OVERVIEW"
        p2_bar_right = "QUARRIED STONES · BESPOKE SIZING · ARCHITECTURAL PLACEMENT"
        p2_c1_title = "NATURAL STONE SELECTION &amp; ARTISANSHIP"
        p2_c1_body = """Stone Tech Atelier bridges heritage Rajasthani stone-carving mastery with contemporary architectural minimalism, sculpting one-of-a-kind works from solid natural stone blocks.<br><br>
        <strong>1. Makrana, Banswara &amp; Udaipur Marbles:</strong> Luminous sugar-white crystalline marble, warm cream ivory, silver-veined Statuario-tone marble, and blush pink veined blocks finished in satin or high polish.<br><br>
        <strong>2. Teak-Buff, Dholpur &amp; Limestone Varieties:</strong> Weather-resilient sedimentary stones engineered for outdoor tiered water fountains, courtyard pagoda lanterns, and royal pierced-jaali garden diwans.<br><br>
        <strong>3. Dark Basalt &amp; Krishna Stone:</strong> Dense igneous stone ideal for sharp contemporary facets as well as deeply detailed temple-grade murti carvings.<br><br>
        <strong>4. Plinth &amp; Wood Pairing:</strong> Selected pieces combine seasoned solid hardwood plinths or contrasting stone pedestals with concealed stainless dowel pinning."""
        p2_c2_title = "COLLECTION CATEGORIES &amp; CUSTOM SIZING"
        p2_c2_intro = "All designs can be commissioned in project-specific proportions, heights, or alternate stone varieties."
        p2_rows = [
            ("Tabletop &amp; Console Sculptures", "10\" – 24\" Height", "Living Sideboards, Study Desks, Suites"),
            ("Sacred Vastu &amp; Murti Carvings", "18\" – 48\"+ Height", "Home Mandirs, Foyers, Resort Arrivals"),
            ("Tiered Architectural Fountains", "5 ft – 8 ft+ Height", "Driveway Roundabouts, Courtyards, Gardens"),
            ("Jaali Diwans, Lanterns &amp; Nameplates", "Bespoke Dimensions", "Verandas, Villa Gates, Pathways & Patios"),
        ]
        p2_th = ("Article Group", "Standard / Custom Scale", "Architectural Placement")
        p2_c3_title = "FINISHES &amp; CUSTOM COMMISSION CAPABILITIES"
        p2_c3_body = """<strong>• Velvet Satin Honed:</strong> Silky low-sheen finish highlighting subtle sedimentary veining and hand-sculpted contours.<br><br>
        <strong>• Mirror High-Gloss Polish:</strong> Multi-stage diamond buffing creating porcelain-smooth reflective elegance.<br><br>
        <strong>• Hand-Chiseled Antique &amp; Split-Face:</strong> Textured chisel toolmarks and raw quarry cleft surfaces lending organic depth for exteriors.<br><br>
        <strong>• Custom Signage &amp; Hardware Integration:</strong> Boulder monolith planters (ST-SC-048) include bespoke laser-cut metal script typography, unit numbers, and concealed sub-drainage."""

    rows_html = "\n".join(
        f"<tr><td><strong>{r[0]}</strong></td><td>{r[1]}</td><td>{r[2]}</td></tr>"
        for r in p2_rows
    )

    parts.append(f"""
<div class="page">
  <div class="prod-header-bar">
    <div class="prod-header-left">
      <span class="prod-brand-mini">{cover_brand}</span>
      <span class="prod-cat-badge">{p2_bar_cat}</span>
    </div>
    <div class="prod-header-right">{p2_bar_right}</div>
  </div>

  <div class="overview-grid">
    <div class="overview-card">
      <div class="overview-title">{p2_c1_title}</div>
      <div class="overview-body">{p2_c1_body}</div>
    </div>

    <div class="overview-card" style="justify-content: space-between; gap: 3mm;">
      <div>
        <div class="overview-title">{p2_c2_title}</div>
        <div class="overview-body">
          {p2_c2_intro}
          <table class="grading-table">
            <thead>
              <tr><th>{p2_th[0]}</th><th>{p2_th[1]}</th><th>{p2_th[2]}</th></tr>
            </thead>
            <tbody>{rows_html}</tbody>
          </table>
        </div>
      </div>
      <div>
        <div class="overview-title">{p2_c3_title}</div>
        <div class="overview-body">{p2_c3_body}</div>
      </div>
    </div>
  </div>

  <div class="prod-footer-bar">
    <span>{cover_brand} · {c_title.replace('<br><span>', ' ').replace('</span>', '')}</span>
    <span>{COMMON_I18N['page_x_of_y'][lang](current_page, total_pages, lang)}</span>
    <span>{prod_contact_footer}</span>
  </div>
</div>
""")

    # =========================================================================
    # PAGES 3 - 9: ALL 26 SCULPTURES & ARTICLES (4 PER PAGE)
    # =========================================================================
    footer_brand = (
        "STONE TECH ATELIER · STONE AGATES &amp; DECORATIVE ARTICLES"
        if lang == "en"
        else "स्टोन टेक एटेलियर · पाषाण मूर्तियां एवं सजावटी कलाकृतियां"
        if lang == "hi"
        else "સ્ટોન ટેક એટેલિયર · પથ્થરની મૂર્તિઓ અને સુશોભન કલાકૃતિઓ"
    )

    for p_idx in range(num_product_pages):
        current_page += 1
        start_idx = p_idx * items_per_page
        end_idx = min(start_idx + items_per_page, total_products)
        page_items = SCULPTURES[start_idx:end_idx]

        if lang == "hi":
            prod_cat_badge = "हस्त-शिल्प संग्रह"
            prod_header_right = f"संग्रह पृष्ठ {to_indic(p_idx + 1, 'hi')} / {to_indic(num_product_pages, 'hi')} · कलाकृति #{to_indic(start_idx + 1, 'hi')}–#{to_indic(end_idx, 'hi')}"
        elif lang == "gu":
            prod_cat_badge = "હસ્ત-શિલ્પ સંગ્રહ"
            prod_header_right = f"સંગ્રહ પાનું {to_indic(p_idx + 1, 'gu')} / {to_indic(num_product_pages, 'gu')} · કલાકૃતિ #{to_indic(start_idx + 1, 'gu')}–#{to_indic(end_idx, 'gu')}"
        else:
            prod_cat_badge = "SCULPTURES &amp; ARTICLES"
            prod_header_right = f"COLLECTION PAGE {p_idx + 1} OF {num_product_pages} · ITEMS #{start_idx + 1}–#{end_idx}"

        parts.append(f"""
<div class="page">
  <div class="prod-header-bar">
    <div class="prod-header-left">
      <span class="prod-brand-mini">{cover_brand}</span>
      <span class="prod-cat-badge">{prod_cat_badge}</span>
    </div>
    <div class="prod-header-right">{prod_header_right}</div>
  </div>

  <div class="product-grid">
""")

        for item in page_items:
            idx_num = item["index"]
            code = item["code"]
            img_src = get_pdf_img_src(idx_num)

            loc = SCULPTURES_I18N.get(code, {}).get(lang, {}) if lang != "en" else {}

            display_name = loc.get("name", item["name"])
            local_cat = loc.get("category", item["category"])
            stone_type = loc.get("stoneType", item["stoneType"])
            base_mat = loc.get("baseMaterial", item["baseMaterial"])
            finish = loc.get("finish", item["finish"])
            color = loc.get("color", item["color"])
            apps = loc.get("applications", ", ".join(item.get("applications", [])))
            desc = loc.get("desc", item["desc"])

            if lang == "hi":
                lbl_stone = "पाषाण"
                lbl_base = "आधार"
                lbl_color = "रंग"
                lbl_app = "उपयोग"
            elif lang == "gu":
                lbl_stone = "પથ્થર"
                lbl_base = "આધાર"
                lbl_color = "રંગ"
                lbl_app = "ઉપયોગ"
            else:
                lbl_stone = "Stone"
                lbl_base = "Plinth / Base"
                lbl_color = "Tone"
                lbl_app = "Placement"

            parts.append(f"""
    <div class="product-card">
      <div class="product-img-box">
        <img src="{img_src}" alt="{display_name}">
      </div>
      <div class="product-info">
        <div class="product-meta-row">
          <span class="prod-code-badge">{to_indic(code, lang)}</span>
          <span class="prod-cat-pill">{local_cat}</span>
        </div>
        <div class="product-name">{display_name}</div>
        <div class="product-finish">{finish}</div>
        <div class="product-spec-line"><strong>{lbl_stone}:</strong> {stone_type}</div>
        <div class="product-spec-line"><strong>{lbl_base}:</strong> {base_mat}</div>
        <div class="product-spec-line"><strong>{lbl_color}:</strong> {color}</div>
        <div class="product-spec-line"><strong>{lbl_app}:</strong> {apps}</div>
        <div class="product-desc">{desc}</div>
      </div>
    </div>
""")

        # Last product page has 2 items (25 & 26) -> fill remaining 2 grid slots with architectural commissioning cards
        if p_idx == num_product_pages - 1 and len(page_items) < 4:
            if lang == "hi":
                cards = [
                    (
                        "कस्टम वास्तुशिल्पीय कमीशन एवं प्रतिकृति निर्माण",
                        """स्टोन टेक एटेलियर वास्तुकारों, इंटीरियर डिजाइनरों और लक्जरी होटल परियोजनाओं के लिए पूर्णतः कस्टम मूर्तियां एवं स्मारकीय कलाकृतियां तैयार करता है।<br><br>
                        <strong>कस्टम ऑर्डर विकल्प:</strong><br>
                        • टेबलटॉप (१०\") से लेकर स्मारकीय (८+ फीट) ऊंचाई तक निर्माण<br>
                        • मकराना सफेद, उदयपुर गुलाबी, कृष्ण बेसाल्ट या बलुआ पत्थर में विकल्प<br>
                        • बगीचे के फव्वारों हेतु प्रच्छन्न पंप-पाइपलाइन एवं प्लंबिंग ड्रिलिंग<br>
                        • विला नेमप्लेट हेतु कस्टम फ़ॉन्ट लेज़र-कट धातु नाम पट्टिका"""
                    ),
                    (
                        "स्थापना सुरक्षा, पिनिंग एवं मौसम संरक्षण",
                        """हर मूर्ति और बड़े सजावटी पाषाण की दीर्घायु तथा भूकंपीय सुरक्षा हेतु फैक्ट्री-स्तरीय संरचनात्मक तैयारी की जाती है।<br><br>
                        <strong>इंजीनियरिंग विशेषताएं:</strong><br>
                        • बड़े प्लिंथ व मूर्तियों के बीच प्रच्छन्न स्टेनलेस स्टील (SS-304) डॉवेल पिनिंग<br>
                        • बाहरी बलुआ पत्थर फव्वारों एवं लालटेन पर अदृश्य हाइड्रोफोबिक नैनो-सीलर<br>
                        • कस्टम फोम-लाइन्ड एवं हीट-ट्रीटेड ISPM-15 लकड़ी के निर्यात क्रेट<br>
                        • डिस्पैच से पूर्व उच्च-रिज़ॉल्यूशन ३६०° निरीक्षण वीडियो स्वीकृति"""
                    ),
                ]
            elif lang == "gu":
                cards = [
                    (
                        "કસ્ટમ વાસ્તુશિલ્પીય કમિશન અને વિશિષ્ટ નિર્માણ",
                        """સ્ટોન ટેક એટેલિયર આર્કિટેક્ટ્સ, ઇન્ટિરિયર ડિઝાઇનર્સ અને લક્ઝરી હોસ્પિટાલિટી પ્રોજેક્ટ્સ માટે સંપૂર્ણ કસ્ટમ મૂર્તિઓ અને સ્મારક કલાકૃતિઓ બનાવે છે.<br><br>
                        <strong>કસ્ટમ ઓર્ડર વિકલ્પો:</strong><br>
                        • ટેબલટોપ (૧૦\") થી લઈને વિશાળ (૮+ ફૂટ) ઊંચાઈ સુધી નિર્માણ<br>
                        • મકરાણા સફેદ, ઉદયપુર ગુલાબી, કૃષ્ણ બેસાલ્ટ કે સેન્ડસ્ટોનમાં વિકલ્પ<br>
                        • બગીચાના ફુવારા માટે ગુપ્ત પંપ-પાઇપલાઇન અને ડ્રેનેજ ડ્રિલિંગ<br>
                        • વિલા નેમપ્લેટ માટે કસ્ટમ ફોન્ટ લેઝર-કટ મેટલ અક્ષર ફિટિંગ"""
                    ),
                    (
                        "સ્થાપન સુરક્ષા, પિનિંગ અને હવામાન રક્ષણ",
                        """દરેક શિલ્પ અને મોટા સુશોભન પથ્થરની દીર્ઘાયુ અને સલામતી માટે ફેક્ટરી-સ્તરીય માળખાકીય તૈયારી કરવામાં આવે છે.<br><br>
                        <strong>એન્જિનિયરિંગ વિશિષ્ટતાઓ:</strong><br>
                        • મોટા આધાર અને મૂર્તિ વચ્ચે ગુપ્ત સ્ટેનલેસ સ્ટીલ (SS-304) ડોવેલ પિનિંગ<br>
                        • આઉટડોર સેન્ડસ્ટોન ફુવારા અને ફાનસ પર અદૃશ્ય હાઇડ્રોફોબિક સીલર<br>
                        • કસ્ટમ ફોમ-લાઇન્ડ અને ISPM-15 પ્રમાણિત લાકડાના નિકાસ ક્રેટ<br>
                        • ડિસ્પેચ પહેલાં સંપૂર્ણ ૩૬૦° ઇન્સ્પેક્શન વિડિઓ મંજૂરી"""
                    ),
                ]
            else:
                cards = [
                    (
                        "BESPOKE COMMISSIONS &amp; MATERIAL SUBSTITUTION",
                        """Stone Tech Atelier partners with architects, interior designers, and hospitality developers to carve custom sculptures matched to exact room proportions.<br><br>
                        <strong>Project Commission Options:</strong><br>
                        • Proportional scaling from 10\" tabletop accents up to 8 ft+ courtyard focal pieces<br>
                        • Cross-material execution in Makrana White, Udaipur Pink, Black Basalt, or Sandstone<br>
                        • Concealed internal plumbing conduits drilled cleanly into all multi-tier stone fountains<br>
                        • Custom laser-cut stainless or powder-coated metal lettering on boulder planters"""
                    ),
                    (
                        "STRUCTURAL PINNING, CARE &amp; EXPORT CRATING",
                        """Every piece undergoes structural dry-fitting and protective finishing prior to insured pan-India or international dispatch.<br><br>
                        <strong>Atelier Engineering Standards:</strong><br>
                        • Concealed SS-304 dowel pins securing sculptures safely to hardwood or marble plinths<br>
                        • Breathable penetrating water-repellent treatment on exterior sandstones &amp; lanterns<br>
                        • Custom high-density EPE foam cavity crating inside timber pallets (ISPM-15)<br>
                        • High-resolution studio QC video inspection sign-off prior to dispatch"""
                    ),
                ]

            for ft_title, ft_desc in cards:
                parts.append(f"""
    <div class="feature-spec-card">
      <div class="feature-spec-title">{ft_title}</div>
      <div class="feature-spec-desc">{ft_desc}</div>
    </div>
""")

        parts.append(f"""
  </div>

  <div class="prod-footer-bar">
    <span>{footer_brand}</span>
    <span>{COMMON_I18N['page_x_of_y'][lang](current_page, total_pages, lang)}</span>
    <span>{prod_contact_footer}</span>
  </div>
</div>
""")

    # =========================================================================
    # PAGE 10: CARE, PLACEMENT & INSTALLATION SPECIFICATIONS
    # =========================================================================
    current_page += 1
    if lang == "hi":
        p10_badge = "स्थापना एवं देखभाल"
        p10_right = "रखरखाव दिशानिर्देश · फव्वारा प्लंबिंग · पैकेजिंग मानक"
        p10_t1 = "रखरखाव एवं फिनिश संरक्षण दिशानिर्देश"
        p10_b1 = """<strong>१. संगमरमर एवं पॉलिश मूर्तियां (इनडोर):</strong><br>
        दैनिक धूल सफाई हेतु सूखे या हल्के नम मुलायम माइक्रोफाइबर कपड़े का प्रयोग करें। अम्लीय क्लीनर, सिरका या तेज़ केमिकल का उपयोग बिल्कुल न करें; केवल pH-न्यूट्रल स्टोन क्लीनर उपयोग करें।<br><br>
        <strong>२. सागवान लकड़ी के प्लिंथ (आधार):</strong><br>
        सीज़न्ड ठोस लकड़ी को अत्यधिक नमी से बचाएं। वर्ष में एक बार प्राकृतिक बीज़वैक्स या टीक ऑयल की हल्की परत से चमक ताज़ा रखें।<br><br>
        <strong>३. बाहरी बलुआ पत्थर फव्वारे एवं लालटेन:</strong><br>
        फव्वारे में हमेशा स्वच्छ या फ़िल्टर्ड पानी चलाएं और शैवाल रोकने हेतु नियमित जल बदलें। हर १८–२४ माह में ब्रीथेबल मैट स्टोन सीलर पुनः लगाएं।<br><br>
        <strong>४. मोनोलिथ बोल्डर प्लांटर्स एवं बेंच:</strong><br>
        समतल आरसीसी या स्टोन पैड पर स्थापित करें; पौधों की मिट्टी से निकलने वाले अतिरिक्त जल हेतु निचले ड्रेनेज निकास को खुला रखें।"""
        p10_t2 = "अखंडित डिलीवरी एवं वैश्विक निर्यात मानक"
        p10_b2 = """<strong>फैक्ट्री क्यूसी एवं ३-स्तरीय पैकेजिंग:</strong><br>
        • प्रत्येक मूर्ति को बबल-रैप + कस्टम कटे EPE फोम मोल्ड + ISPM-15 प्रमाणित लकड़ी के क्रेट में सुरक्षित किया जाता है।<br>
        • फव्वारे एवं जाली बेंच नंबर-अंकित मॉड्यूलर भागों में स्टेप-बाय-स्टेप असेंबली गाइड के साथ भेजे जाते हैं।<br><br>
        <strong>ऑर्डर एवं डिलीवरी समय-सीमा:</strong><br>
        • रेडी-टू-डिस्पैच टेबलटॉप शिल्प: ७–१० कार्यदिवस<br>
        • कस्टम संगमरमर व देव प्रतिमाएं: १२–२२ कार्यदिवस<br>
        • विशाल फव्वारे एवं जाली दीवान: २१–३० कार्यदिवस<br><br>
        <strong>पैन-इंडिया एवं पोर्ट लॉजिस्टिक्स:</strong><br>
        अहमदाबाद से पूरे भारत में बीमित डोर-डिलीवरी तथा मुंद्रा व जेएनपीटी पोर्ट से अंतरराष्ट्रीय कंटेनर/एयर-फ्रेट निर्यात।"""
    elif lang == "gu":
        p10_badge = "સ્થાપન અને સંભાળ"
        p10_right = "જાળવણી માર્ગદર્શિકા · ફુવારા પ્લમ્બિંગ · પેકેજિંગ ધોરણો"
        p10_t1 = "જાળવણી અને ફિનિશ સુરક્ષા માર્ગદર્શિકા"
        p10_b1 = """<strong>૧. આરસ અને પોલિશ્ડ મૂર્તિઓ (ઇન્ડોર):</strong><br>
        રોજિંદી સફાઈ માટે સૂકા કે હળવા ભીના માઇક્રોફાઇબર કાપડનો ઉપયોગ કરો. એસિડિક ક્લીનર કે હાર્ડ કેમિકલ ક્યારેય ન વાપરો; માત્ર pH-ન્યુટ્રલ સ્ટોન ક્લીનરનો જ ઉપયોગ કરો.<br><br>
        <strong>૨. સાગના લાકડાના આધાર (પ્લિન્થ):</strong><br>
        સીઝન્ડ લાકડાના આધાર પર સીધું પાણી જમા ન થવા દો. વર્ષમાં એક વખત નેચરલ ટીક ઓઇલ કે વેક્સથી પોલિશ જાળવો.<br><br>
        <strong>૩. આઉટડોર સેન્ડસ્ટોન ફુવારા અને ફાનસ:</strong><br>
        ફુવારામાં સ્વચ્છ પાણી વાપરો અને લીલ અટકાવવા નિયમિત પાણી બદલો. દર ૧૮–૨૪ મહિને મેટ બ્રીધેબલ સ્ટોન સીલર લગાવો.<br><br>
        <strong>૪. મોનોલિથ પ્લાન્ટર્સ અને જાળી બેન્ચ:</strong><br>
        સમતલ નક્કર ફ્લોર પર સ્થાપિત કરો અને પ્લાન્ટરના તળિયે પાણીના નિકાલનો માર્ગ ખુલ્લો રાખો."""
        p10_t2 = "સુરક્ષિત ડિલિવરી અને વૈશ્વિક નિકાસ ધોરણો"
        p10_b2 = """<strong>ફેક્ટરી QC અને ૩-સ્તરીય પેકેજિંગ:</strong><br>
        • દરેક શિલ્પને બબલ-રેપ + કસ્ટમ EPE ફોમ મોલ્ડ + ISPM-15 પ્રમાણિત લાકડાના ક્રેટમાં સુરક્ષિત પેક કરવામાં આવે છે.<br>
        • ફુવારા અને જાળી બેન્ચ સરળ એસેમ્બલી ગાઇડ સાથે મોડ્યુલર ભાગોમાં મોકલવામાં આવે છે.<br><br>
        <strong>ઓર્ડર અને ડિલિવરી સમય:</strong><br>
        • તૈયાર ટેબલટોપ શિલ્પો: ૭–૧૦ કામકાજના દિવસો<br>
        • કસ્ટમ આરસ અને દેવ મૂર્તિઓ: ૧૨–૨૨ કામકાજના દિવસો<br>
        • વિશાળ ફુવારા અને જાળી દીવાન: ૨૧–૩૦ કામકાજના દિવસો<br><br>
        <strong>સમગ્ર ભારત અને પોર્ટ લોજિસ્ટિક્સ:</strong><br>
        અમદાવાદથી સમગ્ર ભારતમાં વીમા સુરક્ષિત ડિલિવરી તથા મુન્દ્રા અને જેએનપીટી પોર્ટથી આંતરરાષ્ટ્રીય નિકાસ."""
    else:
        p10_badge = "CARE & INSTALLATION"
        p10_right = "MAINTENANCE GUIDE · FOUNTAIN ENGINEERING · EXPORT LOGISTICS"
        p10_t1 = "CARE, CLEANING &amp; PLACEMENT BEST PRACTICES"
        p10_b1 = """<strong>1. Marble &amp; Polished Indoor Sculptures:</strong><br>
        Dust weekly with a clean, dry microfiber cloth or lightly dampened soft chamois. Never use vinegar, bleach, or acidic bathroom cleaners on natural calcite marble; use only pH-neutral stone soap.<br><br>
        <strong>2. Solid Hardwood Plinths:</strong><br>
        Keep seasoned teakwood bases free of standing water. Refresh warmth annually with a thin coat of natural beeswax or tung oil.<br><br>
        <strong>3. Outdoor Sandstone Fountains &amp; Garden Lanterns:</strong><br>
        Always level the footing pad on a compacted concrete base before assembling tiers. Circulate clean/filtered water and apply breathable penetrating matte sealer every 18–24 months.<br><br>
        <strong>4. Split-Face Boulder Planters &amp; Stone Benches:</strong><br>
        Ensure bottom weep holes remain unobstructed for plant drainage, and lift multi-part carved benches only by their structural beam edges."""
        p10_t2 = "SAFE TRANSIT, PACKAGING &amp; LEAD TIMES"
        p10_b2 = """<strong>Factory QC &amp; Triple-Layer Protection:</strong><br>
        • High-density contoured EPE foam cavities, corner shock-absorbers, and ISPM-15 heat-treated timber export crates.<br>
        • Sectional fountains and jaali diwans ship numbered for effortless 2-person on-site assembly with concealed silicone/adhesive joints.<br><br>
        <strong>Production &amp; Dispatch Lead Times:</strong><br>
        • Ready Tabletop Sculptures &amp; Vastu Pairs: 7–10 business days<br>
        • Bespoke Marble &amp; Basalt Murtis: 12–22 business days<br>
        • Grand Multi-Tier Fountains &amp; Royal Benches: 21–30 business days<br><br>
        <strong>Insured Logistics Network:</strong><br>
        Dedicated insured pan-India road delivery from Ahmedabad, plus LCL/FCL sea &amp; air exports via Mundra &amp; JNPT Ports."""

    parts.append(f"""
<div class="page">
  <div class="prod-header-bar">
    <div class="prod-header-left">
      <span class="prod-brand-mini">{cover_brand}</span>
      <span class="prod-cat-badge">{p10_badge}</span>
    </div>
    <div class="prod-header-right">{p10_right}</div>
  </div>

  <div class="tech-grid">
    <div class="tech-card">
      <div class="tech-title">{p10_t1}</div>
      <div class="overview-body">{p10_b1}</div>
    </div>
    <div class="tech-card">
      <div class="tech-title">{p10_t2}</div>
      <div class="overview-body">{p10_b2}</div>
    </div>
  </div>

  <div class="prod-footer-bar">
    <span>{footer_brand}</span>
    <span>{COMMON_I18N['page_x_of_y'][lang](current_page, total_pages, lang)}</span>
    <span>{prod_contact_footer}</span>
  </div>
</div>
""")

    # =========================================================================
    # PAGE 11: BACK COVER
    # =========================================================================
    current_page += 1
    studio_title = COMMON_I18N["experience_center_title"][lang]
    studio_addr = COMMON_I18N["experience_center_address"][lang]

    if lang == "hi":
        end_code = to_indic(f"ST-SC-{total_products:03d}", "hi")
        b_sub = "हस्त-नक्काशीदार पाषाण मूर्तियां, फव्वारे एवं सजावटी कलाकृतियां"
        b_c2_title = "निजी एवं वास्तुशिल्पीय ऑर्डर पूछताछ"
        b_c2_body = f"""<strong>अपॉइंटमेंट एवं कस्टम कोटेशन:</strong><br>
        • चयनित उत्पाद कोड (उदा. ST-SC-००१ से {end_code}) और वांछित ऊंचाई/साइज़ हमें WhatsApp पर भेजें।<br>
        • प्रोजेक्ट आर्किटेक्ट्स और इंटीरियर डिजाइनरों हेतु विशेष ट्रेड प्राइसिंग व 3D स्केल कंसल्टेशन उपलब्ध है।<br><br>
        <strong>संपर्क माध्यम:</strong><br>
        • WhatsApp एवं सेल्स हॉटलाइन: +91 97844 52998 / +91 77420 90866<br>
        • ईमेल: info@stonetech.in · sales@stonetech.in<br>
        • वेबसाइट: www.stonetech.in"""
        b_disc = "हस्त-नक्काशीदार पाषाण मूर्तियों, देवालय प्रतिमाओं एवं वास्तुशिल्पीय कलाकृतियों के प्रत्यक्ष निर्माता एवं निर्यातक।<br>सर्वाधिकार सुरक्षित © २०२६-२०२७ स्टोन टेक प्राइवेट लिमिटेड। प्राकृतिक पाषाण की नसों व रंगों में स्वाभाविक भिन्नता संभव है।"
    elif lang == "gu":
        end_code = to_indic(f"ST-SC-{total_products:03d}", "gu")
        b_sub = "હાથ-કોતરણીદાર પાષાણ મૂર્તિઓ, ફુવારા અને સુશોભન કલાકૃતિઓ"
        b_c2_title = "વિશિષ્ટ ઓર્ડર અને આર્કિટેક્ટ પૂછપરછ"
        b_c2_body = f"""<strong>કસ્ટમ ક્વોટેશન અને ઓર્ડર માટે:</strong><br>
        • પસંદ કરેલ પ્રોડક્ટ કોડ (દા.ત. ST-SC-૦૦૧ થી {end_code}) અને જરૂરી ઊંચાઈ/માપ અમને WhatsApp પર મોકલો.<br>
        • પ્રોજેક્ટ આર્કિટેક્ટ્સ અને ઇન્ટિરિયર ડિઝાઇનર્સ માટે ખાસ ટ્રેડ પ્રાઇસિંગ અને સાઇઝ કન્સલ્ટેશન ઉપલબ્ધ છે.<br><br>
        <strong>સંપર્ક વિગતો:</strong><br>
        • WhatsApp અને સેલ્સ હોટલાઇન: +91 97844 52998 / +91 77420 90866<br>
        • ઈમેલ: info@stonetech.in · sales@stonetech.in<br>
        • વેબસાઇટ: www.stonetech.in"""
        b_disc = "હાથ-કોતરણીદાર પાષાણ મૂર્તિઓ, મંદિર શિલ્પો અને વાસ્તુશિલ્પીય કલાકૃતિઓના સીધા ઉત્પાદક અને નિકાસકાર.<br>સર્વાધિકાર સુરક્ષિત © ૨૦૨૬-૨૦૨૭ સ્ટોન ટેક પ્રાઇવેટ લિમિટેડ. કુદરતી પથ્થરની નસોમાં સ્વાભાવિક ભિન્નતા શક્ય છે."
    else:
        end_code = f"ST-SC-{total_products:03d}"
        b_sub = "Hand-Carved Stone Agates, Water Fountains &amp; Decorative Articles"
        b_c2_title = "BESPOKE COMMISSIONS &amp; ARCHITECTURAL ENQUIRIES"
        b_c2_body = f"""<strong>Request Instant Quotation:</strong><br>
        • Share your selected item code (e.g., ST-SC-001 to {end_code}) and preferred height/dimensions via WhatsApp or our website inquiry form.<br>
        • Dedicated trade support available for architects, landscape studios, and hospitality developments.<br><br>
        <strong>Direct Channels:</strong><br>
        • WhatsApp &amp; Sales Hotline: +91 97844 52998 / +91 77420 90866<br>
        • Email: info@stonetech.in · sales@stonetech.in<br>
        • Official Portal: www.stonetech.in"""
        b_disc = "Direct Manufacturer &amp; Exporter of Hand-Carved Natural Stone Agates, Sacred Murtis &amp; Architectural Articles.<br>All rights reserved © 2026-2027 Stone Tech Private Limited. Natural stone veining and tone variations are hallmarks of genuine quarried stone."

    if lang == "hi":
        b_c1_body = f"""<strong>स्टोन टेक प्राइवेट लिमिटेड</strong><br>
        {studio_addr}<br><br>
        <strong>प्रत्यक्ष WhatsApp एवं सेल्स हॉटलाइन:</strong> +91 97844 52998 / +91 77420 90866<br>
        <strong>ईमेल:</strong> info@stonetech.in · sales@stonetech.in<br>
        <strong>आधिकारिक वेबसाइट:</strong> www.stonetech.in<br>
        <em>स्टूडियो समय: सोमवार – शनिवार, प्रातः १०:०० – सायं ७:३० IST</em>"""
    elif lang == "gu":
        b_c1_body = f"""<strong>સ્ટોન ટેક પ્રાઇવેટ લિમિટેડ</strong><br>
        {studio_addr}<br><br>
        <strong>સીધી WhatsApp અને સેલ્સ હોટલાઇન:</strong> +91 97844 52998 / +91 77420 90866<br>
        <strong>ઈમેલ:</strong> info@stonetech.in · sales@stonetech.in<br>
        <strong>અધિકૃત વેબસાઇટ:</strong> www.stonetech.in<br>
        <em>સ્ટુડિયો સમય: સોમવાર – શનિવાર, સવારે ૧૦:૦૦ – સાંજે ૭:૩૦ IST</em>"""
    else:
        b_c1_body = f"""<strong>STONE TECH PRIVATE LIMITED</strong><br>
        {studio_addr}<br><br>
        <strong>Direct WhatsApp &amp; Sales Hotline:</strong> +91 97844 52998 / +91 77420 90866<br>
        <strong>Email:</strong> info@stonetech.in · sales@stonetech.in<br>
        <strong>Official Website:</strong> www.stonetech.in<br>
        <em>Atelier Hours: Monday – Saturday, 10:00 AM – 7:30 PM IST</em>"""

    parts.append(f"""
<div class="page back-page">
  <div class="back-border">
    <div class="cover-inner-border"></div>

    <div class="back-header">
      <div class="cover-medallion" style="margin-bottom: 2mm;">
        <img src="{emblem_src}" alt="Stone Tech Emblem">
      </div>
      <div class="cover-brand" style="font-size: 20pt;">{cover_brand}</div>
      <div class="cover-subbrand">{b_sub}</div>
    </div>

    <div class="studio-grid">
      <div class="studio-card">
        <div class="studio-card-title">{studio_title}</div>
        {b_c1_body}
      </div>

      <div class="studio-card">
        <div class="studio-card-title">{b_c2_title}</div>
        {b_c2_body}
      </div>
    </div>

    <div style="text-align: center; font-size: 7.5pt; color: #99d6e4; border-top: 0.3mm solid rgba(103, 232, 249, 0.3); padding-top: 2.5mm;">
      {b_disc}
    </div>
  </div>

  <div class="prod-footer-bar">
    <span>{footer_brand}</span>
    <span>{COMMON_I18N['page_x_of_y'][lang](current_page, total_pages, lang)}</span>
    <span>{prod_contact_footer}</span>
  </div>
</div>
""")

    parts.append("</body>")
    parts.append("</html>")
    return "\n".join(parts)


def build_pdf(lang="en"):
    print(f"--- Compiling Stone Agates & Decorative Articles PDF [{lang.upper()}] ---")
    out_name = (
        "StoneTech_Stone_Agates_Catalogue_English.pdf"
        if lang == "en"
        else "StoneTech_Stone_Agates_Catalogue_Hindi.pdf"
        if lang == "hi"
        else "StoneTech_Stone_Agates_Catalogue_Gujarati.pdf"
    )
    out_path = os.path.join(REPO_DIR, "public/catalogues", out_name)
    html_content = generate_html(lang)
    html_file = f"/tmp/stone_sculptures_{lang}.html"
    with open(html_file, "w", encoding="utf-8") as f:
        f.write(html_content)

    chrome_bin = get_chrome_executable()
    if not chrome_bin:
        print("ERROR: Chrome binary not found!")
        sys.exit(1)

    t0 = time.time()
    cmd = [
        chrome_bin,
        "--headless=new",
        "--disable-gpu",
        "--no-pdf-header-footer",
        "--print-to-pdf-no-header",
        f"--print-to-pdf={out_path}",
        html_file,
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        print(f"Error compiling {lang}:", res.stderr)
        sys.exit(1)

    dur = time.time() - t0
    size_bytes = os.path.getsize(out_path)
    size_mb = size_bytes / (1024 * 1024)
    print(f"[{lang.upper()}] compiled in {dur:.2f}s -> {out_name} ({size_mb:.2f} MB)")

    if lang == "en":
        master_2026 = os.path.join(
            REPO_DIR, "public/catalogues/StoneTech_Stone_Agates_Catalogue_2026.pdf"
        )
        shutil.copyfile(out_path, master_2026)
        print("Mirrored to master default: StoneTech_Stone_Agates_Catalogue_2026.pdf")

    return out_path, size_mb


def main():
    langs = sys.argv[1:] if len(sys.argv) > 1 else ["en", "hi", "gu"]
    results = {}
    for l in langs:
        _, mb = build_pdf(l)
        results[l] = mb
    print("SUMMARY:", results)


if __name__ == "__main__":
    main()
