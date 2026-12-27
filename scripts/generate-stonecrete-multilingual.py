#!/usr/bin/env python3
"""
scripts/generate-stonecrete-multilingual.py

Compiles the Stone Tech Atelier — Stonecrete Exposed Aggregate Renders Catalogue (2026-2027)
into three luxury vector editions (Landscape A4: 297mm x 210mm):
  - English:  public/catalogues/StoneTech_Stonecrete_Catalogue_English.pdf
              (and public/catalogues/StoneTech_Stonecrete_Catalogue_2026.pdf)
  - Hindi:    public/catalogues/StoneTech_Stonecrete_Catalogue_Hindi.pdf
  - Gujarati: public/catalogues/StoneTech_Stonecrete_Catalogue_Gujarati.pdf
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
CATALOG_JSON = os.path.join(REPO_DIR, "src/data/stonecrete-catalog.json")
I18N_JSON = os.path.join(REPO_DIR, "src/data/stonecrete-i18n.json")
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
  color: #011f2c;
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
  max-width: 220mm;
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
  font-size: 36pt;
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
  max-width: 185mm;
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

/* PAGE 2: KEY FEATURES & SPECS */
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
  color: #011f2c;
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
  color: #006788;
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
  grid-template-columns: 64mm 1fr;
  overflow: hidden;
  box-shadow: 0 1mm 3mm rgba(15, 23, 42, 0.05);
}
.product-img-box {
  background: #f1f5f9;
  height: 100%;
  width: 100%;
  overflow: hidden;
  border-right: 0.3mm solid #e2e8f0;
}
.product-img-box img {
  width: 100%;
  height: 100%;
  object-fit: cover;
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
  font-size: 7pt;
  font-weight: 700;
  padding: 0.8mm 2.4mm;
  border-radius: 10mm;
}
.product-name {
  font-size: 11.5pt;
  font-weight: 800;
  color: #011f2c;
  margin-top: 1.5mm;
  line-height: 1.2;
}
.product-finish {
  font-size: 8pt;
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
  font-size: 7.6pt;
  line-height: 1.35;
  color: #006788;
}
.product-spec-line strong {
  color: #011f2c;
}

/* INSTALLATION SHOWCASE: 2x2 */
.app-grid {
  padding: 6mm 12mm 11mm;
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  grid-template-rows: repeat(2, 1fr);
  gap: 5mm;
  height: calc(210mm - 13mm - 9.5mm);
}
.app-card {
  border: 0.35mm solid #cbd5e1;
  border-radius: 2.5mm;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  background: #ffffff;
}
.app-img-wrap {
  flex: 1;
  min-height: 0;
  background: #011f2c;
  overflow: hidden;
}
.app-img-wrap img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.app-caption {
  padding: 2.4mm 4mm;
  background: #f8fafc;
  border-top: 0.3mm solid #e2e8f0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 8.2pt;
  font-weight: 700;
  color: #015474;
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


KEY_FEATURES = {
    "en": [
        ("01", "Washed Stone Texture", "AGGREGATES 3–8 MM · WASHED / EXPOSED FINISH",
         "Brushed and washed shortly after application to expose natural stone or reflective glass aggregates — delivering a rich, tactile surface that reads as solid architectural stone."),
        ("02", "Engineered Strength", "COMPRESSIVE >15 N/MM² · FLEXURAL >3 N/MM²",
         "Factory-blended, polymer-modified mineral mortar delivers batch-tested structural durability and bond integrity far beyond conventional site-mixed renders."),
        ("03", "High Adhesion", "LOW REBOUND · COMBED PLASTER OR PRIMED CONCRETE",
         "Formulated to bond tenaciously to roughened plaster and primed concrete substrates — minimizing rebound wastage and ensuring decades of peel-free service."),
        ("04", "Weather Resistant", "WATER REPELLENT · EFFLORESCENCE RESISTANT",
         "Integral water repellence shields facades and pathways against monsoon moisture ingress, UV fading, and salt efflorescence with minimal upkeep."),
        ("05", "Efficient Application", "COVERAGE ~2.2 KG/MM/M² AT 8–10 MM THICKNESS",
         "Applied in a controlled single coat at 8–10 mm recommended thickness. Low shrinkage prevents hairline cracking across expansive unbroken wall or plaza spans."),
        ("06", "Fast, Low-Fuss Curing", "CURES IN ~24 HOURS · LOW CURING REQUIREMENT",
         "Sets and cures rapidly within 24 hours under normal site conditions, requiring only light water misting in hot or windy weather for faster project handover."),
    ],
    "hi": [
        ("०१", "वॉश्ड स्टोन टेक्सचर", "एग्रीगेट ३–८ मिमी · वॉश्ड / एक्सपोज़्ड फिनिश",
         "लगाने के तुरंत बाद ब्रश व पानी से धोकर प्राकृतिक पत्थर व ग्लास एग्रीगेट्स को उभारा जाता है — जो ठोस प्राकृतिक पाषाण जैसा स्पर्श व भव्य रूप देता है।"),
        ("०२", "इंजीनियर्ड मजबूती", "कंप्रेसिव >१५ N/mm² · फ्लेक्सुरल >३ N/mm²",
         "फैक्ट्री-ब्लेंडेड पॉलीमर-मॉडिफाइड मोर्टार सामान्य साइट-मिक्स प्लास्टर से कहीं अधिक संरचनात्मक मजबूती और बैच-परीक्षित गुणवत्ता प्रदान करता है।"),
        ("०३", "उच्च आसंजन (हाई एडहेशन)", "कम रिबाउंड · रफ प्लास्टर व प्राइम्ड कंक्रीट पर पकड़",
         "खुरदरे प्लास्टर और प्राइम्ड कंक्रीट सतह पर मजबूती से चिपकता है — सामग्री की बर्बादी कम करता है और वर्षों तक पपड़ी उखड़ने से बचाता है।"),
        ("०४", "मौसम प्रतिरोधी", "वाटर रिपेलेंट · एफ्लोरेसेंस मुक्त",
         "अंतर्निहित वाटर रिपेलेंट सुरक्षा मानसूनी नमी, दाग और सफेदी (खारेपन) से फसाड व पाथवे की रक्षा करती है।"),
        ("०५", "कुशल कवरेज", "कवरेज ~२.२ किग्रा/मिमी/मी² (८–१० मिमी मोटाई)",
         "८–१० मिमी की अनुशंसित मोटाई में सिंगल कोट में लगाया जाता है। कम सिकुड़न के कारण बड़े पैनलों पर दरारें नहीं पड़तीं।"),
        ("०६", "तेज़ और आसान क्योरिंग", "~२४ घंटे में क्योरिंग · कम पानी की आवश्यकता",
         "सामान्य परिस्थितियों में २४ घंटे के भीतर सख्त हो जाता है; तेज़ धूप या हवा में केवल हल्की पानी की फुहार पर्याप्त होती है।"),
    ],
    "gu": [
        ("૦૧", "વોશ્ડ સ્ટોન ટેક્સચર", "એગ્રીગેટ ૩–૮ મિમી · વોશ્ડ / એક્સપોઝ્ડ ફિનિશ",
         "એપ્લિકેશન પછી તરત જ બ્રશ અને પાણીથી ધોઈને કુદરતી પથ્થર અને ગ્લાસ એગ્રીગેટ્સને ઉજાગર કરવામાં આવે છે — જે નક્કર પથ્થર જેવો સ્પર્શ આપે છે."),
        ("૦૨", "એન્જિનિયર્ડ મજબૂતાઈ", "કમ્પ્રેસિવ >૧૫ N/mm² · ફ્લેક્સુરલ >૩ N/mm²",
         "ફેક્ટરી-બ્લેન્ડેડ પોલિમર-મોડિફાઇડ મોર્ટાર સામાન્ય સાઇટ-મિક્સ પ્લાસ્ટર કરતાં ઘણી વધારે મજબૂતાઈ અને બેચ-ટેસ્ટેડ ગુણવત્તા આપે છે."),
        ("૦૩", "ઉચ્ચ પકડ (હાઈ એડહેશન)", "ઓછો બગાડ · રફ પ્લાસ્ટર અને કૉન્ક્રીટ પર મજબૂત પકડ",
         "ખરબચડા પ્લાસ્ટર અને પ્રાઇમ્ડ કૉન્ક્રીટ પર મજબૂત બોન્ડિંગ બનાવે છે, જેનાથી મટિરિયલનો બગાડ ઘટે છે અને લાંબું આયુષ્ય મળે છે."),
        ("૦૪", "વેધર રેઝિસ્ટન્ટ", "વોટર રિપેલન્ટ · ક્ષાર પ્રતિરોધક",
         "અંતર્નિર્મિત વોટર રિપેલન્ટ ગુણધર્મ વરસાદી ભેજ, ડાઘ અને ક્ષાર સામે ફસાડ અને પાથવેનું રક્ષણ કરે છે."),
        ("૦૫", "કાર્યક્ષમ એપ્લિકેશન", "કવરેજ ~૨.૨ કિગ્રા/મિમિ/મી² (૮–૧૦ મિમિ જાડાઈ)",
         "૮–૧૦ મિમિ જાડાઈમાં સિંગલ કોટમાં સરળતાથી લાગે છે. ઓછા સંકોચનને કારણે મોટા વિસ્તારોમાં તિરાડો પડતી નથી."),
        ("૦૬", "ઝડપી ક્યોરિંગ", "~૨૪ કલાકમાં ક્યોરિંગ · ઓછી જાળવણી",
         "સામાન્ય હવામાનમાં ૨૪ કલાકમાં મજબૂત બની જાય છે; ગરમી કે પવનમાં ફક્ત હળવા પાણીનો છંટકાવ પૂરતો છે."),
    ],
}


def generate_html(lang="en"):
    with open(CATALOG_JSON, encoding="utf-8") as f:
        data = json.load(f)
    with open(I18N_JSON, encoding="utf-8") as f:
        i18n_map = json.load(f)

    items = data["items"]
    apps = data["applications"]
    total_items = len(items)
    num_item_pages = (total_items + 3) // 4
    num_app_pages = (len(apps) + 3) // 4
    total_pages = 1 + 1 + num_item_pages + num_app_pages + 1

    emblem_src = f"file://{EMBLEM_PATH}" if os.path.exists(EMBLEM_PATH) else ""
    doc_title = (
        "Stone Tech Atelier — Stonecrete Exposed Aggregate Renders (2026-2027)"
        if lang == "en"
        else "स्टोन टेक एटेलियर — स्टोनक्रीट एक्सपोज़्ड एग्रीगेट कैटलॉग (२०२६-२०२७)"
        if lang == "hi"
        else "સ્ટોન ટેક એટેલિયર — સ્ટોનક્રીટ એક્સપોઝ્ડ એગ્રીગેટ કેટલોગ (૨૦૨૬-૨૦૨૭)"
    )

    c_title = (
        "STONECRETE<br><span>ARCHITECTURAL RENDERS</span>"
        if lang == "en"
        else "स्टोनक्रीट<br><span>आर्किटेक्चरल रेंडर्स</span>"
        if lang == "hi"
        else "સ્ટોનક્રીટ<br><span>આર્કિટેક્ચરલ રેન્ડર્સ</span>"
    )
    c_kicker = (
        "EXPOSED NATURAL STONE AGGREGATE SYSTEM · 2026–2027 MASTER EDITION"
        if lang == "en"
        else "एक्सपोज़्ड प्राकृतिक स्टोन एग्रीगेट सिस्टम · २०२६–२०२७ मास्टर संस्करण"
        if lang == "hi"
        else "એક્સપોઝ્ડ નેચરલ સ્ટોન એગ્રીગેટ સિસ્ટમ · ૨૦૨૬–૨૦૨૭ માસ્ટર એડિશન"
    )
    c_desc = (
        "Factory-blended polymer-modified natural stone &amp; glass aggregate renders engineered for seamless exterior facades, curved landscape walkways, boundary walls, and monolithic architectural plazas."
        if lang == "en"
        else "बाहरी फसाड, घुमावदार लैंडस्केप पाथवे, बाउंड्री वॉल और भव्य प्लाज़ा के लिए निर्मित फैक्ट्री-ब्लेंडेड पॉलीमर-मॉडिफाइड प्राकृतिक पाषाण एवं ग्लास एग्रीगेट रेंडर।"
        if lang == "hi"
        else "બાહ્ય ફસાડ, વળાંકવાળા લેન્ડસ્કેપ પાથવે, બાઉન્ડ્રી વોલ અને ભવ્ય પ્લાઝા માટે બનાવેલ ફેક્ટરી-બ્લેન્ડેડ પોલિમર-મોડિફાઇડ કુદરતી પથ્થર અને ગ્લાસ એગ્રીગેટ રેન્ડર."
    )
    c_subbrand = (
        "ARCHITECTURAL EXPOSED AGGREGATE DIVISION"
        if lang == "en"
        else "आर्किटेक्चरल एक्सपोज़्ड एग्रीगेट प्रभाग"
        if lang == "hi"
        else "આર્કિટેક્ચરલ એક્સપોઝ્ડ એગ્રીગેટ વિભાગ"
    )

    m_vals = (
        [("32", "Curated Finishes"), ("3–8 mm", "Stone Aggregates"), (">15 N/mm²", "Compressive Strength"), ("~24 Hrs", "Rapid Site Curing")]
        if lang == "en"
        else [("३२", "क्यूरेटेड फ़िनिश"), ("३–८ मिमी", "स्टोन एग्रीगेट्स"), (">१५ N/mm²", "कंप्रेसिव स्ट्रेंथ"), ("~२४ घंटे", "त्वरित क्योरिंग")]
        if lang == "hi"
        else [("૩૨", "ક્યુરેટેડ ફિનિશ"), ("૩–૮ મિમિ", "સ્ટોન એગ્રીગેટ્સ"), (">૧૫ N/mm²", "કમ્પ્રેસિવ સ્ટ્રેન્થ"), ("~૨૪ કલાક", "ઝડપી ક્યોરિંગ")]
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

    # PAGE 2: KEY FEATURES
    current_page = 2
    feat_badge = (
        "KEY FEATURES & TECHNICAL ADVANTAGES"
        if lang == "en"
        else "प्रमुख विशेषताएं एवं तकनीकी लाभ"
        if lang == "hi"
        else "મુખ્ય વિશેષતાઓ અને ટેકનિકલ ફાયદા"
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
        for num, title, kicker, body in KEY_FEATURES[lang]
    )
    parts.append(f"""
