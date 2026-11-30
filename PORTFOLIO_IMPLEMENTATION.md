# Portfolio 作品管理功能實作計畫

## 1. 目標與本次交付範圍

目標是在 Portfolio 區塊直接新增、編輯作品，設定名稱、分類、封面、介紹與作品網址，保存後讓所有訪客都能看到，並可直接前往作品網址。

目前已完成分類與資產清理，以及階段一的資料驅動展示與初始化整理；以下編輯器、登入、資料庫及上傳流程是後續實作規格，目前尚未建置或連接雲端服務。

- 篩選列統一為 `ALL`、`APP`、`PRODUCT`、`PROJECT`。原需求的 `RPODUCT` 按 `PRODUCT` 處理。
- 移除 Branding、Books 的六張作品卡片與六個專用 JPG 檔，也移除詳細頁中的兩個相關輪播引用。
- APP、PRODUCT 各三筆示範資料改存為 `assets/data/portfolio.json` 中的 `draft`，不在公開作品區顯示。PROJECT 目前沒有作品，不將被刪除的示範作品改名充數。
- 保留 `assets/img/portfolio/template.jpeg`，作為預設封面與圖片讀取失敗的替代圖。

階段一的 JSON 是公開靜態示範資料，只能保存可公開內容；篩選掉 `draft` 不代表提供存取保護。正式私有草稿須待階段二的 RLS 實作，屆時將資料移入資料庫並移除示範 JSON。

## 2. 現有架構評估

| 位置 | 現況 | 改善方式 |
| --- | --- | --- |
| `index.html` | 階段一已改成作品容器，卡片由 JSON 動態產生 | 後續接資料庫，維持同一份作品來源 |
| `assets/js/main.js` | 階段一已移出作品區 Isotope、GLightbox 初始化 | 保留全站功能；作品資料、畫面、管理操作分成獨立模組 |
| `portfolio-details.html` | 保留獨立模板；階段一卡片已改連各自作品 URL | 如保留介紹頁，以 `?id=<uuid>` 載入對應作品 |
| `assets/img/portfolio/` | 圖片跟著程式碼放在 Git | 預設封面維持本機資產，新上傳封面使用雲端 Storage |
| `README.md` | 階段一已補上本機啟動、JSON 維護與測試方式 | 後續補雲端設定、部署與備份說明 |

專案目前沒有 Node 套件、應用伺服器或資料庫。現有外觀和 Bootstrap 可以保留，第一版不必為了編輯表單全面改寫成 React 或 Next.js。

此儲存庫以 GitHub Pages 部署為規劃前提；實際發布分支與自訂網域仍須在儲存庫設定中確認。GitHub Pages 提供靜態 HTML、CSS、JavaScript 託管，不能把 PHP 表單或新增伺服器程式直接放進儲存庫就當成寫入 API。參考：[GitHub Pages 官方說明](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)。

## 3. 建議整體架構

採用「既有靜態網站 + Supabase Auth + PostgreSQL + Storage」。這是依目前專案規模提出的設計建議，並非既有服務設定。

```mermaid
flowchart LR
    Visitor[一般訪客] --> Site[GitHub Pages：Portfolio]
    Owner[網站擁有者] --> Login[管理者登入]
    Login --> Auth[Supabase Auth]
    Auth --> Editor[Portfolio 新增／編輯視窗]
    Site -->|讀取已發布作品| DB[(PostgreSQL + RLS)]
    Editor -->|攜帶登入憑證新增／修改| DB
    Editor -->|上傳封面| Storage[Supabase Storage]
    Site -->|載入封面| Storage
    Site -->|開啟作品| URL[作品自訂 URL]
```

- GitHub 儲存前端程式碼與預設圖片；資料庫是作品內容的唯一正式來源。
- Auth 確認登入者身分；資料表與 Storage 的 RLS（資料列權限規則）決定誰能寫入。
- 每次進入 Portfolio 讀取最新已發布作品；保存資料不必重新部署 GitHub Pages。
- 第一版以重新查詢更新畫面，其他已開啟的訪客頁面重新整理後取得新內容；即時同步可後續增加。
- `localStorage` 最多保存未送出的草稿，不作為正式作品資料庫，因為其他裝置及訪客無法讀取本機草稿。

