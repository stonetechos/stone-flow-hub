#!/usr/bin/env python3
"""
scripts/generate-semi-precious-inlay-multilingual.py

Compiles the Stone Tech Atelier — Semi-Precious Inlay & Pietra Dura Catalogue (2026-2027)
into three luxury vector editions (Landscape A4: 297mm x 210mm):
  - English:  public/catalogues/StoneTech_Semi_Precious_Inlay_Catalogue_English.pdf
              (and public/catalogues/StoneTech_Semi_Precious_Inlay_Catalogue_2026.pdf)
  - Hindi:    public/catalogues/StoneTech_Semi_Precious_Inlay_Catalogue_Hindi.pdf
  - Gujarati: public/catalogues/StoneTech_Semi_Precious_Inlay_Catalogue_Gujarati.pdf
"""

import os
import sys
import json
import time
import shutil
import subprocess

REPO_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
sys.path.append(os.path.join(REPO_DIR, "scripts"))

from catalogue_translations import get_fonts_css, to_indic, COMMON_I18N

BRANDING_DIR = os.path.join(REPO_DIR, "public/branding")
EMBLEM_PATH = os.path.join(BRANDING_DIR, "stone-tech-emblem-hq.png")
CATALOG_JSON = os.path.join(REPO_DIR, "src/data/semi-precious-inlay-catalog.json")
I18N_JSON = os.path.join(REPO_DIR, "src/data/semi-precious-inlay-i18n.json")
OUT_DIR = os.path.join(REPO_DIR, "public/catalogues")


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


