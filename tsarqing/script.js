/* =================================================================
   SOVEREIGN FRONTIERS — script.js  —  Version 1.14
   =================================================================
   v1.14 CHANGES
     • BIBLIOGRAPHY items are now { text, note } objects. Clicking
       a source expands an inline annotation panel under it.
       The "Annotations" section has been removed entirely.
     • Every event now has a `type`: 'treaty' | 'battle' | 'event'.
       Nodes render with distinct shapes and colors:
         treaty → gold circle
         battle → orange-red diamond
         event  → blue triangle
     • A map legend (bottom-left) shows the three shapes.
     • Pan clamping: the map can no longer be panned to reveal
       empty space beyond its edges. Zoom min is 1 (already in
       place) — at scale 1 the map is cover-fit, so pan is locked
       in the exactly-fitted dimension and bounded by the overflow
       in the other. When zoomed in, pan is bounded by the map's
       actual scaled size.
   ================================================================= */

const $  = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const MAP_IMG = 'background.png';

const SOUND_FILES = {
  nodeAppear:    'nodeappear.ogg',
  nodeVanish:    'nodevanish.ogg',
  nodeClick:     'nodeclick.ogg',
  startStory:    'startstory.ogg',
  startAll:      'startall.ogg',
  timelineStart: 'timelinestart.ogg',
  phaseAdvance:  'phaseadvance.ogg',
  epilogueStart: 'epiloguestart.ogg',
  ending:        'ending.ogg',
  typing:        'typingsfx.ogg',
  ambient:       'bgsfx.ogg'
};

const sound = (() => {
  const VOLUME = {
    nodeAppear:    0.45,
    nodeVanish:    0.30,
    nodeClick:     0.55,
    startStory:    1.00,
    startAll:      0.55,
    timelineStart: 0.60,
    phaseAdvance:  0.60,
    epilogueStart: 0.65,
    ending:        0.65,
    typing:        0.44,
    ambient:       0.05
  };

  const COOLDOWN = {
    nodeAppear:    120,
    nodeVanish:    120,
    nodeClick:     60,
    phaseAdvance:  300,
    startStory:    400,
    startAll:      300,
    timelineStart: 400,
    epilogueStart: 400,
    ending:        400
  };

  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  let ctx = null;
  const buffers = {};
  const loading = {};
  let muted = false;
  let ambientEl = null;
  let ambientWanted = false;
  let typingEl = null;
  const lastPlay = {};

  function getCtx(){
    if (!AudioCtx) return null;
    if (!ctx){ try { ctx = new AudioCtx(); } catch(e){ ctx = null; } }
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }
  function load(name){
    if (buffers[name] || loading[name]) return;
    const c = getCtx();
    if (!c) return;
    loading[name] = fetch(SOUND_FILES[name])
      .then(r => r.arrayBuffer())
      .then(ab => c.decodeAudioData(ab))
      .then(buf => { buffers[name] = buf; })
      .catch(() => {});
  }
  function prime(){
    getCtx();
    Object.keys(SOUND_FILES).forEach(k => {
      if (k !== 'ambient' && k !== 'typing') load(k);
    });
  }
  function playBuffer(c, buf, name, opts){
    const src = c.createBufferSource();
    const gain = c.createGain();
    src.buffer = buf;
    src.playbackRate.value = opts.pitch ?? 1;
    gain.gain.value = VOLUME[name] ?? 0.5;
    src.connect(gain).connect(c.destination);
    try { src.start(0); } catch(e){}
  }
  function fallbackHTML(name, opts){
    try{
      const a = new Audio(SOUND_FILES[name]);
      a.volume = VOLUME[name] ?? 0.5;
      if (opts.pitch) a.playbackRate = opts.pitch;
      const p = a.play();
      if (p && p.catch) p.catch(() => {});
    }catch(e){}
  }
  function play(name, opts = {}){
    if (muted || !SOUND_FILES[name]) return;
    const now = performance.now();
    const cd = COOLDOWN[name] || 0;
    if (cd && lastPlay[name] && now - lastPlay[name] < cd) return;
    lastPlay[name] = now;
    const c = getCtx();
    const buf = c ? buffers[name] : null;
    if (c && buf) playBuffer(c, buf, name, opts);
    else { if (c) load(name); fallbackHTML(name, opts); }
  }
  function startAmbient(){
    ambientWanted = true;
    if (ambientEl){
      try { ambientEl.volume = VOLUME.ambient; } catch(e){}
      if (!muted) ambientEl.play().catch(() => {});
      return;
    }
    try{
      ambientEl = new Audio(SOUND_FILES.ambient);
      ambientEl.loop = true;
      ambientEl.volume = VOLUME.ambient;
      if (!muted) ambientEl.play().catch(() => {});
    }catch(e){}
  }
  function startTyping(){
    if (muted) return;
    try{
      if (!typingEl){
        typingEl = new Audio(SOUND_FILES.typing);
        typingEl.loop = true;
        typingEl.volume = VOLUME.typing;
      }
      try { typingEl.currentTime = 0; } catch(e){}
      typingEl.play().catch(() => {});
    }catch(e){}
  }
  function stopTyping(){
    if (!typingEl) return;
    try{ typingEl.pause(); typingEl.currentTime = 0; }catch(e){}
  }
  function toggle(){
    muted = !muted;
    if (ambientEl){
      if (muted) ambientEl.pause();
      else if (ambientWanted){
        try { ambientEl.volume = VOLUME.ambient; } catch(e){}
        ambientEl.play().catch(() => {});
      }
    }
    if (muted) stopTyping();
    $('#soundToggle').classList.toggle('muted', muted);
    return muted;
  }
  return { prime, play, startAmbient, startTyping, stopTyping, toggle, isMuted: () => muted };
})();

$('#soundToggle').addEventListener('click', () => {
  const muted = sound.toggle();
  if (!muted){ sound.prime(); sound.startAmbient(); }
});


const MAP_LABELS = [
];

const PROLOGUE = [
  "The story starts during the 1500s.",
  "After the Mongols who previously dominated Eurasia splintered from unity, the vast land north of modern Mongolia was left open.",
  "From the North, the Tsarist Russians arrive from the Amur River area, released from the control of the Mongols, seeking fur trade expansion",
  "From the South, the newly Manchu Qing Dynasty had just risen up after the Mongol Ming Dynasty had fallen. The Qing sought to control the native Mongol area as well as the Manchurian steppes.",
  "The two empires meet at opposite banks of the Amur. No prior contact had occured between the two.",
  "What follows is the rewriting of international empire relationships.",
  "Interaction by interaction, treaty by treaty, these two empires build the first major system of agreements that hold the world's international relationships together, even until this day."
];

