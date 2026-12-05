# CLAUDE.md — Web 3D Digital Twin: Ô lắp ráp – kiểm tra – đóng gói 4 Robot quanh Mâm xoay

> Tệp này là **hiến pháp của dự án**. Mọi thay đổi code phải tuân thủ. Khi tài liệu và code mâu thuẫn:
> **các bảng tọa độ trong mục 4 là nguồn sự thật duy nhất** — sửa code cho khớp bảng, hoặc sửa bảng trước (kèm cập nhật `js/config.js` và chạy lại `validateLayout()`), không bao giờ sửa lén một con số trong code.

---

## 0. Tóm tắt hệ thống

Digital Twin thời gian thực (mục tiêu 60 FPS) của dây chuyền:

```
Băng tải vào ─► [R1 SCARA] ─► Ô1 ─► (xoay 90°) ─► Ô2 [R2 MotoMINI+kẹp: đặt nắp]
                                  ─► Ô3 [R3 MotoMINI+vít/laser: MOVL 4 góc]
                                  ─► Ô4 [R4 6-DOF lớn+giác hút: xếp 2x2] ─► Băng tải ra + thùng carton
                 NG ─► Thùng phế phẩm (Reject Bin)
```

Điều khiển tập trung kiểu **PLC Yaskawa MP3300** (logic tuần tự + I/O), 4 bộ điều khiển robot kiểu **YRC1000micro** (chạy chương trình INFORM: `MOVJ`, `MOVL`, `DOUT`, `TIMER`, `WAIT`…), giao diện **SCADA/HMI** theo theme công nghiệp tối.

---

## 1. Công nghệ bắt buộc & cách chạy

- **HTML5 + CSS3 + JavaScript ES Modules thuần.** Three.js nạp qua **CDN bằng `importmap`** (ghim phiên bản, ví dụ `three@0.160.0`), kèm `OrbitControls` từ `three/addons/`.
- **CẤM**: Webpack/Vite/Rollup/npm build, TypeScript, framework UI (React/Vue…), thư viện chart/ngoài Three.js. Không cần `node_modules`.
- **Ngoại lệ có điều kiện (Giai đoạn 3 — thị giác, Task 20):** được nạp thêm **`onnxruntime-web`** từ CDN (ghim phiên bản cụ thể), qua một mục `importmap` riêng và **chỉ bằng `import()` động** trong `js/vision/aiClassifier.js`. Đây là phần **tùy chọn**: không nạp được (offline, CDN lỗi, thiếu mô hình `.onnx`) thì bộ phân loại tự **rơi về phân tích đặc trưng ảnh bằng JS thuần** và giao diện báo rõ đang dùng chế độ nào; mọi test bắt buộc phải đạt ở chế độ JS thuần. Không thêm thư viện ngoài nào khác.
- Chạy bằng một trong hai cách (ES Module **không chạy được qua `file://`**):
  ```powershell
  python -m http.server 8080      # rồi mở http://localhost:8080
  ```
  hoặc VS Code **Live Server**.
- `index.html` khai báo importmap:
  ```html
  <script type="importmap">
  { "imports": {
      "three": "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js",
      "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/" } }
  </script>
  <script type="module" src="js/main.js"></script>
  ```
- Mọi module khác chỉ `import * as THREE from 'three'` và `import { OrbitControls } from 'three/addons/controls/OrbitControls.js'`. Không import bằng URL tuyệt đối ở nơi khác.

---

## 2. Kiến trúc thư mục

```
Web3D_4Robot_RotaryCell/
├─ index.html                 # khung trang + importmap + vùng canvas + vùng SCADA
├─ CLAUDE.md  TASK.md
├─ css/
│  ├─ theme.css               # biến màu, font, kích thước (Industrial Dark SCADA)
│  ├─ layout.css              # lưới trang: header / viewport 3D / panel phải / status bar
│  ├─ components.css          # nút, LED, tab, bảng, slider, log
│  ├─ pendant.css             # (GĐ2) cửa sổ Teach Pendant nổi
│  └─ vision.css              # (GĐ3) khung xem ảnh camera P1 (Task 19) / Vision Monitor (Task 21)
├─ js/
│  ├─ main.js                 # khởi tạo + vòng lặp; KHÔNG chứa logic nghiệp vụ
│  ├─ config.js               # ★ NGUỒN SỰ THẬT: toạ độ, kích thước, spec robot, I/O map, timing
│  ├─ utils/                  # coords.js (đổi hệ trục), math.js, rng.js (seeded), eventBus.js, assert.js
│  ├─ scene/                  # CHỈ dựng/cập nhật mesh Three.js (View)
│  │   sceneManager.js  cameras.js  lights.js  floorDeck.js  rotaryTable.js
│  │   infeedConveyor.js  outfeedConveyor.js  fixtures.js  products.js  zoneOverlay.js
│  │   ghostRobot.js  pathPreview.js          # (GĐ2, Task 18) robot "bóng" + quỹ đạo xem trước
│   bodyTexture.js  visionCamera.js        # (GĐ3, Task 19) texture mặt thân (tem + lỗi) · camera trực giao P1 → WebGLRenderTarget
│  ├─ vision/                 # (GĐ3, Task 19–21) thị giác máy — Model thuần (không THREE/DOM), test được headless
│  │   poseModel.js           #   (Task 19) tư thế thân trên băng + "ngoại hình" mặt thân (tem, lỗi) + sự thật nền
│  │   calibration.js         #   (Task 19) pixel (u,v,θ) → Robot World → Base Frame R1; `fit()` từ các cặp điểm
│  │   cvProcessor.js         #   (Task 20) trừ nền, tìm blob, tâm + góc θ bằng Image Moments
│  │   aiClassifier.js        #   (Task 20) phân loại OK/NG từ ảnh: ONNX Runtime Web hoặc đặc trưng ảnh JS thuần (§1)
│  │   visionPipeline.js      #   (Task 21) ghép ảnh → xử lý → kết luận + kế hoạch gắp cho PLC; "oracle" khi headless
│  │   pickPlanner.js         #   (Task 21) chọn yaw gắp/đặt của R1 theo giới hạn J4
│  ├─ robots/                 # mesh + khớp của từng robot (View của robot)
│  │   robotBase.js  scara4.js  robot6dof.js  tools/{vacuumHead,gripper2f,screwLaserHead,suctionPad}.js
│  ├─ kinematics/             # TOÁN THUẦN, không import THREE (trừ khi bắt buộc), test được trong Node/trình duyệt
│  │   scaraKin.js  sixDofKin.js  trajectory.js  limits.js
│  │   frames.js                              # (GĐ2, Task 16) User Frame (ORG/XX/XY) & Tool Frame
│  │   dh.js                                  # (GĐ2, Task 13) bảng DH + bán kính tầm với
│  ├─ control/                # Model + logic điều khiển (không đụng mesh)
│  │   plc.js (MP3300)  ioMap.js  interlocks.js  yrc.js (bộ điều khiển robot)
│  │   inform/{parser.js, interpreter.js, programs/r1.js … r4.js, positions.js}
│  │   inform/motion.js (GĐ2, Task 18: dựng quỹ đạo MOV — dùng chung cho YRC, FWD/BWD và xem trước)
│  │   userMotion.js (Task 18: phần của YRC cho job người dùng — TEST/PLAY, bước FWD/BWD, chuyển động có chặn)
│  │   inform/{variables.js (GĐ2, Task 15: B/I/D), conditions.js (Task 15: điều kiện dùng chung), jbi.js (GĐ2, Task 14: xuất/nạp .JBI)}
│  │   teach/{pendantModel.js (Task 16), teachStore.js, sampleJobs.js, sandbox.js (Task 17)}   # (GĐ2)
│  │   teach/{enableSwitch.js, jogController.js, manualJog.js, userFrames.js, pendantDisplay.js}  # (Task 16, tách khỏi pendantModel)
│  │   teach/{teaching.js, pointEditor.js, jobEditor.js, informList.js, jobSyntax.js, pointCheck.js, teachData.js, jobFiles.js}  # (Task 17: dạy điểm, soạn job, tệp)
│  │   teach/{jobRunner.js, stepRun.js, jobProgram.js, pathPlan.js, previewModel.js, dryRun.js, deploy.js}  # (Task 18: TEST/PLAY, xem trước, triển khai)
│  │   udpMock.js (HSES 10040)  cellModel.js (trạng thái vật lý của sản phẩm)  zoneGuard.js  demo.js
│  └─ ui/                     # DOM/SCADA (không đụng logic)
│      hud.js  controlBar.js  cameraBar.js  tabs.js  tabOverview.js  tabJog.js  tabInform.js  udpMonitor.js
│      panelToggle.js                          # thu gọn / mở rộng panel SCADA
│      tabTheory.js  kinDiagram.js  workspaceMap.js  svg.js      # (GĐ2, Task 13) tab Nguyên lý
│      docs/{robotDocs.js, fkExplain.js, motominiRef.js}         #   chữ · FK/IK thay số · số liệu máy thật để đối chiếu
│      tabSource.js  codeView.js (< 120 dòng)  sourceManifest.js # (GĐ2, Task 14) trình xem mã nguồn
│      pendant/{pendant.js, …}                                   # (GĐ2, Task 16–18) Teach Pendant ảo (jobScreen, variableScreen, trialScreen, playPanel…)
│      files.js                               # (GĐ2, Task 17) tải tệp / đọc tệp người dùng chọn
│      visionMonitor.js                       # (GĐ3, Task 21) Vision Monitor (PIP): ảnh gốc / mặt nạ / kết quả AI, Chụp nền, công tắc tư thế
└─ tests/                     # trang HTML tự chạy test (không build): harness.js, coords.html, kin.html, layout.html, plc.html …
                              # (GĐ2) theory, source, inform2, frames, pendant, teach, play — tất cả nằm trong all.html
                              # (GĐ3) visionCam (Task 19: tư thế, lỗi, camera, hiệu chuẩn), vision (Task 20: xử lý ảnh + phân loại)
```