def generate_css(lang="en"):
    font_block = get_fonts_css(lang)
    base_css = """
@page {
  size: A4 landscape;
  margin: 0;
}
* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}
body {
  background: #ffffff;
  color: #0f172a;
  -webkit-print-color-adjust: exact !important;
  print-color-adjust: exact !important;
}
.page {
  width: 297mm;
  height: 210mm;
  position: relative;
  overflow: hidden;
  page-break-after: always;
  background: #ffffff;
}
.page:last-child {
  page-break-after: auto;
}

/* COVER PAGE */
.cover-page {
  background: linear-gradient(135deg, #012b3c 0%, #015474 48%, #006788 100%);
  color: #ffffff;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 14mm 16mm;
}
.cover-border {
  border: 0.4mm solid rgba(201, 209, 212, 0.45);
  height: 100%;
  padding: 10mm 12mm;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  position: relative;
}
.cover-inner-border {
  position: absolute;
  inset: 2.2mm;
  border: 0.2mm solid rgba(201, 209, 212, 0.22);
  pointer-events: none;
}
.cover-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.cover-brand-wrap {
  display: flex;
  align-items: center;
  gap: 5mm;
}
.cover-medallion {
  width: 18mm;
  height: 18mm;
  border-radius: 50%;
  background: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1.5mm;
  box-shadow: 0 2mm 6mm rgba(0,0,0,0.3);
}
.cover-medallion img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.cover-brand {
  font-size: 16pt;
  font-weight: 800;
  letter-spacing: 0.14em;
  color: #ffffff;
}
.cover-subbrand {
  font-size: 8.5pt;
  letter-spacing: 0.18em;
  color: #c9d1d4;
  text-transform: uppercase;
  margin-top: 1mm;
}
.cover-edition-pill {
  border: 0.3mm solid rgba(255,255,255,0.4);
  background: rgba(255,255,255,0.1);
  padding: 2mm 4.5mm;
  border-radius: 20mm;
  font-size: 8pt;
  font-weight: 700;
  letter-spacing: 0.1em;
}
.cover-hero {
  margin: auto 0;
  max-width: 225mm;
}
.cover-kicker {
  font-size: 9pt;
  font-weight: 700;
  letter-spacing: 0.2em;
  color: #99e2f2;
  text-transform: uppercase;
  margin-bottom: 3mm;
}
.cover-title {
  font-size: 34pt;
  font-weight: 800;
  line-height: 1.12;
  letter-spacing: -0.01em;
}
.cover-title span {
  color: #bae6fd;
  font-weight: 700;
}
.cover-desc {
  margin-top: 4.5mm;
  font-size: 10.5pt;
  line-height: 1.55;
  color: #e2e8f0;
  max-width: 190mm;
}
.cover-metrics {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 4mm;
  margin-top: 7mm;
}
.cover-metric {
  background: rgba(1, 37, 53, 0.55);
  border: 0.25mm solid rgba(186, 230, 253, 0.28);
  border-radius: 2.5mm;
  padding: 3.2mm 4mm;
}
.cover-metric-val {
  font-size: 13pt;
  font-weight: 800;
  color: #ffffff;
}
.cover-metric-lbl {
  font-size: 7.5pt;
  color: #cbd5e1;
  margin-top: 0.8mm;
}
.cover-footer {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  border-top: 0.25mm solid rgba(201, 209, 212, 0.3);
  padding-top: 3.5mm;
  font-size: 8pt;
  color: #cbd5e1;
}

/* INTERIOR HEADER & FOOTER */
.prod-header-bar {
  height: 13mm;
  padding: 0 12mm;
  background: #015474;
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.prod-header-left {
  display: flex;
  align-items: center;
  gap: 3.5mm;
}
.prod-brand-mini {
  font-size: 9pt;
  font-weight: 800;
  letter-spacing: 0.14em;
}
.prod-cat-badge {
  background: rgba(255, 255, 255, 0.16);
  border: 0.25mm solid rgba(255, 255, 255, 0.35);
  padding: 1mm 3mm;
  border-radius: 10mm;
  font-size: 7.5pt;
  font-weight: 700;
}
.prod-header-right {
  font-size: 7.5pt;
  letter-spacing: 0.1em;
  color: #e0f2fe;
  font-weight: 600;
}
.prod-footer-bar {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: 9.5mm;
  padding: 0 12mm;
  background: #f8fafc;
  border-top: 0.3mm solid #cbd5e1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 7.2pt;
  color: #475569;
  font-weight: 600;
}

/* PAGE 2: CRAFT & MATERIALS OVERVIEW */
.features-grid {
  padding: 7mm 12mm 12mm;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  grid-template-rows: repeat(2, 1fr);
  gap: 5mm;
  height: calc(210mm - 13mm - 9.5mm);
}
.feature-card {
  background: #f8fafc;
  border: 0.3mm solid #cbd5e1;
  border-top: 1.1mm solid #015474;
  border-radius: 2.5mm;
  padding: 5.5mm 6mm;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}
.feature-num {
  font-size: 16pt;
  font-weight: 800;
  color: #006788;
}
.feature-title {
  font-size: 11.5pt;
  font-weight: 800;
  color: #0f172a;
  margin-top: 1.5mm;
}
.feature-kicker {
  font-size: 7.5pt;
  font-weight: 700;
  color: #015474;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  margin-top: 1mm;
}
.feature-body {
  font-size: 8.6pt;
  line-height: 1.48;
  color: #334155;
  margin-top: 2.5mm;
}

/* PRODUCT GRID: 2x2 */
.product-grid {
  padding: 6mm 12mm 11mm;
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  grid-template-rows: repeat(2, 1fr);
  gap: 5mm;
  height: calc(210mm - 13mm - 9.5mm);
}
.product-card {
  border: 0.35mm solid #cbd5e1;
  border-radius: 2.5mm;
  background: #ffffff;
  display: grid;
  grid-template-columns: 74mm 1fr;
  overflow: hidden;
  box-shadow: 0 1mm 3mm rgba(15, 23, 42, 0.05);
}
.product-img-box {
  background: #dce0e5;
  height: 100%;
  width: 100%;
  overflow: hidden;
  border-right: 0.3mm solid #cbd5e1;
  display: flex;
  align-items: center;
  justify-content: center;
}
.product-img-box img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
}
.product-info {
  padding: 4mm 4.8mm;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}
.product-meta-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 2mm;
}
.prod-code-badge {
  background: #015474;
  color: #ffffff;
  font-size: 7.2pt;
  font-weight: 800;
  padding: 0.8mm 2.4mm;
  border-radius: 1.2mm;
  letter-spacing: 0.05em;
}
.prod-cat-pill {
  background: #e0f2fe;
  color: #015474;
  font-size: 6.8pt;
  font-weight: 700;
  padding: 0.8mm 2.2mm;
  border-radius: 10mm;
}
.product-name {
  font-size: 11pt;
  font-weight: 800;
  color: #0f172a;
  margin-top: 1.5mm;
  line-height: 1.22;
}
.product-finish {
  font-size: 7.8pt;
  font-weight: 700;
  color: #006788;
  margin-top: 0.6mm;
}
.product-specs {
  margin-top: 2mm;
  display: flex;
  flex-direction: column;
  gap: 1.1mm;
}
.product-spec-line {
  font-size: 7.5pt;
  line-height: 1.35;
  color: #334155;
}
.product-spec-line strong {
  color: #0f172a;
}

.feature-spec-card {
  border: 0.35mm dashed #015474;
  border-radius: 2.5mm;
  background: #f0f9ff;
  padding: 5.5mm 6mm;
  display: flex;
  flex-direction: column;
  justify-content: center;
}
.feature-spec-title {
  font-size: 10.5pt;
  font-weight: 800;
  color: #015474;
  margin-bottom: 2.5mm;
}
.feature-spec-desc {
  font-size: 8.2pt;
  line-height: 1.5;
  color: #334155;
}

/* BACK PAGE */
.back-page {
  background: linear-gradient(135deg, #012535 0%, #013b52 55%, #015474 100%);
  color: #ffffff;
  padding: 12mm 14mm;
}
.back-border {
  border: 0.4mm solid rgba(201, 209, 212, 0.45);
  height: calc(100% - 9.5mm);
  padding: 8mm 10mm;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  position: relative;
}
.back-header {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
}
.studio-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 6mm;
}
.studio-card {
  background: rgba(255, 255, 255, 0.07);
  border: 0.25mm solid rgba(201, 209, 212, 0.25);
  border-radius: 2.5mm;
  padding: 5mm 6mm;
  font-size: 8.5pt;
  line-height: 1.55;
  color: #e2e8f0;
}
.studio-card-title {
  font-size: 9pt;
  font-weight: 800;
  letter-spacing: 0.1em;
  color: #99e2f2;
  margin-bottom: 2.5mm;
}
"""
    return font_block + "\n" + base_css


