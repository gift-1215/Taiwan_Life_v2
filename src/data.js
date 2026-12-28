const wildlife = (id, name, scientific, designation, fact, source, habits) => ({
  id, name, scientific, designation, fact, source,
  // `rare` 1–3: how much patience it takes to see.
  behaviors: habits.map(([key, title, note, rare], index) => ({ key, title, note: note ?? fact, rare: rare ?? (key === 'rest' ? 1 : Math.min(2, index + 1)) })),
});

export const ANIMALS = [
  wildlife('muntjac', '山羌', 'Muntiacus reevesi micrurus', '臺灣特有亞種', '山羌是臺灣體型最小的原生鹿。雄羌的短角下方有兩道深色紋路。清晨和黃昏是牠比較活躍的時候。', 'https://www.zoo.gov.taipei/News_Content.aspx?n=CC7DF0D6519201FD&s=D1FBB99533192CD5&sms=D5A439C2736D52BF', [
    ['walk', '林緣日常'], ['rest', '伏地小睡', '山羌在比較安靜的時段會伏下休息，耳朵仍能轉向附近的動靜。'],
    ['mark', '擦樹做記號', '山羌用眼睛前方的腺體在樹幹留下氣味。這些氣味能讓其他山羌知道有同類來過。'],
    ['drink', '池畔喝水', '山羌常在有水源的林緣活動。靠近水邊時，牠會停下腳步、低頭喝水。', 2],
  ]),
  wildlife('magpie', '臺灣藍鵲', 'Urocissa caerulea', '臺灣特有種', '黑色的頭、紅色的嘴與腳，加上一雙淡黃色眼睛。尾羽很長，末端有醒目的白斑。家族成員會一起照顧幼鳥。', 'https://www.taiwan.nps.gov.tw/home/zh-tw/eco-gallery/21330.html', [
    ['walk', '地面覓食', '藍鵲不只待在樹上，也常飛到地面跳著走，翻找昆蟲和掉落的果實。'], ['rest', '枝上歇息', '藍鵲用腳趾抓住樹枝歇息，收翅停棲時，尤其容易看見牠的白色長尾尖。'],
    ['fly', '展翅越過林冠', '臺灣藍鵲會用大幅振翅和短暫滑翔穿越林冠。家族成員一起飛時，常一隻接一隻排成一列，俗稱「長尾陣」。'],
    ['squabble', '同伴拌嘴', '藍鵲會用響亮的叫聲、張翅和短距離追逐與同伴互動。', 2],
  ]),
  wildlife('salmon', '櫻花鉤吻鮭', 'Oncorhynchus masou formosanus', '臺灣特有亞種', '臺灣的櫻花鉤吻鮭終生留在高山淡水溪流。牠的背部偏青黑，肚子銀白，體側有一排深色橢圓斑。', 'https://www.taiwan.nps.gov.tw/home/zh-tw/eco-gallery/21309.html', [
    ['swim', '溪中巡游'],
    ['station', '迎流定點', '漂來的食物集中在水流中。鮭魚會朝向上游，用短促擺尾維持位置，水流較緩的石邊也能讓牠少花些力氣。'],
    ['feed', '迎流短衝', '溪水把水生昆蟲帶過鮭魚的停留處。牠們會短距離衝出來，攔截漂流的食物。'],
  ]),
  wildlife('frog', '臺北樹蛙', 'Zhangixalus taipeianus', '臺灣特有種', '這隻翠綠的樹蛙會在涼冷的冬季繁殖。腳趾末端像小吸盤，能攀住濕滑的葉面。', 'https://iesn.tfri.gov.tw/News_ContentFrogs.aspx?c4=%E6%A8%B9%E8%9B%99%E7%A7%91&n=7775&s=20102', [
    ['walk', '水畔走動'], ['rest', '伏著不動', '臺北樹蛙平時行蹤隱密。伏在草葉間時，翠綠的體色和周圍的植物相近。'],
    ['call', '鼓起喉嚨鳴叫', '繁殖季的雄蛙會在水域附近鳴叫求偶。喉嚨的鳴囊鼓起時，可以幫助聲音傳得更遠。'],
    ['splash', '躍入水中', '樹蛙會從水邊跳進池裡。游泳時，兩條後腿同時蹬水，接著收腿滑行。', 2],
    ['insect', '伸舌捕蟲', '飛蟲靠近時，樹蛙會迅速伸出舌頭捕捉牠。', 3],
  ]),
  wildlife('hare', '臺灣野兔', 'Lepus sinensis formosus', '臺灣特有亞種', '耳朵長、後腿有力，灰褐色的毛能融入草地。多在入夜後外出，白天會躲在植被或倒木間休息。', 'https://www.zoo.gov.taipei/News_Content.aspx?n=BD065B2FA7782989&s=762BDC6DE81502D9&sms=72544237BBE4C5F6', [
    ['walk', '草坡日常'], ['rest', '縮在草中', '野兔白天常在遮蔽物旁休息。伏低身子時，灰褐色的毛會融進枯草的顏色。'],
    ['groom', '抬爪洗臉', '野兔會用前爪梳理臉上的毛，清掉沾上的草屑和灰塵。'],
    ['shelter', '躲進草叢淺窩', '臺灣野兔會利用草叢、低窪、岩縫或現成的洞穴躲藏。', 2],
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
  wildlife('macaque', '臺灣獼猴', 'Macaca cyclopis', '臺灣特有種', '臺灣獼猴是臺灣唯一的原生猴子，白天活動，由母猴和小猴組成的家族是猴群的核心。牠們住在海拔三千公尺以下的森林，主要吃果實，吃下的種子會跟著糞便散播到別處。', 'https://ndltd.ncl.edu.tw/handle/sg3jfr', [
    ['walk', '林間日常'], ['rest', '坐著歇息', '獼猴白天活動，走走停停。休息時常挺直上身坐著，兩手空出來抓癢或吃東西。'],
    ['fruit', '捧著果實吃', '獼猴的食物以果實為主。吃下的種子會跟著糞便落到別處，替森林播種。'],
    ['groom', '互相理毛', '獼猴會翻開同伴的毛，挑掉皮屑和小蟲。理毛也能讓家族成員更親近。', 3],
    ['climb', '爬上珊瑚礁岩', '高雄壽山是一座珊瑚礁石灰岩構成的山。這裡的獼猴常在岩石上走動、張望。', 2],
  ]),
  wildlife('sika', '臺灣梅花鹿', 'Cervus nippon taiouanus', '臺灣特有亞種', '梅花鹿的毛是栗紅色，身上有一排排白色斑點。野外的族群大約在 1969 年消失，1984 年起在墾丁復育，1994 年第一次放回野外。', 'https://tdr.lib.ntu.edu.tw/handle/123456789/55576', [
    ['walk', '草坡日常'], ['graze', '低頭吃草', '梅花鹿吃草和嫩葉。低頭時，耳朵還是會轉來轉去留意周圍。'],
    ['rest', '伏在草地', '梅花鹿會收起四肢伏在草地上休息，一邊把先前吃下的草反芻再嚼一次。'],
    ['rub', '用角磨樹幹', '公鹿會用角磨擦樹幹。樹皮上留下的痕跡，是研究人員尋找牠們的線索。', 2],
    ['alert', '抬頭警戒', '發現動靜時，梅花鹿會停下來抬高頭，尾巴豎起露出白色的毛，隨時準備跑開。', 2],
  ]),
  wildlife('boar', '臺灣野豬', 'Sus scrofa taivanus', '臺灣特有亞種', '野豬有長長的鼻子和一對小獠牙，背上長著硬鬃毛。牠會用鼻子翻開泥土，找地下的根莖和小蟲，低海拔到中海拔的山區都有牠的蹤跡。', 'https://tdr.lib.ntu.edu.tw/handle/123456789/621', [
    ['walk', '林下日常'], ['root', '用鼻子翻土', '野豬的鼻子又硬又靈敏，能一邊拱開泥土一邊聞出食物在哪裡。翻過的地面會留下明顯的痕跡。'],
    ['rest', '伏地休息', '吃飽以後，野豬會找個隱密的地方伏下來休息。'],
    ['mud', '泥漿裡打滾', '野豬會在泥水裡打滾。乾掉的泥巴能幫牠降溫，也能擋住蚊蟲。', 3],
  ]),
  wildlife('serow', '臺灣野山羊', 'Capricornis swinhoei', '臺灣特有種', '臺灣野山羊是臺灣唯一的野生牛科動物，公羊和母羊都有一對終生不換的短角。蹄子能張開抓住岩石，所以很會爬峭壁，平常多半獨自活動。', 'https://conservation.forest.gov.tw/File.aspx?fno=65405', [
    ['walk', '岩壁邊日常'], ['graze', '低頭吃葉', '野山羊吃樹葉、嫩芽和草，常在陡坡和岩壁邊找食物。'],
    ['climb', '站上大理石岩', '野山羊的蹄子能張開，抓穩岩石表面。站在高處，四周的動靜都看得清楚。', 2],
    ['rest', '伏地歇息', '野山羊多半獨來獨往，會挑視野好又安靜的地方伏下來反芻。'],
    ['mark', '用腺體做記號', '野山羊的眼睛下方有腺體。牠會把分泌物抹在岩石或枝幹上，告訴別的山羊這裡有主人。', 2],
  ]),
  wildlife('squirrel', '白面鼯鼠', 'Petaurista lena', '臺灣特有種', '白面鼯鼠有白色的臉和肚子，背部是紅褐色。牠白天睡在樹洞裡，晚上出來吃嫩葉、嫩芽和果實。張開前後腳之間的飛膜，可以滑翔五十公尺以上。', 'https://taieol.tw/pages/239159', [
    ['walk', '霧林日常'], ['nibble', '捧著嫩葉吃', '白面鼯鼠用前腳捧著食物吃。嫩葉、嫩芽和果實都在牠的菜單上。'],
    ['climb', '爬上樹幹', '滑翔只能由高往低，所以鼯鼠落地以後會先爬上另一棵樹。', 2],
    ['glide', '張開飛膜滑翔', '飛膜連著前腳和後腳。張開以後像一張風箏，長尾巴負責保持平衡。', 3],
    ['rest', '貼著樹幹睡覺', '白面鼯鼠是夜行動物，白天在樹上休息，野外多半躲在樹洞裡。', 2],
  ]),
  wildlife('sambar', '臺灣水鹿', 'Rusa unicolor swinhoii', '臺灣特有亞種', '臺灣水鹿是臺灣體型最大的原生草食動物，很喜歡靠近水源，也愛泡泥水。清晨是牠最活躍的時候，公鹿每年春天會長出新的角。', 'https://conservation.forest.gov.tw/File.aspx?fno=61737', [
    ['walk', '高山草坡日常'], ['graze', '低頭吃箭竹', '玉山箭竹草坡是水鹿重要的食物來源。牠們通常不到五隻一起活動。'],
    ['drink', '池邊喝水', '水鹿喜歡靠近水源，高山上的水池邊常能找到牠的腳印。', 2],
    ['mud', '泡泥水浴', '水鹿會在水池邊的泥地翻滾。泥水能幫牠降溫，也能擋住蚊蟲。', 3],
    ['rest', '伏地反芻', '水鹿伏下來的時候，嘴巴還是動個不停。牠正在把先前吃下的草再嚼一次。'],
  ]),
  wildlife('marten', '黃喉貂', 'Martes flavigula chrysospila', '臺灣特有亞種', '黃喉貂的喉嚨和胸口是鮮黃色，頭、腳和尾巴是深褐色。牠們會成群合作，連比自己大得多的山羌都能獵捕，所以有「羌仔虎」的稱號。塔塔加是最容易遇見牠的地方。', 'https://www.taiwannews.com.tw/zh/news/6013375', [
    ['walk', '蹦跳前進'], ['track', '低頭追蹤氣味', '黃喉貂一天能走七到二十八公里。牠會低頭嗅聞地面，跟著氣味尋找獵物。'],
    ['look', '立起來張望', '黃喉貂會用後腳站起來，越過箭竹看清楚遠處的動靜。', 2],
    ['chase', '成群追逐', '黃喉貂常兩三隻一起行動，互相追逐，也一起追捕獵物。', 3],
    ['rest', '趴著歇息', '黃喉貂多半在白天活動，跑累了會趴下來休息一會兒。'],
  ]),
  wildlife('dolphin', '臺灣白海豚', 'Sousa chinensis taiwanensis', '臺灣特有亞種', '臺灣白海豚只住在西海岸，離岸大約五公里以內、水深不到二十公尺的淺海。小時候是深灰色，長大才慢慢變成粉白色。目前不到一百隻。', 'https://www.thenewslens.com/article/252936', [
    ['swim', '淺海巡游'], ['leap', '躍出海面', '白海豚有時會整隻躍出水面，再濺起大片水花落下。', 2],
    ['spy', '探頭看海面', '白海豚會把頭直直伸出水面，看看周圍的情況。這個動作叫作浮窺。', 3],
    ['calf', '帶著小海豚', '小海豚一身深灰色，會緊跟在媽媽旁邊游，省下不少力氣。', 3],
  ]),
  wildlife('bat', '臺灣狐蝠', 'Pteropus dasymallus formosus', '臺灣特有亞種', '臺灣狐蝠是臺灣最大的蝙蝠，脖子有一圈金黃色的毛。牠不靠回聲找路，靠的是大眼睛和鼻子。綠島是牠原本的家，龜山島和花蓮也有，全部估計只有一百多隻。', 'https://conservation.forest.gov.tw/File.aspx?fno=83065', [
    ['rest', '倒掛歇息', '狐蝠白天倒掛在樹上，用翼膜把自己包起來，像披著一件斗篷。'],
    ['stretch', '展開翼膜', '醒來以後，狐蝠會張開翅膀伸展，舔一舔翼膜，把它整理乾淨。', 2],
    ['feed', '取食榕果', '榕果是狐蝠很重要的食物。牠吸走果汁，把種子帶到別處，幫森林播種。', 2],
    ['fly', '黃昏起飛', '天色變暗以後，狐蝠才離開樹枝，在樹林間來回飛行找食物。', 3],
  ]),
  wildlife('pheasant', '黑長尾雉', 'Syrmaticus mikado', '臺灣特有種', '黑長尾雉又叫帝雉，公鳥全身藍黑色，尾羽上有一道道白色橫紋，眼睛周圍是紅色。牠住在海拔一千六百到三千三百公尺的森林底層，起霧的時候特別容易遇見。', 'https://catalog.digitalarchives.tw/item/00/5c/67/36.html', [
    ['walk', '霧中漫步'], ['peck', '撥土找食', '帝雉在地面找食物，一邊走一邊用腳撥開落葉，啄食嫩葉、果實和小蟲。'],
    ['rest', '靜靜歇息', '感覺安全的時候，帝雉會停下來理羽或閉眼休息。', 2],
    ['fly', '短距離飛行', '帝雉平常用走的，受到驚擾或要越過溪谷時才會拍翅飛起。', 3],
  ]),
  wildlife('barbet', '五色鳥', 'Psilopogon nuchalis', '臺灣特有種', '五色鳥身上有綠、藍、黃、紅、黑五種顏色。牠幾乎不下到地面，總是待在樹上，會用厚實的嘴在樹幹上鑿洞築巢。叫聲「郭、郭、郭」，很像敲木魚。', 'https://nbrp.sinica.edu.tw/uploads/ckeditor/attachments/1202/%E4%BA%94%E8%89%B2%E9%B3%A5.pdf', [
    ['call', '樹梢敲木魚', '五色鳥鳴叫時喉嚨會一鼓一鼓，叫聲像廟裡敲木魚，常常聽得到卻找不到牠。', 2],
    ['fruit', '啄食果實', '五色鳥愛吃榕果之類的小果實，也會抓昆蟲餵幼鳥。'], ['rest', '收翅歇息', '身上的綠色和樹葉很接近。停著不動的時候，很難發現牠。'],
    ['fly', '樹冠間穿梭', '五色鳥的翅膀不大，拍得很快，常直直飛過兩棵樹之間。', 2],
  ]),
  wildlife('eagle', '大冠鷲', 'Spilornis cheela hoya', '臺灣特有亞種', '大冠鷲又叫蛇鵰，主要吃蛇。牠會趁著上升氣流盤旋，兩翼微微上揚成淺淺的 V 字，翅膀下方有一條明顯的白帶。一窩只生一顆蛋。', 'https://www.nmns.edu.tw/scienceimages/no6/9d31ebe9-ff3b-11eb-a9e7-47209e113cf8/', [
    ['soar', '乘著氣流盤旋', '天氣晴朗、地面變暖以後，大冠鷲會隨著上升氣流盤旋，幾乎不用拍翅。'],
    ['perch', '停棲守望', '大冠鷲會停在高處，盯著地面找蛇。黃色的眼睛和嘴基很醒目。', 2],
    ['stretch', '展翅整理', '停棲時，大冠鷲會張開翅膀伸展，順便曬太陽、整理羽毛。', 3],
  ]),
];

// Birds belong to no habitat: they fly all over the island. What brings them here is in birds.js.
// Neighbours that move in together with a habitat's main animal.
export const COMPANIONS = { mudskipper: 'spoonbill-lagoon', fiddlercrab: 'spoonbill-lagoon' };
// When each animal is out and about. A well-framed photograph taken then earns the third star.
const daylight = ['day', 'dawn', 'dusk'], twilight = ['dawn', 'dusk'], dark = ['night', 'dusk', 'dawn'];
export const ACTIVE = {
  muntjac: twilight, hare: dark, macaque: ['day'], civet: ['night'], sika: twilight, pangolin: ['night'], boar: dark, serow: twilight, squirrel: ['night'], frog: ['night', 'dusk'], leopardcat: dark, salmon: ['day'], sambar: ['dawn', 'night'], marten: ['day'], bear: ['day'],
  dolphin: ['day'], bat: ['night', 'dusk'], turtle: ['night', 'dusk'], whale: ['day'], spoonbill: twilight, mudskipper: ['day'], fiddlercrab: ['day'], magpie: daylight, barbet: ['day', 'dawn'], eagle: ['day'], pheasant: twilight,
};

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
  tree('mangrove', '海茄苳', 'Avicennia marina', '海茄苳是紅樹林的一員，長在會漲退潮的泥灘上，是臺灣西南沿海最常見的紅樹林植物。落葉變成碎屑，養活許多魚蝦蟹。', 'https://www.forest.gov.tw/MagazineFile/5245'),
  tree('treefern', '筆筒樹', 'Cyathea lepifera', '長得像樹的大型蕨類，可以長到十公尺高。老葉掉落後，樹幹上會留下一個個橢圓形的葉痕。', 'https://kmweb.moa.gov.tw/subject/subject.php?id=16987'),
  tree('cypress', '紅檜', 'Chamaecyparis formosensis', '臺灣特有的大樹，和臺灣扁柏合稱檜木。它們長在雲霧繚繞的中高海拔山區，木材帶有特別的香氣。', 'https://www.forest.gov.tw/MagazineFile/6822'),
  tree('fir', '臺灣冷杉', 'Abies kawakamii', '長在高山上的針葉樹，常和玉山箭竹草坡相鄰，是臺灣亞高山最有代表性的森林。', 'https://www.nps.gov.tw/filesys/dl/type3/142/2270_5a20b834e9076e5afda939b68fc820af.pdf'),
  tree('cane', '玉山箭竹', 'Yushania niitakayamensis', '高山草坡的主角。長在空曠處的只有膝蓋高，長在針葉林裡的卻能超過四公尺。', 'https://www.nps.gov.tw/filesys/dl/type3/81/286_609a06e74491779ae9245ed3f7d9d993.pdf'),
  tree('bischofia', '茄苳', 'Bischofia javanica', '一支葉柄上長三片小葉。樹冠又寬又密，長得快也活得久，許多村子的老樹公就是茄苳。成串的褐色小果是鳥的食物。', 'https://kmweb.moa.gov.tw/subject/subject.php?id=16998'),
  tree('raspberry', '玉山懸鉤子', 'Rubus rolfei', '貼著地面蔓延的小灌木，莖節碰到土就會生根。開白色小花，結橙紅色的果子，長在一千八百公尺以上的山地。', 'https://www.future.url.tw/plant/view/238'),
];

const area = (id, name, animal, plants, landmarks, region, trait, where) => ({ id, name, animal, plants, landmarks, region, trait, where });
// In the order they are found: round the lowlands of the west and south, up the east coast, into the mountains and
// out to sea. New homes can simply be added to the end.
export const HABITATS = [
  area('foothill', '淺山林緣', 'muntjac', ['camphor', 'cherry', 'alpinia', 'fig'], ['整片山櫻林', '砂岩巨石', '榕樹濃蔭'], '臺中、南投的淺山', ['樣樣平均', '樣樣平均，適合剛開始的調查員', {}]),
  area('dune', '濱丘草地', 'hare', ['pittosporum', 'alpinia'], ['月桃風坡', '長草藏身處', '林投防風帶'], '雲林的海岸草地', ['照顧棲地便宜 20%', '砂地好整理，種草種樹都省力', { land: 80 }]),
  area('spoonbill-lagoon', '黑面琵鷺潟湖', 'spoonbill', ['mangrove', 'pittosporum'], ['海茄苳新林', '蘆葦岸', '紅樹林水道'], '臺南的潟湖', ['觀察點數 +30%', '琵鷺成群覓食，收愛心得到的點數更多', { hearts: 130 }]),
  area('coral', '礁岩猴林', 'macaque', ['fig', 'camphor'], ['雀榕大樹', '珊瑚礁岩群', '刺竹林'], '高雄的珊瑚礁山', ['動物省 20%', '果樹多、不愁吃，照顧動物便宜 20%', { care: 80 }]),
  area('fern-ridge', '月桃林', 'civet', ['alpinia', 'fig', 'elaeocarpus', 'camphor'], ['雀榕大樹林', '漿果叢', '杜英山坡'], '高雄、屏東的淺山', ['生命力 +20%', '果樹茂密，生命力多 20%，還會遇見紫斑蝶', { energy: 120 }]),
  area('cape', '恆春草坡', 'sika', ['pittosporum'], ['林投坡', '珊瑚礁台', '疏林草原'], '恆春半島的草坡', ['觀察點數 +30%', '鹿群親人又好拍，收愛心得到的點數更多', { hearts: 130 }]),
  area('log-valley', '土坡谷', 'pangolin', ['zanthoxylum', 'lagerstroemia', 'camphor', 'alpinia'], ['九芎谷林', '赤土洞穴', '竹林谷'], '臺東的低山', ['動物省 20%', '土坡鬆軟、蟻窩多，照顧動物便宜 20%', { care: 80 }]),
  area('rift', '縱谷林緣', 'boar', ['koelreuteria', 'camphor'], ['欒樹花帶', '河谷巨石', '竹叢'], '花東縱谷', ['照顧棲地便宜 20%', '野豬會幫忙翻土，種草種樹都省力', { land: 80 }]),
  area('gorge', '大理石峽谷', 'serow', ['oak', 'zanthoxylum'], ['大理石岩階', '青剛櫟岩壁', '白石塔群'], '太魯閣的峽谷', ['生命力 +20%', '溪谷濕潤，生命力多 20%', { energy: 120 }]),
  area('mist', '檜木霧林', 'squirrel', ['cypress', 'treefern'], ['紅檜新林', '筆筒樹谷', '霧中巨石'], '宜蘭的雲霧森林', ['觀察點數 +30%', '夜裡熱鬧，收愛心得到的點數更多', { hearts: 130 }]),
  area('rain-pool', '雨水池', 'frog', ['alpinia', 'treefern', 'pittosporum', 'lagerstroemia'], ['海桐水岸', '九芎濕地林', '筆筒樹蔭'], '臺北近郊的低山', ['生命力 +20%', '水邊草木長得快，生命力多 20%', { energy: 120 }]),
  area('ridge', '石虎台地', 'leopardcat', ['lagerstroemia', 'pittosporum', 'elaeocarpus', 'zanthoxylum'], ['海桐林緣', '巨岩台', '杜英林'], '苗栗的淺山', ['照顧棲地便宜 20%', '淺山地勢平緩，種草種樹都省力', { land: 80 }]),
  area('spring-creek', '高山溪谷', 'salmon', ['oak', 'elaeocarpus', 'fir', 'cherry'], ['杜英溪岸林', '峽谷巨石群', '山櫻深潭'], '雪山山區的溪流', ['生命力 +20%', '溪水帶來養分，生命力多 20%', { energy: 120 }]),
  area('alpine', '箭竹高草原', 'sambar', ['cane', 'fir'], ['冷杉林', '高山巨石', '百合花坡'], '合歡、能高一帶的高山', ['動物省 20%', '箭竹鮮嫩，照顧動物便宜 20%', { care: 80 }]),
  area('saddle', '塔塔加鞍部', 'marten', ['fir', 'cane', 'oak'], ['鐵杉林', '倒木坡', '鞍部巨石'], '玉山西側的鞍部', ['觀察點數 +30%', '黃喉貂活潑愛玩，收愛心得到的點數更多', { hearts: 130 }]),
  area('cloud-forest', '霧嶺山林', 'bear', ['oak', 'cypress', 'camphor', 'zanthoxylum'], ['樟樹山林', '黑熊巨石', '櫟樹結實'], '玉山東側的深山', ['生命力 +20%', '森林最茂密，生命力多 20%', { energy: 120 }]),
  area('estuary', '河口淺海', 'dolphin', [], ['魚群回來', '清澈海灣', '母子海域'], '苗栗到嘉義的淺海', ['照顧棲地便宜 20%', '漁船讓出航道，海域容易恢復', { land: 80 }], 'sea'),
  area('grove', '綠島榕林', 'bat', ['fig'], ['雀榕結果', '林投海岸', '百年榕林'], '綠島', ['動物省 20%', '榕果結不完，照顧動物便宜 20%', { care: 80 }]),
  area('turtle-shore', '潮間沙灣', 'turtle', ['pittosporum'], ['林投沙岸', '珊瑚礁岸', '沙灣海岸林'], '蘭嶼的沙灘', ['觀察點數 +30%', '小海龜一批批孵化，收愛心得到的點數更多', { hearts: 130 }]),
  area('deep-water', '東部深海', 'whale', [], ['深海藍流', '外海海溝', '交會湧升流'], '花蓮外海', ['生命力 +20%', '湧升流帶來養分，生命力多 20%', { energy: 120 }], 'sea'),
];
export const isSea = id => HABITATS.find(habitat => habitat.id === id)?.where === 'sea';

export const getAnimal = id => ANIMALS.find(animal => animal.id === id);
export const getPlant = id => PLANTS.find(plant => plant.id === id);
export const getHabitat = id => HABITATS.find(habitat => habitat.id === id);
// The habitat an animal lives in; birds that roam the island have none.
export const getAnimalHabitat = id => HABITATS.find(habitat => habitat.animal === id) ?? (COMPANIONS[id] ? getHabitat(COMPANIONS[id]) : undefined);
