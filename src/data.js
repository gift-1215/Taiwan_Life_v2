const wildlife = (id, name, scientific, designation, fact, source, habits) => ({
  id, name, scientific, designation, fact, source,
  behaviors: habits.map(([key, title, note, stars], index) => ({ key, title, note: note ?? fact, stars: stars ?? index + 1 })),
});

export const ANIMALS = [
  wildlife('muntjac', '山羌', 'Muntiacus reevesi micrurus', '臺灣特有亞種', '山羌是臺灣體型最小的原生鹿。雄羌的短角下方有兩道深色紋路。清晨和黃昏是牠比較活躍的時候。', 'https://www.zoo.gov.taipei/News_Content.aspx?n=CC7DF0D6519201FD&s=D1FBB99533192CD5&sms=D5A439C2736D52BF', [
    ['walk', '林緣日常'], ['rest', '伏地小睡', '山羌在比較安靜的時段會伏下休息，耳朵仍能轉向附近的動靜。'],
    ['mark', '擦樹做記號', '山羌用眼睛前方的腺體在樹幹留下氣味。這些氣味能讓其他山羌知道有同類來過。'],
    ['drink', '池畔喝水', '山羌常在有水源的林緣活動。靠近水邊時，牠會停下腳步、低頭喝水。', 2],
  ]),
  wildlife('magpie', '臺灣藍鵲', 'Urocissa caerulea', '臺灣特有種', '黑色的頭、紅色的嘴與腳，加上一雙淡黃色眼睛。尾羽很長，末端有醒目的白斑。家族成員會一起照顧幼鳥。', 'https://www.taiwan.nps.gov.tw/home/zh-tw/eco-gallery/21330.html', [
    ['walk', '林間日常'], ['rest', '枝上歇息', '藍鵲用腳趾抓住樹枝歇息，收翅停棲時，尤其容易看見牠的白色長尾尖。'],
    ['fly', '展翅越過林冠', '臺灣藍鵲會用大幅振翅和短暫滑翔穿越林冠。家族成員一起飛時，有時會前後排成一列。'],
    ['squabble', '枝間拌嘴', '藍鵲會用響亮的叫聲、張翅和短距離追逐與同伴互動。', 2],
  ]),
  wildlife('salmon', '櫻花鉤吻鮭', 'Oncorhynchus masou formosanus', '臺灣特有亞種', '臺灣的櫻花鉤吻鮭終生留在高山淡水溪流。牠的背部偏青黑，肚子銀白，體側有一排深色橢圓斑。', 'https://www.taiwan.nps.gov.tw/home/zh-tw/eco-gallery/21309.html', [
    ['swim', '溪中巡游'],
    ['station', '迎流定點', '漂來的食物集中在水流中。鮭魚會朝向上游，用短促擺尾維持位置，水流較緩的石邊也能讓牠少花些力氣。'],
    ['feed', '迎流短衝', '溪水把水生昆蟲帶過鮭魚的停留處。牠們會短距離衝出來，攔截漂流的食物。'],
  ]),
  wildlife('frog', '臺北樹蛙', 'Zhangixalus taipeianus', '臺灣特有種', '這隻翠綠的樹蛙會在涼冷的冬季繁殖。腳趾末端像小吸盤，能攀住濕滑的葉面。', 'https://iesn.tfri.gov.tw/News_ContentFrogs.aspx?c4=%E6%A8%B9%E8%9B%99%E7%A7%91&n=7775&s=20102', [
    ['walk', '水畔枝葉'], ['rest', '伏在枝上', '臺北樹蛙平時行蹤隱密。伏在枝葉上時，翠綠的體色和周圍的植物相近。'],
    ['call', '鼓起喉嚨鳴叫', '繁殖季的雄蛙會在水域附近鳴叫求偶。喉嚨的鳴囊鼓起時，可以幫助聲音傳得更遠。'],
    ['splash', '枝頭躍入水中', '樹蛙會從水邊枝葉跳進池裡。游泳時，兩條後腿同時蹬水，接著收腿滑行。', 2],
    ['insect', '伸舌捕蟲', '飛蟲靠近時，樹蛙會迅速伸出舌頭捕捉牠。', 3],
  ]),
  wildlife('hare', '臺灣野兔', 'Lepus sinensis formosus', '臺灣特有亞種', '耳朵長、後腿有力，灰褐色的毛能融入草地。多在入夜後外出，白天會躲在植被或倒木間休息。', 'https://www.zoo.gov.taipei/News_Content.aspx?n=BD065B2FA7782989&s=762BDC6DE81502D9&sms=72544237BBE4C5F6', [
    ['walk', '草坡日常'], ['rest', '縮在草中', '野兔白天常在遮蔽物旁休息。伏低身子時，灰褐色的毛會融進枯草的顏色。'],
    ['groom', '抬爪洗臉', '野兔會用前爪梳理臉上的毛，清掉沾上的草屑和灰塵。'],
    ['shelter', '鑽進草坡淺穴', '臺灣野兔會利用草叢、低窪、岩縫或現成的洞穴躲藏。', 2],
  ]),
  wildlife('pangolin', '穿山甲', 'Manis pentadactyla', '臺灣原生動物', '鱗片一層層覆在背上，遇到威脅時會把頭和尾巴捲進身體。牠靠長舌舔食螞蟻和白蟻。', 'https://www.forest.gov.tw/0008047', [
    ['walk', '林地日常'], ['rest', '伏地休息', '穿山甲多在夜裡覓食，白天通常躲在洞穴裡休息。居住洞穴和尋找螞蟻的覓食洞穴有不同用途。'],
    ['dig', '挖開成熟蟻窩', '穿山甲靠嗅覺找到螞蟻和白蟻，再用有力的前爪扒開蟻窩，伸出長舌舔食。'],
    ['den', '挖掘土丘洞穴', '穿山甲會在土坡挖掘能躲藏的居住洞穴，並用前爪把土往外撥。', 2],
  ]),
  wildlife('civet', '白鼻心', 'Paguma larvata taivana', '臺灣特有亞種', '臉上有一條從額頭延伸到鼻尖的白線，尾巴細長。這是夜行的爬樹高手，也會吃成熟的果實。', 'https://www.taiwan.nps.gov.tw/home/zh-tw/eco-gallery/21329.html', [
    ['walk', '林下日常'], ['rest', '樹影下休息', '白鼻心主要在夜裡活動，白天常躲進中空倒木或岩洞。'],
    ['sniff', '抬頭嗅聞', '白鼻心愛吃成熟的果實。牠會隨著果實成熟的季節移動，也擅長爬上樹覓食。'],
    ['fruit', '吃下成熟榕果', '白鼻心會攀爬、在枝間取食成熟的雀榕等果實，也會尋找掉在地面的果子。', 3],
  ]),
  wildlife('leopardcat', '石虎', 'Prionailurus bengalensis', '臺灣原生動物', '石虎身上有深色斑點，眼內側有白色條紋，耳背也各有一塊白斑。牠需要安全相連的淺山環境。', 'https://www.forest.gov.tw/0008043', [
    ['walk', '林緣日常'], ['rest', '伏地歇息', '石虎白天常在有遮蔽的地方休息，入夜後也會沿著草地和林緣移動。'],
    ['stalk', '壓低身子觀察', '石虎獵食小型動物，尤其是鼠類。壓低身體能借草叢遮蔽自己，悄悄靠近獵物。'],
    ['hunt', '撲住鼠類', '石虎會伏低接近鼠類，趁牠還來不及逃走時向前撲。', 3],
  ]),
  wildlife('bear', '臺灣黑熊', 'Ursus thibetanus formosanus', '臺灣特有亞種', '圓耳朵、黑毛和胸前乳白色的 V 字是重要特徵。牠活動範圍很廣，也會在樹上覓食。', 'https://www.ysnp.gov.tw/StaticPage/Science', [
    ['walk', '山林日常'], ['rest', '坐下歇息', '黑熊在林中走動、覓食與休息。坐下時，胸前的乳白色 V 字更容易看清楚。'],
    ['stand', '起身嗅聞', '黑熊的嗅覺很靈敏。牠有時會用後腳站起來，抬高鼻子嗅聞周圍的氣味。'],
    ['honey', '取食蜂巢', '臺灣黑熊主要吃植物，也會尋找蜂巢取食蜂蜜。牠能攀樹，並會用爪和牙齒翻找蜂巢。', 3],
  ]),
  wildlife('turtle', '綠蠵龜', 'Chelonia mydas', '臺灣原生海洋動物', '綠蠵龜有一對長前鰭。成龜常在近岸海草床覓食，成熟母龜會回到適合的沙岸上岸產卵。', 'https://www.oca.gov.tw/ch/home.jsp?dataserno=202103170001&id=289&mcustomize=ocamaritime_view.jsp&parentpath=0%2C5', [
    ['swim', '淺海游水'],
    ['nest', '夜裡上岸產卵', '母龜常在夜晚上岸，用後鰭在高潮線以上挖卵洞，產卵後用沙覆蓋。'],
    ['hatch', '小海龜破殼', '幼龜孵化後會一同往上扒沙，從沙面冒出來。遊戲縮短了孵化時間。', 3],
    ['rush', '小海龜奔向海面', '剛出巢的小海龜會循著海面方向移動，再用前鰭游向外海。', 3],
  ]),
  wildlife('whale', '抹香鯨', 'Physeter macrocephalus', '臺灣原生海洋動物', '抹香鯨有巨大的方頭、低矮的背隆和寬大的尾葉。臺灣花東外海曾觀察到單獨成鯨及母子群。', 'https://www.fisheries.noaa.gov/species/sperm-whale', [
    ['swim', '外海巡游'],
    ['blow', '海面斜噴氣', '抹香鯨的噴氣孔偏在頭頂的左前側，浮上來時噴出的霧柱也往左前方傾斜。'],
    ['dive', '翻尾深潛', '開始深潛時，抹香鯨會抬起寬尾葉。牠會用回聲定位在深海尋找烏賊等食物。'],
  ]),
  wildlife('spoonbill', '黑面琵鷺', 'Platalea minor', '臺灣冬候鳥', '全身雪白，黑色裸露臉皮延伸至紅色雙眼後方，成鳥繁殖季帶有金黃色飾羽與胸帶。每年秋冬飛抵臺灣西南沿海潟湖度冬，常在淺水處左右掃動匙狀長嘴覓食。', 'https://www.bird.org.tw/publish/5681', [
    ['wade', '淺灘漫步'],
    ['sweep', '擺嘴掃水覓食', '黑面琵鷺會將扁平匙狀嘴微張伸入淺水左右來回掃動，靠觸覺夾起魚蝦後仰頭吞嚥。', 2],
    ['one-leg', '單腳獨立歇息', '在風勢平緩的淺灘上，黑面琵鷺常縮起一隻長腳貼在腹羽下，靜靜單腳站立休息。', 2],
    ['sleep', '埋首背羽睡覺', '度冬期間白天常成群歇息，會將長頸向後轉動，把黑嘴妥貼地藏進背羽裡熟睡。', 2],
    ['preen', '低頭理羽', '黑面琵鷺會彎曲長頸，用扁嘴細心梳理胸前金羽、側腹與翼羽，維持羽毛整潔。', 2],
    ['bathe', '淺水拍翅洗澡', '牠們會蹲入淺水中低頭沾水，快速拍動半張的雙翅濺起水花清洗羽毛，再起身甩水。', 3],
    ['stretch', '展翅伸懶腰', '歇息一段時間後，黑面琵鷺會高舉潔白寬闊的雙翼伸展筋骨、輕拍羽尖。', 3],
    ['fly', '展翼降臨潟湖', '飛行時長頸與黑腳會筆直前後伸展，以穩健振翅與滑翔分批降落在平靜的淺水潟湖。', 3],
  ]),
  wildlife('mudskipper', '彈塗魚', 'Periophthalmus modestus', '臺灣原生潮間帶魚類', '兩眼高高凸起在頭頂，強壯的胸鰭像小手臂一樣能在泥灘上撐著跳躍前進，是臺灣紅樹林與泥灘地常見的兩棲魚類。', 'https://taieol.tw/pages/29474/media', [
    ['hop', '泥灘撐跳'],
    ['rest', '泥面曬太陽', '退潮後彈塗魚會停在濕潤的泥灘上，靠皮膚與鰓室保水呼吸，凸出的雙眼隨時觀察四周。', 2],
    ['display', '豎起背鰭', '宣示領域或遇到鄰居時，彈塗魚會撐起身子並豎起背鰭展示。', 3],
  ]),
  wildlife('fiddlercrab', '招潮蟹', 'Tubuca arcuata', '臺灣原生潮間帶蟹類', '雄蟹擁有一隻極為醒目的巨大螯足，會站在泥灘洞口旁有節奏地揮舞，像是招喚潮水一般，也是求偶與宣示領域的信號。', 'https://taieol.tw/pages/126260', [
    ['scuttle', '泥灘橫行'],
    ['wave', '揮舞大螯', '雄性招潮蟹會在泥灘上高舉並節奏性地揮動大螯，吸引雌蟹並提醒鄰居保持距離。', 2],
    ['rest', '洞口警戒', '一有風吹草動，招潮蟹會停下腳步並豎起細長的眼柄觀察，隨時準備橫行退回泥洞。', 2],
  ]),
];

