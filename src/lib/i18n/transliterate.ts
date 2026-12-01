/**
 * Indic Name Transliteration Engine (English -> Gujarati & Hindi).
 * Supports both dictionary-guided high-accuracy Indian name lookup,
 * compound suffixes (-bhai, -ben, -kumar, -sinh, etc.), and a phonetic syllabic fallback.
 */

import { useTranslation } from "react-i18next";

const GUJARATI_DICT: Record<string, string> = {
  stos: "સ્ટૉસ",
  valmiki: "વાલ્મીકિ",
  gautam: "ગૌતમ",
  himant: "હિમંત",
  himmat: "હિંમત",
  solanki: "સોલંકી",
  patel: "પટેલ",
  shah: "શાહ",
  sharma: "શર્મા",
  mehta: "મહેતા",
  trivedi: "ત્રિવેદી",
  joshi: "જોશી",
  bhatt: "ભટ્ટ",
  vyas: "વ્યાસ",
  desai: "દેસાઈ",
  pandya: "પંડ્યા",
  choudhary: "ચૌધરી",
  yadav: "યાદવ",
  singh: "સિંહ",
  sinh: "સિંહ",
  kumar: "કુમાર",
  lal: "લાલ",
  ramesh: "રમેશ",
  suresh: "સુરેશ",
  mahesh: "મહેશ",
  paresh: "પરેશ",
  bharat: "ભારત",
  vijay: "વિજય",
  ajay: "અજય",
  sanjay: "સંજય",
  chintan: "ચિંતન",
  jignesh: "જીગ્નેશ",
  hardik: "હાર્દિક",
  pratik: "પ્રતિક",
  bhavesh: "ભાવેશ",
  dhaval: "ધવલ",
  chirag: "ચિરાગ",
  kamlesh: "કમલેશ",
  manoj: "મનોજ",
  ashok: "અશોક",
  naresh: "નરેશ",
  mukesh: "મુકેશ",
  rajesh: "રાજેશ",
  hitesh: "હિતેશ",
  parth: "પાર્થ",
  jay: "જય",
  amit: "અમિત",
  rahul: "રાહુલ",
  rishi: "ઋષિ",
  rai: "રાય",
  pooja: "પૂજા",
  neha: "નેહા",
  priya: "પ્રિયા",
  hetal: "હેતલ",
  geeta: "ગીતા",
  seema: "સીમા",
  anita: "અનીતા",
  kiran: "કિરણ",
  alok: "આલોક",
  rohit: "રોહિત",
  mohit: "મોહિત",
  sunil: "સુનીલ",
  anil: "અનિલ",
  praveen: "પ્રવીણ",
  prashant: "પ્રશાંત",
  vinod: "વિનોદ",
  dinesh: "દિનેશ",
  manish: "મનીષ",
  vikram: "વિક્રમ",
  kunal: "કુણાલ",
  sachin: "સચિન",
  deepak: "દીપક",
  tarun: "તરુણ",
  varun: "વરુણ",
  nilesh: "નિલેશ",
  vipul: "વિપુલ",
  sandip: "સંદીપ",
  sandeep: "સંદીપ",
  pankaj: "પંકજ",
  chetna: "ચેતના",
  bhavna: "ભાવના",
  rekha: "રેખા",
  smita: "સ્મિતા",
  sonal: "સોનલ",
  rupali: "રૂપાલી",
  sheetal: "શીતલ",
  meena: "મીના",
  urvashi: "ઉર્વશી",
  admin: "એડમિન",
  administrator: "વહીવટકર્તા",
  user: "વપરાશકર્તા",
  stone: "સ્ટોન",
  tech: "ટેક",
  stonetech: "સ્ટોન ટેક",
  there: "મિત્ર",
  owner: "માલિક",
  guest: "અતિથિ",
  member: "સભ્ય",
  anand: "આનંદ",
  kavita: "કવિતા",
  harsh: "હર્ષ",
  bhavik: "ભાવિક",
  ketan: "કેતન",
  darshan: "દર્શન",
  piyush: "પીયૂષ",
  mayur: "મયૂર",
  jayesh: "જયેશ",
  kamal: "કમલ",
  vishal: "વિશાલ",
  gaurav: "ગૌરવ",
  saurabh: "સૌરભ",
  tanvi: "તન્વી",
  mansi: "માનસી",
  dhwani: "ધ્વનિ",
  drashti: "દ્રષ્ટિ",
  kinjal: "કિંજલ",
  bhumika: "ભૂમિકા",
  ankita: "અંકિતા",
  shweta: "શ્વેતા",
  sneha: "સ્નેહા",
  riddhi: "ઋદ્ધિ",
  siddhi: "સિદ્ધિ",
  krishna: "કૃષ્ણ",
  radha: "રાધા",
  shyam: "શ્યામ",
  shiva: "શિવ",
  ganesh: "ગણેશ",
  kartik: "કાર્તિક",
  kavya: "કાવ્યા",
  diya: "દિયા",
  riya: "રિયા",
  aarav: "આરવ",
  singhania: "સિંઘાનિયા",
  ananya: "અનન્યા",
  deshmukh: "દેશમુખ",
  farhan: "ફરહાન",
  qureshi: "કુરેશી",
  siddharth: "સિદ્ધાર્થ",
  varma: "વર્મા",
  tanya: "તાન્યા",
  singhal: "સિંઘલ",
  vikramaditya: "વિક્રમાદિત્ય",
  harshavardhan: "હર્ષવર્ધન",
  rao: "રાવ",
  naina: "નયના",
  kapoor: "કપૂર",
  devraj: "દેવરાજ",
  monolith: "મોનોલિથ",
  stoneworks: "સ્ટોનવર્ક્સ",
  aurastone: "ઓરાસ્ટોન",
  architectonics: "આર્કિટેક્ટોનિક્સ",
  zenith: "ઝેનિથ",
  spaces: "સ્પેસીસ",
  obsidian: "ઓબ્સિડિયન",
  facades: "ફસાડ્સ",
  facade: "ફસાડ",
  estates: "એસ્ટેટ્સ",
  celestial: "સેલેસ્ટિયલ",
  heights: "હાઇટ્સ",
  elysian: "એલિસિયન",
  heritage: "હેરિટેજ",
  veridian: "વેરિડિયન",
  resorts: "રિસોર્ટ્સ",
  villas: "વિલા",
  rajputana: "રાજપૂતાના",
  vindhya: "વિંધ્ય",
  statuario: "સ્ટેચ્યુઆરિયો",
  khag: "ખગ",
  statestone: "સ્ટેટસ્ટોન",
  sanctuary: "સેન્ક્ચ્યુરી",
  atrium: "એટ્રિયમ",
  penthouse: "પેન્ટહાઉસ",
  residence: "રેસિડેન્સ",
  portico: "પોર્ટિકો",
  grand: "ગ્રાન્ડ",
  prestige: "પ્રેસ્ટિજ",
  tower: "ટાવર",
  siya: "સિયા",
  akash: "આકાશ",
  aakash: "આકાશ",
  ayush: "આયુષ",
  rohan: "રોહન",
  sahil: "સાહિલ",
  yash: "યશ",
  dev: "દેવ",
  shivam: "શિવમ",
  aditya: "આદિત્ય",
  abhishek: "અભિષેક",
  vivek: "વિવેક",
  aniket: "અનિકેત",
  arjun: "અર્જુન",
  karan: "કરણ",
  dharmesh: "ધર્મેશ",
  jitendra: "જિતેન્દ્ર",
  narendra: "નરેન્દ્ર",
  mahendra: "મહેન્દ્ર",
  rajendra: "રાજેન્દ્ર",
  bhupendra: "ભૂપેન્દ્ર",
  kuldeep: "કુલદીપ",
  pradeep: "પ્રદીપ",
  sudeep: "સુદીપ",
  khushbu: "ખુશબૂ",
  khushboo: "ખુશબૂ",
  bhatia: "ભાટિયા",
  gandhi: "ગાંધી",
  nisarg: "નિસર્ગ",
  nisarng: "નિસર્ગ",
  ar: "આર્.",
  mehul: "મેહુલ",
  maheshwari: "માહેશ્વરી",
  maheshvari: "માહેશ્વરી",
  ramanam: "રામનમ",
  raman: "રમન",
  pupneja: "પપનેજા",
  puneja: "પપનેજા",
  papneja: "પપનેજા",
  vinay: "વિનય",
  ramoliya: "રામોલિયા",
  stallion: "સ્ટેલિયન",
  realities: "રિયાલ્ટીઝ",
  realty: "રિયાલ્ટી",
  sumit: "સુમિત",
  mandiyani: "માંદિયાણી",
  varahi: "વારાહી",
  sukumar: "સુકુમાર",
  padarthi: "પદારથી",
  panchal: "પંચાલ",
  jigar: "જીગર",
  shukla: "શુક્લા",
  jil: "જેઆઈએલ",
  pack: "પેક",
  marketing: "માર્કેટિંગ",
  the: "ધ",
  home: "હોમ",
  decor: "ડેકોર",
  point: "પોઇન્ટ",
  enterprise: "એન્ટરપ્રાઇઝ",
  enterprises: "એન્ટરપ્રાઇઝિસ",
  ji: "જી",
  babu: "બાબુ",
  shree: "શ્રી",
  shri: "શ્રી",
  om: "ઓમ",
  sai: "સાંઈ",
  llp: "એલએલપી",
  ltd: "લિમીટેડ",
  pvt: "પ્રાઇવેટ",
  private: "પ્રાઇવેટ",
  limited: "લિમીટેડ",
  interiors: "ઇન્ટિરિયર્સ",
  interior: "ઇન્ટિરિયર",
  designs: "ડિઝાઇન્સ",
  design: "ડિઝાઇન",
  builders: "બિલ્ડર્સ",
  infra: "ઇન્ફ્રા",
  developers: "ડેવલપર્સ",
  group: "ગ્રૂપ",
  associates: "એસોસિએટ્સ",
  company: "કંપની",
  agency: "એજન્સી",
  traders: "ટ્રેડર્સ",
  trading: "ટ્રેડિંગ",
  stones: "સ્ટોન્સ",
  marbles: "માર્બલ્સ",
  marble: "માર્બલ",
  granite: "ગ્રેનાઇટ",
  granites: "ગ્રેનાઇટ્સ",
  tiles: "ટાઇલ્સ",
  tile: "ટાઇલ",
  ceramics: "સિરેમિક્સ",
  ceramic: "સિરેમિક",
  art: "આર્ટ",
  arts: "આર્ટ્સ",
  atelier: "એટેલિયર",
  architect: "આર્કિટેક્ટ",
  architects: "આર્કિટેક્ટ્સ",
  studio: "સ્ટુડિયો",
  creations: "ક્રિએશન્સ",
  solutions: "સોલ્યુશન્સ",
  consultants: "કન્સલ્ટન્ટ્સ",
  contractor: "કોન્ટ્રાક્ટર",
  contractors: "કોન્ટ્રાક્ટર્સ",
  industries: "ઇન્ડસ્ટ્રીઝ",
  industry: "ઇન્ડસ્ટ્રી",
  corp: "કોર્પોરેશન",
  corporation: "કોર્પોરેશન",
  international: "ઇન્ટરનેશનલ",
  global: "ગ્લોબલ",
  agarwal: "અગ્રવાલ",
  agrawal: "અગ્રવાલ",
  gupta: "ગુપ્તા",
  jain: "જૈન",
  verma: "વર્મા",
  mishra: "મિશ્રા",
  pandey: "પાંડે",
  chauhan: "ચૌહાણ",
  rajput: "રાજપૂત",
  jadeja: "જાડેજા",
  gohil: "ગોહિલ",
  chavda: "ચાવડા",
  parmar: "પરમાર",
  makwana: "મકવાણા",
  rabari: "રબારી",
  nagesh: "નાગેશ",
  bharwad: "ભરવાડ",
  chaudhari: "ચૌધરી",
  soni: "સોની",
  modi: "મોદી",
  mody: "મોદી",
  suthar: "સુથાર",
  prajapati: "પ્રજાપતિ",
  thakor: "ઠાકોર",
  zala: "ઝાલા",
  gota: "ગોતા",

  // Stone Geology, Patterns & Architectural Vocabulary
  "3d": "૩D",
  "3-d": "૩D",
  origami: "ઓરિગામિ",
  prism: "પ્રિઝમ",
  teakwood: "ટીકવુડ",
  sandstone: "સેન્ડસ્ટોન",
  travertine: "ટ્રેવર્ટીન",
  limestone: "લાઇમસ્ટોન",
  basalt: "બેસાલ્ટ",
  quartzite: "ક્વાર્ટ્ઝાઇટ",
  slate: "સ્લેટ",
  dune: "ડ્યૂન",
  ripple: "રિપલ",
  ripples: "રિપલ્સ",
  wave: "વેવ",
  waves: "વેવ્ઝ",
  fluted: "ફ્લૂટેડ",
  fluting: "ફ્લૂટિંગ",
  ribbed: "રિબ્ડ",
  mosaic: "મોઝેઇક",
  mosaics: "મોઝેઇક્સ",
  inlay: "ઇનલે",
  relief: "રિલીફ",
  panel: "પેનલ",
  panels: "પેનલ્સ",
  slender: "સ્લેન્ડર",
  needle: "નીડલ",
  strips: "સ્ટ્રિપ્સ",
  strip: "સ્ટ્રિપ",
  ashlar: "એશલર",
  mondrian: "મોન્ડ્રિયન",
  grid: "ગ્રિડ",
  faceted: "ફેસેટેડ",
  pyramid: "પિરામિડ",
  chakra: "ચક્ર",
  sunburst: "સનબર્સ્ટ",
  pebble: "પેબલ",
  kinetic: "કાઇનેટિક",
  scoop: "સ્કૂપ",
  scoops: "સ્કૂપ્સ",
  rockface: "રોકફેસ",
  split: "સ્પ્લિટ",
  cleft: "ક્લેફ્ટ",
  plank: "પ્લેન્ક",
  planks: "પ્લેન્ક્સ",
  flagstone: "ફ્લેગસ્ટોન",
  mural: "મ્યુરલ",
  cladding: "ક્લેડિંગ",
  wall: "વોલ",
  chevron: "શેવરોન",
  herringbone: "હેરિંગબોન",
  diagonal: "ડાયગોનલ",
  parquet: "પાર્કેટ",
  beveled: "બેવેલ્ડ",
  blocks: "બ્લોક્સ",
  block: "બ્લોક",
  fluid: "ફ્લુઇડ",
  textured: "ટેક્ષ્ચર્ડ",
  texture: "ટેક્ષ્ચર",
  grooved: "ગ્રૂવ્ડ",
  groove: "ગ્રૂવ",
  finish: "ફિનિશ",
  natural: "નેચરલ",
  mint: "મિન્ટ",
  gwalior: "ગ્વાલિયર",
  dholpur: "ધોલપુર",
  jaisalmer: "જેસલમેર",
  bidasar: "બિદાસર",
  rainbow: "રેઈનબો",
  autumn: "ઓટમ",
  teak: "ટીક",
  wood: "વુડ",
  white: "વ્હાઇટ",
  black: "બ્લેક",
  grey: "ગ્રે",
  gray: "ગ્રે",
  beige: "બેજ",
  red: "રેડ",
  brown: "બ્રાઉન",
  yellow: "યલો",
  green: "ગ્રીન",
  pink: "પિંક",
  copper: "કોપર",
  gold: "ગોલ્ડ",
  silver: "સિલ્વર",

  // Customer Management, Lead Sources & Status Badges
  completed: "સંપૂર્ણ",
  cancelled: "રદ",
  plans: "યોજનાઓ",
  walkin: "વૉક-ઇન",
  "walk-in": "વૉક-ઇન",
  reference: "સંદર્ભ",
  google: "ગૂગલ",
  search: "સર્ચ",
  part: "અંશતઃ",
  paid: "ચૂકવેલ",
  unpaid: "બાકી",
  order: "ઓર્ડર",
  placed: "આપ્યો",

  // Suffixes as standalone words
  bhai: "ભાઈ",
  ben: "બેન",
  prasad: "પ્રસાદ",
  das: "દાસ",
  chand: "ચંદ",
  devi: "દેવી",

  // Customer & firm vocabulary
  siraj: "સિરાજ",
  science: "સાયન્સ",
  city: "સિટી",
  meet: "મીત",
  architecture: "વાસ્તુશિલ્પ",
  realtors: "રિઅલ્ટર્સ",
  dileep: "દિલીપ",
  dilip: "દિલીપ",
  mahawar: "મહાવર",
  darji: "દરજી",
  pickup: "પિકઅપ",
  gopal: "ગોપાલ",
  mistry: "મિર્સ્તી",
  misty: "મિર્સ્તી",
  ravi: "રવિ",
  jash: "જશ",
  vasani: "વસાણી",
  ankur: "અંકુર",
  jaiswal: "જાયસવાલ",
  gagan: "ગગન",
  kaushal: "કૌશલ",
  jeerawala: "જીરાવાલા",
  developer: "ડેવલપર",
  infrastructure: "ઇન્ફ્રાસ્ટ્રક્ચર",
  construction: "કન્સ્ટ્રક્શન",
  constructions: "કન્સ્ટ્રક્શન્સ",
  builder: "બિલ્ડર",
  buildcon: "બિલ્ડકોન",
  services: "સર્વિસીસ",
  agencies: "એજન્સીઓ",
  works: "વર્ક્સ",
  mart: "માર્ટ",
  bazaar: "બજાર",
  plaza: "પ્લાઝા",
  hub: "હબ",
  house: "હાઉસ",
  homes: "હોમ્સ",
  living: "લિવિંગ",
  world: "વર્લ્ડ",
  center: "સેન્ટર",
  centre: "સેન્ટર",
  craft: "ક્રાફ્ટ",
  crafts: "ક્રાફ્ટસ",
  lala: "લાલા",
  gujarat: "ગુજરાત",
  jajra: "જાજડા",
  kushwah: "કુશવાહ",
  tank: "ટાંક",
  sompura: "સોમપુરા",
  falcon: "ફાલ્કન",
  cargo: "કાર્ગો",
  saini: "સૈની",
  punvasi: "પુનવાસી",
  anubhuti: "અનુભૂતિ",
  narayan: "નારાયણ",
  bansal: "બંસલ",
  jagga: "જગ્ગા",
  travels: "ટ્રાવેલ્સ",
  travel: "ટ્રાવેલ",
  tempo: "ટેમ્પો",
  mcm: "એમસીએમ",
  kailash: "કૈલાશ",
  harish: "હરીશ",
  brijesh: "બ્રિજેશ",
  navneet: "નવનીત",
  xyz: "એક્સવાયઝેડ",
  bha: "ભા",
  madam: "મેડમ",
  bungalows: "બંગલો",
  bungalow: "બંગલો",
  swa: "એસડબલ્યુએ",
  himantbhai: "હિમંતભાઈ",
};