瀏覽器只配置 Supabase Project URL 與 publishable key。此 key 可公開，但必須配合資料表權限；secret key／`service_role` 不得出現在 HTML、JavaScript 或 Git 儲存庫。參考：[Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys)。

## 4. 使用流程與畫面行為

### 4.1 一般訪客

1. 開啟 Portfolio，依預設排序載入已發布作品。
2. 使用 ALL／APP／PRODUCT／PROJECT 篩選；空分類顯示「此分類尚無作品」。ALL 是篩選條件，不是可儲存的作品分類。
3. 卡片顯示封面、名稱、介紹摘要與「前往作品」。介紹全文可放在卡片展開區或選用的作品詳細頁。
4. 點擊封面主連結或「前往作品」，直接開啟該作品保存的 URL。若保留放大預覽，使用獨立按鈕，不要在連結內再放連結。
5. 有效網址預設以新分頁開啟，加入 `rel="noopener noreferrer"`。沒有網址的草稿不能發布。

### 4.2 管理者

1. 從 Portfolio 的「管理者登入」入口進入 `admin.html`，以預先建立的帳號登入。
2. 登入成功回到 `index.html#portfolio`，顯示「新增作品」、各卡片的「編輯」，以及管理草稿的入口。
3. 於 Portfolio 內開啟 Bootstrap Modal，填寫作品資料並即時預覽卡片。
4. 使用「保存草稿」或「保存並發布」。已發布作品的編輯視窗提供「保存變更」與「下架」；下架後回到草稿。
5. 只有收到資料庫成功回應後才顯示保存成功、關閉表單並重新查詢作品。失敗時保留輸入並顯示可重試訊息。
6. 「保存並開啟作品」先保存成功，再於目前分頁導向保存回傳的 URL，避免非同步完成後開新視窗被瀏覽器阻擋。保存失敗時不得跳轉。
7. 取消編輯不寫入資料；有未保存變更時提示確認。登出或登入失效後停用寫入操作。

編輯視窗需有欄位標籤、錯誤提示與鍵盤焦點管理，手機也能完整填寫。訪客不顯示新增及編輯控制；真正的寫入限制仍由 RLS 執行。

### 4.3 表單規格

| 欄位 | 規則 |
| --- | --- |
| 作品名稱 | 必填，去除前後空白，1–100 字 |
| 分類 | 必選 `app`、`product`、`project`，顯示對應大寫標籤 |
| 作品介紹 | 必填，1–5,000 字；卡片截取摘要，完整內容以純文字顯示並保留換行 |
| 作品封面 | 可不選；支援 JPEG、PNG、WebP，上限 5 MiB，建議 4:3；可預覽、替換、恢復預設 |
| 作品連結 | 草稿可空白；發布必填完整 `https://` 或 `http://` URL，上限 2,048 字元 |
| 發布狀態 | `draft`／`published`，新作品預設草稿 |
| 排序 | 非負整數，數字越小越前面，同值依建立時間由新到舊 |

網址以 `new URL()` 解析，再檢查 protocol 只允許 HTTP／HTTPS，拒絕帶帳密的 URL。封面上傳第一版不接受 SVG 或 HTML。輸出名稱、介紹時使用 `textContent`，不直接把輸入拼接成 `innerHTML`。

## 5. 資料與權限設計

### 5.1 `portfolio_items` 資料表

| 欄位 | PostgreSQL 型別／預設 | 用途與限制 |
| --- | --- | --- |
| `id` | uuid，`gen_random_uuid()` | 主鍵；新增前由客戶端先配置固定 UUID，重試不重複建立 |
| `title` | text，NOT NULL | CHECK 去空白後 1–100 字 |
| `category` | text，NOT NULL | CHECK 僅 `app`／`product`／`project` |
| `description` | text，NOT NULL | CHECK 去空白後 1–5,000 字 |
| `project_url` | text，可 NULL | CHECK 長度與 HTTP／HTTPS 格式；發布時必須非空，前端仍做完整 URL 解析 |
| `cover_path` | text，可 NULL | 僅存 Storage 物件路徑；NULL 代表本機預設圖，不存 Base64 |
| `status` | text，`draft` | CHECK 僅 `draft`／`published` |
| `sort_order` | integer，0 | CHECK 大於或等於 0 |
| `version` | integer，1 | 每次更新由資料庫 trigger 加一，供併發檢查 |
| `created_at` | timestamptz，`now()` | 建立時間 |
| `updated_at` | timestamptz，`now()` | 更新時由資料庫 trigger 維護 |