export const LAGOON_ANIMALS = new Set(['spoonbill', 'mudskipper', 'fiddlercrab']);

export const LITTER = [
  { id: 'cigarette', name: '菸蒂', weight: 3 },
  { id: 'striped', name: '紅白塑膠袋', weight: 3 },
  { id: 'bottle', name: '寶特瓶', weight: 3 },
  { id: 'cup', name: '手搖飲杯', weight: 2 },
  { id: 'mask', name: '拋棄式口罩', weight: 2 },
  { id: 'clear', name: '透明塑膠袋', weight: 2 },
  { id: 'can', name: '鋁罐', weight: 2 },
  { id: 'wrapper', name: '零食包裝', weight: 2 },
  { id: 'foam', name: '保麗龍碎塊', weight: 1 },
  { id: 'net', name: '廢棄漁網', weight: 1 },
  { id: 'slipper', name: '藍白拖鞋', weight: 1 },
];

export const getLitter = style => LITTER.find(item => item.id === style) ?? LITTER[1];

const tree = (id, name, scientific, fact, source) => ({ id, name, scientific, fact, source });
export const PLANTS = [
  tree('camphor', '樟樹', 'Cinnamomum camphora', '樹冠寬而濃密，葉片有光澤，從近葉基處可以看見三條明顯的葉脈。揉一揉會聞到樟腦香。', 'https://nativetree.forest.gov.tw/Tree/Info/ba6879a26e3e45ae8bdee46960f59719'),
  tree('cherry', '山櫻花', 'Prunus campanulata', '花朵像一串向下的小鐘，多為緋紅或深粉色。花蜜和後來結成的果實，都能成為鳥類的食物。', 'https://www.agriculture.taichung.gov.tw/12889/13447/13466/1338997'),
  tree('koelreuteria', '臺灣欒樹', 'Koelreuteria henryi', '由許多小葉組成羽狀複葉。秋季先開一整樹的黃色小花，接著長出粉紅到紅褐色的膨大蒴果。', 'https://www.mdares.gov.tw/theme_data.php?id=56&theme=plant'),
  tree('alpinia', '月桃', 'Alpinia zerumbet', '月桃的長葉兩側交錯，白色花朵成串下垂，花心有黃紅色紋路。是臺灣常見的原生草本。', 'https://kmweb.moa.gov.tw/theme_data.php?id=171&theme=plant_illustration'),
  tree('zanthoxylum', '食茱萸', 'Zanthoxylum ailanthoides', '枝幹有刺，一支葉柄上長著許多細長小葉。它的葉子是柑橘鳳蝶幼蟲的食物之一。', 'https://nativetree.forest.gov.tw/Tree/Info/9acb2d930d314dfea71af1ee426d8c72'),
  tree('elaeocarpus', '杜英', 'Elaeocarpus sylvestris', '常綠的葉叢中，常有幾片老葉先變紅。開花時，白色小花垂成一串，花瓣邊緣有細細的裂片。', 'https://south.npm.gov.tw/i-trees/PlantsData/Detail.aspx?number=C104751050'),
  tree('pittosporum', '臺灣海桐', 'Pittosporum pentandrum', '厚實的綠葉常聚在枝端，花小而呈淡色。沿海到低海拔地區都可能遇到它。', 'https://nativetree.forest.gov.tw/Tree/Info/ab2040fbffb444ea92e97b1c2766e4c8'),
  tree('lagerstroemia', '九芎', 'Lagerstroemia subcostata', '樹皮會成片剝落，露出平滑的淺色樹幹。夏天的白色小花有皺褶，像捏過的薄紙。', 'https://nativetree.forest.gov.tw/Tree/Info/537d727947db486b9412642bc677fe71'),
  tree('fig', '雀榕', 'Ficus superba var. japonica', '雀榕有開展的樹冠。成熟的小榕果會吸引白鼻心、鳥類和其他動物前來覓食。', 'https://pingtung.forest.gov.tw/all-news/0062079'),
  tree('oak', '青剛櫟', 'Quercus glauca', '常綠闊葉樹，葉片上端可見鋸齒。秋冬成熟的橡實是臺灣黑熊會取食的堅果。', 'https://theme.forest.gov.tw/forestplant/Info/000076'),
];