const EPILOGUE = [
  "The frontier between the two empires has been redrawn countless times.",
  "Each interaction catalyzed a major change, and each treaty molded the Sino-Russian relationship.",
  "From the Treaty of Nerchinsk to the fall of the Twin Towns, the two empires build a story that changed Eurasia forever.",
  "The Qing empire eventually crumbled. But the effects of the Sino-Russian interactions still shape how the world's nations work together today.",
  "Thank you for following the frontier."
];

const PHASES = [
  {
    id: 1,
    title: 'Phase 1',
    subtitle: 'First Contacts',
    yearStart: 1650,
    yearEnd: 1695,
    info: 'The Russians were just freed from Mongol control and was developing South for Siberian fur trade. The Qing had just witnessed the Mongol Ming Dynasty\'s fall, and were trying to expand upwards to reclaim originally Manchu & Mongol land. The two empires eventually meet at the Amur River area, at the Fort of Albazin.',
    events: [
      { id: 'albazinfort', type: 'event', start: 1651, end: 1689, x: 62, y: 37, side: 'right', label: 'Fort of Albazin',
        title: 'The Fort of Albazin',
        body: 'Built by the Russians, the Fort of Albazin was the first and largest fortified settlement of Russians in the Amur bank area. The Fort contained a village with over 900 residents.' },
      { id: 'albazinseige', type: 'battle', start: 1686, end: 1689, x: 61, y: 38, side: 'left', label: 'Seige of Albazin',
        title: 'The Seige of Albazin',
        body: 'A force of thousands of Manchurians overwhelmed the Albazin Fort. During this battle, most of the fort\'s population was killed, leading only about 40 out of 900 Russian residents alive. At the end of the Seige, the Russians eventually decide to give up the fort and it\'s surrounding territory.' },
      { id: 'nerchinsk', type: 'treaty', start: 1689, end: 1695, x: 50, y: 45, side: 'left', label: 'Treaty of Nerchinsk',
        title: 'The Treaty of Nerchinsk',
        body: 'The Russians and Qing Dynasty each set an embassy to the Amur bank. A Latin middleman wrote the treaty, then the latin text was translated individually into Manchu and Russian. The treaty gave the Qing Dynasty a massive chunk of land surrounding the fort, as well as officially drawing the Amur River area to become a trade hub for Sino-Russian trade. After the Treaty, the Fort of Albazin was destroyed.' }
    ]
  },
  {
    id: 2,
    title: 'Phase 2',
    subtitle: 'Sino-Russian Embassies',
    yearStart: 1695,
    yearEnd: 1728,
    info: 'After the Treaty of Nerchinsk, trade was starting to birth in the Amur River banks. Since the treaty established a peaceful relationship between the two empires, stablized trade routes began to form, and eventually, Russian trade embassies started to reach Beijing.',
    events: [
      { id: 'embassies', type: 'event', start: 1695, end: 1728, x: 50, y: 40, side: 'right', label: 'Trade Embassies',
        title: 'Russian Trade Embassies',
        body: 'With the Treaty of Nerchinsk, the Russians had one of the only peaceful trade rights with the Qing. Monopolizing over this, they exported massive amounts of Siberian and Russian animal fur / hides and gained tons of profit. The first trade embassies were treated as tributary missions by the Qing.' },
      { id: 'moscowembassy', type: 'event', start: 1700, end: 1728, x: 25, y: 20, side: 'left', label: 'Moscow',
        title: 'Moscow',
        body: 'Moscow, the capital and trading center of Tsarist Russia, was the major exchange location of most traded products throughout Russia. From here, caravans with Russian / Siberian animal furs into Europe or in this case, down to the Qing to trade.' },
      { id: 'siberiaembassy', type: 'event', start: 1701, end: 1728, x: 33, y: 32, side: 'right', label: 'Siberia',
        title: 'Siberia',
        body: 'The Siberian plains produced most of the expensive furs that the Tsardom was trading. In Siberia, the trading embassies from Moscow would pass by multiple small towns to do minor trade with.' },
      { id: 'mongoliaembassy', type: 'event', start: 1702, end: 1728, x: 45, y: 50, side: 'right', label: 'Mongolia',
        title: 'Mongolia',
        body: 'The Russian caravans crossed the border and moved across the Mongolian Steppes. Later on, this route became dangerous due to khanate forces invading from the west.' },
      { id: 'beijingembassy', type: 'event', start: 1703, end: 1728, x: 58, y: 62, side: 'right', label: 'Beijing',
        title: 'Beijing',
        body: 'The final destination of most products imported by the Russians. At first, the merchants were not able to enter the city themselves and had to trade with nearby merchants to bring the goods to the emperor.' },
      { id: 'kyakhta', type: 'treaty', start: 1727, end: 1728, x: 47, y: 44, side: 'left', label: 'Treaty of Kyakhta',
        title: 'The Treaty of Kyakhta',
        body: 'This treaty allowed the first Russian Embassies to enter directly into Beijing. This allowed for more effective trade through the link between the empires\' capitals. Each trading party was restricted to around 200 people per caravan. The leading factor of the occurence of the treaty was the khanate forces slowly pressuring the Qing from the west. Overall, the treaty allowed a more direct Sino-Russian trade system, simultaneously changing the way the Qing Dynasty accepted international trading parties.' }
    ]
  },
  {
    id: 3,
    title: 'Phase 3',
    subtitle: 'Twin Trading Towns',
    yearStart: 1728,
    yearEnd: 1800,
    info: 'Two cities near the border start becoming twin centers of trade, allowing cultural and material exchange between the two empires reach a new peak. Eventually, a stable system of imports and export between the two cities was created, and parties such as the First Merchant Guild allowed interactions to flourish.',
    events: [
      { id: 'kyakhtacity', type: 'event', start: 1727, end: 1800, x: 47, y: 44, side: 'left', label: 'Kyakhta',
        title: 'City of Kyakhta',
        body: 'The City of Kyakhta was the first and probably the most dominant trading hub between the Qing and Russians. The city is only around 6 kilometers away from Kyakhta, making it the perfect stop for merchants heading from Kyakhta into China. Soon, a stable connection between Kyakhta and the Chinese city Maimaicheng forms, creating a system of trade for both culture and resources.' },
      { id: 'maimaicheng', type: 'event', start: 1727, end: 1800, x: 48, y: 45, side: 'right', label: 'Altanbulag',
        title: 'Altanbulag',
        body: 'Altanbulag, also known as Maimaicheng or Southern Kyakhta, started as a trading post across the border in Northen Mongolia. Eventually, Russian trade between Kyakhta and Altanbulag flourished, deeming the two cities the \'Twin Trading Towns\' connecting Sino-Russian Trade.' },
      { id: 'fmg', type: 'event', start: 1728, end: 1764, x: 50, y: 44, side: 'right', label: 'First Merchant Guild',
        title: 'Creation of the First Merchant Guild',
        body: 'The first professional trading system between Kyakhta and Altanbulag was the First Merchant Guild. Created by Catherine II, the First Merchant Guild was the biggest trading party engaging in the Sino-Russian trade. It turned trading into a stable system rather than unofficial caravans going back and forth.' },
      { id: 'tradesusp1', type: 'event', start: 1764, end: 1768, x: 49, y: 46, side: 'left', label: 'First Trading Suspension',
        title: 'The First Trading Suspension',
        body: 'The Qing recieved reports of horse theft, illegal entry into the border, taxing and disputes over territory from caravan owners. As a response, the Qing decide to close the link across the Amur River until the Russians compensated. The suspension ended with a negotiation between the two empires.' },
      { id: 'tradesusp2', type: 'event', start: 1785, end: 1792, x: 50, y: 48, side: 'right', label: 'Second Trading Suspension',
        title: 'The Second Trading Suspension',
        body: 'The second trading suspension was probably the most significant in length and severity. Unauthorized Russian outposts and trading towns as well as accusations of robbery and assault to Chinese traders made the Qing pause the trade yet again for 7 years' }
    ]
  },
  {
    id: 4,
    title: 'Phase 4',
    subtitle: 'The Unequal Treaties',
    yearStart: 1850,
    yearEnd: 1880,
    info: 'Pressure from the South of the Qing cause tensions to grow to an all time high. Illegal opium trade and European Colonialists eventually demolishes the Qing\'s economy and reputation, causing it to slowly decay and eventually crumble. The Russian Tsardom takes advantage of the desperate Qing, allowing the Russians to gain massive amounts of territory.',
    events: [
      { id: 'taiping', type: 'battle', start: 1850, end: 1864, x: 58, y: 74, side: 'left', label: 'Taiping Rebellion',
        title: 'The Taiping Rebellion',
        body: 'The Taiping Rebellion wreaked havoc in China. The Qing\'s government was challenged, soldiers and civilians were being killed, and the Taiping occupied major cities all throughout the empire. As a result, almost 10% of the population in the empire at the time was killed. This rebellion left a deep dent in the Qing Dynasty\'s organization and control.' },
      { id: 'opiumwar', type: 'battle', start: 1856, end: 1860, x: 55, y: 65, side: 'left', label: 'Second Opium Wars',
        title: 'The Second Opium Wars',
        body: 'The Second Opium Wars started from the French invading Southeast Asia and importing a highly addictive substance - Opium. The drug quickly started to infect the Qing\'s economy, resulting in a trade ban from the government. However, the substance was still being smuggled in by European trading ships from India, and to stop the economy from crumbling even futher, the military started to get involved. \n\nEventually, the Qing lost the war, and the French fought their way to Tianjin.' },
      { id: 'tianjin', type: 'treaty', start: 1858, end: 1860, x: 59, y:65, side: 'right', label: 'Treaty of Tianjin',
        title: 'The Treaty of Tianjin',
        body: 'After the Qing Dynasty lost the Second Opium Wars, the French forced the Qing Dynasty to sign this treaty. The Treaty of Tianjin not only reopened the Qing Dynasty\'s trading ports, but also legalized the importing of Opium. Because of this treaty, the Qing Dynasty\'s economy was severely destabilized.' },
      { id: 'aigun', type: 'treaty', start: 1858, end: 1900, x: 65, y: 41, side: 'left', label: 'Treaty of Aigun',
        title: 'The Treaty of Aigun',
        body: 'While the Qing Dynasty was struggling with wars and conflicts on it\'s south border, governor-general Graf Muravyov from Siberia crossed the Amur River with a fleet of thousands of troops, threatening to start a new war on the Northern Qing border if they didn\'t give the Tsardom more land. Overwhelmed by the pressure from the South border, the Qing Dynasty had no choice but to give up over 600 thousand square kilometers of land in exchange for peace.' },
      { id: 'yuanminyuan', type: 'battle', start: 1859, end: 1860, x: 57, y: 62, side: 'left', label: 'Yuanmingyuan',
        title: 'The Destruction of Yuanmingyuan and Occupation of Beijing',
        body: 'After the Treaty of Tianjin, the French and British join forces to capture the Qing Dynasty. Soon, the two nations occupied the capital, Beijing, and destroyed the royal Summer Palace of Yuanmingyuan. This capture marked the end of the Qing Dynasty\'s economic and political reign over East Asia.' },
      { id: 'bejing', type: 'treaty', start: 1860, end: 1861, x: 58, y: 63, side: 'right', label: 'Treaty of Beijing',
        title: 'The Treaty of Beijing',
        body: 'The Treaty of Beijing was one of the unequal treaties between the Qing and the European forces trying to colonize it. Since the Qing was crumbling, the Russians appointed themselves as mediators between the Qing Emperor and the European forces. Out of desperation, the Qing signed yet another treaty, this time fully legitimizing the loss of the Amur Basin to the Russians. It also legalized the free entry of European merchants into the empire.' },
      { id: 'twintownsfall', type: 'event', start: 1861, end: 1900, x: 47, y: 45, side: 'left', label: 'Fall of Twin Towns',
        title: 'The Fall of Kyahkta and Maimaicheng Trade Systems',
        body: 'At the end, the French and British exploited their control over the Qing using the unequal treaties to demolish what economy the Qing had left. Cheap tea and opium exports drew attention away from the Russians, and soon enough the link between Kyakhta and Altanbulag simply couldn\'nt compete with other trading systems. The fall of the glory between the two cities marked the final moments of the Qing\'s relationship with Tsarist Russia.' }
    ]
  }
];