### 2.1 Luật phụ thuộc (một chiều, vi phạm = lỗi kiến trúc)

```
config, utils  ◄── kinematics ◄── control ◄── (main)
config, utils  ◄── vision ◄── control ◄── (main)          (GĐ3: vision là Model thuần như kinematics)
config, utils  ◄── scene, robots ◄── (main)
control  ──(sự kiện / state)──►  ui, scene, robots     (control KHÔNG import scene/robots/ui)
```

- **Tách Model – View:** logic (PLC, YRC, INFORM, cellModel, kinematics) chạy được **không cần Three.js/DOM** (chế độ *headless*, dùng cho test). Mesh chỉ *đọc* trạng thái (góc khớp, vị trí sản phẩm, trạng thái băng tải) rồi vẽ.
- `main.js` là nơi duy nhất nối các lớp lại với nhau.
- Mỗi tệp ≤ ~400 dòng; mỗi class một trách nhiệm.
- **(GĐ3)** `js/vision/` **không** import THREE/DOM/scene/ui. Ranh giới duy nhất giữa chụp ảnh và xử lý ảnh là một **đối tượng ảnh thuần** `{ width, height, data: Uint8ClampedArray RGBA, hàng đầu = Bắc }`: `scene/visionCamera.js` (View) render và đọc ảnh theo sự kiện `visionTrigger` do Model phát khi `DO_08` bật; `vision/` chỉ nhận ảnh đó. Mọi ngẫu nhiên của thị giác (tư thế, lỗi) dùng **dòng PRNG riêng có seed** của `cellModel`, để bật/tắt thị giác không làm đổi dãy OK/NG của dòng chính.
- **(GĐ2)** `control/teach/` là Model thuần như phần còn lại của `control/`: lưu trữ được **tiêm vào** (adapter `localStorage` tạo trong `main.js`, bộ nhớ RAM khi test headless) — `control/` không gọi `localStorage`/`fetch`/DOM trực tiếp. `ui/docs/robotDocs.js` chỉ chứa chữ; mọi số liệu kỹ thuật hiển thị đọc từ `config.js`/`kinematics`. `ui/tabSource.js` được `fetch()` các tệp nguồn cùng origin (chỉ đọc, chỉ ở lớp UI).

---

## 3. Hệ trục tọa độ & đơn vị

### 3.1 Hai hệ trục

| | **Three.js (World View)** | **Robot / PLC (Z-up, tay phải)** |
|---|---|---|
| Lên | **+Y** | **+Z** |
| Phải (Đông) | +X | +X |
| Về phía người xem (Nam) | **+Z** | **−Y** |
| Hướng Bắc (xa người xem) | −Z | +Y |
| Đơn vị | **mét** (1 unit = 1 m) | **mm** (INFORM, UI, spec) |
| Góc | radian | độ |

**Phép ánh xạ duy nhất** (robot → Three), kiểm tra tay phải đã đúng:

```
Three.x =  Robot.X · 0.001
Three.y =  Robot.Z · 0.001
Three.z = −Robot.Y · 0.001
```

Ma trận đổi cơ sở `M` (robot→Three): hàng `[1,0,0]`, `[0,0,1]`, `[0,−1,0]`. Quaternion: `q_T = M q_R M⁻¹`.

- **Chỉ `js/utils/coords.js` được phép đổi hệ trục** (`rToT`, `tToR`, `yawRtoT`, …). Cấm viết `-z`, `swap y/z` rải rác ở nơi khác.
- **Gốc Robot World** = điểm trên sàn ngay dưới tâm mâm xoay. Z_robot = chiều cao so với **sàn** (mặt làm việc = 800 mm).
- **Robot Base Frame (BF)** của từng robot: gốc tại **mặt bích đế** (nằm trên mặt phẳng làm việc, Y_Three = 0.80), trục **+X_BF hướng về tâm mâm xoay**, +Z_BF lên. Toàn bộ điểm dạy (`P###`) và lệnh INFORM của robot đó nằm trong BF của nó, đơn vị mm → **Z_BF = chiều cao so với mặt phẳng làm việc** (Z_BF = 0 là mặt bàn).

### 3.2 Dựng robot trong hệ Z-up bằng một nhóm xoay

Mỗi robot dựng như sau để *toàn bộ đại số động học viết bằng Z-up*, không phải nghĩ tới Y-up:

```js
const base = new THREE.Group();          // đặt tại vị trí đế (Three), rotation.y = yaw robot (rad)
const zUpRoot = new THREE.Group();       // rotation.x = -Math.PI/2  ⇒ (x,y,z)_zup → (x, z, −y)_Three  ✔ đúng phép ánh xạ
base.add(zUpRoot);                       // mọi link/khớp là con của zUpRoot, xoay khớp quanh trục cục bộ Z/Y/X theo Z-up
```

- **Yaw của robot** φ (độ, quay CCW quanh +Z_robot) ⇒ `base.rotation.y = φ·π/180` (cùng chiều, đã kiểm chứng).
- `CylinderGeometry`/`CapsuleGeometry` của Three có trục **Y**; trong `zUpRoot` phải `geometry.rotateX(Math.PI/2)` để trục thành **Z** (dùng helper `makeCylinderZ()` trong `robots/robotBase.js`).

### 3.3 Quy ước khớp (áp dụng cho kinematics VÀ mesh — phải khớp tuyệt đối)

- Mọi góc dương theo **quy tắc bàn tay phải** quanh trục khớp.
- **SCARA (R1), 4 bậc** `[J1, J2, J3, J4]`: J1, J2 quanh **+Z**; **J3 = hành trình quill (m)** 0…0.15, `z_TCP = 0.15 − J3` (so với mặt làm việc, khi tool dài 0.07 và mặt phẳng tay = 0.22 trên mặt làm việc); J4 quanh +Z (xoay đầu hút). `yaw_tool = J1 + J2 + J4`.
- **6-DOF (R2, R3, R4)** `[J1…J6]` — mô hình rút gọn **a1 = 0, cổ tay cầu không offset** để IK giải tích:
  - Pose 0: thân vuông góc đứng (cánh tay trên thẳng lên), cẳng tay nằm ngang hướng +X_BF, mặt bích hướng +X.
  - J1 quanh **+Z**; J2, J3, J5 quanh **+Y_cục bộ** (J2 > 0 nghiêng cánh tay trên về phía trước; J3 > 0 cúi cẳng tay xuống; J5 > 0 cúi mặt bích xuống); J4, J6 quanh trục dọc cẳng tay / trục mặt bích.
  - Góc cúi cẳng tay so với phương ngang ψ = J2 + J3; mặt bích cúi = ψ + J5.
  - **Tool luôn hướng xuống (−Z):** `J4 = 0`, `J5 = 90° − J2 − J3`, `yaw_tool = J1 − J6`.
  - Cấu hình IK **cố định, khuỷu hướng lên (elbow-up)**; cấm đổi cấu hình giữa chu trình (tránh lật khuỷu). SCARA cố định `J1 = θ + α` (θ: góc hướng tới điểm, α = acos((L1²+r²−L2²)/(2·L1·r))).