const GUJARATI_SUFFIXES: Record<string, string> = {
  bhai: "ભાઈ",
  ben: "બેન",
  kumar: "કુમાર",
  lal: "લાલ",
  singh: "સિંહ",
  sinh: "સિંહ",
  prasad: "પ્રસાદ",
  das: "દાસ",
  chand: "ચંદ",
  kant: "કાંત",
  vati: "વતી",
  devi: "દેવી",
  shankar: "શંકર",
};

const HINDI_DICT: Record<string, string> = {
  stos: "स्टॉस",
  valmiki: "वाल्मीकि",
  gautam: "गौतम",
  himant: "हिम्मत",
  himmat: "हिम्मत",
  solanki: "सोलंकी",
  patel: "पटेल",
  shah: "शाह",
  sharma: "शर्मा",
  mehta: "मेहता",
  trivedi: "त्रिवेदी",
  joshi: "जोशी",
  bhatt: "भट्ट",
  vyas: "व्यास",
  desai: "देसाई",
  pandya: "पंड्या",
  choudhary: "चौधरी",
  yadav: "यादव",
  singh: "सिंह",
  sinh: "सिंह",
  kumar: "कुमार",
  lal: "लाल",
  ramesh: "रमेश",
  suresh: "सुरेश",
  mahesh: "महेश",
  paresh: "परेश",
  bharat: "भारत",
  vijay: "विजय",
  ajay: "अजय",
  sanjay: "संजय",
  chintan: "चिंतन",
  jignesh: "जिग्नेश",
  hardik: "हार्दिक",
  pratik: "प्रतीक",
  bhavesh: "भावेश",
  dhaval: "धवल",
  chirag: "चिराग",
  kamlesh: "कमलेश",
  manoj: "मनोज",
  ashok: "अशोक",
  naresh: "नरेश",
  mukesh: "मुकेश",
  rajesh: "राजेश",
  hitesh: "हितेश",
  parth: "पार्थ",
  jay: "जय",
  amit: "अमित",
  rahul: "राहुल",
  rishi: "ऋषि",
  rai: "राय",
  pooja: "पूजा",
  neha: "नेहा",
  priya: "प्रिया",
  hetal: "हेतल",
  geeta: "गीता",
  seema: "सीमा",
  anita: "अनीता",
  kiran: "किरण",
  alok: "आलोक",
  rohit: "रोहित",
  mohit: "मोहित",
  sunil: "सुनील",
  anil: "अनिल",
  praveen: "प्रवीण",
  prashant: "प्रशांत",
  vinod: "विनोद",
  dinesh: "दिनेश",
  manish: "मनीष",
  vikram: "विक्रम",
  kunal: "कुणाल",
  sachin: "सचिन",
  deepak: "दीपक",
  tarun: "तरुण",
  varun: "वरुण",
  nilesh: "निलेश",
  vipul: "विपुल",
  sandip: "संदीप",
  sandeep: "संदीप",
  pankaj: "पंकज",
  chetna: "चेतना",
  bhavna: "भावना",
  rekha: "रेखा",
  smita: "स्मिता",
  sonal: "सोनल",
  rupali: "रूपाली",
  sheetal: "शीतल",
  meena: "मीना",
  urvashi: "उर्वशी",
  admin: "एडमिन",
  administrator: "प्रशासक",
  user: "उपयोगकर्ता",
  stone: "स्टोन",
  tech: "टेक",
  stonetech: "स्टोन टेक",
  there: "मित्र",
  owner: "मालिक",
  guest: "अतिथि",
  member: "सदस्य",
  anand: "आनंद",
  kavita: "कविता",
  harsh: "हर्ष",
  bhavik: "भाविक",
  ketan: "केतन",
  darshan: "दर्शन",
  piyush: "पीयूष",
  mayur: "मयूर",
  jayesh: "जयेश",
  kamal: "कमल",
  vishal: "विशाल",
  gaurav: "गौरव",
  saurabh: "सौरभ",
  tanvi: "तन्वी",
  mansi: "मानसी",
  dhwani: "ध्वनि",
  drashti: "दृष्टि",
  kinjal: "किंजल",
  bhumika: "भूमिका",
  ankita: "अंकिता",
  shweta: "श्वेता",
  sneha: "स्नेहा",
  riddhi: "ऋद्धि",
  siddhi: "सिद्धि",
  krishna: "कृष्ण",
  radha: "राधा",
  shyam: "श्याम",
  shiva: "शिव",
  ganesh: "गणेश",
  kartik: "कार्तिक",
  kavya: "काव्या",
  diya: "दिया",
  riya: "रिया",
  siya: "सिया",
  akash: "आकाश",
  aakash: "आकाश",
  ayush: "आयुष",
  rohan: "रोहन",
  sahil: "साहिल",
  yash: "यश",
  dev: "देव",
  shivam: "शिवम",
  aditya: "आदित्य",
  abhishek: "अभिषेक",
  vivek: "विवेक",
  aniket: "अनिकेत",
  arjun: "अर्जुन",
  karan: "करण",
  dharmesh: "धर्मेश",
  jitendra: "जितेंद्र",
  narendra: "नरेंद्र",
  mahendra: "महेंद्र",
  rajendra: "राजेन्द्र",
  bhupendra: "भूपेंद्र",
  kuldeep: "कुलदीप",
  pradeep: "प्रदीप",
  sudeep: "सुदीप",
  khushbu: "खुशबू",
  khushboo: "खुशबू",
  bhatia: "भाटिया",
  gandhi: "गांधी",
  nisarg: "निसर्ग",
  aarav: "आरव",
  singhania: "सिंघानिया",
  ananya: "अनन्या",
  deshmukh: "देशमुख",
  farhan: "फरहान",
  qureshi: "कुरैशी",
  siddharth: "सिद्धार्थ",
  varma: "वर्मा",
  tanya: "तान्या",
  singhal: "सिंघल",
  vikramaditya: "विक्रमादित्य",
  harshavardhan: "हर्षवर्धन",
  rao: "राव",
  naina: "नैना",
  kapoor: "कपूर",
  devraj: "देवराज",
  monolith: "मोनोलिथ",
  stoneworks: "स्टोनवर्क्स",
  aurastone: "ऑरास्टोन",
  architectonics: "आर्किटेक्टोनिक्स",
  zenith: "ज़ेनिथ",
  spaces: "स्पेसेस",
  obsidian: "ऑब्सीडियन",
  facades: "फ़साड्स",
  facade: "फ़साद",
  estates: "एस्टेट्स",
  celestial: "सेलेस्टियल",
  heights: "हाइट्स",
  elysian: "एलिसियन",
  heritage: "हेरिटेज",
  veridian: "वेरिडियन",
  resorts: "रिसॉर्ट्स",
  villas: "विला",
  rajputana: "राजपूताना",
  vindhya: "विंध्य",
  statuario: "स्टैच्यूरियो",
  khag: "खग",
  statestone: "स्टेटस्टोन",
  sanctuary: "सैंक्चुअरी",
  atrium: "एट्रियम",
  penthouse: "पेंटहाउस",
  residence: "रेजिडेंस",
  portico: "पोर्टिको",
  grand: "ग्रैंड",
  prestige: "प्रेस्टीज",
  tower: "टावर",
  nisarng: "निसर्ग",
  ar: "आर्.",
  mehul: "मेहुल",
  maheshwari: "माहेश्वरी",
  maheshvari: "माहेश्वरी",
  ramanam: "रामनम",
  raman: "रमन",
  pupneja: "पपनेजा",
  puneja: "पपनेजा",
  papneja: "पपनेजा",
  vinay: "विनय",
  ramoliya: "रामोलीया",
  stallion: "स्टैलियन",
  realities: "रियल्टीज़",
  realty: "रियल्टी",
  sumit: "सुमित",
  mandiyani: "मांदियानी",
  varahi: "वाराही",
  sukumar: "सुकुमार",
  padarthi: "पदारथी",
  panchal: "पांचाल",
  jigar: "जिगर",
  shukla: "शुक्ला",
  jil: "जेआईएल",
  pack: "पैक",
  marketing: "मार्केटिंग",
  the: "द",
  home: "होम",
  decor: "डेकोर",
  point: "पॉइंट",
  enterprise: "एंटरप्राइज",
  enterprises: "एंटरप्राइजेज",
  ji: "जी",
  babu: "बाबू",
  shree: "श्री",
  shri: "श्री",
  om: "ओम",
  sai: "साईं",
  llp: "एलएलपी",
  ltd: "लिमिटेड",
  pvt: "प्राइवेट",
  private: "प्राइवेट",
  limited: "लिमिटेड",
  interiors: "इंटीरियर्स",
  interior: "इंटीरियर",
  designs: "डिजाइन्स",
  design: "डिजाइन",
  builders: "बिल्डर्स",
  infra: "इंफ्रा",
  developers: "डेवलपर्स",
  group: "ग्रुप",
  associates: "एसोसिएट्स",
  company: "कंपनी",
  agency: "एजेंसी",
  traders: "ट्रेडर्स",
  trading: "ट्रेडिंग",
  stones: "स्टोन्स",
  marbles: "मार्बल्स",
  marble: "मार्बल",
  granite: "ग्रेनाइट",
  granites: "ग्रेनाइट्स",
  tiles: "टाइल्स",
  tile: "टाइल",
  ceramics: "सिरेमिक्स",
  ceramic: "सिरेमिक",
  art: "आर्ट",
  arts: "आर्ट्स",
  atelier: "अटेलियर",
  architect: "आर्किटेक्ट",
  architects: "आर्किटेक्ट्स",
  studio: "स्टूडियो",
  creations: "क्रिएशन्स",
  solutions: "सॉल्यूशंस",
  consultants: "कंसल्टेंट्स",
  contractor: "ठेकेदार",
  contractors: "ठेकेदार",
  industries: "इंडस्ट्रीज",
  industry: "इंडस्ट्री",
  corp: "कॉर्पोरेशन",
  corporation: "कॉर्पोरेशन",
  international: "इंटरनेशनल",
  global: "ग्लोबल",
  agarwal: "अग्रवाल",
  agrawal: "अग्रवाल",
  gupta: "गुप्ता",
  jain: "जैन",
  verma: "वर्मा",
  mishra: "मिश्रा",
  pandey: "पांडे",
  chauhan: "चौहान",
  rajput: "राजपूत",
  jadeja: "जाडेजा",
  gohil: "गोहिल",
  chavda: "चावड़ा",
  parmar: "परमार",
  makwana: "मकवाना",
  rabari: "रबारी",
  nagesh: "नागेश",
  bharwad: "भरवाड़",
  chaudhari: "चौधरी",
  soni: "सोनी",
  modi: "मोदी",
  mody: "मोदी",
  suthar: "सुथार",
  prajapati: "प्रजापति",
  thakor: "ठाकोर",
  zala: "झाला",
  gota: "गोता",

  // Stone Geology, Patterns & Architectural Vocabulary
  "3d": "३D",
  "3-d": "३D",
  origami: "ओरिगेमी",
  prism: "प्रिज्म",
  teakwood: "टीकवुड",
  sandstone: "सैंडस्टोन",
  travertine: "ट्रैवर्टीन",
  limestone: "लाइमस्टोन",
  basalt: "बेसाल्ट",
  quartzite: "क्वार्ट्जाइट",
  slate: "स्लेट",
  dune: "ड्यून",
  ripple: "रिपल",
  ripples: "रिपल्स",
  wave: "वेव",
  waves: "वेव्स",
  fluted: "फ्लूटेड",
  fluting: "फ्लूटिंग",
  ribbed: "रिब्ड",
  mosaic: "मोज़ेक",
  mosaics: "मोज़ेक्स",
  inlay: "इनले",
  relief: "रिलीफ",
  panel: "पैनल",
  panels: "पैनल्स",
  slender: "स्लेंडर",
  needle: "नीडल",
  strips: "स्ट्रिप्स",
  strip: "स्ट्रिप",
  ashlar: "एशलर",
  mondrian: "मोंड्रियन",
  grid: "ग्रिड",
  faceted: "फैसिटेड",
  pyramid: "पिरामिड",
  chakra: "चक्र",
  sunburst: "सनबर्स्ट",
  pebble: "पेबल",
  kinetic: "काइनेटिक",
  scoop: "स्कूप",
  scoops: "स्कूप्स",
  rockface: "रॉकफेस",
  split: "स्प्लिट",
  cleft: "क्लेफ्ट",
  plank: "प्लैंक",
  planks: "प्लैंक्स",
  flagstone: "फ्लैगस्टोन",
  mural: "म्यूरल",
  cladding: "क्लैडिंग",
  wall: "वॉल",
  chevron: "शेवरॉन",
  herringbone: "हेरिंगबोन",
  diagonal: "डायगोनल",
  parquet: "पार्केट",
  beveled: "बेवेल्ड",
  blocks: "ब्लॉक्स",
  block: "ब्लॉक",
  fluid: "फ्लूइड",
  textured: "टेक्सचर्ड",
  texture: "टेक्सचर",
  grooved: "ग्रूव्द",
  groove: "ग्रूव",
  finish: "फिनिश",
  natural: "नेचुरल",
  mint: "मिंट",
  gwalior: "ग्वालियर",
  dholpur: "धौलपुर",
  jaisalmer: "जैसलमेर",
  bidasar: "बीदासर",
  rainbow: "रेनबो",
  autumn: "ऑटम",
  teak: "टीक",
  wood: "वुड",
  white: "व्हाइट",
  black: "ब्लैक",
  grey: "ग्रे",
  gray: "ग्रे",
  beige: "बेज",
  red: "रेड",
  brown: "ब्राउन",
  yellow: "येलो",
  green: "ग्रीन",
  pink: "पिंक",
  copper: "कॉपर",
  gold: "गोल्ड",
  silver: "सिल्वर",

  // Customer Management, Lead Sources & Status Badges
  completed: "पूर्ण",
  cancelled: "रद्द",
  plans: "योजनाएं",
  walkin: "वॉक-इन",
  "walk-in": "वॉक-इन",
  reference: "संदर्भ",
  google: "गूगल",
  search: "सर्च",
  part: "आंशिक",
  paid: "भुगतान",
  unpaid: "अदत्त",
  order: "ऑर्डर",
  placed: "दिया गया",

  // Suffixes as standalone words
  bhai: "भाई",
  ben: "बेन",
  prasad: "प्रसाद",
  das: "दास",
  chand: "चंद",
  devi: "देवी",

  // Customer & firm vocabulary
  siraj: "सिराज",
  science: "साइंस",
  city: "सिटी",
  meet: "मीत",
  architecture: "वास्तुशिल्प",
  realtors: "रियल्टर्स",
  dileep: "दिलीप",
  dilip: "दिलीप",
  mahawar: "महावर",
  darji: "दर्जी",
  pickup: "पिकअप",
  gopal: "गोपाल",
  mistry: "मिस्त्री",
  misty: "मिस्त्री",
  ravi: "रवि",
  jash: "जश",
  vasani: "वसानी",
  ankur: "अंकुर",
  jaiswal: "जायसवाल",
  gagan: "गगन",
  kaushal: "कौशल",
  jeerawala: "जीरावाला",
  developer: "डेवलपर",
  infrastructure: "इन्फ्रास्ट्रक्चर",
  construction: "कंस्ट्रक्शन",
  constructions: "कंस्ट्रक्शंस",
  builder: "बिल्डर",
  buildcon: "बिल्डकॉन",
  services: "सर्विसेज",
  agencies: "एजेंसियां",
  works: "वर्क्स",
  mart: "मार्ट",
  bazaar: "बाजार",
  plaza: "प्लाजा",
  hub: "हब",
  house: "हाउस",
  homes: "होम्स",
  living: "लिविंग",
  world: "वर्ल्ड",
  center: "सेंटर",
  centre: "सेंटर",
  craft: "क्राफ्ट",
  crafts: "क्राफ्ट्स",
  lala: "लाला",
  gujarat: "गुजरात",
  jajra: "जाजड़ा",
  kushwah: "कुशवाह",
  tank: "टांक",
  sompura: "सोमपुरा",
  falcon: "फाल्कन",
  cargo: "कार्गो",
  saini: "सैनी",
  punvasi: "पुनवासी",
  anubhuti: "अनुभूति",
  narayan: "नारायण",
  bansal: "बंसल",
  jagga: "जग्गा",
  travels: "ट्रैवल्स",
  travel: "ट्रैवल",
  tempo: "टेम्पो",
  mcm: "एमसीएम",
  kailash: "कैलाश",
  harish: "हरीश",
  brijesh: "बृजेश",
  navneet: "नवनीत",
  xyz: "एक्सवाईज़ेड",
  bha: "भा",
  madam: "मैडम",
  bungalows: "बंगलो",
  bungalow: "बंगलो",
  swa: "एसडब्ल्यूए",
  himantbhai: "हिम्मतभाई",
};