OVERVIEW_CARDS = {
    "en": [
        ("01", "Pietra Dura Craftsmanship", "HAND-INLAID NATURAL GEMSTONES & SHELLS",
         "Each motif is hand-carved into Makrana marble, Nero Marquina, or seasoned walnut and inlaid flush with precision-cut semi-precious stones for a zero-joint mirror finish."),
        ("02", "Semi-Precious Palette", "LAPIS LAZULI · MALACHITE · CARNELIAN · PEARL",
         "Crafted using authentic Afghan Lapis Lazuli, Malachite, Red Carnelian, Turquoise, Rose Quartz, Tiger Eye, Paua Abalone, and natural Mother-of-Pearl."),
        ("03", "Geometric Precision", "CIRCLES · OCTAGONS · FANS · ARCHES · RUNNERS",
         "Available in true circular medallions, regular octagons, symmetric peacock fans, scalloped mandir arches, full-floor carpets, and bespoke furniture tops."),
        ("04", "Zero-Joint Mirror Polish", "DIAMOND-HONED · WATERPROOF SEALED",
         "Every joint is resin-bonded and diamond-polished through 8 progressive grits until stone and gem fuse into one seamless, stain-resistant surface."),
        ("05", "Sacred & Architectural Use", "MANDIRS · FOYERS · TABLES · FEATURE WALLS",
         "Ideal for residential sanctuaries, luxury hotel lobbies, dining & center tables, corridor floor carpets, wardrobe shutters, and staircase balustrades."),
        ("06", "Custom Bespoke Sizing", "CAD SHOP DRAWINGS · GLOBAL CRATE EXPORT",
         "Engineered to your exact architectural CAD dimensions with dry-lay pre-inspection photos before dispatch in ISPM-15 export wooden crates."),
    ],
    "hi": [
        ("०१", "पिएत्रा ड्यूरा शिल्प", "हाथ से जड़े प्राकृतिक रत्न एवं सीप",
         "मकराना मार्बल, नेरो ब्लैक और शीशम की लकड़ी में प्रत्येक आकृति को हाथ से तराशकर अर्ध-कीमती रत्नों को बिल्कुल समतल व सीमलेस जड़ा जाता है।"),
        ("०२", "अर्ध-कीमती रत्न संग्रह", "लापिस लाजुली · मैलाकाइट · कार्नेलियन · मोती",
         "प्रामाणिक लापिस लाजुली, मैलाकाइट, लाल कार्नेलियन, फिरोज़ा, रोज़ क्वार्ट्ज़, एबेलोन और प्राकृतिक मदर-ऑफ-पर्ल से निर्मित।"),
        ("०३", "ज्यामितीय सटीकता", "गोल · अष्टकोण · पंखाकार · मेहराब · कार्पेट",
         "सटीक गोलाकार मेडेलियन, अष्टकोणीय टेबलटॉप, सममित फैन डिज़ाइन, मंदिर मेहराब, फ्लोर कार्पेट और कस्टम फर्नीचर में उपलब्ध।"),
        ("०४", "सीमलेस मिरर पॉलिश", "डायमंड-होन्ड · वाटरप्रूफ सील्ड",
         "प्रत्येक जोड़ को रेज़िन-बॉन्ड कर ८ चरणों में डायमंड पॉलिश किया जाता है ताकि पत्थर और रत्न एक अटूट चमकदार सतह बन जाएं।"),
        ("०५", "मंदिर व वास्तुशिल्प उपयोग", "मंदिर · फ़ोयर · डाइनिंग टेबल · फीचर वॉल",
         "पूजा कक्ष, लग्ज़री होटल लॉबी, डाइनिंग टेबल, कॉरिडोर फ्लोरिंग, अलमारी के पल्ले और सीढ़ियों की रेलिंग के लिए सर्वोत्तम।"),
        ("०६", "कस्टम साइज़िंग व निर्यात", "CAD ड्रॉइंग · सुरक्षित वुडन क्रेट पैकिंग",
         "आपके प्रोजेक्ट के सटीक CAD माप के अनुसार निर्माण और डिस्पैच से पहले प्री-इंस्पेक्शन सुविधा के साथ।"),
    ],
    "gu": [
        ("૦૧", "પિએત્રા ડ્યુરા કારીગરી", "હાથથી જડેલા કુદરતી રત્નો અને મોતી",
         "મકરાણા માર્બલ, નેરો બ્લેક અને સીસમ લાકડામાં દરેક આકૃતિને હાથથી કોતરીને અર્ધ-કિંમતી રત્નોને બિલકુલ સીમલેસ જડવામાં આવે છે."),
        ("૦૨", "અર્ધ-કિંમતી રત્ન સંગ્રહ", "લાપિસ લાઝુલી · મલાકાઇટ · કાર્નેલિયન · મોતી",
         "અસલી લાપિસ લાઝુલી, મલાકાઇટ, લાલ કાર્નેલિયન, ફિરોઝા, રોઝ ક્વાર્ટ્ઝ, એબેલોન અને કુદરતી મધર-ઓફ-પર્લમાંથી નિર્મિત."),
        ("૦૩", "ભૌમિતિક ચોકસાઈ", "ગોળ · અષ્ટકોણ · ફેન · મેહરાબ · કાર્પેટ",
         "સંપૂર્ણ ગોળ મેડેલિયન, અષ્ટકોણીય ટેબલટોપ, સપ્રમાણ ફેન, મંદિર આર્ચ, ફ્લોર કાર્પેટ અને કસ્ટમ ફર્નિચરમાં ઉપલબ્ધ."),
        ("૦૪", "સીમલેસ મિરર પોલિશ", "ડાયમંડ-હોન્ડ · વોટરપ્રૂફ સીલ્ડ",
         "દરેક સાંધાને રેઝિન-બોન્ડ કરીને ૮ તબક્કામાં ડાયમંડ પોલિશ કરવામાં આવે છે જેથી પથ્થર અને રત્ન એકસમાન ચમકતી સપાટી બને."),
        ("૦૫", "મંદિર અને આર્કિટેક્ચર ઉપયોગ", "મંદિર · ફોયર · ડાઇનિંગ ટેબલ · ફીચર વોલ",
         "પૂજા રૂમ, લક્ઝરી હોટલ લોબી, ડાઇનિંગ ટેબલ, કોરિડોર ફ્લોરિંગ, વોર્ડરોબ અને દાદરની રેલિંગ માટે શ્રેષ્ઠ."),
        ("૦૬", "કસ્ટમ સાઇઝિંગ અને નિકાસ", "CAD ડ્રોઇંગ · સુરક્ષિત વુડન ક્રેટ પેકિંગ",
         "તમારા પ્રોજેક્ટના ચોક્કસ CAD માપ મુજબ ઉત્પાદન અને ડિસ્પેચ પહેલાં ડ્રાય-લે નિરીક્ષણ સાથે."),
    ],
}


