# 咱的島嶼 · Taiwan Life

你是剛到任的生態調查員。整座臺灣島都藏在雲霧裡。把原生動物的家一個個找回來，雲霧就會散開，牠們也會跟著回來。這一版以手機直拿為主，桌面瀏覽器也能玩。

## 怎麼玩

1. **找回**：一次只有一個，順序固定，每次都接著已經散開的地方往外走。需要調查員等級和生命力。下一個家的雲比較薄，看得到動物的影子。
2. **移動**：地圖是橫的，從西海岸看過去，北在左、南在右。左右滑就能沿著島走；「全島」會打開直的臺灣地圖，點一個地方就能過去。
3. **照顧**：生命力照顧棲地，觀察點數照顧動物。棲地在 Lv.10、25、50 長出地景和新植物，之後每五到十級再多一些草木；動物在 Lv.6、12、18、24 會多來一隻。
4. **拍照**：點動物就能跟著牠，取景框變綠再按快門。拍到就有一顆星，構圖剛好兩顆，又是牠活躍的時段就有三顆。兩種動物一起入鏡會多一張同框照。
5. **觀察筆記**：每種動物五題。第一次答錯會標出筆記裡的那句話，讀十秒，再換一題；第二次答錯要先替牠拍一張新照片。
6. **種樹引鳥**：臺灣藍鵲、五色鳥、大冠鷲、黑長尾雉沒有棲地，也不會自己冒出來。先在棲地撿到一根羽毛，知道是誰飛過；種下牠要的樹（山櫻花、雀榕、茄苳、玉山懸鉤子），樹照真實時間長大，關掉遊戲也會長；長好了，鳥才從島外飛來停上去。之後在別的家再種一棵，就多一隻飛來，那個家的生命力也 +10%。規則在 `src/birds.js`。拍到第一張才會記進圖鑑。
7. **串門子**：動物會沿著小路去鄰居家待一陣子。
8. **每天和每個節氣**：前六個任務的經驗最多；每個節氣有一種應景的動物要拍。
9. 全部找回後，生命力可以拿來長年輪，沒有上限。

生命力用 a、b、c……z、aa 計數。離開時以一半的速度累積，最多 8 小時。

## 節奏

目標是每天玩三小時可以玩超過三個月。`tools/player.mjs` 模擬一個認真的玩家，`tests/pacing.test.mjs` 用它走完全程：第一天有四個家，最後一個在三個月以後，中間不會超過兩天半沒有新東西。改了數字以後，執行 `node tools/pacing.mjs` 會重新算出 `src/game.js` 裡的 `SECONDS` 和 `HOME_XP`。

## 程式怎麼分

| 位置 | 內容 |
| --- | --- |
| `src/game.js`、`missions.js`、`data.js`、`quiz.js`、`terms.js` | 規則、任務、物種資料、題目、節氣 |
| `src/world/` | 地形、植物、海、雲霧。`mapPoint(經度, 緯度)` 把真實地點換成遊戲座標。`flora.js` 是每種植物的造型，`sprout.js` 是做植物的工具（樹冠、樹幹、葉子、花） |
| `src/life/` | 動物怎麼過日子：走路、游泳、飛行、拜訪鄰居 |
| `src/critters/` | 動物的模型、骨架和動作；`animals.bin` 是打包好的模型和貼圖 |
| `src/scene.js`、`camera.js` | 畫面、鏡頭、滑動、拍照 |
| `src/main.js`、`map.js`、`store.js` | 介面、全島地圖、照片存放（瀏覽器的 IndexedDB） |
| `src/cloud/`、`firebase/` | Google 登入和雲端存檔；`firebase/firestore.rules` 是資料庫的權限規則 |
| `tools/animals/` | 用 Blender 做出動物的程式，見下 |

所有動物只會朝著頭的方向前進，轉彎有速度上限，飛行沿著曲線走。`tests/life.test.mjs` 讓全島跑四分鐘，檢查沒有動物倒退、橫移或離開地面，也不會疊在一起、原地踏步、穿過灌木和岩石，或走進水裡。

## 重做動物

`tools/animals/` 裡每種動物有一份配方。需要 Python 3.11 和 Blender 的 `bpy` 套件（`pip install bpy`）。