const HINDI_SUFFIXES: Record<string, string> = {
  bhai: "भाई",
  ben: "बेन",
  kumar: "कुमार",
  lal: "लाल",
  singh: "सिंह",
  sinh: "सिंह",
  prasad: "प्रसाद",
  das: "दास",
  chand: "चंद",
  kant: "कांत",
  vati: "वती",
  devi: "देवी",
  shankar: "शंकर",
};

function transliteratePhoneticGu(word: string): string {
  const cMap: Record<string, string> = {
    ksh: "ક્ષ",
    gny: "જ્ઞ",
    gy: "જ્ઞ",
    chh: "છ",
    kh: "ખ",
    gh: "ઘ",
    ch: "ચ",
    jh: "ઝ",
    th: "થ",
    dh: "ધ",
    ph: "ફ",
    bh: "ભ",
    sh: "શ",
    zh: "ઝ",
    k: "ક",
    g: "ગ",
    j: "જ",
    t: "ત",
    d: "દ",
    n: "ન",
    p: "પ",
    f: "ફ",
    b: "બ",
    m: "મ",
    y: "ય",
    r: "ર",
    l: "લ",
    v: "વ",
    w: "વ",
    s: "સ",
    h: "હ",
    c: "ક",
    q: "ક",
    x: "ક્સ",
    z: "ઝ",
  };
  const vMatra: Record<string, string> = {
    aa: "ા",
    a: "",
    ee: "ી",
    i: "િ",
    oo: "ૂ",
    u: "ુ",
    ai: "ૈ",
    au: "ૌ",
    ou: "ૌ",
    e: "ે",
    o: "ો",
  };
  const vInit: Record<string, string> = {
    aa: "આ",
    a: "અ",
    ee: "ઈ",
    i: "ઇ",
    oo: "ઊ",
    u: "ઉ",
    ai: "ઐ",
    au: "ઔ",
    ou: "ઔ",
    e: "એ",
    o: "ઓ",
  };

  let res = "";
  let i = 0;
  while (i < word.length) {
    if (i === 0 || word[i - 1] === " " || word[i - 1] === "-") {
      let vMatch: string | null = null;
      for (const v of ["aa", "ee", "oo", "ai", "au", "ou", "a", "i", "u", "e", "o"]) {
        if (word.startsWith(v, i)) {
          vMatch = v;
          break;
        }
      }
      if (vMatch) {
        res += vInit[vMatch];
        i += vMatch.length;
        continue;
      }
    }

    let cMatch: string | null = null;
    for (const c of [
      "ksh",
      "gny",
      "gy",
      "chh",
      "kh",
      "gh",
      "ch",
      "jh",
      "th",
      "dh",
      "ph",
      "bh",
      "sh",
      "zh",
      "k",
      "g",
      "j",
      "t",
      "d",
      "n",
      "p",
      "f",
      "b",
      "m",
      "y",
      "r",
      "l",
      "v",
      "w",
      "s",
      "h",
    ]) {
      if (word.startsWith(c, i)) {
        cMatch = c;
        break;
      }
    }

    if (cMatch) {
      const cChar = cMap[cMatch];
      i += cMatch.length;
      let vMatch: string | null = null;
      for (const v of ["aa", "ee", "oo", "ai", "au", "ou", "a", "i", "u", "e", "o"]) {
        if (word.startsWith(v, i)) {
          vMatch = v;
          break;
        }
      }
      if (vMatch) {
        if (vMatch === "a" && i + 1 === word.length) {
          res += cChar + "ા";
        } else {
          res += cChar + vMatra[vMatch];
        }
        i += vMatch.length;
      } else {
        if (i < word.length && /[a-z]/i.test(word[i])) {
          res += cChar + "્";
        } else {
          res += cChar;
        }
      }
    } else {
      res += word[i];
      i++;
    }
  }
  return res;
}

