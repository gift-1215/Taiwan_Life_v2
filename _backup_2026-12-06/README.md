# 咱的島嶼 · Taiwan Life

從海面復育出第一片陸地，觀察臺灣原生動植物。這一版可在手機和桌面瀏覽器遊玩。

1. 首次點選「復育山羌棲地」。生命力和觀察點數會自動累積，右上角可看到各自的每秒產量。動物頭上的愛心會在 12 秒後消失，點一下可領全島約 8 秒的觀察點數產量。
2. 底部的「棲地」用生命力升級，「動物」用觀察點數升級。資源足夠時對應按鈕會亮起。主畫面也能直接升級建議棲地，長按可連續升級。淺山林緣到 Lv.10 並累積 260 生命力，即可復育欒樹林。
3. Lv.10、Lv.50、Lv.100 時，棲地會出現整片林地、新峭壁、山頭或水岸等地景，並提高產量。Lv.100 之後仍能繼續升級。動物達到來訪等級時會發光登場，兩種資源的產量都會增加。
4. 拖曳可平移，雙指或滾輪可縮放。拉近時，視野中央的樹冠會逐漸淡去。相機可自由取景，也可點動物開始追蹤，拖曳時繞著牠轉動。
5. 拍立得約需 24 秒顯影。顯影完成會給觀察點數，並顯示可直接開啟相簿的提醒。進入相簿可看星級、動物和行為的觀察筆記。每種動物的每個行為只留一張照片，重拍會替換。總星數每滿 3 星，生命力產量永久增加 10%。
6. 清理海漂垃圾可以獲得生命力。霧嶺山林復育後，海上偶爾會飄來可以邀請紫斑蝶過境的瓶中信。
7. 臺北樹蛙的雨水池復育後，可在「棲地」另外復育黑面琵鷺潟湖。鳥群在潟湖覓食的 110 秒內，兩種資源產量各增加 25%。離場後需等 6 分鐘才能再邀請。

新版開始於空海面。舊版和新版各自保留存檔。離線收益最多累積 8 小時，照片列印在離開期間仍會進行。網站預覽和本機網址也各自保留進度，可在設定匯出及匯入新版備份。

高山溪谷在欒樹林之後開放。溪水從霧嶺山側流經櫻花鉤吻鮭的台地，經瀑布落進欒樹林，最後流入雨水池。雨水池開放後，臺北樹蛙會在池邊出現。東部深水海溝位於潮界線外側，升級會拉長潮界線並加強沿線的反光。島上每 12 分鐘走完一個日夜，物種的可見行為會隨時段和場景資源變化。

穿山甲會去挖成熟蟻窩，也會在土丘挖洞並進出。野兔利用草坡淺穴遮蔽，會撥開洞口的土和草。臺北樹蛙主要停在水邊的枝葉上，會跳入水中和捕捉飛蟲。爬到高處的臺灣黑熊、在草坡伏低的石虎和攀爬雀榕的白鼻心，也各自有覓食片段。遊戲的孵化、長巢和遷徙時間經過縮短，以便玩家觀察。

## 本機試玩

使用 Node.js 22.12 或以上版本。

```sh
npm ci
npm start
```

打開終端機顯示的網址。`npm run build` 會產生可以靜態部署的 `dist/`，包含瀏覽器離線快取。

```sh
npm test
npm run build
```

`tests/game.test.mjs` 檢查棲地進程、列印存檔、愛心的獎勵與時段。`tests/landscape.test.mjs` 檢查陸岸連通與地景變化。`tests/ecosystem.test.mjs` 檢查新行為的實際路線、拍攝時機、尾巴動作及白鼻心棲地可見度。`tests/roaming.test.mjs` 檢查避障路線、臺灣藍鵲起降、時段活動與山羌的腳蹄落點。`scripts/qa.mjs` 用 Playwright 測試觸控、快速升級、相機、捲動位置和不同螢幕尺寸。在本機預覽啟動後可執行 `node scripts/qa.mjs`。使用 `--marine` 可單獨驗證海洋棲地、棲地大升級和瓶中信。使用 `--new-portraits` 可重新渲染這次新增或調整的圖鑑圖像。如使用既有 Playwright 安裝，可用 `PLAYWRIGHT_MODULE` 指定模組路徑。

## 造型與棲地參考

