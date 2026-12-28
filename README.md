# 咱的島嶼 · Taiwan Life

你是剛到任的生態調查員。臺灣島從一開始就在眼前，只是還沒有顏色。把原生動物的棲地一個個找回來，觀察、拍照、認識牠們，島嶼就會慢慢恢復原本的樣子。這一版可在手機和桌面瀏覽器遊玩。

## 怎麼玩

核心循環是**觀察 → 記錄 → 復育 → 新物種**。

1. **復育棲地**：需要調查員等級和生命力。除了第一個，每次都有兩到三個棲地可以選，由玩家決定先找回哪一種動物。每個棲地各有一項強項（愛心、生命力，或照顧起來比較便宜），寫在選擇畫面上。
2. **任務**：一次三個，可以換掉不想做的。前四個任務一次只出現一個，依序教會拍照、收愛心、照顧棲地和回答筆記。
3. **調查員等級**：經驗來自第一次拍到的行為、觀察筆記、任務和清理垃圾。
4. **拍照**：點動物就能跟著牠，再用滾輪、雙指或加減鈕靠近。取景框變綠代表構圖剛好，觀察點數多一半。同一個行為五分鐘內重拍只換照片，不給點數。
5. **熟悉度**：每種動物有四步，來訪、拍到第一張照片、答完觀察筆記、拍齊所有行為。每多一步，全島生命力加 4%。筆記題的答案都寫在圖鑑的介紹裡，兩題一次答對經驗比較多。
6. **照顧**：生命力用來照顧棲地，觀察點數用來照顧動物。棲地在 Lv.10、25、50 會長出新的地景和植物，動物在 Lv.6、12、18、24 會多來一隻。
7. **愛心**：動物每 30 秒冒出一顆。親手收拿全額，沒人收的只拿四成。
8. **觀察日誌**：有完成任務的日子蓋一格，蓋滿七格有禮物。中斷不會歸零。
9. 復育雨水池後可以復育黑面琵鷺潟湖並邀請鳥群。復育霧嶺山林後，海上偶爾會飄來邀請紫斑蝶的瓶中信。
10. 棲地全部復育後，生命力可以拿來替留白的地方種樹。臺灣復育度到 100% 會有一次回顧。

生命力在離開時會繼續累積，最多 8 小時。主線的節奏由 `tests/pacing.test.mjs` 模擬一般玩家檢查：第二個棲地約兩三分鐘，全部十一個約一到兩週。

## 地圖

島的輪廓取自臺灣海岸線，北方在上。緯度一度等於 67 個單位，`src/landscape.js` 的 `mapPoint(經度, 緯度)` 可以直接把真實地點換成遊戲座標。各棲地放在該物種實際分布的大致方位，再依遊玩需要調整。北海岸、恆春半島、綠島、小琉球和龜山島目前留白，是給之後的物種用的。

新增一個棲地的步驟：

1. `src/data.js`：加入動物資料、`HABITATS` 的一筆`REGIONS` 的地區說明，和 `TRAITS` 的強項。
2. `src/landscape.js`：在 `shapes` 加上中心座標與輪廓，在 `landforms` 加上地面高度和台階，在 `landformOrder` 的最後加上編號。
3. `src/quiz.js`：加上兩題觀察筆記，答案要在動物資料裡讀得到。
4. `src/game.js`：在 `STEPS` 加上下一階的產量與價格，在 `RANK_XP` 確認等級夠用。
5. 從 `UNSURVEYED` 拿掉已經用掉的區域。
6. `node scripts/qa.mjs --portraits 物種代號` 畫出圖鑑圖像。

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

`npm test` 檢查遊戲規則、任務、節奏、地形、鏡頭、動物路線與碰撞。`npm run qa` 用 Playwright 從頭玩一次新手流程（桌面、手機直拿和橫拿），截圖放在 `test-results/`，執行前要先 `npm start`。`npm run single` 把整個遊戲包成一個 HTML 檔，放在 `playable/`，按兩下就能離線遊玩。

## 網站

推上 `main` 之後，`.github/workflows/deploy.yml` 會自動測試、打包，再更新 <https://gift-1215.github.io/Taiwan_Life_v2/>。測試沒過就不會更新，網站維持上一版。第一次使用前，要在 repo 的 Settings → Pages 把 Source 選成「GitHub Actions」。

## 造型與棲地參考