function transliteratePhoneticHi(word: string): string {
  const cMap: Record<string, string> = {
    ksh: "क्ष",
    gny: "ज्ञ",
    gy: "ज्ञ",
    chh: "छ",
    kh: "ख",
    gh: "घ",
    ch: "च",
    jh: "झ",
    th: "थ",
    dh: "ध",
    ph: "फ",
    bh: "भ",
    sh: "श",
    zh: "झ",
    k: "क",
    g: "ग",
    j: "ज",
    t: "त",
    d: "द",
    n: "न",
    p: "प",
    f: "फ",
    b: "ब",
    m: "म",
    y: "य",
    r: "र",
    l: "ल",
    v: "व",
    w: "व",
    s: "स",
    h: "ह",
    c: "क",
    q: "क",
    x: "क्स",
    z: "ज़",
  };
  const vMatra: Record<string, string> = {
    aa: "ा",
    a: "",
    ee: "ी",
    i: "ि",
    oo: "ू",
    u: "ु",
    ai: "ै",
    au: "ौ",
    ou: "ौ",
    e: "े",
    o: "ो",
  };
  const vInit: Record<string, string> = {
    aa: "आ",
    a: "अ",
    ee: "ई",
    i: "इ",
    oo: "ऊ",
    u: "उ",
    ai: "ऐ",
    au: "औ",
    ou: "औ",
    e: "ए",
    o: "ओ",
  };

  let res = "";
  let i = 0;
  while (i < word.length) {
    if (i === 0 || word[i - 1] === " " || word[i - 1] === "-") {
      let vMatch: string | null = null;
      for (const v of ["aa", "ee", "oo", "ai", "au", "ou", "a", "i", "u", "e", "o"]) {
        if (word.startsWith(v, i)) {
          vMatch = v;
          break;
        }
      }
      if (vMatch) {
        res += vInit[vMatch];
        i += vMatch.length;
        continue;
      }
    }

    let cMatch: string | null = null;
    for (const c of [
      "ksh",
      "gny",
      "gy",
      "chh",
      "kh",
      "gh",
      "ch",
      "jh",
      "th",
      "dh",
      "ph",
      "bh",
      "sh",
      "zh",
      "k",
      "g",
      "j",
      "t",
      "d",
      "n",
      "p",
      "f",
      "b",
      "m",
      "y",
      "r",
      "l",
      "v",
      "w",
      "s",
      "h",
    ]) {
      if (word.startsWith(c, i)) {
        cMatch = c;
        break;
      }
    }

    if (cMatch) {
      const cChar = cMap[cMatch];
      i += cMatch.length;
      let vMatch: string | null = null;
      for (const v of ["aa", "ee", "oo", "ai", "au", "ou", "a", "i", "u", "e", "o"]) {
        if (word.startsWith(v, i)) {
          vMatch = v;
          break;
        }
      }
      if (vMatch) {
        if (vMatch === "a" && i + 1 === word.length) {
          res += cChar + "ा";
        } else {
          res += cChar + vMatra[vMatch];
        }
        i += vMatch.length;
      } else {
        if (i < word.length && /[a-z]/i.test(word[i])) {
          res += cChar + "्";
        } else {
          res += cChar;
        }
      }
    } else {
      res += word[i];
      i++;
    }
  }
  return res;
}

