# 員工教育訓練紀錄系統（SAD-Training）CR-01 修改版

> 這是依期末報告〈第二部分：修改建議書〉實作 **CR-01 應受訓與到期追蹤** 後的版本。和原版的差異見文末〈CR-01 修改內容〉。

## 這是什麼系統

某中型金屬加工廠的管理部，原本用紙本簽到表與 Excel 記錄員工受訓。這套系統在 2026-07-01 上線：人資開設梯次，員工自己報名或由人資代為報名，課後由人資登錄每個人有沒有完成。

| 項目 | 內容 |
|---|---|
| 使用者 | 人資（管理部人資人員）、員工（全廠員工）。部門主管以員工身分登入，沒有額外權限 |
| 主要功能 | 查看可報名梯次、報名與取消、我的訓練紀錄；人資另外負責梯次管理、代為報名、登錄結訓結果、訓練紀錄查詢、課程與員工帳號維護 |
| 規模 | 11 個畫面、7 張資料表、2 種角色（CR-01 新增 3 個畫面、3 張資料表） |
| 技術 | 畫面用 HTML + CSS + JavaScript；資料存在 SQLite 資料庫檔 `database.db`；一支 Node.js 小程式 `server.js` 負責讀寫資料庫 |
| 執行位置 | 你自己的電腦（本機端），不需要網路 |

這是**期末題目的既有系統**，抽到這一題的組別要分析它，並依[修改需求提案書](../Change-Proposals/Training-System-Change-Proposal.md)提出修改建議。

---

## 安裝與啟動

> 指令區塊中以 `#` 開頭的行是說明文字，不用輸入。

### 1. 安裝 Node.js

這套系統只需要 Node.js，不需要安裝 Python、Docker 或任何套件。

#### 先檢查電腦裡是否已經有 Node.js

你的電腦可能已經裝過 Node.js（例如其他課程或軟體裝的，或是跑過示範系統 `SAD-Visitor`）。開啟終端機（Windows 用 PowerShell，macOS 用「終端機」），輸入：

```bash
node --version
```

| 畫面顯示 | 怎麼做 |
|---|---|
| `v22.13.0` 或更新的版本號（例如 `v24.18.0`） | 已經可以用，跳到〈2. 取得專案〉 |
| 比 `v22.13.0` 舊的版本號（例如 `v20.11.1`） | 版本太舊，照下面的步驟安裝新版 |
| `node` 不是內部或外部命令、`command not found` | 還沒安裝，照下面的步驟安裝 |

#### 安裝 Node.js

1. 開啟 <https://nodejs.org/>，下載標示 **LTS** 的版本安裝。安裝過程全部用預設選項即可
2. 裝完後**把終端機關掉重開**，再輸入一次 `node --version`，顯示 `v22.13.0` 或更新的版本號就代表成功

版本比 22.13 舊的話，系統啟動時會顯示「無法載入 node:sqlite」。

### 2. 取得專案

這套系統收在課程教材儲存庫裡，路徑是 `05-Final-Project-Topics/Example-Systems/SAD-Training/`，不是獨立的儲存庫。下面兩種方法擇一。

#### 方法 A：使用 Git

```bash
git clone https://github.com/billy1125/system-analysis-and-design.git
cd system-analysis-and-design/05-Final-Project-Topics/Example-Systems/SAD-Training
```

#### 方法 B：下載 ZIP

1. 開啟 <https://github.com/billy1125/system-analysis-and-design>，點選綠色 **Code** 按鈕 → **Download ZIP**
2. 解壓縮到你想放的位置，解壓縮後的資料夾名稱是「system-analysis-and-design-main」
3. 開啟終端機，切換到解壓縮資料夾底下的 `05-Final-Project-Topics/Example-Systems/SAD-Training`

```bash
# Windows（PowerShell）
cd "C:\Users\你的帳號\Downloads\system-analysis-and-design-main\05-Final-Project-Topics\SAD-Training"

# macOS
cd "/Users/你的帳號/Downloads/system-analysis-and-design-main/05-Final-Project-Topics/Example-Systems/SAD-Training"
```

> 把範例路徑換成你自己的完整路徑。Windows 在檔案總管點網址列就能複製路徑；macOS 在 Finder 按住 `Option` 右鍵點資料夾，選「複製路徑名稱」。

#### 確認目前的位置

```bash
# Windows（PowerShell）
dir

# macOS
ls
```

列出的檔案中要看得到 `server.js` 與 `database.db`。看不到的話，代表位置不對。

### 3. 啟動系統

在系統資料夾執行：

```bash
node server.js
```

看到下面這行就代表啟動成功：

```text
員工教育訓練紀錄系統已啟動：http://localhost:8080
```

開啟瀏覽器，前往 <http://localhost:8080>，就會看到登入頁。

**使用期間這個終端機視窗不能關。** 要結束系統時，在終端機按 `Ctrl + C`。

### 4. 登入

所有測試帳號的密碼都是 `train1234`，以員工編號登入。