```sh
node tools/animals/bake.mjs            # 全部
node tools/animals/bake.mjs bear hare  # 只做這幾種，其他沿用
node tools/portraits.mjs               # 重畫圖鑑圖像，要先 npm start
```

遊玩和部署都不需要 Blender。

## 新增一個家

1. `src/data.js`：動物資料、`ACTIVE` 的活躍時段，`HABITATS` 用 `area(…)` 加一筆。
2. `src/world/geo.js`：`SITES` 加位置和大小，需要的話在 `LINKS` 加一條小路。
3. `src/world/flora.js`：`PLANTING` 加植物。
4. `src/life/`：在 `RESIDENTS` 和 `HABITS` 加上牠的習性。
5. `src/quiz.js`：五題，每題標出筆記裡的那句話。
6. `tools/pacing.mjs`：在 `TARGET` 加上想要的時間，重新計算。

## 本機試玩

使用 Node.js 22.12 或以上版本。

```sh
npm ci
npm start
```

打開終端機顯示的網址。`npm run build` 會產生可以靜態部署的 `dist/`，包含離線快取。`npm test` 檢查規則、節奏、地形、題目和動物的動作，約兩分鐘。`npm run qa` 用 Playwright 從頭玩一次新手流程（手機直拿、橫拿和桌面），截圖放在 `test-results/`，執行前要先 `npm start`。`npm run single` 把整個遊戲包成一個 HTML 檔，放在 `playable/`，按兩下就能離線遊玩。

## 網站

推上 `main` 之後，`.github/workflows/deploy.yml` 會自動測試、打包，再更新 <https://gift-1215.github.io/Taiwan_Life_v2/>。測試沒過就不會更新，網站維持上一版。第一次使用前，要在 repo 的 Settings → Pages 把 Source 選成「GitHub Actions」。

## 登入和雲端存檔

登入是選配，用 Firebase（專案 `taiwan-life-7af15`）的 Google 登入和 Firestore。沒登入的人不會連到 Firebase。遊戲一直用裝置上的存檔，登入後每 2 分鐘、離開畫面時，有新進度才存一份到雲端的 `saves/{使用者代號}`。照片的圖片不上傳。

- 每次存檔版本號加一，資料庫規則只收下一版，兩台裝置不會互相蓋掉。兩邊都有新進度時，由玩家選要留哪一座島，選了還會再確認一次。
- 同時開好幾個分頁時，只有最後打開或回到的那一個會存檔，其他分頁等玩家回來再重新載入。
- 在一台裝置刪除雲端資料後，其他裝置會登出，不會把進度再傳上去。
- 要發布會改變存檔方式的版本時，先讓新版網站上線，再到主控台發布規則。
- 規則改在 `firebase/firestore.rules`，改完要到 Firebase 主控台的 Firestore →「規則」貼上並發布，推上 GitHub 不會自動生效。
- 換網址時，要把新網域加進 Firebase 的 Authentication → 設定 → 授權網域。
- 收集的資料有變動時，要一起更新 `public/privacy.html`。
- `tests/cloud.test.mjs` 用假的雲端檢查換裝置、斷線、衝突、共用電腦和刪除資料。

## 造型與棲地參考