const area = (id, name, animal, style, plants, landmarks) => ({ id, name, animal, style, plants, landmarks });
export const HABITATS = [
  area('foothill', '淺山林緣', 'muntjac', 'meadow', ['camphor', 'cherry', 'alpinia', 'fig'], ['整片山櫻林', '砂岩大峭壁', '榕樹溪谷']),
  area('rain-tree', '欒樹林', 'magpie', 'canopy', ['koelreuteria', 'elaeocarpus', 'camphor', 'cherry'], ['杜英林帶', '欒樹雙層高台', '山櫻林谷']),
  area('rain-pool', '雨水池', 'frog', 'pond', ['alpinia', 'pittosporum', 'lagerstroemia', 'elaeocarpus'], ['海桐溪岸', '九芎濕地林', '連通淺水灣']),
  area('dune', '濱丘草地', 'hare', 'grass', ['pittosporum', 'alpinia', 'cherry', 'lagerstroemia'], ['月桃風坡', '雙峰沙丘', '長草藏身谷']),
  area('log-valley', '土坡谷', 'pangolin', 'valley', ['zanthoxylum', 'lagerstroemia', 'camphor', 'alpinia'], ['九芎谷林', '赤土洞穴崖', '土丘溪谷']),
  area('fern-ridge', '月桃林', 'civet', 'fruit', ['alpinia', 'fig', 'elaeocarpus', 'camphor'], ['雀榕大樹林', '果樹山頭', '雙層溪谷']),
  area('ridge', '石虎台地', 'leopardcat', 'ridge', ['lagerstroemia', 'pittosporum', 'elaeocarpus', 'zanthoxylum'], ['巨岩與海桐林緣', '西側層岩峭壁', '台地岩泉']),
  area('cloud-forest', '霧嶺山林', 'bear', 'mountain', ['oak', 'camphor', 'zanthoxylum', 'lagerstroemia'], ['樟樹登山林', '霧嶺第二山頭', '山頭雙泉林']),
  area('spring-creek', '高山溪谷', 'salmon', 'stream', ['oak', 'elaeocarpus', 'camphor', 'cherry'], ['杜英溪岸林', '峽谷巨石群', '山櫻深潭']),
  area('turtle-shore', '潮間沙灣', 'turtle', 'beach', ['pittosporum', 'alpinia', 'fig', 'camphor'], ['草沙交界長岸', '外伸弧形沙嘴', '雙灣沿岸林']),
  area('deep-water', '東部深水海溝', 'whale', 'ocean', [], ['深海藍流', '外海海溝', '交會湧升流']),
];