| 員工編號 | 姓名 | 部門 | 角色 | 狀態 |
|---|---|---|---|---|
| `E1001` | 林雅雯 | 管理部 | 人資 | 在職 |
| `E1002` | 陳志豪 | 管理部 | 人資 | 在職 |
| `E2001` | 王建民 | 製造部 | 員工 | 在職 |
| `E2003` | 張雅琪 | 製造部 | 員工 | 在職 |
| `E3001` | 劉家銘 | 倉儲課 | 員工 | 在職 |
| `E2005` | 許志偉 | 製造部 | 員工 | 離職（用來測試停用帳號無法登入） |

其餘員工帳號可以用人資帳號登入後，在「員工」頁查看。

用員工帳號登入會看到兩個選單，用人資帳號登入會多出梯次管理、訓練紀錄查詢、課程、員工、職務、缺訓與到期、歷史紀錄補登七個選單。兩種角色都建議登入看看。

建議的試用順序（CR-01）：以 `E1001` 登入 →「缺訓與到期」看名單 →「梯次管理」點 2027-01-20 的 TR-101 梯次看應受訓／自願標示 → 登出改用 `E3001` 劉家銘登入，看「可報名課程」與「我的訓練紀錄」。

### 系統怎麼判斷「已結束」

梯次的「已結束」「今日上課」不是存在資料庫裡的狀態，而是拿上課日期跟**你電腦的今天日期**比較算出來的。種子資料的梯次日期是固定的，所以隨著日期往後，你看到的梯次狀態會跟著改變，這是正常現象。

CR-01 的「到期日」「即將到期」「已過期」也一樣是用今天的日期算出來的。期末報告的畫面與驗收案例以 **2026-12-13** 為今天，換一天操作，剩餘天數與名單內容會跟著變。

---

## 資料玩壞了怎麼辦

你在系統裡做的每一個動作都會直接寫進 `database.db`。系統**沒有**「重設資料」的功能，要回到原本的種子資料：

1. 在終端機按 `Ctrl + C` 停止系統
2. 重新從 GitHub 下載 `database.db`，覆蓋系統資料夾裡的同名檔案
   - 用 Git 取得的：在系統資料夾執行 `git checkout -- database.db`
   - 用 ZIP 取得的：重新下載 ZIP，只取出裡面的 `database.db`
3. 再執行一次 `node server.js`

> 建議在動手測試之前，先把 `database.db` 複製一份備份，玩壞時直接拿備份覆蓋，比重新下載快。

---

## 常見問題

| 狀況 | 原因與處理 |
|---|---|
| `node` 不是內部或外部命令 | Node.js 沒裝好，或裝完沒有重開終端機 |
| 無法載入 node:sqlite | Node.js 版本太舊，要 22.13 以上 |
| 找不到資料庫檔 database.db | 終端機的位置不對，或 `database.db` 被刪掉了。見〈確認目前的位置〉與〈資料玩壞了怎麼辦〉 |
| `EADDRINUSE`、port 8080 已被使用 | 另一個程式（例如示範系統 `SAD-Visitor`）佔用了 8080。先關掉它，或改用別的連接埠：PowerShell 執行 `$env:PORT=8081; node server.js`，macOS 執行 `PORT=8081 node server.js`，再開 <http://localhost:8081> |
| 重新啟動後被登出 | 正常現象。登入狀態只存在 `server.js` 的記憶體裡，重新啟動就會清空 |
| 畫面排版被擠壓 | 系統只針對 1280 像素以上的桌上型電腦螢幕設計，不支援手機 |

---

## 資料夾結構

```text
SAD-Training/
├── server.js            # 本機伺服器：提供畫面檔案與 API，讀寫 database.db
├── database.db          # SQLite 資料庫檔（含種子資料，進版控）
├── lib/                 # 共用程式
│   ├── db.js            #   開啟資料庫、交易、取得本機時間
│   ├── auth.js          #   密碼雜湊、登入狀態
│   ├── http.js          #   回傳 JSON、讀取請求內容、提供畫面檔案
│   ├── validate.js      #   欄位檢查與錯誤訊息
│   └── rules.js         #   梯次狀態的推導、報名檢查、個人訓練紀錄
├── routes/              # API，一個檔案對應一組功能
│   ├── auth.js          #   登入、登出
│   ├── enroll.js        #   可報名梯次、報名與取消、我的訓練紀錄
│   ├── sessions.js      #   梯次管理、代為報名、移除報名、結訓登錄
│   ├── records.js       #   訓練紀錄查詢
│   ├── admin.js         #   課程、員工帳號（CR-01：有效月數、複訓對象、職務）
│   └── training.js      #   CR-01：職務、缺訓與到期名單、CSV 匯出、歷史紀錄補登
├── public/              # 畫面（瀏覽器端）
│   ├── *.html           #   8 個畫面
│   ├── css/style.css
│   └── js/              #   每個畫面一支程式，加上共用的 common.js
├── db/schema.sql        # 建立 7 張資料表的 SQL
└── scripts/
    ├── create-db.js     # 產生種子資料庫（維護者用）
    └── migrate-cr01.js  # 把舊版 database.db 轉成 CR-01 版本（保留原有資料）
```