/* =================================================================
   ███  BIBLIOGRAPHY — click a source to reveal its annotation  ███
   -----------------------------------------------------------------
   Each item is { text, note }. If `note` is present, the item is
   clickable and the note appears below it. Edit notes freely.
   ================================================================= */
const BIBLIOGRAPHY = {
  title: 'Bibliography & Annotations',
  intro: 'Sources consulted for this project. Click any item to reveal my annotation.',
  sections: [
    {
      heading: 'Primary Sources',
      items: [
        { text: 'Administrator. “中俄北京条约.” 中国社会科学院俄罗斯东欧中亚研究网, 28 May 2010, http://euroasia.cssn.cn/eoybl/eoybl_xgzs/201005/t20100528_1847889.shtml.',
          note: 'This page is from the Chinese Academy of Social Sciences, a leading government-affiliated research institution. It provides access to the text and official analysis of the 1860 Sino-Russian Beijing Treaty. Its host institution and direct treaty focus make it a credible primary-source for the treaty’s terms. ' },
        { text: '“Albazinskiĭ ostrog. Plan.” World Digital Library, Library of Congress, n.d., www.loc.gov/resource/gdclccn.2018685315/.',
          note: 'This is a digitized plan of the Albazin fort and village held by the Library of Congress, offering direct visual evidence of the settlement at the center of the 1680s Russo-Qing conflict. The Library of Congress’s authority makes it a reliable primary visual document.' },
        { text: '“Treaty of Nerchinsk.” World Digital Library, UNESCO / Library of Congress, n.d., www.wdl.org/en/item/10609/.',
          note: 'This is a digitized version of the 1689 Treaty of Nerchinsk in the World Digital Library, a joint UNESCO–Library of Congress project. The institutional partnership and direct treaty content make it an authoritative primary source for the agreement.' },
      ]
    },
    {
      heading: 'Secondary Sources',
      items: [
        { text: '“Early Visions and Divinations.” Imperial Visions, Cambridge University Press, June 1999, pp. 19–36, https://doi.org/10.1017/cbo9780511493638.004.',
          note: 'This is a chapter in a Cambridge University Press scholarly volume, with peer review and academic editorial standards. The publisher’s reputation and the chapter’s placement in a specialized academic book support its credibility.' },
        { text: '“Kangxi, Songgotu, and the Nerchinsk Negotiations.” East Asian Studies Repository, Indiana University, n.d., easc.iu.edu/digital/items/show/916.',
          note: 'Hosted by Indiana University’s East Asian Studies Repository, this curated digital exhibit draws on academic expertise and other academic resources. Its focus on the Nerchinsk negotiations make it a credible secondary source for this topic.' },
        { text: '“Sino-Russian Relations and the Treaty of Nerchinsk.” Berkeley Digital Asia Library, University of California, Berkeley, n.d., digitalasia.berkeley.edu/items/show/2741. ',
          note: 'This exhibit comes from UC Berkeley’s Digital Asia Library, an academic digital collection maintained by a major research university. The institution’s reliablility support its credibility as a secondary source.' },
        { text: '“The Amur Frontier and the 1689 Nerchinsk Settlement.” University of Washington Digital Collections, n.d., digitalcollections.lib.washington.edu/digital/collection/siberia/id/1342.',
          note: 'This item is part of the University of Washington’s digital collections, which are curated by library and subject specialists. The university’s academic standards and the collection’s regional focus make it a credible secondary resource.' },
        { text: 'Baddeley, John F. “The Treaty of Nerchinsk.” Russia, Mongolia, China, vol. 1, Macmillan, 1919, pp. 224–241. HathiTrust Digital Library, babel.hathitrust.org/cgi/pt?id=uc1.$b403244;view=1up;seq=246.',
          note: 'Baddeley was a British historian and traveler whose early twentieth-century scholarship on Russo-Chinese relations remains cited in academic work. His academically focues authority as well as his expertise in the subject makes him a reliable author.' },
        { text: 'Bao, Muping. “Trade Centres (Maimaicheng) in Mongolia, and Their Function in SINO–Russian Trade Networks.” International Journal of Asian Studies, vol. 3, no. 2, Cambridge University Press, June 2006, pp. 211–37, https://doi.org/10.1017/s1479591406000337.',
          note: 'This is a peer-reviewed article in a Cambridge University Press journal, indicating scholarly vetting. The author’s focused study of Maimaicheng and its trade networks makes it a credible secondary analysis source.' },
        { text: 'Group 3. “The Treaty of Nerchinsk.” Russia in Global Perspective, Harvard University, https://russiaglobal.omeka.fas.harvard.edu/exhibits/show/trajecmain/item/18.',
          note: 'This is a Harvard University academic source that analyzes the events leading to Nerchinsk and the treaty’s translation issues. Harvard’s academic review and the exhibit’s scholarly reputation support its credibility as a secondary source.' },
        { text: 'Hsia, Tao-tai, and Paul Ho. Russian Encroachment in Manchuria. Library of Congress Far Eastern Law Division, 1962, www.loc.gov/resource/llglrdppubt.2019668557/.',
          note: 'This study was produced by the Library of Congress’s Far Eastern Law Division, giving it institutional and legal expertise behind it. Its government research provenance and focus on Manchurian encroachment make it a credible secondary legal-historical source.' },
        { text: 'Last. “Nikolay Nikolayevich Amursky, Graf Muravyov | Far East Governor, Siberian Expansion, Treaty of Aigun.” Encyclopaedia Britannica, 20 July 1998, https://www.britannica.com/biography/Nikolay-Nikolayevich-Muravyov-Graf-Amursky.',
          note: 'Encyclopaedia Britannica is a long-established general reference with editorial oversight and factchecking. The entry provides a reliable summary of Muravyov-Amursky’s role in the Aigun treaty and Siberian expansion.' },
        { text: 'Millward, James A. “The First Sino-Russian Treaty: Nerchinsk 1689.” The National Bureau of Asian Research, 2018, www.nbr.org/publication/the-treaty-of-nerchinsk-1689-first-sino-russian-agreement/.',
          note: 'James Millward is a recognized historian of China, and the National Bureau of Asian Research is a respected policy research institution. The author’s expertise and NBR’s editorial standards make this a credible secondary analysis.' },
        { text: 'Wanner, Michal. “Russian-Chinese Trade in Kyakhta — Trade Development and Volume Indicators, 1727–1861.” Prague Papers on the History of International Relations, vol. 1/2015, 2015.',
          note: 'This is an academic study published in a journal of international relations history, with quantitative trade data. The journal’s scholarly standards and the article’s focused content and professionalism support its credibility.' }
      ]
    },
    {
      heading: 'AI Usage Log',
      items: [
        { text: 'https://chat.deepseek.com/share/wuvakxljyeasmhrln9',
          note: 'AI was used in the development of the website. ALL of the information in this project is researched and typed independently by myself without the aid of AI.' },
      ]
    }
  ]
};


