# JayTangu.github.io

Portfolio 作品管理功能的架構、製作流程與驗收項目，請參閱 [實作計畫](PORTFOLIO_IMPLEMENTATION.md)。

## 本機執行

不需安裝套件或建置，在專案根目錄執行：

```powershell
python -m http.server 8000 --bind 127.0.0.1
```

開啟 `http://127.0.0.1:8000/index.html#portfolio`。作品模組與 JSON 需要透過 HTTP 載入，請勿直接雙擊 HTML 使用 `file://` 開啟。GitHub Pages 可以直接提供這些靜態檔案。

## 目前進度：階段一

作品區已改為資料驅動，分類與預設封面集中在 `assets/js/config.js`。`portfolio-repository.js` 讀取資料，`portfolio-view.js` 管理卡片、篩選、預覽與狀態，`portfolio.js` 協調載入與更新。

目前 `assets/data/portfolio.json` 保留六筆 `draft` 示範記錄，公開畫面只顯示有有效 HTTP／HTTPS 網址的 `published` 作品，因此初始畫面顯示「尚無已發布作品」。這些靜態示範資料可以直接下載，**不具草稿保密功能**，請勿放入私人內容；正式草稿權限會在階段二交由資料庫 RLS 控制。

現階段以修改 JSON 維護作品：填寫 `title`、`category`、`description`、`project_url`，並將 `status` 設為 `published`。`cover_path: null` 使用預設封面；可指定 `assets/img/portfolio/` 下的 JPEG／PNG／WebP 或 HTTP／HTTPS 圖片網址。分類只能填 `app`、`product`、`project`；排序依 `sort_order` 由小到大、建立時間由新到舊。此階段尚無登入、上傳或畫面編輯功能。

後續編輯器保存成功後，可對 `#portfolio` 派送 `portfolio:refresh` 事件，重新查詢並保留目前分類；正式接上 Supabase 時，只須更換資料來源介面及封面路徑解析，不必重寫卡片布局。

## 檢查

使用 Node.js 24 執行資料規則測試：

```powershell
node --test tests/portfolio.test.mjs
```

另可使用已安裝的 Chrome／Edge 做真實瀏覽器測試，不需下載瀏覽器或安裝測試套件：

```powershell
node --test tests/portfolio-browser.test.mjs
```

測試會自行啟動及關閉本機伺服器與獨立的無頭瀏覽器，涵蓋分類、慢速／失效封面、圖片預覽、動態更新、失敗重試、過期回應及手機寬度。Windows 會自動尋找標準安裝路徑；其他位置可用 `PORTFOLIO_BROWSER` 環境變數指定瀏覽器執行檔，找不到時會跳過瀏覽器測試。