- FK/IK luôn trả/nhận **mm & độ ở lớp API ngoài (UI/INFORM)**, **mét & radian ở lớp nội bộ**; chuyển đổi chỉ ở ranh giới, đặt tên hậu tố khi dễ nhầm: `x_mm`, `q_rad`, `q_deg`.

### 3.4 Chiều quay của mâm xoay

- Thứ tự trạm: **Ô1 (Tây) → Ô2 (Bắc) → Ô3 (Đông) → Ô4 (Nam)** = **quay CW nhìn từ trên xuống**.
- Trong Three: `table.rotation.y = −index · π/2` (mỗi lần index giảm π/2). Kiểm: điểm Tây `(−0.30,0)` → `(0,−0.30)` = Bắc ✔.
- Trong hệ robot (Z-up): quay **−90°** quanh +Z mỗi lần.
- Sau khi kết thúc index, **ép (snap) góc về đúng bội của π/2** (loại sai số dấu phẩy động).
- Nest vật lý `j` (0..3) ban đầu ở trạm `j+1`; sau `n` lần index, nest `j` ở trạm `((j + n) mod 4) + 1`. Sản phẩm là **con (child) của nest**, nhờ vậy quay cùng mâm.

---

## 4. BẢNG TỌA ĐỘ CHUẨN (Single Source of Truth → `js/config.js`)

Quy ước hiển thị: `Three (x, y, z)` mét — `Robot (X, Y, Z)` mm. Mặt phẳng làm việc `WORK_Y = 0.800 m`.

### 4.1 Hằng số mặt phẳng

| Tên | Giá trị | Ghi chú |
|---|---|---|
| `FLOOR_Y` | 0.000 | sàn |
| `DECK_TOP_Y` | 0.780 | mặt bàn máy (thấp hơn mặt làm việc 20 mm để không z-fight) |
| `WORK_Y` | **0.800** | mặt băng tải, mặt mâm xoay, mặt đế robot, mặt khay nắp |
| `SIM_DT` | 1/120 s | bước mô phỏng cố định (≈ chu kỳ scan MP3300 ~8 ms) |

### 4.2 Mâm xoay & 4 trạm (tâm mâm = gốc XZ)

| Đối tượng | Three (x, y, z) | Robot (X, Y, Z) mm | Ghi chú |
|---|---|---|---|
| Tâm mâm xoay `T` | (0, 0.80, 0) | (0, 0, 800) | bán kính tấm mâm **0.42 m**, vòng tròn nest R = **0.30 m** |
| **Ô1 (S1)** – Tây | (−0.30, 0.80, 0) | (−300, 0, 800) | R1 đặt thân |
| **Ô2 (S2)** – Bắc | (0, 0.80, −0.30) | (0, +300, 800) | R2 đặt nắp |
| **Ô3 (S3)** – Đông | (0.30, 0.80, 0) | (+300, 0, 800) | R3 siết/laser |
| **Ô4 (S4)** – Nam | (0, 0.80, +0.30) | (0, −300, 800) | R4 gắp thành phẩm |

Nest = ô lõm vuông 0.075 × 0.075 m, sâu 3 mm, tâm đúng tại tọa độ trạm. **Sàn nest nằm đúng `WORK_Y` (nơi sản phẩm tựa vào, Z_BF = 0); mặt tấm mâm cao hơn sàn nest 3 mm (Y = 0.803).** Thời gian index: `T_INDEX = 1.0 s` (easing cosine).

### 4.3 Băng tải & thiết bị phụ trợ

| Đối tượng | Three (x, y, z) | Robot (X, Y) mm | Kích thước / ghi chú |
|---|---|---|---|
| Băng tải vào (Infeed) | x ∈ [−1.95, −0.92], z = 0 | y = 0 | rộng 0.14, mặt băng Y = 0.80, chạy chiều +X, tốc độ 0.20 m/s |
| Điểm sinh sản phẩm | (−1.85, 0.80, 0) | (−1850, 0) | sinh khi băng còn chỗ trống |
| **Điểm gắp R1 `P1`** (vật dừng) | (−1.00, 0.80, 0) | (−1000, 0) | tâm thân vỏ khi dừng |
| Cữ chặn (stopper) | x = −0.95 | | ngay sau mép trước thân (mép trước = −0.97) |
| **Cảm biến quang `DI_11`** | tia tại x = −0.97, đặt tại z = ±0.09 | | phát hiện mép trước thân ⇒ dừng băng |
| Camera thị giác (cantilever) | ống kính (−1.00, 1.25, 0); trụ tại z = +0.30 | | nhìn thẳng xuống `P1`; trụ đặt phía **Nam** (xa R1) |
| Thùng phế phẩm (Reject Bin) | (−1.05, 0.80, −0.40) | (−1050, +400) | 0.16 × 0.16 × 0.10 (cao) |
| Khay/hộp cấp nắp (Lid Magazine) `LP` | (0.36, 0.80, −0.70) | (+360, +700) | 0.12 × 0.12; luôn *trình* 1 nắp tại vị trí cố định (nạp vô hạn, tự refill) |
| Băng tải ra (Outfeed) | x ∈ [−0.05, 1.65], z = 1.10 | y = −1100 | rộng 0.22, Y = 0.80, chạy chiều +X, 0.25 m/s |
| Điểm sinh thùng rỗng | (0.05, 0.80, 1.10) | | |
| **Vị trí xếp `C4`** (tâm thùng) | (0.40, 0.80, 1.10) | (+400, −1100) | cảm biến thùng `DI_14` |
| Điểm thùng biến mất | x = 1.55 | | khi tới đây thì xóa thùng, đếm +1 thùng |

4 ô trong thùng (offset so với `C4`, Three), thứ tự xếp **k0→k3**:

| k | offset (dx, dz) | Three (x, z) tuyệt đối |
|---|---|---|
| 0 | (−0.035, −0.035) | (0.365, 1.065) |
| 1 | (+0.035, −0.035) | (0.435, 1.065) |
| 2 | (−0.035, +0.035) | (0.365, 1.135) |
| 3 | (+0.035, +0.035) | (0.435, 1.135) |

### 4.4 Vị trí đế robot (đặt lên mặt phẳng làm việc, Y = 0.80)

| Robot | Loại | Three (x, y, z) | Robot (X, Y) mm | Yaw φ (độ, quanh +Z_robot) | `base.rotation.y` |
|---|---|---|---|---|---|
| **R1** | SCARA 4-DOF + đầu hút chân không | (−0.66, 0.80, −0.34) | (−660, +340) | **−27.26°** | −0.4758 rad |
| **R2** | 6-DOF kiểu MotoMINI + kẹp 2 ngón | (0, 0.80, −0.70) | (0, +700) | **−90°** | −π/2 |
| **R3** | 6-DOF kiểu MotoMINI + vít/laser | (0.70, 0.80, 0) | (+700, 0) | **180°** | π |
| **R4** | 6-DOF cỡ lớn + giác hút | (0, 0.80, +0.80) | (0, −800) | **+90°** | π/2 |

(`−27.26° = −atan2(0.34, 0.66)`: trục +X_BF của R1 hướng về tâm mâm. R2/R3/R4 hướng chính xác về tâm.)

Bán kính thân đế: R1 0.06, R2/R3 0.07, R4 0.09. Khoảng cách tâm mâm→đế: R1 0.742, R2 0.70, R3 0.70, R4 0.80 (> 0.42 + bán kính đế + 0.05 ⇒ đế không chạm mâm).

### 4.5 Điểm làm việc trong **Base Frame** (mm, đã tính sẵn — dùng để test)

Khoảng cách `r` = bán kính ngang từ trục J1; `%` = r / tầm với ngang tối đa.

| Robot | Điểm | Tọa độ BF (X, Y) mm | r (mm) | Tầm tối đa | % |
|---|---|---|---|---|---|
| R1 | `P1` (gắp trên băng) | (−146.5, −457.9) | 481 | 600 | 80 % |
| R1 | `S1` (đặt lên mâm) | (475.7, −137.4) | 495 | 600 | 82.5 % |
| R1 | Reject Bin | (−374.2, −125.3) | 395 | 600 | 66 % |
| R2 | `LP` (gắp nắp) | (0, +360) | 360 | 500 | 72 % |
| R2 | `S2` (đặt nắp) | (400, 0) | 400 | 500 | 80 % |
| R3 | `S3` tâm | (400, 0) | 400 | 500 | 80 % |
| R3 | 4 góc contour (±22 mm quanh tâm) | (422,−22) → (378,−22) → (378,+22) → (422,+22) | ≤ 423 | 500 | ≤ 84.6 % |
| R4 | `S4` (gắp thành phẩm) | (500, 0) | 500 | 850 | 59 % |
| R4 | `C4` tâm thùng | (−300, −400) | 500 | 850 | 59 % |
| R4 | ô k0 / k1 / k2 / k3 | (−265,−365) / (−265,−435) / (−335,−365) / (−335,−435) | 451 / 509 / 495 / 549 | 850 | 53–65 % |