const PRESERVED_CODES = new Set([
  "cus",
  "cust",
  "quo",
  "inv",
  "dsp",
  "rct",
  "po",
  "rfq",
  "grn",
  "ven",
  "emp",
  "so",
  "est",
  "vpay",
]);

function shouldPreserveCode(token: string, lower: string): boolean {
  if (PRESERVED_CODES.has(lower)) return true;
  // Code format like CUS-000067, VPOS-1234
  if (/^[A-Za-z]{2,5}-\d+$/i.test(token)) {
    return true;
  }
  return false;
}

function transliterateTokenGu(token: string): string {
  const clean = token.trim();
  if (!clean) return token;
  const lower = clean.toLowerCase();

  if (shouldPreserveCode(clean, lower)) return clean;
  if (lower === "english") return "English";
  if (lower === "pdf") return "PDF";
  if (lower === "3d") return "૩D";
  if (lower === "cnc") return "CNC";
  if (lower === "cad") return "CAD";
  if (lower === "live") return "લાઇવ";
  if (lower === "pgs" || lower === "pages") return "પાન";
  if (lower === "glass") return "કાચ";
  if (lower === "hollow") return "પોલી";
  if (lower === "solid") return "નક્કર";
  if (lower === "bricks" || lower === "brick") return "ઈંટો";
  if (lower === "varieties" || lower === "variety") return "જાતો";
  if (lower === "collections" || lower === "collection") return "સંગ્રહ";
  if (lower === "architect") return "વાસ્તુકાર";
  if (lower === "architects") return "વાસ્તુકારો";
  if (lower === "architectural") return "વાસ્તુશિલ્પીય";
  if (lower === "architecture") return "વાસ્તુકળા";
  if (lower === "pebbles" || lower === "pebble") return "કાંકરા";

  if (GUJARATI_DICT[lower]) return GUJARATI_DICT[lower];

  for (const sfx of Object.keys(GUJARATI_SUFFIXES)) {
    if (lower.endsWith(sfx) && lower.length > sfx.length) {
      const root = lower.slice(0, -sfx.length);
      const rootTrans = GUJARATI_DICT[root] || transliteratePhoneticGu(root);
      if (!/[a-zA-Z]/.test(rootTrans)) {
        return rootTrans + GUJARATI_SUFFIXES[sfx];
      }
    }
  }

  const phonetic = transliteratePhoneticGu(lower);
  // If phonetic transliteration left unparsed Latin characters, return clean original
  if (/[a-zA-Z]/.test(phonetic)) return clean;
  return phonetic;
}