索引建議為 `(status, sort_order, created_at desc)`。前端共用 `CATEGORY_CONFIG` 與 `DEFAULT_COVER` 常數，避免篩選列、表單、卡片出現不同的分類或預設路徑。

前端 repository 模組提供 `listPublishedItems()`、`listAdminItems()`、`createItem()`、`updateItem()`、`deleteItem()`、`uploadCover()`。更新必須同時符合 `id` 和原始 `version`；沒有回傳更新列時提示「內容已在其他視窗修改，請重新載入」。

### 5.2 管理者登入與 RLS

第一版採單一管理者：從 Supabase 管理介面建立自己的 Email／密碼帳號，再關閉公開註冊，不提供訪客註冊表單。登入、重設密碼的 redirect URL 設定正式 HTTPS 網址及本機測試網址。參考：[Supabase 密碼登入](https://supabase.com/docs/guides/auth/passwords)。

在版本化 migration 中建立表、constraints、triggers、grants，並明確啟用 RLS。管理者 UUID 由既有 Auth 帳號取得，寫入 SQL policy 的固定允許條件，不能接受前端傳來的 `isAdmin` 或可自行修改的使用者 metadata。

| 操作 | 未登入或非管理者 | 指定管理者 UUID |
| --- | --- | --- |
| SELECT | 只能讀 `status = 'published'` | 可讀所有作品，包括草稿 |
| INSERT | 拒絕 | 允許新增 |
| UPDATE | 拒絕 | 允許修改與發布／下架 |
| DELETE | 拒絕 | 允許刪除 |

實作 policy 時，公開 SELECT 開放 `anon` 與 `authenticated` 讀取已發布列；管理者另有 SELECT policy。寫入限定 `authenticated` 且 `(select auth.uid()) = '<管理者 UUID>'::uuid`。INSERT 設 `WITH CHECK`，UPDATE 同時設 `USING` 與 `WITH CHECK`，DELETE 設 `USING`。另設定必要 table grants；不可只加前端登入判斷。參考：[Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security)。

### 5.3 封面儲存與預設圖片

- 建立 `portfolio-covers` bucket，物件路徑為 `<管理者 UUID>/<作品 UUID>/<隨機 UUID>.<副檔名>`，每次換圖使用新路徑，避免覆寫快取與舊圖。
- 封面定位為可公開的展示素材，使用 public bucket；草稿文字仍受資料表 RLS 保護，但知道封面 URL 的人可以讀取圖片，因此不可上傳機密草稿素材。若未來需要草稿圖片保密，改 private bucket 配合授權讀取或發布時複製到公開 bucket。
- public bucket 只讓圖片下載公開；上傳、列出、修改、刪除仍須設定 Storage policy，限制 bucket、管理者 UUID 及 UUID 路徑前綴。前端檢查檔案大小、類型，bucket 同時設定 5 MiB 與允許 MIME 類型。
- `cover_path` 是 NULL 時顯示 `assets/img/portfolio/template.jpeg`；載入失敗也切換至同一張圖，fallback 只執行一次，避免錯誤迴圈。

Storage 與資料表分開控制權限；public bucket 的公開讀取不代表開放上傳。參考：[Storage buckets](https://supabase.com/docs/guides/storage/buckets/fundamentals)、[Storage access control](https://supabase.com/docs/guides/storage/security/access-control)。

### 5.4 保存與圖片一致性

1. 先做欄位及檔案驗證，鎖定送出按鈕。
2. 有新圖時先上傳至新路徑，成功後才將該路徑寫入作品；無新圖沿用原圖，恢復預設則寫 NULL。
3. 等待資料庫確認成功才更新畫面；圖片上傳成功但作品保存失敗時，回收這次上傳且未被引用的新圖。
4. 網路逾時不能立即視為資料庫失敗。先按固定作品 UUID／版本重新查詢，確認是否已提交，再重試或清理圖片，避免刪到已保存的封面。
5. 換圖成功後才清除原圖；刪作品先確認記錄已刪，再移除專屬封面。刪圖失敗不回滾已保存的作品，記錄待清理路徑並提供管理者重試。
6. 不刪共用預設封面；不允許多作品共用上傳物件。定期比對引用路徑與 Storage 清單，清理孤立檔案。

PostgreSQL 寫入與 Storage 上傳並非同一個交易，必須實作上述失敗補償流程。

## 6. 預計檔案結構

以下為目標結構；展示模組與靜態資料已在階段一建立，管理及雲端相關檔案仍待後續階段：

```text
index.html                            # 保留 Portfolio 容器、篩選列及編輯 Modal
admin.html                            # 新增：管理者登入／密碼重設
portfolio-details.html                # 選用：改成依 ?id=... 顯示內容
assets/
  css/
    main.css                          # 保留全站樣式
    portfolio.css                     # 已建立：卡片、篩選、狀態樣式；後續補表單
  js/
    main.js                           # 全站互動；移出 Portfolio 專屬初始化
    config.js                         # 已建立：分類、預設封面；後續補雲端公開設定
    supabase-client.js                # 新增：共用 SDK client
    portfolio-repository.js           # 已建立：JSON 讀取／驗證；後續接資料庫與 Storage
    portfolio-view.js                 # 已建立：卡片、篩選、預覽與空／錯誤狀態
    portfolio-editor.js               # 新增：登入狀態、表單、保存流程
    portfolio.js                      # 已建立：初始化順序與模組協調
    admin.js                          # 新增：登入與密碼重設流程
  img/portfolio/template.jpeg         # 保留：預設封面
  data/portfolio.json                 # 已建立：公開示範資料，接資料庫後移除
tests/portfolio.test.mjs               # 已建立：資料驗證、發布篩選、排序與錯誤測試
tests/portfolio-browser.test.mjs       # 已建立：使用本機 Chrome／Edge 的互動整合測試
supabase/migrations/                  # 新增：表、constraints、RLS、Storage policies
scripts/export-portfolio.mjs          # 後續新增：管理者執行的備份工具
PORTFOLIO_IMPLEMENTATION.md            # 本文件
README.md                             # 設定、執行與維護入口
```

用 ES modules 組織前端；Supabase SDK 選定並鎖定確切版本，明確記錄來源與升級方式，不使用浮動的 `latest`。若透過套件打包，才加入必要的 `package.json`、lockfile 與建置步驟，避免一次引入完整應用框架。

## 7. 分階段製作流程

### 階段一：整理展示資料與初始化

狀態：已實作。圖片以原生 load／error 事件等待完成，失敗會切換預設封面；逾時也會解除等待，避免篩選永久鎖定。未引入框架或新增套件依賴。公開頁初始為空作品狀態，六筆未完成示範資料仍保留在 JSON，待補內容或後續遷移。

1. 保留目前外觀，盤點 APP／PRODUCT 卡片。現有都是「開發中」示範內容，沒有真實作品網址，不能直接當成可發布作品。
2. 將保留卡片轉成待補齊的草稿或明確移除示範資料；不將相同的 `portfolio-details.html` 模板連結當成真實作品 URL。
3. 建立共用分類、預設封面及卡片產生函式；把 Portfolio 的 Isotope、GLightbox 初始化從 `main.js` 移至作品模組，避免兩邊重複初始化。
4. 使用資料載入 → DOM 產生 → 等待圖片完成或失敗 → 初始化 Isotope／GLightbox 的順序。載入前停用篩選，避免目前圖片尚未載入時操作不存在的 Isotope instance。
5. 新增或修改後保留當前篩選，更新 Isotope 的 items 並重新 layout，GLightbox 重新載入連結；AOS 重新計算位置。刪到空分類時顯示空狀態。

交付：作品區不再依賴手寫重複卡片，篩選與動態更新能正確配合。

### 階段二：建立資料庫、登入與權限

1. 建立 Supabase 專案，記錄公開設定，建立管理者帳號及固定 UUID。
2. 套用版本化 migration，啟用 RLS、constraints、時間／版本 triggers 與 grants。
3. 建立封面 bucket、容量／類型限制及 Storage policies。
4. 實作登入、登出、重設密碼與登入失效處理；設定正式及測試 redirect URL。
5. 先直接測 API 權限：匿名只能讀已發布、非管理者不能寫、指定管理者可維護資料及封面，再連接管理畫面。

交付：跨裝置保存與管理者權限成立，沒有把密碼或管理金鑰放進網站。

### 階段三：實作 Portfolio 編輯視窗

1. 在 Portfolio 加入登入入口、管理者新增按鈕及卡片編輯按鈕，提供草稿檢視入口。
2. 實作欄位驗證、封面選擇／預覽／恢復預設、分類選擇與卡片預覽。
3. 實作草稿、發布、編輯、下架及確認刪除，套用第 5.4 節的保存流程。
4. 處理重複送出、版本衝突、逾時、失敗重試與登入逾期；錯誤不清空輸入。
5. 實作直接前往作品，以及「保存並開啟作品」；連結使用保存後回傳並再次驗證的 URL。

交付：擁有者可在 Portfolio 直接管理作品，保存後其他裝置也能讀取已發布內容。

### 階段四：上線、備份與後續維護

1. 公開頁只查已發布資料，按 `sort_order asc, created_at desc` 排序；提供載入中、空資料、失敗重試狀態。讀取失敗不能偽裝成「沒有作品」。
2. 檢查首頁、預設圖片、JS 模組、登入回跳與自訂網域，在 GitHub Pages 的實際路徑可正常運作。
3. 部署前端後匯入準備好的真實作品並逐項發布；新版公開資料來源接通後移除舊的靜態卡片，避免同時顯示兩份資料。之後內容更新不需重新部署。
4. 如保留作品詳細頁，用 query string 查詢 UUID；無效、草稿或已刪作品顯示找不到，導覽連回 `index.html#portfolio`，不再顯示同一份模板內容。
5. 備份包含已發布與草稿記錄、封面原檔及物件路徑對照。備份工具使用管理者登入或安全的本機憑證；憑證不寫進程式碼，備份不提交到公開儲存庫。
6. 記錄還原順序：先恢復封面路徑，再匯入作品資料，最後確認 RLS 及所有連結；另提供更換管理者 UUID 的 migration。
7. 上線前確認當時 Supabase 方案、容量、流量及備份限制；本計畫不假設免費方案永久足夠。

程式部署與資料庫維護分開管理。若回退前端版本，需保持資料結構相容；不要以清空作品資料作為回退方式。

## 8. 驗收清單

- [ ] 分類僅 ALL／APP／PRODUCT／PROJECT；新增表單沒有 ALL。
- [ ] 可新增三種分類作品，名稱、介紹、URL、排序皆能正確保存與修改。
- [ ] 未選封面時顯示預設圖；上傳、替換、恢復預設、圖片失效皆有正確行為。
- [ ] 保存後重整、登出、換裝置仍讀得到已發布內容，草稿不會公開。
- [ ] 訪客與非管理者即使直接呼叫 API，也不能新增、修改、刪除作品或上傳封面。
- [ ] 點卡片主連結直接到輸入的作品網址；保存並開啟僅在保存成功時導向。
- [ ] 名稱／介紹中的 HTML 顯示為文字；`javascript:`、`data:` 與無效網址被拒絕。
- [ ] 超過 5 MiB 或類型不允許的封面無法上傳。
- [ ] 慢速圖片載入時篩選不拋錯；新增、編輯、刪除後排版與圖片預覽正常。
- [ ] 雙擊保存不會建立兩筆；多分頁編輯能偵測版本衝突。
- [ ] 斷網、上傳失敗、資料庫失敗、回應逾時及登入失效都保留輸入，不顯示假成功或誤刪圖片。
- [ ] 手機及鍵盤可完成編輯；空分類和資料讀取失敗有不同提示。
- [ ] 備份可在測試環境還原作品與封面；儲存庫沒有管理金鑰、密碼或私人備份。

## 9. 建議實作順序

先完成資料與權限，再接編輯視窗，最後處理遷移、部署與備份。第一版範圍為「單一擁有者、三分類、單張封面、純文字介紹、自訂 URL、草稿與發布」，暫不加入多人權限、富文字編輯器或全站框架重寫，以維持現有網站容易維護的結構。