**Luật**: mọi điểm làm việc phải có `% ≤ 85 %` và giải được IK trong giới hạn khớp; `validateLayout()` kiểm tra tại lúc khởi động và **ném lỗi** nếu vi phạm.

### 4.6 Thông số robot (tối thiểu, đặt trong `config.js → ROBOTS`)

| | **R1 SCARA** | **R2 / R3 (MotoMINI-like)** | **R4 (6-DOF lớn)** |
|---|---|---|---|
| Kích thước link | L1 = 0.30, L2 = 0.30 (tầm 0.60) | d1 = 0.15, a2 = 0.26, d4 = 0.24, d6 = 0.04 (tầm ngang 0.50) | d1 = 0.30, a2 = 0.45, d4 = 0.40, d6 = 0.08 (tầm ngang 0.85) |
| Tool (dài từ mặt bích) | vacuum head 0.07 | R2: kẹp 2 ngón 0.12; R3: đầu vít/laser 0.12 | giác hút 0.18 |
| Giới hạn khớp (độ) | J1 ±150, J2 ±150, J3 0…0.15 m, J4 ±200 | J1 ±170, J2 −90…+120, J3 −120…+120, J4 ±170, J5 −120…+120, J6 ±270 | J1 ±170, J2 −90…+130, J3 −130…+130, J4 ±180, J5 −125…+125, J6 ±360 |
| Tốc độ khớp tối đa (100 %) | J1,J2: 360 °/s; J3: 0.5 m/s | 300 °/s | 200 °/s |
| Cao hành trình `Z_travel` (Z_BF) | 100 mm | 150 mm | 200 mm |
| Cao tiếp cận `H_APP` | 50 mm (ở mọi robot, thẳng đứng phía trên điểm gắp/đặt) | | |
| Màu | thân trắng/xám, điểm nhấn cam | xanh Yaskawa `#1e6fd9` + trắng | xanh đậm `#144a9c` + trắng |

Mặt phẳng tay SCARA nằm ở Y = 1.02 (cao hơn mặt làm việc 0.22) ⇒ thấp hơn ống kính camera (Y = 1.25) 0.23 m; đỉnh hộp bao SCARA ≤ 1.10.

### 4.7 Kích thước sản phẩm & cao độ gắp/đặt (so với mặt làm việc, Z_BF của TCP)

| Vật | Kích thước | Ghi chú |
|---|---|---|
| Thân vỏ | 0.060 × 0.060 × 0.030 | thành 4 mm, có lòng; **OK**: xám nhôm `#c8ced6`; **NG**: gắn nhãn đỏ sau khi camera chấm |
| Nắp | 0.060 × 0.060 × 0.006 | xanh `#2a7fff` |
| Sản phẩm hoàn thiện | 0.060 × 0.060 × **0.036** | nắp nằm trên mặt thân |
| Thùng carton | ngoài 0.170 × 0.170 × 0.050; lòng 0.150 × 0.150; đáy dày 0.004 | nâu `#b98b5e` |

| Thao tác | Z_BF của TCP (mm) |
|---|---|
| R1 hút thân trên băng / đặt lên Ô1 | 30 (mặt trên thân) |
| R1 thả vào thùng phế phẩm | 120 (thả từ trên) |
| R2 kẹp nắp tại `LP` | 3 (giữa độ dày nắp, kẹp mép) |
| R2 đặt nắp lên thân tại Ô2 | 33 (đáy nắp trùng mặt trên thân 30) |
| R3 contour tại Ô3 (đầu vít/laser) | 46 (cách mặt nắp 36 là 10 mm) |
| R4 hút thành phẩm tại Ô4 | 36 (mặt trên nắp) |
| R4 đặt vào thùng | 40 (đáy sản phẩm chạm đáy thùng: 4 + 36) |

### 4.8 Sơ đồ nhìn từ trên xuống (minh họa — số liệu chuẩn nằm ở bảng; Bắc = trên, Đông = phải; 1 ký tự ≈ 0.05 m ngang)

```
x:        -1.95        -1.00 -0.66  -0.30   0      0.30  0.70             1.65
z=-0.70 |                                        R2     LP
z=-0.34 |                  BIN      R1           S2
z= 0.00 | ===================P1            S1   MÂM    S3      R3
z=+0.30 |                                        S4
z=+0.80 |                                        R4
z=+1.10 |                                       =========C4=======================►
```

### 4.9 Vùng làm việc an toàn của TCP (AABB trong Three, XZ; Y từ 0.80 đến 1.30) — **đôi một KHÔNG ĐƯỢC giao nhau**

| Vùng | x_min | x_max | z_min | z_max | Chứa |
|---|---|---|---|---|---|
| `Z1` (R1) | −1.15 | −0.18 | −0.52 | +0.12 | `P1`, `S1`, thùng phế phẩm |
| `Z2` (R2) | −0.12 | +0.50 | −0.90 | −0.20 | `LP`, `S2` |
| `Z3` (R3) | +0.14 | +0.60 | −0.12 | +0.12 | `S3` |
| `Z4` (R4) | −0.12 | +0.60 | +0.20 | +1.30 | `S4`, `C4`, 4 ô thùng |

Khe hở tối thiểu giữa các vùng: Z1–Z2 0.06 (theo X), Z2–Z3 0.08, Z3–Z4 0.08 (theo Z), Z1–Z4 0.06. Vị trí HOME (mục 5.3) của mỗi robot nằm trong vùng của nó.

### 4.10 Thị giác máy tại P1 (GĐ3, Task 19–21 → `config.js → VISION`)

**Camera:** `OrthographicCamera` đặt **thẳng dưới ống kính** `INFEED.camera` (hạ 0.02 m để không chụp thân camera), nhìn xuống −Y_Three, cắt gần/xa 0.01 / 0.60 m. Render ra `WebGLRenderTarget` **256 × 256** (sRGB, MSAA ×4) khi PLC bật `DO_08` (sự kiện `visionTrigger`). Vùng nhìn vuông **0.20 × 0.20 m** ⇒ **0.78125 mm/px**, tâm ảnh = P1.

**Trục ảnh:** hàng đầu = **Bắc**, cột đầu = **Tây**: `u` tăng → +X_robot (Đông), `v` tăng → −Y_robot (Nam); tâm pixel = chỉ số + 0.5. Góc ảnh θ đo **CCW nhìn từ trên** (= chiều dương quanh +Z_robot, = `rotation.y` của Three): `θ = atan2(−dv, du)`. Hiệu chuẩn danh định là phép đồng dạng thuận (không phản chiếu) trên `(u, −v)`; BF của R1 suy ra bằng `robotWorldToBf`, `rz_BF = θ_world − yaw_R1`.

**Tư thế thân trên băng** (so với P1 danh định do cữ chặn giữ; `p.x`, cảm biến `DI_11` và cữ chặn **không đổi**): `dx ∈ [−12, +12] mm` (dọc băng, +X_Three), `dz ∈ [−25, +25] mm` (ngang băng, trục z Three — Y_robot = −dz), `θ ∈ [−45°, +45°]`. Khi thân xoay, `dx` và `dz` bị **co lại** để bốn góc thân cách **mặt tựa** của cữ chặn (cữ dày 10 mm, tâm ở x = −0.95 ⇒ mặt tựa cách P1 45 mm) ≥ 1 mm và cách thanh dẫn bên ≥ 2 mm (θ = 45° ⇒ `dx ≤ +1.6`). **Bật / tắt:** mặc định của **thư viện** (`VISION.RANDOM_POSE`, dùng bởi `new Sim()` / `new CellModel()` / mọi trang test cũ) là **tắt** (mọi giá trị 0); **ứng dụng** (`main.js`) **bật mặc định** (`?pose=0` hoặc công tắc trên Vision Monitor để tắt). R1 gắp bù tư thế theo §6.4.1; khi tắt, thị giác vẫn chạy và đo ra ≈ điểm P1 danh định. Thân đặt bằng tay (`DebugSetup.prepareP1`, sandbox, R/T/Y/U) luôn tư thế 0. Bật mà R1 không bù thì TCP danh định tại P1 **không với tới** thân lệch > 2 mm (`TOOLING.pickTol`).