/* =================================================================
   SCREEN SWITCHING
   ================================================================= */
function showScreen(id){
  $$('.screen').forEach(s => s.classList.toggle('active', s.id === id));
}

$$('.cut-bg img').forEach(img => { img.src = MAP_IMG; });

let mapAspect = 1.6;
const probe = new Image();
probe.onload = () => {
  if (probe.naturalWidth && probe.naturalHeight){
    mapAspect = probe.naturalWidth / probe.naturalHeight;
    Object.values(phaseState).forEach(st => st.fit());
  }
};
probe.src = MAP_IMG;


/* =================================================================
   BIBLIOGRAPHY PANEL  (clickable items + inline annotations)
   ================================================================= */
function buildBibliography(){
  const panel = $('#bibPanel');
  if (!panel) return;
  $('.bib-title', panel).textContent = BIBLIOGRAPHY.title;
  $('.bib-intro', panel).textContent = BIBLIOGRAPHY.intro;

  const sectionsEl = $('.bib-sections', panel);
  sectionsEl.innerHTML = '';

  BIBLIOGRAPHY.sections.forEach(section => {
    const block = document.createElement('div');
    block.className = 'bib-section';

    const h = document.createElement('h3');
    h.className = 'bib-heading';
    h.textContent = section.heading;
    block.appendChild(h);

    const ul = document.createElement('ul');
    ul.className = 'bib-list';

    section.items.forEach(item => {
      const li = document.createElement('li');
      li.className = 'bib-item';

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bib-item-text';
      btn.textContent = item.text;
      li.appendChild(btn);

      if (item.note && item.note.trim()){
        const note = document.createElement('div');
        note.className = 'bib-item-note';
        note.textContent = item.note;
        li.appendChild(note);

        btn.addEventListener('click', () => {
          li.classList.toggle('open');
        });
      } else {
        btn.style.cursor = 'default';
      }

      ul.appendChild(li);
    });

    block.appendChild(ul);
    sectionsEl.appendChild(block);
  });
}