角色略放大頭和眼睛，輪廓圓一點，保留每個物種的剪影和特徵。棲地的台地與峭壁、橫向的地圖和雲霧參考[《森林小島》商店畫面](https://apps.apple.com/us/app/forest-island/id1581726035)，島型和棲地配置為本作設計，造型都是自己做的。遊戲的時間、距離和動物大小都縮放過，方便放置遊玩。

每個物種的資料來源也能從圖鑑打開：[山羌](https://www.zoo.gov.taipei/News_Content.aspx?n=CC7DF0D6519201FD&s=D1FBB99533192CD5&sms=D5A439C2736D52BF) · [臺灣藍鵲](https://www.taiwan.nps.gov.tw/home/zh-tw/eco-gallery/21330.html) · [櫻花鉤吻鮭](https://www.taiwan.nps.gov.tw/home/zh-tw/eco-gallery/21309.html) · [臺北樹蛙](https://iesn.tfri.gov.tw/News_ContentFrogs.aspx?c4=%E6%A8%B9%E8%9B%99%E7%A7%91&n=7775&s=20102) · [臺灣野兔](https://www.zoo.gov.taipei/News_Content.aspx?n=BD065B2FA7782989&s=762BDC6DE81502D9&sms=72544237BBE4C5F6) · [穿山甲](https://www.forest.gov.tw/0008047) · [白鼻心](https://www.taiwan.nps.gov.tw/home/zh-tw/eco-gallery/21329.html) · [石虎](https://www.forest.gov.tw/0008043) · [臺灣黑熊](https://www.ysnp.gov.tw/StaticPage/Science) · [綠蠵龜](https://www.oca.gov.tw/ch/home.jsp?dataserno=202103170001&id=289&mcustomize=ocamaritime_view.jsp&parentpath=0%2C5) · [抹香鯨](https://www.fisheries.noaa.gov/species/sperm-whale) · [黑面琵鷺](https://www.bird.org.tw/publish/5681) · [彈塗魚](https://taieol.tw/pages/29474/media) · [招潮蟹](https://taieol.tw/pages/126260) · [臺灣獼猴](https://ndltd.ncl.edu.tw/handle/sg3jfr) · [臺灣梅花鹿](https://tdr.lib.ntu.edu.tw/handle/123456789/55576) · [臺灣野豬](https://tdr.lib.ntu.edu.tw/handle/123456789/621) · [臺灣野山羊](https://conservation.forest.gov.tw/File.aspx?fno=65405) · [白面鼯鼠](https://taieol.tw/pages/239159) · [臺灣水鹿](https://conservation.forest.gov.tw/File.aspx?fno=61737) · [黃喉貂](https://www.taiwannews.com.tw/zh/news/6013375) · [臺灣白海豚](https://www.thenewslens.com/article/252936) · [臺灣狐蝠](https://conservation.forest.gov.tw/File.aspx?fno=83065) · [黑長尾雉](https://catalog.digitalarchives.tw/item/00/5c/67/36.html) · [五色鳥](https://nbrp.sinica.edu.tw/uploads/ckeditor/attachments/1202/%E4%BA%94%E8%89%B2%E9%B3%A5.pdf) · [大冠鷲](https://www.nmns.edu.tw/scienceimages/no6/9d31ebe9-ff3b-11eb-a9e7-47209e113cf8/) · [樟樹](https://nativetree.forest.gov.tw/Tree/Info/ba6879a26e3e45ae8bdee46960f59719) · [山櫻花](https://www.agriculture.taichung.gov.tw/12889/13447/13466/1338997) · [臺灣欒樹](https://www.mdares.gov.tw/theme_data.php?id=56&theme=plant) · [月桃](https://kmweb.moa.gov.tw/theme_data.php?id=171&theme=plant_illustration) · [食茱萸](https://nativetree.forest.gov.tw/Tree/Info/9acb2d930d314dfea71af1ee426d8c72) · [杜英](https://south.npm.gov.tw/i-trees/PlantsData/Detail.aspx?number=C104751050) · [臺灣海桐](https://nativetree.forest.gov.tw/Tree/Info/ab2040fbffb444ea92e97b1c2766e4c8) · [九芎](https://nativetree.forest.gov.tw/Tree/Info/537d727947db486b9412642bc677fe71) · [雀榕](https://pingtung.forest.gov.tw/all-news/0062079) · [青剛櫟](https://theme.forest.gov.tw/forestplant/Info/000076) · [海茄苳](https://www.forest.gov.tw/MagazineFile/5245) · [筆筒樹](https://kmweb.moa.gov.tw/subject/subject.php?id=16987) · [紅檜](https://www.forest.gov.tw/MagazineFile/6822) · [臺灣冷杉](https://www.nps.gov.tw/filesys/dl/type3/142/2270_5a20b834e9076e5afda939b68fc820af.pdf) · [玉山箭竹](https://www.nps.gov.tw/filesys/dl/type3/81/286_609a06e74491779ae9245ed3f7d9d993.pdf)

- 山羌沿林緣和池畔活動，保留額紋與短角。臺灣藍鵲在闊葉林枝間飛行與停棲，保留紅嘴、黑胸與長尾白尖。[臺北市立動物園山羌](https://www.zoo.gov.taipei/News_Content.aspx?n=CC7DF0D6519201FD&s=D1FBB99533192CD5&sms=D5A439C2736D52BF) · [國立臺灣博物館臺灣藍鵲](https://collections.culture.tw/Object?RNO=VE1BVjEzMDk%3D&SYSUID=13) · [藍鵲飛行實拍](https://ryanhotspot.blogspot.com/2012/06/taiwan-blue-magpie-urocissa-caerulea.html)
- 引鳥的樹：山櫻花開花、結果時會引來成群的鳥，臺灣藍鵲是雜食性，漿果和水果都吃（藍鵲吃山櫻花果實這一點沒有找到直接的觀察記錄，遊戲裡只說它是誘鳥樹）；五色鳥以果實和漿果為主食；大冠鷲在樹林邊緣突出的枝頭守候，墾丁的調查裡常選高大的茄苳和相思樹築巢；帝雉吃嫩葉、漿果和小蟲。[農業部森日樹](https://kmweb.moa.gov.tw/redirect_files.php?id=161246) · [臺北市政府臺灣藍鵲](https://www-ws.gov.taipei/001/Upload/581/relfile/27790/8188221/8dc80088-8c77-4de9-9086-a84ff465005f.pdf) · [中研院五色鳥](https://nbrp.sinica.edu.tw/uploads/ckeditor/attachments/1202/%E4%BA%94%E8%89%B2%E9%B3%A5.pdf) · [嘉義大學大冠鷲](https://ncyuweb.ncyu.edu.tw/epaper.aspx?epaper_sn=36&csn=135&ecsn=39) · [國家公園帝雉](https://npgis.nps.gov.tw/public/Eco-Trip/index.aspx?s=B0152)
- 臺北樹蛙在靜水岸邊鳴叫。臺灣野兔到草地的天然凹處休息。穿山甲到土坡洞口活動，受驚會收頭並捲起尾巴。[林業試驗所臺北樹蛙](https://iesn.tfri.gov.tw/News_ContentFrogs.aspx?n=7774&s=20102&sms=12662) · [臺北市立動物園臺灣野兔](https://www.zoo.gov.taipei/News_Content.aspx?n=BD065B2FA7782989&s=762BDC6DE81502D9&sms=72544237BBE4C5F6) · [林業保育署穿山甲](https://www.forest.gov.tw/0008047)
- 白鼻心在果樹林下嗅聞。石虎在草地與灌叢交界伏低觀察。黑熊棲地種有會結橡實的青剛櫟。[陽明山國家公園白鼻心](https://www.ymsnp.gov.tw/ch/florafauna/mammals/387) · [林業保育署石虎](https://www.forest.gov.tw/0008043) · [玉山國家公園臺灣黑熊](https://www.ysnp.gov.tw/StaticPage/Science) · [林業保育署青剛櫟](https://theme.forest.gov.tw/forestplant/Info/000076)
- 綠蠵龜的產卵及稚龜入海參考海保署資料。抹香鯨的攝影行為取自浮出換氣與翻尾深潛，紫斑蝶則呈現飛出越冬山谷的群飛。 [海洋保育署綠蠵龜圖鑑](https://www.oca.gov.tw/ch/home.jsp?dataserno=202103170001&id=289&mcustomize=ocamaritime_view.jsp&parentpath=0%2C5) · [NOAA Fisheries 抹香鯨](https://www.fisheries.noaa.gov/species/sperm-whale) · [林業保育署紫斑蝶遷徙](https://www.forest.gov.tw/report/0000605)
- 樹蛙以雙後腿同步蹬水後滑行。穿山甲先收頭與前肢，再以尾巴遮住腹部。蝶群造型參考圓翅紫斑蝶，海岸潟湖則呈現黑面琵鷺的冬羽與淺水覓食。[蛙類游泳研究](https://pure.rug.nl/ws/portalfiles/portal/47101037/2005JExpBiolStamhuis.pdf) · [臺北市立動物園穿山甲](https://www.zoo.gov.taipei/News_Content.aspx?n=CC7DF0D6519201FD&s=442EFCA914E4F830&sms=D5A439C2736D52BF) · [林業保育署圓翅紫斑蝶](https://recreation.forest.gov.tw/forest/ra?typ=0&typ_id=0600003) · [國家公園黑面琵鷺圖鑑](https://www.taiwan.nps.gov.tw/home/zh-tw/eco-gallery/21684.html)

## 原生專案

`ios/` 與 `android/` 內保留第一版原生專案。本次交付為網站版本。網站定案後，可透過 `npm run mobile:sync` 執行下一次原生專案同步。