def generate_html(lang="en"):
    with open(CATALOG_JSON, encoding="utf-8") as f:
        items = json.load(f)["items"]
    with open(I18N_JSON, encoding="utf-8") as f:
        i18n_map = json.load(f)

    total_items = len(items)
    num_item_pages = (total_items + 3) // 4
    total_pages = 1 + 1 + num_item_pages + 1

    emblem_src = f"file://{EMBLEM_PATH}" if os.path.exists(EMBLEM_PATH) else ""
    doc_title = (
        "Stone Tech Atelier — Semi-Precious Inlay & Pietra Dura Catalogue (2026-2027)"
        if lang == "en"
        else "स्टोन टेक एटेलियर — सेमी-प्रेशियस इनले एवं पिएत्रा ड्यूरा कैटलॉग (२०२६-२०२७)"
        if lang == "hi"
        else "સ્ટોન ટેક એટેલિયર — સેમી-પ્રેશિયસ ઇનલે અને પિએત્રા ડ્યુરા કેટલોગ (૨૦૨૬-૨૦૨૭)"
    )

    c_title = (
        "SEMI-PRECIOUS INLAY<br><span>&amp; PIETRA DURA ATELIER</span>"
        if lang == "en"
        else "सेमी-प्रेशियस इनले<br><span>एवं पिएत्रा ड्यूरा संग्रह</span>"
        if lang == "hi"
        else "સેમી-પ્રેશિયસ ઇનલે<br><span>અને પિએત્રા ડ્યુરા સંગ્રહ</span>"
    )
    c_kicker = (
        "ARTISAN GEMSTONE &amp; MOTHER-OF-PEARL INLAY · 2026–2027 MASTER EDITION"
        if lang == "en"
        else "हस्त-निर्मित रत्न एवं मदर-ऑफ-पर्ल जड़ाई · २०२६–२०२७ मास्टर संस्करण"
        if lang == "hi"
        else "હસ્તનિર્મિત રત્ન અને મધર-ઓફ-પર્લ ઇનલે · ૨૦૨૬–૨૦૨૭ માસ્ટર એડિશન"
    )
    c_desc = (
        "Bespoke architectural Pietra Dura artistry inlaid in Makrana white marble, Nero Marquina, and seasoned walnut using Lapis Lazuli, Malachite, Carnelian, Turquoise, Abalone, and Mother-of-Pearl."
        if lang == "en"
        else "मकराना सफेद संगमरमर, नेरो ब्लैक और शीशम की लकड़ी में लापिस लाजुली, मैलाकाइट, कार्नेलियन, फिरोज़ा, एबेलोन और मदर-ऑफ-पर्ल से निर्मित भव्य हस्त-निर्मित पिएत्रा ड्यूरा कलाकृतियां।"
        if lang == "hi"
        else "મકરાણા સફેદ આરસપહાણ, નેરો બ્લેક અને સીસમ લાકડામાં લાપિસ લાઝુલી, મલાકાઇટ, કાર્નેલિયન, ફિરોઝા, એબેલોન અને મધર-ઓફ-પર્લથી જડેલી ભવ્ય પિએત્રા ડ્યુરા કલા."
    )
    c_subbrand = (
        "PIETRA DURA &amp; BESPOKE INLAY DIVISION"
        if lang == "en"
        else "पिएत्रा ड्यूरा एवं कस्टम इनले प्रभाग"
        if lang == "hi"
        else "પિએત્રા ડ્યુરા અને કસ્ટમ ઇનલે વિભાગ"
    )

    m_vals = (
        [("85", "Master Creations"), ("100%", "Natural Gems & Pearl"), ("Zero-Joint", "Mirror Polish"), ("Custom", "CAD Sizing")]
        if lang == "en"
        else [("८५", "मास्टर कृतियां"), ("१००%", "प्राकृतिक रत्न व सीप"), ("सीमलेस", "मिरर पॉलिश"), ("कस्टम", "CAD साइज़िंग")]
        if lang == "hi"
        else [("૮૫", "માસ્ટર કૃતિઓ"), ("૧૦૦%", "કુદરતી રત્નો અને મોતી"), ("સીમલેસ", "મિરર પોલિશ"), ("કસ્ટમ", "CAD સાઇઝિંગ")]
    )

    footer_contact = (
        "WWW.STONETECH.IN · DIRECT FACTORY ENQUIRIES: +91 77420 90866 / +91 97844 52998"
        if lang == "en"
        else "WWW.STONETECH.IN · प्रत्यक्ष फैक्टरी पूछताछ: +91 77420 90866 / +91 97844 52998"
        if lang == "hi"
        else "WWW.STONETECH.IN · સીધી ફેક્ટરી પૂછપરછ: +91 77420 90866 / +91 97844 52998"
    )
    brand_mini = (
        "STONE TECH ATELIER"
        if lang == "en"
        else "स्टोन टेक एटेलियर"
        if lang == "hi"
        else "સ્ટોન ટેક એટેલિયર"
    )

    parts = [
        "<!DOCTYPE html>",
        f"<html lang='{lang}'>",
        "<head><meta charset='utf-8'>",
        f"<title>{doc_title}</title>",
        f"<style>{generate_css(lang)}</style>",
        "</head><body>",
    ]

    # PAGE 1: COVER
    metrics_html = "".join(
        f'<div class="cover-metric"><div class="cover-metric-val">{v}</div><div class="cover-metric-lbl">{l}</div></div>'
        for v, l in m_vals
    )
    parts.append(f"""
<div class="page cover-page">
  <div class="cover-border">
    <div class="cover-inner-border"></div>
    <div class="cover-top">
      <div class="cover-brand-wrap">
        <div class="cover-medallion"><img src="{emblem_src}" alt="Stone Tech"></div>
        <div>
          <div class="cover-brand">{brand_mini}</div>
          <div class="cover-subbrand">{c_subbrand}</div>
        </div>
      </div>
      <div class="cover-edition-pill">{to_indic("2026–2027", lang)} EDITION</div>
    </div>
    <div class="cover-hero">
      <div class="cover-kicker">{c_kicker}</div>
      <div class="cover-title">{c_title}</div>
      <div class="cover-desc">{c_desc}</div>
      <div class="cover-metrics">{metrics_html}</div>
    </div>
    <div class="cover-footer">
      <div><strong>STONE TECH PRIVATE LIMITED</strong><br>Ahmedabad, Gujarat · India</div>
      <div>{COMMON_I18N['page_x_of_y'][lang](1, total_pages, lang)}</div>
      <div>{footer_contact}</div>
    </div>
  </div>
</div>
""")

    # PAGE 2: CRAFTSMANSHIP OVERVIEW
    current_page = 2
    feat_badge = (
        "CRAFT &amp; SEMI-PRECIOUS MATERIALITY"
        if lang == "en"
        else "शिल्प एवं अर्ध-कीमती रत्न सामग्री"
        if lang == "hi"
        else "કારીગરી અને અર્ધ-કિંમતી રત્ન સામગ્રી"
    )
    feat_cards = "".join(
        f"""<div class="feature-card">
          <div>
            <div class="feature-num">{num}</div>
            <div class="feature-title">{title}</div>
            <div class="feature-kicker">{kicker}</div>
          </div>
          <div class="feature-body">{body}</div>
        </div>"""
        for num, title, kicker, body in OVERVIEW_CARDS[lang]
    )
    parts.append(f"""
<div class="page">
  <div class="prod-header-bar">
    <div class="prod-header-left">
      <span class="prod-brand-mini">{brand_mini}</span>
      <span class="prod-cat-badge">{feat_badge}</span>
    </div>
    <div class="prod-header-right">PIETRA DURA · MOTHER-OF-PEARL · SEMI-PRECIOUS STONES</div>
  </div>
  <div class="features-grid">{feat_cards}</div>
  <div class="prod-footer-bar">
    <span>{brand_mini} · SEMI-PRECIOUS INLAY</span>
    <span>{COMMON_I18N['page_x_of_y'][lang](current_page, total_pages, lang)}</span>
    <span>{footer_contact}</span>
  </div>
</div>
""")

    # PAGES 3..24: 85 INLAY CREATIONS (4 PER PAGE)
    for page_idx in range(num_item_pages):
        current_page += 1
        s_idx = page_idx * 4
        e_idx = min(s_idx + 4, total_items)
        slice_items = items[s_idx:e_idx]

        cards_html = []
        for it in slice_items:
            code = it["code"]
            loc = i18n_map.get(code, {})
            disp_name = loc.get("name", {}).get(lang, it["name"]) if lang != "en" else it["name"]
            disp_cat = loc.get("category", {}).get(lang, it["category"]) if lang != "en" else it["category"]
            img_path = os.path.join(REPO_DIR, "public", it["image"].lstrip("/"))

            lbl_shape = "Shape Profile:" if lang == "en" else "आकार प्रकार:" if lang == "hi" else "આકાર પ્રકાર:"
            lbl_base = "Base Surface:" if lang == "en" else "आधार सतह:" if lang == "hi" else "બેઝ સપાટી:"
            lbl_inlay = "Inlaid Stones:" if lang == "en" else "जड़े हुए रत्न:" if lang == "hi" else "જડેલા રત્નો:"
            lbl_app = "Applications:" if lang == "en" else "उपयोग क्षेत्र:" if lang == "hi" else "ઉપયોગ વિસ્તાર:"

            cards_html.append(f"""
    <div class="product-card">
      <div class="product-img-box"><img src="file://{img_path}" alt="{disp_name}"></div>
      <div class="product-info">
        <div>
          <div class="product-meta-row">
            <span class="prod-code-badge">{code}</span>
            <span class="prod-cat-pill">{disp_cat}</span>
          </div>
          <div class="product-name">{disp_name}</div>
          <div class="product-finish">{it['finish']}</div>
        </div>
        <div class="product-specs">
          <div class="product-spec-line"><strong>{lbl_shape}</strong> {it['shape']}</div>
          <div class="product-spec-line"><strong>{lbl_base}</strong> {it['baseMaterial']}</div>
          <div class="product-spec-line"><strong>{lbl_inlay}</strong> {it['inlayMaterial']}</div>
          <div class="product-spec-line"><strong>{lbl_app}</strong> {it['application']}</div>
        </div>
      </div>
    </div>""")

        if len(slice_items) < 4:
            custom_title = (
                "BESPOKE CAD &amp; GEMSTONE CUSTOMIZATION"
                if lang == "en"
                else "कस्टम CAD डिज़ाइन एवं रत्न चयन"
                if lang == "hi"
                else "કસ્ટમ CAD ડિઝાઇન અને રત્ન પસંદગી"
            )
            custom_desc = (
                "Every Stone Tech Semi-Precious Inlay piece can be customized to your architectural drawings, dimensions, and preferred stone palette:<br><br>"
                "• Custom circular, octagonal, fan, arched, and full-room floor carpet layouts<br>"
                "• Choice of Makrana White Marble, Nero Marquina, Italian Botticino, or Rosewood<br>"
                "• Pre-dispatch dry-lay verification photographs and ISPM-15 export crating"
                if lang == "en"
                else "स्टोन टेक एटेलियर में प्रत्येक इनले कलाकृति आपके वास्तुशिल्पीय CAD माप व पसंदीदा रत्नों के अनुसार तैयार की जाती है।<br><br>"
                "• गोलाकार, अष्टकोणीय, फैन, मेहराब और पूर्ण फ्लोर कार्पेट डिज़ाइन<br>"
                "• मकराना व्हाइट मार्बल, नेरो मार्क्विना और शीशम वुड बेस विकल्प<br>"
                "• डिस्पैच से पहले ड्राई-ले निरीक्षण फोटो व सुरक्षित एक्सपोर्ट पैकिंग"
                if lang == "hi"
                else "સ્ટોન ટેક એટેલિયરમાં દરેક ઇનલે કૃતિ તમારા આર્કિટેક્ચરલ CAD માપ અને પસંદગીના રત્નો મુજબ તૈયાર કરવામાં આવે છે.<br><br>"
                "• ગોળ, અષ્ટકોણ, ફેન, મેહરાબ અને ફુલ ફ્લોર કાર્પેટ ડિઝાઇન<br>"
                "• મકરાણા વ્હાઇટ માર્બલ, નેરો માર્ક્વિના અને સીસમ વુડ બેઝ વિકલ્પ<br>"
                "• ડિસ્પેચ પહેલાં ડ્રાય-લે ફોટો ચકાસણી અને સુરક્ષિત એક્સપોર્ટ પેકિંગ"
            )
            cards_html.append(f"""
    <div class="feature-spec-card">
      <div class="feature-spec-title">{custom_title}</div>
      <div class="feature-spec-desc">{custom_desc}</div>
    </div>""")

        range_txt = (
            f"CREATIONS {s_idx + 1}–{e_idx} OF {total_items}"
            if lang == "en"
            else f"कृतियां {to_indic(s_idx + 1, lang)}–{to_indic(e_idx, lang)} / {to_indic(total_items, lang)}"
            if lang == "hi"
            else f"કૃતિઓ {to_indic(s_idx + 1, lang)}–{to_indic(e_idx, lang)} / {to_indic(total_items, lang)}"
        )
        cat_hdr = (
            "SEMI-PRECIOUS INLAY COLLECTION"
            if lang == "en"
            else "सेमी-प्रेशियस इनले संग्रह"
            if lang == "hi"
            else "સેમી-પ્રેશિયસ ઇનલે સંગ્રહ"
        )
        parts.append(f"""
<div class="page">
  <div class="prod-header-bar">
    <div class="prod-header-left">
      <span class="prod-brand-mini">{brand_mini}</span>
      <span class="prod-cat-badge">{cat_hdr}</span>
    </div>
    <div class="prod-header-right">{range_txt}</div>
  </div>
  <div class="product-grid">{''.join(cards_html)}</div>
  <div class="prod-footer-bar">
    <span>{brand_mini} · SEMI-PRECIOUS INLAY &amp; PIETRA DURA</span>
    <span>{COMMON_I18N['page_x_of_y'][lang](current_page, total_pages, lang)}</span>
    <span>{footer_contact}</span>
  </div>
</div>
""")

    # BACK COVER
    current_page += 1
    parts.append(f"""
<div class="page back-page">
  <div class="back-border">
    <div class="cover-inner-border"></div>
    <div class="back-header">
      <div class="cover-medallion" style="margin-bottom: 2.5mm;"><img src="{emblem_src}" alt="Stone Tech"></div>
      <div class="cover-brand" style="font-size: 20pt;">{brand_mini}</div>
      <div class="cover-subbrand">{c_subbrand}</div>
    </div>
    <div class="studio-grid">
      <div class="studio-card">
        <div class="studio-card-title">ATELIER EXPERIENCE CENTER &amp; HEADQUARTERS</div>
        <strong>STONE TECH PRIVATE LIMITED</strong><br>
        D-003, Ground Floor, SG Business Hub, Vasant Nagar, Gota, Ahmedabad, Gujarat 380060<br><br>
        <strong>Direct WhatsApp &amp; Sales Hotline:</strong> +91 77420 90866 / +91 97844 52998<br>
        <strong>Email:</strong> info@stonetech.in · sales@stonetech.in<br>
        <strong>Official Website:</strong> www.stonetech.in
      </div>
      <div class="studio-card">
        <div class="studio-card-title">BESPOKE COMMISSIONING &amp; EXPORT</div>
        <strong>Custom Craftsmanship:</strong> CAD-matched sizing for mandirs, villas &amp; hospitality suites<br>
        <strong>Packaging:</strong> Foam-lined ISPM-15 export wooden crates<br>
        <strong>Global Delivery:</strong> Pan-India site coordination &amp; worldwide air/sea export from Ahmedabad &amp; Agra workshops.
      </div>
    </div>
    <div style="text-align: center; font-size: 7.5pt; color: #cbd5e1; border-top: 0.3mm solid rgba(255,255,255,0.2); padding-top: 2.5mm;">
      © 2026–2027 Stone Tech Private Limited. Natural semi-precious stones &amp; mother-of-pearl exhibit authentic mineral iridescence.
    </div>
  </div>
  <div class="prod-footer-bar">
    <span>{brand_mini} · SEMI-PRECIOUS INLAY</span>
    <span>{COMMON_I18N['page_x_of_y'][lang](current_page, total_pages, lang)}</span>
    <span>{footer_contact}</span>
  </div>
</div>
""")

    parts.append("</body></html>")
    return "\n".join(parts)