畫面與程式的對應：

| 編號 | 畫面 | 畫面檔 | API 程式 |
|---|---|---|---|
| UI-01 | 登入頁 | `public/login.html` | `routes/auth.js` |
| UI-02 | 可報名梯次（員工首頁） | `public/index.html` | `routes/enroll.js` |
| UI-03 | 我的訓練紀錄 | `public/my-records.html` | `routes/enroll.js` |
| UI-04 | 梯次管理（人資首頁） | `public/sessions.html` | `routes/sessions.js` |
| UI-05 | 梯次明細與名單 | `public/session.html` | `routes/sessions.js` |
| UI-06 | 訓練紀錄查詢 | `public/records.html` | `routes/records.js` |
| UI-07 | 課程管理 | `public/courses.html` | `routes/admin.js` |
| UI-08 | 員工管理 | `public/employees.html` | `routes/admin.js` |
| UI-09 | 職務與應受訓設定（CR-01） | `public/job-roles.html` | `routes/training.js` |
| UI-10 | 缺訓與即將到期名單（CR-01） | `public/gaps.html` | `routes/training.js` |
| UI-11 | 歷史訓練紀錄補登（CR-01） | `public/legacy.html` | `routes/training.js` |

---

## CR-01 修改內容

依期末報告〈玖〉的功能需求與業務規則實作，報告〈拾貳〉的 26 個驗收案例都已在 2026-12-13 的日期下測試通過。

| 項目 | 內容 |
|---|---|
| 新增資料表 | `job_roles` 職務、`role_required_courses` 職務應受訓課程、`legacy_completions` 上線前完成紀錄補登 |
| 新增欄位 | `employees.job_role_id` 所屬職務、`courses.valid_months` 有效月數、`courses.renews_course_id` 複訓對象 |
| 新增畫面 | UI-09 職務、UI-10 缺訓與到期（含 CSV 匯出）、UI-11 歷史紀錄補登 |
| 修改畫面 | UI-02 可報名課程與 UI-05 梯次明細顯示「應受訓／自願」；UI-03、UI-06 顯示職務、應受訓課程狀況與到期日；UI-07 加有效月數與複訓對象；UI-08 加職務 |
| 推算、不存欄位 | 到期日、訓練狀態（從未完成／有效／即將到期／已過期）、報名類別（應受訓／自願）都在查詢時算出 |
| 保留名額 | 尚未報名且沒有有效資格的應受訓者人數，大於或等於剩餘名額時，剩餘名額全部保留給應受訓者：名額顯示「（保留N）」，自願者自行報名或由人資代為報名都會被擋下。已額滿時不自動移除報名，由人資協調 |
| 不變的規則 | 除了保留名額的檢查以外，報名檢核、取消、移除報名、梯次管理與結訓登錄的規則都和原版相同 |
| 複訓課程 | 在複訓課的「這門課是哪一門課的複訓」選初訓課。完成複訓等同完成初訓，到期日依初訓課的有效月數計算，所以複訓課的有效月數欄位會鎖住。職務只設定初訓課程：職務的應受訓課程不能設為複訓課，複訓課也不會出現在「職務」頁的勾選清單 |

### 種子資料

| 職務 | 應受訓課程 | 員工 |
|---|---|---|
| 堆高機操作員 | TR-101、TR-103 | 黃俊傑、劉家銘 |
| 作業員 | TR-103 | 李宗翰、張雅琪、許志偉（離職） |
| 內部稽核員 | TR-201 | 謝東霖 |
| 倉管員、品管員、組長 | 無 | 蔡明哲、鄭淑惠、王建民 |

人資（林雅雯、陳志豪）沒有設定職務，不納入追蹤。有效月數是為了讓各種狀態都出現的**測試值**：TR-101 為 3 個月、TR-102 為 36 個月、TR-103 為 4 個月，其餘無期限。

### 已經有自己的資料怎麼辦

如果你在舊版裡已經操作出自己的資料，又想保留它們，可以不換 `database.db`，改用轉換程式：

1. 先把舊的 `database.db` 複製一份備份
2. 把舊的 `database.db` 放進這個資料夾，覆蓋同名檔案
3. 執行 `node scripts/migrate-cr01.js`

轉換後原有資料都保留，新欄位一律空白，需要自己到「職務」「員工」「課程」頁設定。

### 順便修正的原版問題

原版「課程」「員工」頁按「儲存」後會出現「form.reset is not a function」的錯誤訊息（資料其實已儲存），「清除」按鈕也沒有作用。原因是表單裡「清除」按鈕的 `id="reset"` 蓋掉了表單內建的 `reset()`。CR-01 的新畫面也用到同樣的寫法，所以一併修正。