function openBibliography(){
  $('#bibPanel').classList.add('open');
  $('#bibBackdrop').classList.add('show');
}
function closeBibliography(){
  $('#bibPanel').classList.remove('open');
  $('#bibBackdrop').classList.remove('show');
}

buildBibliography();

$('#btnBib').addEventListener('click', openBibliography);
$('#bibClose').addEventListener('click', closeBibliography);
$('#bibBackdrop').addEventListener('click', closeBibliography);

document.addEventListener('keydown', e => {
  if (e.code === 'Escape' && $('#bibPanel').classList.contains('open')){
    closeBibliography();
  }
});


/* =================================================================
   CUTSCENE FACTORY
   ================================================================= */
function createCutscene({ screenEl, lines, onComplete }){
  const stageEl    = screenEl.querySelector('.cut-stage');
  const textEl     = screenEl.querySelector('.cut-text');
  const caretEl    = screenEl.querySelector('.cut-caret');
  const progressEl = screenEl.querySelector('.cut-progress');
  const prevBtn    = screenEl.querySelector('.cut-prev');
  const nextBtn    = screenEl.querySelector('.cut-next');

  let idx = 0;
  let timer = null;
  let typing = false;

  function buildDots(){
    progressEl.innerHTML = '';
    lines.forEach(() => {
      const d = document.createElement('span');
      d.className = 'cut-dot';
      progressEl.appendChild(d);
    });
  }
  function updateDots(){
    $$('.cut-dot', progressEl).forEach((d, i) => {
      d.classList.toggle('on', i <= idx);
    });
  }
  function render(){
    clearInterval(timer);
    typing = false;
    sound.stopTyping();
    updateDots();
    const full = lines[idx];
    textEl.textContent = '';
    caretEl.style.display = 'inline-block';
    typing = true;
    sound.startTyping();
    let n = 0;
    const speed = Math.max(12, 26 - full.length * 0.25);
    timer = setInterval(() => {
      n++;
      textEl.textContent = full.slice(0, n);
      if (n >= full.length){
        clearInterval(timer);
        typing = false;
        sound.stopTyping();
        caretEl.style.display = 'none';
      }
    }, speed);
  }
  function advance(){
    if (typing){
      clearInterval(timer);
      typing = false;
      sound.stopTyping();
      textEl.textContent = lines[idx];
      caretEl.style.display = 'none';
      return;
    }
    if (idx < lines.length - 1){ idx++; render(); }
    else { onComplete(); }
  }
  function back(){
    if (idx > 0){ idx--; render(); }
  }

  stageEl.addEventListener('click', advance);
  prevBtn.addEventListener('click', e => { e.stopPropagation(); back(); });
  nextBtn.addEventListener('click', e => { e.stopPropagation(); advance(); });

  document.addEventListener('keydown', e => {
    if (!screenEl.classList.contains('active')) return;
    if (e.code === 'Space' || e.code === 'Enter' || e.code === 'ArrowRight'){
      e.preventDefault(); advance();
    }
    if (e.code === 'ArrowLeft'){ e.preventDefault(); back(); }
  });

  return {
    start(){ idx = 0; buildDots(); render(); },
    stopTyping(){ sound.stopTyping(); }
  };
}

const prologueCutscene = createCutscene({
  screenEl: $('#screen-cutscene'),
  lines: PROLOGUE,
  onComplete: () => enterPhase(1)
});

const epilogueCutscene = createCutscene({
  screenEl: $('#screen-epilogue'),
  lines: EPILOGUE,
  onComplete: () => {
    sound.play('ending');
    showScreen('screen-thankyou');
  }
});


/* =================================================================
   PHASE BUILDER
   ================================================================= */
const phaseRoot  = $('#phaseRoot');
const phaseState = {};