以中文、英文、日文和韓文查詢角色資料後，選擇略放大頭眼、加厚輪廓、保留各物種剪影與標誌的方向。八種動物的軀幹與活動關節使用連續網格。圖鑑圖像由遊戲模型渲染。棲地的高低分界參考《森林小島》商店畫面中的台地與峭壁，島型和棲地配置為本作設計。[中文角色設計](https://www.gamenobility.com/ip-character-design-style/) · [英文臉部比例研究](https://journals.plos.org/plosone/article?id=10.1371%2Fjournal.pone.0058248) · [日文剪影設計訪談](https://www.nintendo.com/jp/topics/article/ac647e79-5fd1-11e7-8cda-063b7ac45a6d) · [韓文角色設計訪談](https://www.leagueoflegends.com/ko-kr/news/dev/champion-insights-smolder/) · [《森林小島》商店畫面](https://apps.apple.com/us/app/forest-island/id1581726035)

- 山羌沿林緣和池畔活動，保留額紋與短角。臺灣藍鵲在闊葉林枝間飛行與停棲，保留紅嘴、黑胸與長尾白尖。[臺北市立動物園山羌](https://www.zoo.gov.taipei/News_Content.aspx?n=CC7DF0D6519201FD&s=D1FBB99533192CD5&sms=D5A439C2736D52BF) · [國立臺灣博物館臺灣藍鵲](https://collections.culture.tw/Object?RNO=VE1BVjEzMDk%3D&SYSUID=13) · [藍鵲飛行實拍](https://ryanhotspot.blogspot.com/2012/06/taiwan-blue-magpie-urocissa-caerulea.html)
- 臺北樹蛙在靜水岸邊鳴叫。臺灣野兔到草地的天然凹處休息。穿山甲到土坡洞口活動，受驚會收頭並捲起尾巴。[林業試驗所臺北樹蛙](https://iesn.tfri.gov.tw/News_ContentFrogs.aspx?n=7774&s=20102&sms=12662) · [臺北市立動物園臺灣野兔](https://www.zoo.gov.taipei/News_Content.aspx?n=BD065B2FA7782989&s=762BDC6DE81502D9&sms=72544237BBE4C5F6) · [林業保育署穿山甲](https://www.forest.gov.tw/0008047)
- 白鼻心在果樹林下嗅聞。石虎在草地與灌叢交界伏低觀察。黑熊棲地種有會結橡實的青剛櫟。[陽明山國家公園白鼻心](https://www.ymsnp.gov.tw/ch/florafauna/mammals/387) · [林業保育署石虎](https://www.forest.gov.tw/0008043) · [玉山國家公園臺灣黑熊](https://www.ysnp.gov.tw/StaticPage/Science) · [林業保育署青剛櫟](https://theme.forest.gov.tw/forestplant/Info/000076)
- 綠蠵龜的產卵及稚龜入海參考海保署資料。抹香鯨的攝影行為取自浮出換氣與翻尾深潛，紫斑蝶則呈現飛出越冬山谷的群飛。 [海洋保育署綠蠵龜圖鑑](https://www.oca.gov.tw/ch/home.jsp?dataserno=202103170001&id=289&mcustomize=ocamaritime_view.jsp&parentpath=0%2C5) · [NOAA Fisheries 抹香鯨](https://www.fisheries.noaa.gov/species/sperm-whale) · [林業保育署紫斑蝶遷徙](https://www.forest.gov.tw/report/0000605)
- 樹蛙以雙後腿同步蹬水後滑行。穿山甲先收頭與前肢，再以尾巴遮住腹部。蝶群造型參考圓翅紫斑蝶，海岸潟湖則呈現黑面琵鷺的冬羽與淺水覓食。[蛙類游泳研究](https://pure.rug.nl/ws/portalfiles/portal/47101037/2005JExpBiolStamhuis.pdf) · [臺北市立動物園穿山甲](https://www.zoo.gov.taipei/News_Content.aspx?n=CC7DF0D6519201FD&s=442EFCA914E4F830&sms=D5A439C2736D52BF) · [林業保育署圓翅紫斑蝶](https://recreation.forest.gov.tw/forest/ra?typ=0&typ_id=0600003) · [國家公園黑面琵鷺圖鑑](https://www.taiwan.nps.gov.tw/home/zh-tw/eco-gallery/21684.html)
- 各物種的實拍與生態資料可從圖鑑開啟。原生植物造型參考樹冠、葉形、花和果實。[原生樹木資料庫](https://nativetree.forest.gov.tw/Tree) · [苗栗農改場臺灣欒樹](https://www.mdares.gov.tw/theme_data.php?id=56&theme=plant) · [故宮南院杜英](https://south.npm.gov.tw/i-trees/PlantsData/Detail.aspx?number=C104751050)
- 櫻花鉤吻鮭的銀白腹部、體側斑紋和高山溪流棲地參考國家公園資料。溪面流紋採用 Three.js Water2 範例的交錯相位做法；海岸浪花依沿岸距離推進，參考 ThreeJsSimpleOcean 的岸距貼圖方法。[櫻花鉤吻鮭圖鑑](https://www.taiwan.nps.gov.tw/home/zh-tw/eco-gallery/21309.html) · [Three.js Water2](https://github.com/mrdoob/three.js/blob/dev/examples/jsm/objects/Water2.js) · [ThreeJsSimpleOcean](https://github.com/sam-thewise/ThreeJsSimpleOcean)

修改 3D 模型後，可執行 `node scripts/qa.mjs --portraits` 重新產生圖鑑圖像，後面加物種代號就只畫那幾種。遊戲的時間、島層生長和動物活動尺度經過縮放，以適合放置玩法。

## 原生專案

`ios/` 與 `android/` 內保留第一版原生專案。本次交付為網站版本。網站定案後，可透過 `npm run mobile:sync` 執行下一次原生專案同步。