**Mặt trên thân (texture đáy lòng 52 × 52 mm):** đáy xám `#8a94a0` (± 8 mức sáng tự nhiên); **tem** trắng 30 × 12 mm, tâm lệch **+12 mm theo +y thân** (hướng "trước") kèm khối mực ở đầu −x ⇒ định hướng được trên cả 360° (thân vuông có mô-men đối xứng nên không dùng được cho θ). OK: tem dán trong dung sai ±1.0 mm, ±1.5°. NG = đúng một lỗi, chọn đều: **vết xước** (1–3 nét, rộng 1.4–2.2 mm, dài 14–36 mm, phần nhìn thấy ngoài chỗ tem che ≥ 12 mm), **tem lệch** (dời 4.5–8 mm, xoay thêm 6–15°), **sai màu đáy** (cam / lục / tím). Nhãn đỏ "X" trên thân là kết quả **sau** khi chấm, không có mặt khi camera chụp (cùng chùm sáng camera và tia quang đều `hideInVision`).

**Kết luận của camera (Task 21):** sau `DO_08` và `T_VISION` (0.8 s mô phỏng) **và** khi ảnh đã được xử lý, `p.verdict = { ng, code, confidence, x_mm, y_mm, rz_deg, theta_deg, plan, mode }` được ghi (`model.setVerdict`), `p.inspected = true` ⇒ `DI_10` lên; `IN#(3)` của R1 = `verdict.ng`. Không thấy thân trong ảnh ⇒ chụp lại (tối đa 3 lần), vẫn không thấy ⇒ báo động nhẹ `VISION` và dọn thân khỏi băng (không chốt E-Stop). **Chế độ `oracle`** (không có View, tức headless): kết luận và toạ độ lấy từ sự thật nền với độ chính xác tuyệt đối — dùng cho test mô hình điều khiển / robot; chế độ `image` (có `visionCamera`) mới là xử lý ảnh thật. Độ tin cậy: `features` = 0.5 + 0.5·|log₂(điểm cao nhất)| (kẹp ≤ 1; 0.5 = sát ngưỡng), `onnx` = xác suất softmax.

**Dung sai:** hiệu chuẩn pixel → Base Frame R1 < **0.5 mm**; kiểm bằng đầu–cuối (ảnh render thật → tâm tem → so với sự thật nền `groundTruthMm`).

**Xử lý ảnh (Task 20, `vision/cvProcessor.js`):** (1) **ảnh nền** = băng trống chụp một lần (`setBackground`, tương đương `Get Background`); (2) tiền cảnh = **sáng hơn nền** ≥ 60 (tổng 3 kênh) **và** tổng ≥ 230 ⇒ bóng đổ (tối hơn nền) và vạch cuộn của băng (≤ 206) không lọt vào; (3) blob 4-liên-thông lớn nhất ≥ 1500 px, lấp lỗ; (4) **Image Moments**: `m00, m10, m01 → (u_c, v_c)`; `μ20, μ02, μ11 → θ_trục = ½·atan2(2μ11, μ20 − μ02)` (v xuống ⇒ CCW = −θ_trục); đường viền thân vuông **đẳng hướng** nên θ của thân lấy từ **mô-men bậc 4** `M = Σ(x+iy)⁴` (`arg M = π + 4θ` ⇒ θ mod 90°), còn **tem** (HSV: S ≤ 0.12, V ≥ 0.92; lấp lỗ mực) cho trục dài (mod 180°) và **khối mực ở đầu −x** chọn chiều (mod 360°) — θ cuối = θ mod 90° gần góc thô của tem nhất; (5) **ROI 96 × 96 px** cắt và xoay thẳng theo (u_c, v_c, θ) (+x, +y của ROI = +x, +y thân).

**Phân loại (`vision/aiClassifier.js`):** lớp `OK · NG_SCRATCH · NG_MISALIGN · NG_COLOR` chỉ từ pixel của ROI. Chế độ mặc định `'features'` (JS thuần): **màu đáy** = trung vị từng kênh → HSV, NG_COLOR khi S ≥ 0.28 và lệch tông ≥ 25° so với màu OK (S ≈ 0.14); **tem lệch** NG_MISALIGN khi lệch > 2.6 mm hoặc xoay > 4° so với (0, +12 mm, 0°) trong khung thân; **vết xước** NG_SCRATCH khi ≥ 14 pixel lệch độ sáng ≥ 45 so với trung vị đáy (ngoài chỗ tem, bỏ dải sát thành 2.5 mm). Chế độ `'onnx'` tuỳ chọn (§1): đầu vào `[1,3,64,64]` float32 ∈ [0,1] = cắt giữa ROI, đầu ra 4 logit theo thứ tự lớp trên; mọi lỗi ⇒ về `'features'` và ghi `onnxError`. Hai module này **không biết** `isNG`/`pose`/`look` của model (có test quét mã).

---

## 5. Quy tắc CHỐNG VA CHẠM & CHỐNG LỆCH VỊ TRÍ (bất khả xâm phạm)

1. **Một nguồn tọa độ:** mọi vị trí trạm/đế/băng tải/điểm gắp lấy từ `config.js` qua hàm (`stationPoint('S2')`, `pickPoint('R1','P1')`…). **Cấm hard-code số tọa độ ở tệp khác** (kể cả trong chương trình INFORM: điểm dạy `P###` sinh từ `positions.js`, được dẫn xuất từ `config.js`). Ngoại lệ duy nhất: điểm người dùng P100–P199 do teaching tạo ra (GĐ2) — quy tắc ở §6.4.1.
2. **Vùng TCP rời nhau (4.9):** mỗi robot chỉ được đưa TCP vào vùng của mình. `zoneGuard.js` kiểm mọi bước mô phỏng; vi phạm ⇒ báo động `ZONE VIOLATION`, E-Stop chốt, ghi log. Test headless phải đạt **0 vi phạm sau ≥ 100 chu kỳ**.
3. **Tiếp cận/lùi thẳng đứng:** mọi gắp/đặt theo mẫu `MOVJ (trên điểm, Z_travel)` → `MOVL (xuống H_APP)` → `MOVL (xuống điểm)` → thao tác I/O → `MOVL (lên H_APP)` → `MOVL/MOVJ (Z_travel)`. Chỉ di chuyển ngang khi TCP ở `Z_travel`.
4. **Cao độ lướt an toàn:** `Z_travel` ≥ chiều cao vật cao nhất trên đường đi + 40 mm. R4 mang sản phẩm qua thành thùng (đỉnh 0.85): đáy sản phẩm = `Z_travel(200) − 36 = 164 mm` ≫ 50 mm ✔.
5. **Chỉ index khi an toàn** (`interlocks.canIndex()`): (a) `DI_12` = 1 (cả 4 robot báo `OT#(3)` xong); (b) cả 4 robot **ở HOME**; (c) không có lệnh dừng/E-Stop; (d) không vật nào đang được tool giữ phía trên mâm.
6. **HOME** = TCP nằm ngoài đĩa mâm: khoảng cách ngang từ tâm mâm ≥ **0.50 m** và Z_BF ≥ `Z_travel`. HOME (BF, mm): R1 (200, 0, 100); R2 (150, 0, 150); R3 (150, 0, 150); R4 (250, 0, 200) ⇒ cách tâm mâm 0.542 / 0.55 / 0.55 / 0.55 m.
7. **Mỗi trạm tối đa một robot** làm việc tại một thời điểm; một sản phẩm tối đa một chủ sở hữu (`cellModel`: `onBelt | inTool(Rk) | inNest(j) | inCarton | inBin | gone`).
8. **Chống lệch:** khi tool thả vật, vật được **snap** vào `Receptacle` gần nhất (nest/ô thùng/thùng phế/…) trong bán kính 10 mm bằng **tọa độ chuẩn của receptacle** (không dùng tọa độ TCP đang trôi). Sai lệch chấp nhận được tại thời điểm thả: TCP–điểm đích ≤ 1 mm, nắp–thân (XY) ≤ 0.5 mm.
9. **(GĐ3 — sửa)** Vật mà **hệ thống thị giác kết luận NG** (`verdict.ng`) **không bao giờ** lên mâm; vật được kết luận OK thì không bao giờ vào thùng phế. PLC / WORK flag / receptacle chỉ dùng **kết luận của camera** (`verdictNG(p)`), không bao giờ đọc cờ sự thật `p.isNG` (cờ này chỉ để thống kê). Camera nhận nhầm **không làm kẹt PLC**: thân NG thật bị kết luận OK ("bỏ sót", *escape*) đi tiếp như thân OK; thân OK bị kết luận NG ("loại nhầm", *false reject*) vào thùng phế; cả hai được đếm riêng (`model.visionStats`) để đo độ chính xác của thuật toán. Chưa có kết luận (đường debug/chạy thử không qua camera) thì `verdictNG` rơi về `isNG`. Sản phẩm không có nắp **không bao giờ** tới R3 làm việc (R3 chỉ chạy khi `S3` có thân+nắp); tương tự R4.
10. Khi dev, `validateLayout()` (gọi trong `main.js` trước khi dựng cảnh) phải kiểm: AABB rời nhau, mọi điểm ≤ 85 % tầm với, mọi IK giải được, HOME nằm trong vùng và ngoài đĩa mâm, đế không chạm mâm/băng tải. Thất bại ⇒ hiện overlay lỗi đỏ, không chạy mô phỏng.