function buildPhase(p){
  const sec = document.createElement('section');
  sec.className = 'screen phase-screen';
  sec.id = 'phase-' + p.id;

  const proceedLabel = (p.id < PHASES.length)
    ? 'Proceed to Phase ' + (p.id + 1)
    : 'Continue to Epilogue';

  sec.innerHTML = `
    <div class="phase-intro hidden">
      <div class="phase-intro-inner">
        <h1 class="phase-title"></h1>
        <p class="phase-subtitle"></p>
        <button class="btn-primary phase-enter">Enter Timeline</button>
      </div>
    </div>

    <header class="tl-header">
      <div class="brand"></div>
      <div class="tl-header-right">
        <button class="btn-ghost js-home">Home</button>
      </div>
    </header>

    <div class="map-wrap">
      <div class="map-stage">
        <div class="map-zoom">
          <div class="map-bg"><img alt="Map of the Tsar–Qing frontier"></div>
          <div class="label-layer"></div>
          <div class="node-layer"></div>
        </div>
      </div>

      <div class="map-controls">
        <button class="map-btn js-in"    title="Zoom in">+</button>
        <button class="map-btn js-out"   title="Zoom out">&minus;</button>
        <button class="map-btn js-reset" title="Reset view">&#8634;</button>
      </div>

      <div class="map-legend">
        <div class="legend-item">
          <span class="legend-shape legend-treaty"></span>
          <span>Treaty</span>
        </div>
        <div class="legend-item">
          <span class="legend-shape legend-battle"></span>
          <span>Battle</span>
        </div>
        <div class="legend-item">
          <span class="legend-shape legend-event"></span>
          <span>Event</span>
        </div>
      </div>

      <aside class="node-panel">
        <button class="panel-close" title="Close">&times;</button>
        <div class="panel-image"><img class="panel-img" alt="Event image"></div>
        <div class="panel-year"></div>
        <h3 class="panel-title"></h3>
        <p class="panel-body"></p>
      </aside>
    </div>

    <section class="phase-info">
      <h2 class="phase-info-title"></h2>
      <p class="phase-info-body"></p>
    </section>

    <footer class="tl-footer">
      <div class="tl-topline">
        <div class="year-badge"><span class="year-label"></span></div>
        <div class="tl-caption"></div>
      </div>
      <div class="tl-wrap">
        <div class="tl-lanes"></div>
        <div class="tl-ticks"></div>
        <div class="tl-track">
          <div class="tl-fill"></div>
          <div class="tl-handle"></div>
        </div>
        <div class="tl-playhead"></div>
      </div>
    </footer>

    <div class="phase-toast">
      <div class="phase-toast-inner">
        <p class="phase-toast-eyebrow">Timeline complete</p>
        <button class="phase-toast-btn"></button>
      </div>
    </div>
  `;

  sec.querySelector('.phase-title').textContent      = p.title;
  sec.querySelector('.phase-subtitle').textContent   = p.subtitle;
  sec.querySelector('.brand').textContent            = p.title + ' · ' + p.subtitle;
  sec.querySelector('.phase-info-title').textContent = p.title + ' · ' + p.subtitle;
  sec.querySelector('.phase-info-body').textContent  = p.info;
  sec.querySelector('.tl-caption').textContent       = p.yearStart + ' – ' + p.yearEnd;
  sec.querySelector('.map-bg img').src               = MAP_IMG;
  sec.querySelector('.phase-toast-btn').textContent  = proceedLabel;

  const mapWrap    = sec.querySelector('.map-wrap');
  const stageEl    = sec.querySelector('.map-stage');
  const zoomLayer  = sec.querySelector('.map-zoom');
  const labelLayer = sec.querySelector('.label-layer');
  const nodeLayer  = sec.querySelector('.node-layer');
  const panel      = sec.querySelector('.node-panel');
  const pYearEl    = sec.querySelector('.panel-year');
  const pTitleEl   = sec.querySelector('.panel-title');
  const pBodyEl    = sec.querySelector('.panel-body');
  const yearLabelEl= sec.querySelector('.year-label');
  const trackEl    = sec.querySelector('.tl-track');
  const fillEl     = sec.querySelector('.tl-fill');
  const handleEl   = sec.querySelector('.tl-handle');
  const lanesEl    = sec.querySelector('.tl-lanes');
  const ticksEl    = sec.querySelector('.tl-ticks');
  const playheadEl = sec.querySelector('.tl-playhead');
  const toastEl    = sec.querySelector('.phase-toast');
  const toastBtn   = sec.querySelector('.phase-toast-btn');
  const introEl    = sec.querySelector('.phase-intro');
  const imageWrap  = sec.querySelector('.panel-image');
  const imageEl    = sec.querySelector('.panel-img');

  MAP_LABELS.forEach(lb => {
    const el = document.createElement('div');
    el.className = 'map-label';
    el.textContent = lb.text;
    el.style.left = lb.x + '%';
    el.style.top  = lb.y + '%';
    el.style.setProperty('--sz', lb.size ?? 12);
    el.style.setProperty('--c',  lb.color || 'rgba(217,180,106,.45)');
    el.style.setProperty('--ls', lb.letter || '.28em');
    el.style.setProperty('--rot', (lb.rotate || 0) + 'deg');
    el.style.setProperty('--fs', lb.italic ? 'italic' : 'normal');
    labelLayer.appendChild(el);
  });

  /* ---- Nodes with type-aware shape ---- */
  const nodeEls = {};
  let currentEvent = null;

  p.events.forEach((ev, index) => {
    const type = ev.type || 'event';
    const btn = document.createElement('button');
    btn.className = 'node node-' + type + (ev.side === 'left' ? ' side-left' : '');
    btn.style.left = ev.x + '%';
    btn.style.top  = ev.y + '%';
    btn.style.animationDelay = Math.min(index * 0.06, 0.4) + 's';
    btn.dataset.id = ev.id;

    /* pulse ring (circular) + shaped dot + label */
    const pulse = document.createElement('span');
    pulse.className = 'node-pulse';
    btn.appendChild(pulse);

    const shape = document.createElement('span');
    shape.className = 'node-shape';
    btn.appendChild(shape);

    if (ev.label){
      const label = document.createElement('span');
      label.className = 'node-label';
      label.textContent = ev.label;
      btn.appendChild(label);
    }

    btn.addEventListener('click', e => {
      e.stopPropagation();
      sound.play('nodeClick');
      openPanel(ev);
    });

    nodeLayer.appendChild(btn);
    nodeEls[ev.id] = btn;
  });

  function openPanel(ev){
    currentEvent = ev;
    pYearEl.textContent  = (ev.start === ev.end) ? String(ev.start) : ev.start + ' – ' + ev.end;
    pTitleEl.textContent = ev.title;
    pBodyEl.textContent  = ev.body;

    if (ev.image){
      imageEl.src = ev.image;
      imageWrap.classList.add('show');
    } else {
      imageEl.removeAttribute('src');
      imageWrap.classList.remove('show');
    }

    panel.classList.add('open');
    Object.keys(nodeEls).forEach(id => nodeEls[id].classList.toggle('selected', id === ev.id));
  }

  sec.querySelector('.panel-close').addEventListener('click', () => {
    panel.classList.remove('open');
    currentEvent = null;
    Object.values(nodeEls).forEach(el => el.classList.remove('selected'));
  });

  /* ---- Timeline ---- */
  const range = Math.max(1, p.yearEnd - p.yearStart);
  const yearToPct = y => ((y - p.yearStart) / range) * 100;
  const ROW_H = 16;

  const tickStep = Math.max(1, Math.ceil((range / 6) / 5) * 5);
  for (let y = p.yearStart; y <= p.yearEnd; y += tickStep){
    const t = document.createElement('div');
    t.className = 'tl-tick';
    t.style.left = yearToPct(y) + '%';
    t.textContent = y;
    ticksEl.appendChild(t);
  }

  const rowEnds = [];
  const bars = [];

  p.events.slice().sort((a, b) => a.start - b.start).forEach(ev => {
    let row = 0;
    while (row < rowEnds.length && rowEnds[row] > ev.start) row++;
    rowEnds[row] = ev.end;

    const s = clamp(ev.start, p.yearStart, p.yearEnd);
    const e = clamp(ev.end,   p.yearStart, p.yearEnd);

    const bar = document.createElement('div');
    bar.className = 'tl-lane-bar';
    bar.style.left  = yearToPct(s) + '%';
    bar.style.width = Math.max(0.8, yearToPct(e) - yearToPct(s)) + '%';
    bar.style.top   = (row * ROW_H) + 'px';
    bar.dataset.id  = ev.id;
    bar.title = `${ev.label || ev.title} · ${ev.start}–${ev.end}`;
    lanesEl.appendChild(bar);
    bars.push({ ev, bar });
  });

  lanesEl.style.height = Math.max(1, rowEnds.length) * ROW_H + 'px';

  let currentYear = p.yearStart;
  let prevVisible = new Set();
  let soundArmed  = false;

  function setYear(y){
    currentYear = clamp(y, p.yearStart, p.yearEnd);
    const pct = yearToPct(currentYear);

    fillEl.style.width      = pct + '%';
    handleEl.style.left     = pct + '%';
    playheadEl.style.left   = pct + '%';
    yearLabelEl.textContent = Math.round(currentYear);

    const nowVisible = new Set();
    let latestVisible = null;

    p.events.forEach(ev => {
      const visible = currentYear >= ev.start && currentYear <= ev.end;
      if (visible) nowVisible.add(ev.id);
      nodeEls[ev.id].classList.toggle('visible', visible);
      if (visible && (!latestVisible || ev.start > latestVisible.start)) latestVisible = ev;
    });

    if (soundArmed){
      nowVisible.forEach(id => {
        if (!prevVisible.has(id)){
          const pitch = 0.95 + Math.random() * 0.10;
          sound.play('nodeAppear', { pitch });
        }
      });
      prevVisible.forEach(id => {
        if (!nowVisible.has(id)) sound.play('nodeVanish');
      });
    }
    prevVisible = nowVisible;

    p.events.forEach(ev => {
      nodeEls[ev.id].classList.toggle('current',
        !!latestVisible && ev.id === latestVisible.id);
    });

    bars.forEach(({ ev, bar }) => {
      bar.classList.toggle('active', currentYear >= ev.start && currentYear <= ev.end);
    });

    toastEl.classList.toggle('show', currentYear >= p.yearEnd);
  }

  function yearFromClientX(cx){
    const r = trackEl.getBoundingClientRect();
    const t = clamp((cx - r.left) / r.width, 0, 1);
    return p.yearStart + t * range;
  }

  /* ---- Idle auto-advance ---- */
  const IDLE_DELAY_MS          = 2200;
  const IDLE_SECONDS_PER_PHASE = 45;

  let idleTimeout = null;
  let idleRAF     = null;
  let idleLastT   = null;

  function stopIdle(){
    if (idleRAF != null){ cancelAnimationFrame(idleRAF); idleRAF = null; }
    idleLastT = null;
    playheadEl.classList.remove('idle');
  }
  function cancelIdle(){
    clearTimeout(idleTimeout);
    idleTimeout = null;
    stopIdle();
  }
  function scheduleIdle(){
    clearTimeout(idleTimeout);
    stopIdle();
    idleTimeout = setTimeout(startIdle, IDLE_DELAY_MS);
  }
  function startIdle(){
    if (!sec.classList.contains('active')) return;
    if (!soundArmed) return;
    if (currentYear >= p.yearEnd) return;
    if (idleRAF != null) return;
    idleLastT = null;
    playheadEl.classList.add('idle');
    idleRAF = requestAnimationFrame(idleStep);
  }
  function idleStep(t){
    if (!sec.classList.contains('active') || !soundArmed){ stopIdle(); return; }
    if (currentYear >= p.yearEnd){ stopIdle(); return; }
    if (idleLastT == null) idleLastT = t;
    const dt = Math.min(0.1, (t - idleLastT) / 1000);
    idleLastT = t;
    const next = currentYear + (range / IDLE_SECONDS_PER_PHASE) * dt;
    setYear(Math.min(next, p.yearEnd));
    if (currentYear >= p.yearEnd) stopIdle();
    else idleRAF = requestAnimationFrame(idleStep);
  }

  function onPointerDown(){
    if (!sec.classList.contains('active') || !soundArmed) return;
    cancelIdle();
  }
  function onPointerUp(){
    if (!sec.classList.contains('active') || !soundArmed) return;
    scheduleIdle();
  }
  function onKeyDownIdle(){
    if (!sec.classList.contains('active') || !soundArmed) return;
    scheduleIdle();
  }
  function onWheelIdle(){
    if (!sec.classList.contains('active') || !soundArmed) return;
    scheduleIdle();
  }

  document.addEventListener('pointerdown', onPointerDown, { passive: true });
  document.addEventListener('pointerup', onPointerUp, { passive: true });
  document.addEventListener('pointercancel', onPointerUp, { passive: true });
  document.addEventListener('keydown', onKeyDownIdle, { passive: true });
  document.addEventListener('wheel', onWheelIdle, { passive: true });

  /* ---- Timeline scrub ---- */
  let scrubbing = false;

  trackEl.addEventListener('pointerdown', e => {
    scrubbing = true;
    handleEl.classList.add('scrubbing');
    trackEl.setPointerCapture(e.pointerId);
    setYear(yearFromClientX(e.clientX));
    e.preventDefault();
  });
  trackEl.addEventListener('pointermove', e => {
    if (scrubbing) setYear(yearFromClientX(e.clientX));
  });
  trackEl.addEventListener('pointerup', () => {
    scrubbing = false;
    handleEl.classList.remove('scrubbing');
  });
  trackEl.addEventListener('pointercancel', () => {
    scrubbing = false;
    handleEl.classList.remove('scrubbing');
  });

  /* ---- Map cover fit + zoom + pan with clamping ---- */
  let scale = 1, tx = 0, ty = 0;
  let stageW = 1, stageH = 1;    /* set by fit() — displayed size at scale 1 */

  function applyTransform(){
    zoomLayer.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
  }

  /* Clamp pan so the map always fills the viewport — no empty space
     beyond the map's edges can be exposed. At scale 1 the exactly-
     fitted dimension is locked; the overflow dimension allows pan
     up to the overflow amount. */
  function clampPan(){
    const W = mapWrap.clientWidth;
    const H = mapWrap.clientHeight;
    if (!W || !H) return;
    const maxTx = Math.max(0, (stageW * scale - W) / 2);
    const maxTy = Math.max(0, (stageH * scale - H) / 2);
    tx = clamp(tx, -maxTx, maxTx);
    ty = clamp(ty, -maxTy, maxTy);
  }

  function fit(){
    const W = mapWrap.clientWidth;
    const H = mapWrap.clientHeight;
    if (!W || !H) return;

    let w, h;
    if (W / H > mapAspect){ w = W; h = W / mapAspect; }
    else { h = H; w = H * mapAspect; }

    stageW = w; stageH = h;
    stageEl.style.width  = w + 'px';
    stageEl.style.height = h + 'px';
    stageEl.style.setProperty('--u', (w / 1000) + 'px');
    clampPan();
    applyTransform();
  }

  function zoomAt(px, py, factor){
    const r = mapWrap.getBoundingClientRect();
    const cx = r.width  / 2;
    const cy = r.height / 2;
    const dx = px - cx;
    const dy = py - cy;
    const ns = clamp(scale * factor, 1, 6);   /* min 1 = never zoom out below start */
    const k  = ns / scale;
    tx = dx - k * (dx - tx);
    ty = dy - k * (dy - ty);
    scale = ns;
    clampPan();
    applyTransform();
  }

  mapWrap.addEventListener('wheel', e => {
    if (e.target.closest('.node-panel')) return;
    e.preventDefault();
    const r = mapWrap.getBoundingClientRect();
    zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * 0.0015));
  }, { passive: false });

  let panning = false;
  let lastX = 0, lastY = 0;

  mapWrap.addEventListener('pointerdown', e => {
    if (e.target.closest('.node'))         return;
    if (e.target.closest('.node-panel'))   return;
    if (e.target.closest('.map-controls')) return;
    if (e.target.closest('.phase-toast'))  return;

    panning = true;
    lastX = e.clientX;
    lastY = e.clientY;
    mapWrap.classList.add('grabbing');
    mapWrap.setPointerCapture(e.pointerId);
  });

  mapWrap.addEventListener('pointermove', e => {
    if (!panning) return;
    tx += e.clientX - lastX;
    ty += e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    clampPan();
    applyTransform();
  });

  function endPan(){
    panning = false;
    mapWrap.classList.remove('grabbing');
  }
  mapWrap.addEventListener('pointerup', endPan);
  mapWrap.addEventListener('pointercancel', endPan);

  sec.querySelector('.js-in').addEventListener('click', () => {
    const r = mapWrap.getBoundingClientRect();
    zoomAt(r.width / 2, r.height / 2, 1.35);
  });
  sec.querySelector('.js-out').addEventListener('click', () => {
    const r = mapWrap.getBoundingClientRect();
    zoomAt(r.width / 2, r.height / 2, 1 / 1.35);
  });
  sec.querySelector('.js-reset').addEventListener('click', () => {
    scale = 1; tx = 0; ty = 0;
    clampPan();
    applyTransform();
  });

  /* ---- Navigation ---- */
  sec.querySelector('.js-home').addEventListener('click', () => {
    cancelIdle();
    sound.play('startAll');
    showScreen('screen-start');
  });

  sec.querySelector('.phase-enter').addEventListener('click', () => {
    sound.play('timelineStart');
    introEl.classList.add('hidden');
    fit();
    soundArmed = true;
    scheduleIdle();
  });

  toastBtn.addEventListener('click', () => {
    cancelIdle();
    if (p.id < PHASES.length){
      sound.play('phaseAdvance');
      enterPhase(p.id + 1);
    } else {
      sound.play('epilogueStart');
      showScreen('screen-epilogue');
      epilogueCutscene.start();
    }
  });

  if (window.ResizeObserver){
    new ResizeObserver(fit).observe(mapWrap);
  }
  window.addEventListener('resize', fit);

  return {
    el: sec,
    fit,
    showIntro(){ introEl.classList.remove('hidden'); },
    reset(){
      cancelIdle();
      soundArmed = false;
      prevVisible = new Set();
      setYear(p.yearStart);
      scale = 1; tx = 0; ty = 0;
      applyTransform();
      panel.classList.remove('open');
      currentEvent = null;
      Object.values(nodeEls).forEach(el => el.classList.remove('selected'));
    }
  };
}