export const SPOONBILL_LAGOON = area('spoonbill-lagoon', '黑面琵鷺潟湖', null, 'lagoon', [], []);
// Roughly where each habitat stands on the map of Taiwan, shown with its name.
export const REGIONS = {
  'foothill': '臺中、南投的淺山',
  'rain-tree': '中央山脈東側山麓',
  'rain-pool': '南投的低海拔山區',
  'dune': '雲林、嘉義的海岸草地',
  'log-valley': '臺東的低山',
  'fern-ridge': '高雄、屏東的淺山',
  'ridge': '苗栗、臺中的淺山',
  'cloud-forest': '玉山一帶的山林',
  'spring-creek': '雪山山區的溪流',
  'turtle-shore': '蘭嶼的沙灘',
  'deep-water': '花蓮外海',
  'spoonbill-lagoon': '臺南的潟湖',
};
// Land kept free on purpose: it stays blank paper until a later update brings species here.
export const UNSURVEYED = [
  // `label` is a spot in the sea beside the land, so the name never covers the coast it belongs to.
  { id: 'north', name: '北海岸', longitude: 121.53, latitude: 25.17, label: [120.74, 25.14] },
  { id: 'south', name: '恆春半島', longitude: 120.80, latitude: 22.06, label: [121.24, 21.99] },
  { id: 'green-island', name: '綠島', longitude: 121.50, latitude: 22.69, label: [121.52, 22.42] },
];