---

## 6. Điều khiển, I/O & giao thức

### 6.1 Chu kỳ & thời gian

- Vòng lặp: `requestAnimationFrame`; `dt_sim = min(dt_real, 0.05) · simSpeed`; chia thành các bước cố định `SIM_DT` (tối đa 8 bước/khung). `simSpeed ∈ [0.2, 3.0]`, bước 0.1, mặc định 1.0. **Mọi** chuyển động, băng tải, `TIMER` và timer PLC đều chạy theo thời gian mô phỏng.
- Mỗi bước mô phỏng theo thứ tự: `PLC scan → YRC ×4 (INFORM + quỹ đạo) → băng tải/mâm → cellModel → zoneGuard`. Render chỉ đọc kết quả.
- Số ngẫu nhiên (NG ~15 %) dùng **PRNG có seed** (`utils/rng.js`, mulberry32, seed mặc định 42) để kịch bản tái lập được; ô nhập seed ở debug.

### 6.2 Bản đồ I/O (PLC MP3300)

| Tín hiệu | Ý nghĩa | | Tín hiệu | Ý nghĩa |
|---|---|---|---|---|
| `DI_00` | **START** (nút nhấn) | | `DO_00` | Chạy băng tải vào |
| `DI_01` | **STOP** (dừng cuối chu kỳ) | | `DO_01` | **Lệnh index mâm xoay** |
| `DI_02` | **E-STOP** (NC: mất = dừng khẩn) | | `DO_02` | Chạy băng tải ra |
| `DI_03` | RESET lỗi | | `DO_03` | Cấp thùng rỗng |
| `DI_04` | Chế độ AUTO | | `DO_04` / `05` / `06` | Đèn tháp Xanh / Vàng / Đỏ |
| `DI_10` | Camera: kết quả sẵn sàng (hiện sau `T_VISION` cố định; Task 21 gắn với xử lý ảnh thật, xem §4.10) | | `DO_08` | Trigger camera (Model phát `visionTrigger` ⇒ View chụp ảnh) |
| **`DI_11`** | **Cảm biến quang băng tải vào** | | `DO_10`…`DO_13` | Cấp lệnh chạy chu trình cho R1…R4 (→ `IN#(1)` robot) |
| **`DI_12`** | **TẤT CẢ trạm xong** = AND(`OT#(3)` của R1…R4) | | | |
| `DI_13` | Mâm đã vào vị trí (đủ 90°) | | | |
| `DI_14` | Có thùng tại `C4` | | | |
| `DI_15` | Thùng ra tới cuối băng tải | | | |

I/O phía robot (YRC1000micro, mỗi robot): `OT#(1)` = hút/kẹp, `OT#(2)` = công cụ (vít/laser; R3), **`OT#(3)` = DONE (báo xong trạm → PLC)**; `IN#(1)` = cho phép chạy chu trình (từ `DO_1x`), `IN#(2)` = có việc (`WORK` flag: có vật tại trạm của mình), `IN#(3)` = cờ NG (R1: kết quả camera) / bit0 chọn ô thùng (R4), `IN#(4)` = bit1 chọn ô thùng (R4; k = bit0 + 2·bit1).

### 6.3 Trình tự PLC (máy trạng thái trong `plc.js`)

```
IDLE ─DI_00 & !E-Stop─► RUN
RUN, mỗi chu kỳ:
  0. (song song) Băng tải vào: DO_00=1 đến khi DI_11 → DO_00=0 → DO_08 (camera: chụp ảnh → xử lý → kết luận) → DI_10 → OK/NG
  1. Tính WORK flag từng trạm → cấp DO_10..13 + IN#(2)/IN#(3); ghi điểm gắp động của thị giác vào R1 (§4.10, §6.4.1)
  2. Mỗi robot chạy job → OT#(3)=1 khi xong (trạm không có việc → xong ngay)
  3. Chờ DI_12 ∧ cả 4 robot HOME  (interlocks.canIndex)
  4. DO_01 → mâm quay 90° (T_INDEX) → DI_13=1 → cập nhật chiếm chỗ trạm → về bước 1
  5. (song song) R4 đủ 4 sp ⇒ DO_02 chạy băng tải ra, DO_03 cấp thùng rỗng, DI_14 khi thùng tới C4
STOP: kết thúc chu kỳ hiện tại rồi về IDLE.   E-STOP: đóng băng mọi chuyển động, DO_06=1, chốt
        cho tới khi nhả E-Stop và nhấn DI_03 (RESET).
```

Đèn tháp: xanh = chạy, vàng = chờ/dừng, đỏ = E-Stop/báo động.

### 6.4 Chương trình INFORM (YRC1000micro)

- Lệnh bắt buộc hỗ trợ: `NOP`, `MOVJ P### VJ=%`, `MOVL P### V=mm/s`, `DOUT OT#(n) ON|OFF`, `TIMER T=s`, `WAIT IN#(n)=ON|OFF`, `JUMP *LABEL [IF IN#(n)=ON]`, `CALL JOB:NAME`, `'comment`, `END`. Nhãn `*LABEL`.
- Chương trình viết dưới dạng **mảng chuỗi INFORM thật** trong `control/inform/programs/rK.js`; `parser.js` → AST; `interpreter.js` thực thi từng dòng theo thời gian mô phỏng; UI hiển thị **đúng chuỗi gốc** và tô sáng dòng đang chạy (số dòng 4 chữ số `0000`, `0001`…).
- **Vị trí `P###`** lưu trong BF robot: `{ id, x, y, z (mm), rz (°) }`. `MOVJ` nội suy **không gian khớp** (mọi khớp tới đích cùng lúc, profile hình thang/S-curve); `MOVL` nội suy **đường thẳng TCP** với IK ở từng bước (R3 contour bắt buộc dùng `MOVL`).
- Quỹ đạo: gia tốc/giảm tốc có giới hạn; không bao giờ nhảy khớp quá `maxJointStep` mỗi bước (assert).

#### 6.4.1 Giai đoạn 2 — tập lệnh mở rộng & điểm dạy (Task 15–18, theo Bảng 4 Bài 1 `All_TN-Robot.pdf`)