PHASES.forEach(p => {
  const st = buildPhase(p);
  phaseRoot.appendChild(st.el);
  phaseState[p.id] = st;
});

function enterPhase(id){
  const st = phaseState[id];
  if (!st) return;
  Object.values(phaseState).forEach(s => s.reset());
  $$('.screen').forEach(s => s.classList.remove('active'));
  st.el.classList.add('active');
  st.showIntro();
  st.fit();
}


/* =================================================================
   BOOT
   ================================================================= */
$('#btnStart').addEventListener('click', () => {
  sound.prime();
  sound.startAmbient();
  sound.play('startStory');
  showScreen('screen-cutscene');
  prologueCutscene.start();
});

$('#btnRestart').addEventListener('click', () => {
  closeBibliography();
  sound.stopTyping();
  sound.play('startAll');
  showScreen('screen-start');
});

window.addEventListener('load', () => {
  sound.prime();
  sound.play('startAll');
});

function handleFirstGestureStartAll(e){
  document.removeEventListener('pointerdown', handleFirstGestureStartAll, true);
  document.removeEventListener('keydown', handleFirstGestureStartAll, true);
  const startScreen = document.getElementById('screen-start');
  if (!startScreen || !startScreen.classList.contains('active')) return;
  if (e.target && e.target.closest && e.target.closest('#btnStart')) return;
  sound.prime();
  sound.play('startAll');
}
document.addEventListener('pointerdown', handleFirstGestureStartAll, true);
document.addEventListener('keydown', handleFirstGestureStartAll, true);