def build_pdf(lang="en"):
    out_name = (
        "StoneTech_Semi_Precious_Inlay_Catalogue_English.pdf"
        if lang == "en"
        else "StoneTech_Semi_Precious_Inlay_Catalogue_Hindi.pdf"
        if lang == "hi"
        else "StoneTech_Semi_Precious_Inlay_Catalogue_Gujarati.pdf"
    )
    out_path = os.path.join(OUT_DIR, out_name)
    html_file = f"/tmp/semi_precious_inlay_{lang}.html"
    with open(html_file, "w", encoding="utf-8") as f:
        f.write(generate_html(lang))

    chrome_bin = get_chrome_executable()
    if not chrome_bin:
        print("ERROR: Google Chrome not found")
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
        print(f"Chrome error ({lang}):", res.stderr)
        sys.exit(1)

    if lang == "en":
        shutil.copyfile(
            out_path,
            os.path.join(OUT_DIR, "StoneTech_Semi_Precious_Inlay_Catalogue_2026.pdf"),
        )

    size_mb = os.path.getsize(out_path) / (1024 * 1024)
    print(f"[{lang.upper()}] Built {out_name} in {time.time() - t0:.2f}s — {size_mb:.2f} MB")


if __name__ == "__main__":
    for l in ["en", "hi", "gu"]:
        build_pdf(l)