// What each habitat is best at, so choosing the next one is a real choice. `effect` changes only that habitat.
export const TRAITS = {
  foothill: { tag: '樣樣平均', text: '樣樣平均，適合剛開始的調查員', effect: {} },
  'rain-tree': { tag: '愛心 +30%', text: '藍鵲一家熱鬧，每顆愛心多 30%', effect: { hearts: 130 } },
  'rain-pool': { tag: '生命力 +20%', text: '水邊草木長得快，生命力多 20%，還會打開潟湖', effect: { energy: 120 } },
  dune: { tag: '棲地省 20%', text: '砂地好整理，照顧棲地便宜 20%', effect: { land: 80 } },
  'log-valley': { tag: '動物省 20%', text: '土坡鬆軟、蟻窩多，照顧動物便宜 20%', effect: { care: 80 } },
  'fern-ridge': { tag: '愛心 +30%', text: '果樹引來更多動靜，每顆愛心多 30%', effect: { hearts: 130 } },
  ridge: { tag: '棲地省 20%', text: '淺山地勢平緩，照顧棲地便宜 20%', effect: { land: 80 } },
  'cloud-forest': { tag: '生命力 +20%', text: '森林最茂密，生命力多 20%，還會遇見紫斑蝶', effect: { energy: 120 } },
  'spring-creek': { tag: '生命力 +20%', text: '溪水帶來養分，生命力多 20%', effect: { energy: 120 } },
  'turtle-shore': { tag: '愛心 +30%', text: '小海龜一批批孵化，每顆愛心多 30%', effect: { hearts: 130 } },
  'deep-water': { tag: '棲地省 20%', text: '調查船熟悉這條航線，照顧棲地便宜 20%', effect: { land: 80 } },
};

export const getAnimal = id => ANIMALS.find(animal => animal.id === id);
export const getPlant = id => PLANTS.find(plant => plant.id === id);
export const getHabitat = id => id === SPOONBILL_LAGOON.id ? SPOONBILL_LAGOON : HABITATS.find(habitat => habitat.id === id);
export const getAnimalHabitat = id => LAGOON_ANIMALS.has(id) ? SPOONBILL_LAGOON : HABITATS.find(habitat => habitat.animal === id);