以中文、英文、日文和韓文查詢角色資料後，選擇略放大頭眼、加厚輪廓、保留各物種剪影與標誌的方向。八種動物的軀幹與活動關節使用連續網格。圖鑑圖像由遊戲模型渲染。棲地的高低分界參考《森林小島》商店畫面中的台地與峭壁，島型和棲地配置為本作設計。[中文角色設計](https://www.gamenobility.com/ip-character-design-style/) · [英文臉部比例研究](https://journals.plos.org/plosone/article?id=10.1371%2Fjournal.pone.0058248) · [日文剪影設計訪談](https://www.nintendo.com/jp/topics/article/ac647e79-5fd1-11e7-8cda-063b7ac45a6d) · [韓文角色設計訪談](https://www.leagueoflegends.com/ko-kr/news/dev/champion-insights-smolder/) · [《森林小島》商店畫面](https://apps.apple.com/us/app/forest-island/id1581726035)

- 山羌沿林緣和池畔活動，保留額紋與短角。臺灣藍鵲在闊葉林枝間飛行與停棲，保留紅嘴、黑胸與長尾白尖。[臺北市立動物園山羌](https://www.zoo.gov.taipei/News_Content.aspx?n=CC7DF0D6519201FD&s=D1FBB99533192CD5&sms=D5A439C2736D52BF) · [國立臺灣博物館臺灣藍鵲](https://collections.culture.tw/Object?RNO=VE1BVjEzMDk%3D&SYSUID=13) · [藍鵲飛行實拍](https://ryanhotspot.blogspot.com/2012/06/taiwan-blue-magpie-urocissa-caerulea.html)
- 臺北樹蛙在靜水岸邊鳴叫。臺灣野兔到草地的天然凹處休息。穿山甲到土坡洞口活動，受驚會收頭並捲起尾巴。[林業試驗所臺北樹蛙](https://iesn.tfri.gov.tw/News_ContentFrogs.aspx?n=7774&s=20102&sms=12662) · [臺北市立動物園臺灣野兔](https://www.zoo.gov.taipei/News_Content.aspx?n=BD065B2FA7782989&s=762BDC6DE81502D9&sms=72544237BBE4C5F6) · [林業保育署穿山甲](https://www.forest.gov.tw/0008047)
- 白鼻心在果樹林下嗅聞。石虎在草地與灌叢交界伏低觀察。黑熊棲地種有會結橡實的青剛櫟。[陽明山國家公園白鼻心](https://www.ymsnp.gov.tw/ch/florafauna/mammals/387) · [林業保育署石虎](https://www.forest.gov.tw/0008043) · [玉山國家公園臺灣黑熊](https://www.ysnp.gov.tw/StaticPage/Science) · [林業保育署青剛櫟](https://theme.forest.gov.tw/forestplant/Info/000076)
- 綠蠵龜的產卵及稚龜入海參考海保署資料。抹香鯨的攝影行為取自浮出換氣與翻尾深潛，紫斑蝶則呈現飛出越冬山谷的群飛。 [海洋保育署綠蠵龜圖鑑](https://www.oca.gov.tw/ch/home.jsp?dataserno=202103170001&id=289&mcustomize=ocamaritime_view.jsp&parentpath=0%2C5) · [NOAA Fisheries 抹香鯨](https://www.fisheries.noaa.gov/species/sperm-whale) · [林業保育署紫斑蝶遷徙](https://www.forest.gov.tw/report/0000605)
- 樹蛙以雙後腿同步蹬水後滑行。穿山甲先收頭與前肢，再以尾巴遮住腹部。蝶群造型參考圓翅紫斑蝶，海岸潟湖則呈現黑面琵鷺的冬羽與淺水覓食。[蛙類游泳研究](https://pure.rug.nl/ws/portalfiles/portal/47101037/2005JExpBiolStamhuis.pdf) · [臺北市立動物園穿山甲](https://www.zoo.gov.taipei/News_Content.aspx?n=CC7DF0D6519201FD&s=442EFCA914E4F830&sms=D5A439C2736D52BF) · [林業保育署圓翅紫斑蝶](https://recreation.forest.gov.tw/forest/ra?typ=0&typ_id=0600003) · [國家公園黑面琵鷺圖鑑](https://www.taiwan.nps.gov.tw/home/zh-tw/eco-gallery/21684.html)
- 各物種的實拍與生態資料可從圖鑑開啟。原生植物造型參考樹冠、葉形、花和果實。[原生樹木資料庫](https://nativetree.forest.gov.tw/Tree) · [苗栗農改場臺灣欒樹](https://www.mdares.gov.tw/theme_data.php?id=56&theme=plant) · [故宮南院杜英](https://south.npm.gov.tw/i-trees/PlantsData/Detail.aspx?number=C104751050)
- 櫻花鉤吻鮭的銀白腹部、體側斑紋和高山溪流棲地參考國家公園資料。溪面流紋採用 Three.js Water2 範例的交錯相位做法；海岸浪花依沿岸距離推進，參考 ThreeJsSimpleOcean 的岸距貼圖方法。[櫻花鉤吻鮭圖鑑](https://www.taiwan.nps.gov.tw/home/zh-tw/eco-gallery/21309.html) · [Three.js Water2](https://github.com/mrdoob/three.js/blob/dev/examples/jsm/objects/Water2.js) · [ThreeJsSimpleOcean](https://github.com/sam-thewise/ThreeJsSimpleOcean)

修改 3D 模型後，可執行 `node scripts/qa.mjs --portraits` 重新產生原創圖鑑圖像。遊戲的時間、島層生長和動物活動尺度經過縮放，以適合放置玩法。

## 原生專案

`ios/` 與 `android/` 內保留第一版原生專案。本次交付為網站版本。網站定案後，可透過 `npm run mobile:sync` 執行下一次原生專案同步。