- **Lệnh thêm:** `PULSE OT#(n) T=s` · `WAIT IN#(n)=ON|OFF T=s` (hết giờ ⇒ chạy tiếp, cờ `$TIMEOUT`) · `DIN B### IN#(n)` · `SET/ADD/SUB/INC/DEC` trên `B###/I###/D###` (000–099 mỗi loại, mỗi robot) · `AND B### B###` / `OR B### B###` (ghi vào biến thứ nhất) · `SET P### P###` (đích chỉ được là P100–P199) · `IF (…) THEN / ELSEIF (…) THEN / ELSE / ENDIF` · `CALL JOB:X [IF …]` · `RET [IF …]` · `PAUSE [IF …]` · `SPEED VJ=` · `PL=0…8` · `MOVC P### V=` (cung qua 3 điểm) · `MOVL … UNTIL IN#(n)=ON`.
- **Điều kiện** (`JUMP/CALL/RET/PAUSE … IF`, `IF/ELSEIF`): `IN#(n)=ON|OFF`, `$TIMEOUT=ON|OFF`, hoặc biến `B/I/D` so với hằng/biến cùng kiểu bằng `=`, `<>`, `<`, `>`. `IF … ENDIF` phải khớp lồng nhau lúc parse.
- **Ngữ nghĩa:** `PULSE` không chặn · `SPEED VJ=` chỉ áp cho `MOVJ` không ghi `VJ=` · `MOVC` cần ≥ 3 lệnh liên tiếp (lệnh đầu đi thẳng tới điểm đầu cung) · `PL > 0` được bỏ qua kèm cảnh báo.
- **Chống treo:** số lệnh không tốn thời gian chạy trong một bước `SIM_DT` ≤ `INFORM.MAX_INSTR_PER_STEP`; vượt ⇒ `ERROR` mã `LOOP_LIMIT` (kèm số dòng). `CALL` lồng ≤ `INFORM.CALL_DEPTH_MAX` (vượt ⇒ `STACK_OVERFLOW`). Lỗi thông dịch luôn có mã lỗi, không chỉ chuỗi.
- **Hai lớp điểm (ngoại lệ có kiểm soát của §5.1):** **P001–P099** = điểm nhà máy, sinh từ `config.js` qua `positions.js`, **chỉ đọc**, job gốc `programs/rK.js` và chu trình PLC chỉ dùng lớp này. **P100–P199** = điểm người dùng dạy bằng Pendant, lưu ở `control/teach/teachStore.js` (không ghi vào `config.js`); mỗi điểm phải qua cùng kiểm tra như `validateLayout()` (IK, giới hạn khớp, vùng AABB, ≤ 85 % tầm). Job người dùng được *tham chiếu* P0xx nhưng không sửa được; job người dùng chỉ thay job gốc trong chu trình sau khi chạy headless khô ≥ 20 chu kỳ đạt (Task 18).
- **(GĐ3) Điểm động của thị giác (chỉ R1, nằm trong lớp P001–P099, vẫn chỉ đọc với người dùng):** `P090/P091/P092` = trên / tiếp cận / gắp thân tại P1, `P093/P094/P095` = trên / tiếp cận / đặt tại Ô1. Mặc định trùng `P010–P012` / `P020–P022`. **Chỉ PLC ghi chúng** (qua `yrc.setVisionPick(plan)`) ở đầu mỗi chu kỳ, **từ kết quả ảnh**: `(x, y)` = tâm thân trong BF R1 (mm), `rz` = yaw đầu hút. Hết chu kỳ, và mọi đường chạy không qua camera (R/T/Y/U, sandbox), các điểm này về lại giá trị mặc định (`resetVisionPick`). Job gốc `programs/r1.js` dùng `P090–P095` thay cho `P010–P012`/`P020–P022`. Thông tin đi PLC → R1 qua **điểm động + `IN#(3)` (cờ NG của camera)**; không có thanh ghi riêng nào khác.
- **Kế hoạch gắp của thị giác (`vision/pickPlanner.js`):** thân vuông đối xứng 90° nên đầu hút có thể gắp ở `θ_eff = θ − 90°·k` (k ∈ {0, ±1}): chọn k nhỏ nhất sao cho `J4` dự đoán còn cách giới hạn ±200° ≥ `VISION.PICK.J4_MARGIN_DEG` (15°) — với R1 ở P1, `J4 ≈ 171.7° + θ_eff`, nên θ > ~13° gắp ở `θ − 90°`. Thân cầm lệch `δ = 90°·k` so với đầu hút; **đặt tại Ô1 với yaw đầu hút = yaw danh định − δ** ⇒ thân vào nest đúng hướng (tem phía Bắc). Thả thùng phế không cần nắn.
- **I/O dành cho bài tập:** `IN#(5…8)` ↔ công tắc ảo **I4…I7**, `OT#(5…8)` ↔ đèn **Q4…Q7** (Control Panel Hình 14 Bài 1). `IN#(1…4)`/`OT#(1…3)` vẫn dành cho PLC/tool như §6.2.
- **Tệp `.JBI`:** `inform/jbi.js` xuất/nạp job theo cấu trúc tệp YRC (`/JOB`, `//NAME`, `//POS`, `///NPOS`, `C00000=…`, `//INST`, `NOP … END`); bố cục là mô phỏng theo tinh thần tài liệu Yaskawa. Lệnh di chuyển trong tệp dùng vị trí cục bộ `C#####`; tên `P###` được giữ bằng các dòng chú thích `'PMAP C#####=P###` ngay sau `NOP` (tệp không có PMAP ⇒ cấp tên P100 trở đi).
- **TEST / PLAY (Task 18):** job người dùng chạy trên bộ thông dịch riêng, job của chu trình đứng yên chờ. Chuyển động của TEST / PLAY / FWD / BWD bị chặn **trước khi** TCP ra khỏi vùng §4.9 (mã `ZONE_BLOCKED`); lỗi của job người dùng chỉ dừng job đó, không chốt E-Stop. Ở TEACH, TCP ≤ 250 mm/s. Xem trước và bộ điều khiển dựng quỹ đạo bằng cùng `inform/motion.js`; xem trước có đoạn đỏ ⇒ chặn PLAY.
- **Triển khai vào chu trình:** chỉ khi chạy khô trên bản sao của ô đạt (`config.js → DEPLOY`: ≥ 20 chu kỳ, 0 vi phạm vùng, bảo toàn vật, `OT#(3)` chỉ bật khi việc của trạm đã xong). Job / điểm đang triển khai bị sửa ⇒ tự khôi phục job gốc. Không lưu qua lần tải lại trang.

### 6.5 Giao tiếp UDP YRC1000micro (mô phỏng)

- Trình duyệt không mở được UDP thật ⇒ `udpMock.js` mô phỏng **máy chủ HSES cổng 10040** của từng robot (IP giả 192.168.255.1x). SCADA/PLC "gửi" gói yêu cầu và nhận phản hồi qua hàng đợi nội bộ có độ trễ giả (~5–20 ms).
- Khung gói: header 32 byte bắt đầu bằng `"YERC"`; hiển thị hex + giải mã. Lệnh đọc mô phỏng (mã tham khảo, không bắt buộc khớp 100 % thực tế): `0x72` đọc trạng thái, `0x73` job đang chạy, `0x75` vị trí robot, `0x78` I/O. Thăm dò 10 Hz.
- UI hiển thị: trạng thái liên kết (CONNECTED/TIMEOUT), bộ đếm Tx/Rx, log gói, vị trí/khớp cập nhật từ chính phản hồi mock. Khi E-Stop hoặc robot "ngắt kết nối" có thể giả lập TIMEOUT.

---

## 7. Giao diện SCADA / HMI

- Theme **Industrial Dark SCADA**. Biến CSS trong `theme.css`:
  `--bg-0:#0b0f14; --bg-1:#11171e; --bg-2:#18212b; --line:#2a3744; --text:#cfd8e3; --text-dim:#7b8a9a; --run:#3ddc84; --warn:#ffb020; --alarm:#ff4d4f; --info:#3aa0ff; --accent:#00c2d1;`
  Font: `"Segoe UI", system-ui` cho nhãn; `Consolas, "Courier New", monospace` cho số liệu/INFORM. **Không dùng font/CDN ngoài Three.js.**