<div class="page">
  <div class="prod-header-bar">
    <div class="prod-header-left">
      <span class="prod-brand-mini">{brand_mini}</span>
      <span class="prod-cat-badge">{feat_badge}</span>
    </div>
    <div class="prod-header-right">STONECRETE SYSTEM · 8–10 MM EXPOSED AGGREGATE</div>
  </div>
  <div class="features-grid">{feat_cards}</div>
  <div class="prod-footer-bar">
    <span>{brand_mini} · STONECRETE</span>
    <span>{COMMON_I18N['page_x_of_y'][lang](current_page, total_pages, lang)}</span>
    <span>{footer_contact}</span>
  </div>
</div>
""")

    # PAGES 3..10: 32 STONECRETE FINISHES (4 PER PAGE)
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

            lbl_agg = "Aggregate & Thickness:" if lang == "en" else "एग्रीगेट व मोटाई:" if lang == "hi" else "એગ્રીગેટ અને જાડાઈ:"
            lbl_min = "Composition:" if lang == "en" else "खनिज संरचना:" if lang == "hi" else "ખનિજ બંધારણ:"
            lbl_cov = "Coverage & Strength:" if lang == "en" else "कवरेज व स्ट्रेंथ:" if lang == "hi" else "કવરેજ અને સ્ટ્રેન્થ:"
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
          <div class="product-finish">{it['color']}</div>
        </div>
        <div class="product-specs">
          <div class="product-spec-line"><strong>{lbl_agg}</strong> {to_indic(it['sizes'], lang)}</div>
          <div class="product-spec-line"><strong>{lbl_min}</strong> {it['mineral']}</div>
          <div class="product-spec-line"><strong>{lbl_cov}</strong> {to_indic(it['coverage'], lang)} · {to_indic(it['strength'], lang)}</div>
          <div class="product-spec-line"><strong>{lbl_app}</strong> {it['application']}</div>
        </div>
      </div>
    </div>""")

        range_txt = (
            f"PALETTE {s_idx + 1}–{e_idx} OF {total_items}"
            if lang == "en"
            else f"डिज़ाइन {to_indic(s_idx + 1, lang)}–{to_indic(e_idx, lang)} / {to_indic(total_items, lang)}"
            if lang == "hi"
            else f"ડિઝાઇન {to_indic(s_idx + 1, lang)}–{to_indic(e_idx, lang)} / {to_indic(total_items, lang)}"
        )
        cat_hdr = (
            "STONECRETE COLOUR PALETTE"
            if lang == "en"
            else "स्टोनक्रीट रंग संग्रह"
            if lang == "hi"
            else "સ્ટોનક્રીટ કલર સંગ્રહ"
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
    <span>{brand_mini} · STONECRETE ARCHITECTURAL RENDERS</span>
    <span>{COMMON_I18N['page_x_of_y'][lang](current_page, total_pages, lang)}</span>
    <span>{footer_contact}</span>
  </div>
</div>
""")

    # APPLICATION SHOWCASE PAGES (4 PER PAGE)
    app_badge = (
        "ARCHITECTURAL SITE INSTALLATIONS"
        if lang == "en"
        else "प्रमुख स्थापित कार्य एवं अनुप्रयोग"
        if lang == "hi"
        else "સ્થાપિત કાર્યો અને એપ્લિકેશન"
    )
    for page_idx in range(num_app_pages):
        current_page += 1
        s_idx = page_idx * 4
        e_idx = min(s_idx + 4, len(apps))
        slice_apps = apps[s_idx:e_idx]
        app_cards = []
        for ap in slice_apps:
            img_path = os.path.join(REPO_DIR, "public", ap["image"].lstrip("/"))
            app_cards.append(f"""
    <div class="app-card">
      <div class="app-img-wrap"><img src="file://{img_path}" alt="{ap['scene']}"></div>
      <div class="app-caption">
        <span>{ap['scene']}</span>
        <span>STONE TECH</span>
      </div>
    </div>""")
        parts.append(f"""
<div class="page">
  <div class="prod-header-bar">
    <div class="prod-header-left">
      <span class="prod-brand-mini">{brand_mini}</span>
      <span class="prod-cat-badge">{app_badge}</span>
    </div>
    <div class="prod-header-right">FACADES · PATHWAYS · BOUNDARY WALLS · PLAZAS</div>
  </div>
  <div class="app-grid">{''.join(app_cards)}</div>
  <div class="prod-footer-bar">
    <span>{brand_mini} · STONECRETE SITE GALLERY</span>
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
        A-222, 2nd Floor, Money Plant High Street, Jagatpur Road, Gota, Ahmedabad, Gujarat, India, 382470<br><br>
        <strong>Direct WhatsApp &amp; Sales Hotline:</strong> +91 77420 90866 / +91 97844 52998<br>
        <strong>Email:</strong> info@stonetech.in · sales@stonetech.in<br>
        <strong>Official Website:</strong> www.stonetech.in
      </div>
      <div class="studio-card">
        <div class="studio-card-title">TECHNICAL SUPPORT &amp; PROJECT SUPPLY</div>
        <strong>System Thickness:</strong> 8–10 mm single-coat exposed aggregate render<br>
        <strong>Packaging:</strong> Moisture-resistant factory-blended 25 kg bags<br>
        <strong>Technical Supervision:</strong> Available for residential villas, townships, landscape parks &amp; commercial facades across India.
      </div>
    </div>
    <div style="text-align: center; font-size: 7.5pt; color: #cbd5e1; border-top: 0.3mm solid rgba(255,255,255,0.2); padding-top: 2.5mm;">
      © 2026–2027 Stone Tech Private Limited. Natural stone &amp; mineral aggregates exhibit organic tonal variations.
    </div>
  </div>
  <div class="prod-footer-bar">
    <span>{brand_mini} · STONECRETE</span>
    <span>{COMMON_I18N['page_x_of_y'][lang](current_page, total_pages, lang)}</span>
    <span>{footer_contact}</span>
  </div>
</div>
""")

    parts.append("</body></html>")
    return "\n".join(parts)


def build_pdf(lang="en"):
    out_name = (
        "StoneTech_Stonecrete_Catalogue_English.pdf"
        if lang == "en"
        else "StoneTech_Stonecrete_Catalogue_Hindi.pdf"
        if lang == "hi"
        else "StoneTech_Stonecrete_Catalogue_Gujarati.pdf"
    )
    out_path = os.path.join(OUT_DIR, out_name)
    html_file = f"/tmp/stonecrete_{lang}.html"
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
        shutil.copyfile(out_path, os.path.join(OUT_DIR, "StoneTech_Stonecrete_Catalogue_2026.pdf"))

    size_mb = os.path.getsize(out_path) / (1024 * 1024)
    print(f"[{lang.upper()}] Built {out_name} in {time.time() - t0:.2f}s — {size_mb:.2f} MB")


if __name__ == "__main__":
    for l in ["en", "hi", "gu"]:
        build_pdf(l)