function transliterateTokenHi(token: string): string {
  const clean = token.trim();
  if (!clean) return token;
  const lower = clean.toLowerCase();

  if (shouldPreserveCode(clean, lower)) return clean;
  if (lower === "english") return "English";
  if (lower === "pdf") return "PDF";
  if (lower === "3d") return "३D";
  if (lower === "cnc") return "CNC";
  if (lower === "cad") return "CAD";
  if (lower === "live") return "लाइव";
  if (lower === "pgs" || lower === "pages") return "पृष्ठ";
  if (lower === "glass") return "कांच";
  if (lower === "hollow") return "खोखली";
  if (lower === "solid") return "ठोस";
  if (lower === "bricks" || lower === "brick") return "ईंटें";
  if (lower === "varieties" || lower === "variety") return "किस्में";
  if (lower === "collections" || lower === "collection") return "संग्रह";
  if (lower === "architect") return "वास्तुकार";
  if (lower === "architects") return "वास्तुकार";
  if (lower === "architectural") return "वास्तुशिल्पीय";
  if (lower === "architecture") return "वास्तुकला";
  if (lower === "pebbles" || lower === "pebble") return "कंकड़";

  if (HINDI_DICT[lower]) return HINDI_DICT[lower];

  for (const sfx of Object.keys(HINDI_SUFFIXES)) {
    if (lower.endsWith(sfx) && lower.length > sfx.length) {
      const root = lower.slice(0, -sfx.length);
      const rootTrans = HINDI_DICT[root] || transliteratePhoneticHi(root);
      if (!/[a-zA-Z]/.test(rootTrans)) {
        return rootTrans + HINDI_SUFFIXES[sfx];
      }
    }
  }

  const phonetic = transliteratePhoneticHi(lower);
  // If phonetic transliteration left unparsed Latin characters, return clean original
  if (/[a-zA-Z]/.test(phonetic)) return clean;
  return phonetic;
}