- Bố cục: header 48 px (tên hệ thống, đồng hồ, trạng thái UDP/PLC) — vùng canvas 3D (chiếm phần còn lại, có thanh điều khiển nổi) — **panel SCADA bên phải 420 px** — status bar 28 px. Panel **thu gọn được** (nút gạt `❯`/`❮` ở mép trái panel, chip `SCADA` trên header): ẩn bằng CSS, không xoá node; vùng canvas lấp đầy và gọi resize camera/renderer.
- **(GĐ3) Vision Monitor (PIP)** nổi ở góc phải trên vùng 3D (không nằm trong panel 420 px), **thu gọn / mở rộng** được: ảnh camera P1 256 × 256 với ba chế độ xem **Ảnh gốc / Mặt nạ nhị phân / Kết quả AI** (khung xoay + tâm + θ + nhãn), nút **Chụp nền** (chỉ khi PLC `IDLE` và không có thân trong vùng nhìn), nút **Chụp thử** (= phím `V`, chỉ khi `IDLE`), công tắc **Tư thế ngẫu nhiên** (đổi cho thân sinh SAU đó), số liệu chu kỳ gần nhất: nhãn lớp + độ tin cậy, `(x, y, θ)` trong BF R1, thời gian xử lý (ms, đồng hồ thật), chế độ (`image` / `oracle`, `features` / `onnx`) và bộ đếm độ chính xác (đã chấm · bỏ sót · loại nhầm). Chỉ ĐỌC kết quả từ `sim.vision`; cập nhật DOM theo cùng luật 10 Hz.
- Thanh điều khiển: `START`, `STOP`, `E-STOP` (đỏ, to), `RESET`, **`AUTO DEMO`** (bật/tắt), thanh trượt tốc độ **0.2×–3.0×**, 6 nút camera: `Overview`, `Robot 1`, `Robot 2`, `Robot 3`, `Robot 4`, `Top-Down` (chuyển camera mượt ~0.8 s).
- Tab SCADA: **(1) Tổng quan** — đếm OK / NG / Thùng, tỷ lệ NG, thời gian chu kỳ, LED I/O (DI/DO) thời gian thực, đèn tháp, khối giám sát UDP; **(2) Điều khiển tay** — chọn robot, jog từng khớp (±, bước 1°/5°/giữ), nhập góc, hiển thị **FK** (X, Y, Z, Rz của TCP trong BF) và giới hạn khớp, chỉ cho jog khi hệ thống dừng; **(3) INFORM** — danh sách lệnh job đang chạy của robot được chọn, tô sáng dòng hiện hành, hiển thị bảng `P###`.
- **(GĐ2) Tab thêm:** **(4) Nguyên lý** — chọn R1…R4: vai trò trạm, nguyên lý đầu công tác, bảng I/O, đối chiếu trục S/L/U/R/B/T ↔ J1…J6 và MotoMINI thật ↔ mô hình rút gọn, sơ đồ động học SVG, công thức FK/IK thay số sống, hình chiếu không gian làm việc, rê chuột vào khớp ⇒ tô sáng link 3D; **(5) Mã nguồn** — danh sách tệp theo robot, số dòng, tô màu tối giản (JS + INFORM), danh sách hàm, tìm kiếm, liên kết chéo INFORM → hàm hiện thực, nút tải `.JBI`.
- **(GĐ2) Cửa sổ Teach Pendant** nổi trên vùng canvas (~720 px, kéo/đóng được, gắn 1 robot mỗi lần; **không** nằm trong panel 420 px): công tắc TEACH/PLAY/REMOTE, SERVO ON READY + Enable Switch (giữ `Shift` = nấc giữa; nút 🔒 Giữ Enable cho người chỉ dùng chuột, tự nhả), COORD JOINT/BASE/TOOL/USER, MANUAL SPEED INCH/LOW/MED/HIGH, phím trục, thanh trạng thái kiểu Bảng 3 Bài 1, Main menu JOB / VARIABLE / IN/OUT / ROBOT, màn soạn job (cột địa chỉ + dòng buffer + INFORM LIST, INSERT/MODIFY/DELETE + ENTER), FWD/BWD, INTERLOCK + TEST START, START/HOLD, bảng công tắc ảo I4…I7 / đèn Q4…Q7 và nút cấp vật chạy thử. TEACH/PLAY chỉ vào được khi PLC `IDLE`; cập nhật DOM theo cùng luật 10 Hz.
- Cập nhật DOM **tối đa 10 Hz** (không cập nhật mỗi khung), dùng `textContent`/class toggle, không `innerHTML` trong vòng lặp.
- Camera presets (Three, `position → target`; tinh chỉnh ở Task 2 nhưng giữ ý đồ): Overview `(0.9, 2.4, 3.2) → (−0.1, 0.85, 0.15)`; Robot 1 `(−1.4, 1.5, 0.9) → (−0.7, 0.9, −0.1)`; Robot 2 `(−0.8, 1.4, −1.3) → (0.1, 0.9, −0.5)`; Robot 3 `(1.7, 1.4, −0.7) → (0.5, 0.9, 0)`; Robot 4 `(1.4, 1.5, 1.9) → (0.3, 0.9, 0.9)`; Top-Down `(−0.15, 3.4, 0.22) → (−0.15, 0, 0.17)` (lệch z nhỏ để tránh suy biến cực của OrbitControls; `up` sao cho Bắc ở phía trên màn hình).

---

## 8. Quy tắc viết code

1. **ES Modules thuần**, `export`/`import` tường minh; không biến toàn cục (ngoại lệ duy nhất: `window.__cell` chỉ khi `?debug=1`).
2. **Không số "ma thuật"**: mọi hằng số vật lý/bố cục trong `config.js` có tên + đơn vị trong chú thích; cấm lặp lại số tọa độ.
3. **Bất biến đơn vị/hệ trục**: nội bộ mét–radian; mm–độ chỉ ở UI/INFORM; chỉ `coords.js` đổi hệ trục (mục 3).
4. **Tách Model–View** (mục 2.1). Hàm động học là **hàm thuần**, không phụ thuộc DOM/Three, có test số.
5. **Hiệu năng 60 FPS**: không cấp phát đối tượng mới (`new Vector3`/mảng) trong vòng lặp nóng — dùng đối tượng tái sử dụng; chia sẻ geometry/material; tối đa **~300 draw call**, **< 300 k tam giác**; một đèn có bóng (shadow map 2048); `renderer.setPixelRatio(Math.min(devicePixelRatio, 2))`; tắt `autoUpdate` của đối tượng tĩnh (`matrixAutoUpdate = false` sau khi đặt).
6. **Thời gian**: không dùng `Date.now()`/`setTimeout` cho logic mô phỏng; chỉ dùng thời gian mô phỏng (để tốc độ 0.2×–3.0× và test headless nhất quán).
7. **Tái lập**: mọi ngẫu nhiên qua PRNG có seed.
8. **Dọn tài nguyên**: khi xóa vật (thùng ra khỏi băng tải…) gỡ khỏi scene, trả về pool; không rò rỉ geometry/material.
9. **Xử lý lỗi hiển thị được**: lỗi khởi động/validate hiện overlay đỏ trong trang (không chỉ `console.error`).
10. **Đặt tên**: tệp `camelCase.js`; class `PascalCase`; hằng `UPPER_SNAKE`; định danh bằng **tiếng Anh**, **comment tiếng Việt** ngắn gọn giải thích *vì sao*. Ký hiệu cố định: `R1…R4`, `S1…S4`, `P1` (điểm gắp băng tải), `LP`, `C4`, `BF`.
11. **JSDoc** cho API công khai (tham số kèm đơn vị).
12. Không để `console.log` rác, `TODO` treo, mã chết. Không thêm tính năng ngoài `TASK.md` khi chưa cập nhật TASK.md.
13. UI không chứa logic điều khiển: nút bấm chỉ **đặt tín hiệu I/O** hoặc gửi lệnh qua `eventBus`/API của PLC (`DI_00` = pulse…), giống thao tác thật.

---

## 9. Kiểm thử & gỡ lỗi (không build)

- Trang test tự chạy trong `tests/*.html` dùng `tests/harness.js` (in `PASS/FAIL`, đặt `window.__TEST_RESULT__ = { passed, failed }`). Chạy bằng cách mở qua `http.server`.
- Test bắt buộc theo giai đoạn: `coords.html` (đổi hệ trục), `layout.html` (validateLayout + AABB + tầm với), `kin.html` (FK↔IK khứ hồi cho **mọi điểm ở 4.5**, sai số < 0.01 mm), `plc.html` (headless chạy N chu kỳ, đếm, 0 vi phạm vùng).
- `?debug=1` bật: trục `AxesHelper`, lưới, hiển thị AABB vùng 4.9, marker trạm/điểm gắp (xanh = đích chuẩn, đỏ = TCP), bộ đếm FPS/draw call, `window.__cell` (truy cập model từ console).
- Sau mỗi task: chạy toàn bộ test cũ (không được hỏng), mở trang thật bằng Live Server kiểm FPS ≥ 55 (không có lỗi/cảnh báo ở console).

---

## 10. Quy trình làm việc

1. Làm **tuần tự** theo `TASK.md`; không bỏ qua task, không làm gộp task khác.
2. Với mỗi task: đọc mục tiêu → liệt kê tệp sẽ tạo/sửa → code → chạy **tiêu chí kiểm thử** của task → chỉ khi đạt hết mới đánh dấu `[x]` trong `TASK.md`.
3. Nếu cần đổi số liệu bố cục: cập nhật **bảng ở mục 4 trước**, rồi `config.js`, rồi chạy `tests/layout.html`.
4. Nếu dùng git: một commit mỗi task, thông điệp `task-N: <tóm tắt>`.
5. Khi thiếu thông tin/mơ hồ: chọn phương án đơn giản nhất phù hợp mục 0–5, ghi quyết định vào mục "Ghi chú quyết định" cuối `TASK.md`.