/**
 * Transliterates an English name into Gujarati or Hindi script.
 * If the string already contains native characters, or if the target language is English,
 * it returns the original string unmodified.
 */
export function transliterateName(text?: string | null, lang: string = "gu"): string {
  if (!text) return "";
  const str = String(text);

  if (lang.startsWith("en")) return str;

  // If the string contains no Latin characters at all, it is already in native Indic script (or numeric/punctuation)
  if (lang.startsWith("gu") && !/[a-zA-Z]/.test(str)) {
    return str;
  }
  if (lang.startsWith("hi") && !/[a-zA-Z]/.test(str)) {
    return str;
  }

  // Preserve token structure (spaces, dots, hyphens, brackets, ampersands)
  const tokens = str.split(/(\s+|[-.(),/&])/);
  const isHi = lang.startsWith("hi");

  return tokens
    .map((part) => {
      if (!part || /^\s+$/.test(part) || /^[-.(),/&]$/.test(part)) {
        return part;
      }
      return isHi ? transliterateTokenHi(part) : transliterateTokenGu(part);
    })
    .join("");
}

/**
 * React hook to get a bound transliterate function for the active UI language.
 */
export function useTransliterate() {
  const { i18n } = useTranslation();
  return (text?: string | null) => transliterateName(text, i18n.language);
}
