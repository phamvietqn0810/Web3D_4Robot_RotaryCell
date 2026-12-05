# TASK.md — Kế hoạch 21 nhiệm vụ (Giai đoạn 1: 1–12, Giai đoạn 2: 13–18, Giai đoạn 3: 19–21): Web 3D Digital Twin 4 Robot + Mâm xoay

> Đọc **CLAUDE.md** trước khi làm bất kỳ task nào (kiến trúc, hệ trục, bảng tọa độ, quy tắc).
> Làm **tuần tự Task 1 → 21** (Giai đoạn 1: Task 1–12 đã xong; Giai đoạn 2: Task 13–18 đã xong; Giai đoạn 3 — Thị giác máy & Vision AI: Task 19–21, theo sơ đồ phụ thuộc bên dưới). Chỉ đánh dấu `[x]` khi **toàn bộ tiêu chí kiểm thử** của task đạt **và** mọi test của các task trước vẫn xanh.
> Mọi con số tọa độ/kích thước dẫn chiếu tới **CLAUDE.md §4**. Cấm tự đặt số mới ngoài `js/config.js`.

## Bảng theo dõi

| # | Nhiệm vụ | Giai đoạn | Phụ thuộc | Trạng thái |
|---|---|---|---|---|
| 1 | Khung dự án, vòng lặp mô phỏng, hệ trục & `config.js` | Khung 3D | — | `[x]` |
| 2 | Bố cục ô, mâm xoay 4 vị trí, camera presets, `validateLayout` (phần hình học) | Khung 3D | 1 | `[x]` |
| 3 | Băng tải vào/ra, thiết bị phụ trợ, sản phẩm & mô hình trạng thái vật | Khung 3D | 2 | `[x]` |
| 4 | Thư viện động học FK/IK + quỹ đạo MOVJ/MOVL (toán thuần) | Robot & động học | 1 | `[x]` |
| 5 | Robot 1 – SCARA 4-DOF + đầu hút | Robot & động học | 3, 4 | `[x]` |
| 6 | Robot 2 & 3 – 6-DOF MotoMINI + kẹp / vít-laser | Robot & động học | 5 | `[x]` |
| 7 | Robot 4 – 6-DOF cỡ lớn + giác hút; lắp đủ 4 robot, quét va chạm | Robot & động học | 6 | `[x]` |
| 8 | Bộ thông dịch INFORM + bộ điều khiển YRC + chương trình 4 robot | Phối hợp | 7 | `[x]` |
| 9 | PLC MP3300: I/O, interlock, tuần tự mâm xoay/băng tải (headless) | Phối hợp | 8 | `[x]` |
| 10 | Tích hợp toàn chu trình: phế phẩm, thùng 2×2, AUTO DEMO, tốc độ, UDP mock | Phối hợp | 9 | `[x]` |
| 11 | Khung SCADA/HMI + Tab 1 Tổng quan + giám sát UDP | Giao diện | 10 | `[x]` |
| 12 | Tab 2 Jog/FK + Tab 3 INFORM + hoàn thiện & kiểm thử tổng | Giao diện | 11 | `[x]` |
| 13 | Tab "Nguyên lý" từng robot: sơ đồ động học, FK/IK sống, không gian làm việc | Giai đoạn 2 — Học & lập trình | 12 | `[x]` |
| 14 | Trình xem mã nguồn theo robot + xuất tệp `.JBI` | Giai đoạn 2 | 13 | `[x]` |
| 15 | Mở rộng ngôn ngữ INFORM (tập lệnh Bảng 4 tài liệu TN) + biến B/I/D | Giai đoạn 2 | 12 | `[x]` |
| 16 | Teach Pendant ảo: chế độ, servo/Enable, hệ toạ độ JOINT/BASE/TOOL/USER, tốc độ tay | Giai đoạn 2 | 13, 15 | `[x]` |
| 17 | Teaching: dạy điểm P###, soạn job (INSERT/MODIFY/DELETE), lưu/nạp | Giai đoạn 2 | 16 | `[x]` |
| 18 | Chạy thử/Play job người dùng, xem trước quỹ đạo (ghost), triển khai có kiểm chứng | Giai đoạn 2 | 17 | `[x]` |
| 19 | Thị giác (1/3): tư thế thân ngẫu nhiên, lỗi trực quan, camera P1 → ảnh 256×256, hiệu chuẩn pixel → BF R1 | Giai đoạn 3 — Thị giác | 18 | `[x]` |
| 20 | Thị giác (2/3): xử lý ảnh thuần JS (trừ nền, blob, Image Moments) + bộ phân loại lỗi (ONNX / đặc trưng ảnh) | Giai đoạn 3 | 19 | `[x]` |
| 21 | Thị giác (3/3): nối PLC `DO_08`/`DI_10`, R1 gắp bù tư thế + nắn góc J4, Vision Monitor (PIP) | Giai đoạn 3 | 20 | `[x]` |

Sơ đồ: `1 → 2 → 3 ─┐` · `1 → 4 ─┴→ 5 → 6 → 7 → 8 → 9 → 10 → 11 → 12` · Giai đoạn 2: `12 → 13 → 14` · `12 → 15` · `13, 15 → 16 → 17 → 18` · Giai đoạn 3: `18 → 19 → 20 → 21`

## Quy ước kiểm thử chung (áp dụng mọi task)

- **Chạy:** `python -m http.server 8080` trong thư mục gốc → mở `http://localhost:8080` (và `/tests/<tên>.html`).
- **Harness:** `tests/harness.js` cung cấp `test(name, fn)`, `assertEq`, `assertNear(a, b, tol)`, in `PASS/FAIL` ra trang và gán `window.__TEST_RESULT__ = { passed, failed, failures: [] }`.
- **Cổng chặn chung (Definition of Done mỗi task):**
  1. Console **không** có lỗi/cảnh báo khi tải trang chính và khi chạy tất cả `tests/*.html`.
  2. FPS ≥ **55** (đo bằng bộ đếm FPS của `?debug=1`) trên cảnh hiện có ở tốc độ 1.0×.
  3. Mọi test của các task trước vẫn PASS.
  4. Không số tọa độ hard-code ngoài `config.js`; không `TODO` treo; tệp ≤ ~400 dòng.
  5. `TASK.md`: tick `[x]` các mục đã làm + ghi quyết định lệch kế hoạch (nếu có) ở cuối tệp.

---

## Task 1 — Khung dự án, vòng lặp mô phỏng, hệ trục & `config.js`

**Mục tiêu:** Trang chạy được bằng Live Server/`http.server`, có cảnh 3D trống đúng hệ trục, vòng lặp bước cố định, và toàn bộ hằng số bố cục (CLAUDE.md §4) nằm trong `config.js`.

**Việc cần làm**
- [x] `index.html` với `importmap` (three@0.160.0 + `three/addons/`), `<canvas>` vùng 3D, khung layout (header / canvas / panel phải 420 px / status bar) — chỉ khung rỗng, chưa có SCADA.
- [x] `css/theme.css` (biến màu & font §7), `css/layout.css` (lưới trang, canvas lấp đầy), `css/components.css` (rỗng có tiêu đề mục).
- [x] `js/config.js`: **toàn bộ** §4.1–4.7 và §4.9 (hằng mặt phẳng, mâm/trạm, băng tải, thiết bị, đế robot + yaw, spec robot, kích thước sản phẩm, cao độ gắp/đặt, vùng AABB, HOME, `Z_travel`, `H_APP`, `TIMING`), kèm hàm dẫn xuất `stationPoint(id)`, `robotBase(id)`, `cartonSlot(k)`.
- [x] `js/utils/coords.js` (`rToT`, `tToR`, `yawRtoT`, ma trận `M`), `math.js`, `rng.js` (mulberry32, seed 42), `eventBus.js`, `assert.js`.
- [x] `js/scene/sceneManager.js` (renderer, camera perspective 45°, `OrbitControls` có damping, resize), `lights.js` (hemisphere + 1 directional có bóng 2048), `floorDeck.js` (chỉ sàn + lưới ở task này).
- [x] `js/main.js`: vòng lặp `rAF`, **bước cố định `SIM_DT`**, `simSpeed` (mặc định 1.0), kẹp `dt_real ≤ 0.05`, tối đa 8 bước/khung; bộ đếm FPS & overlay lỗi đỏ; `?debug=1` bật `AxesHelper`.
- [x] `tests/harness.js`, `tests/coords.html`.

**Tiêu chí kiểm thử**
1. Mở `http://localhost:8080` không lỗi console; thấy sàn + lưới + (debug) trục: **X đỏ sang phải, Y lục hướng lên, Z lam hướng về người xem** ở camera mặc định.
2. `coords.html`: `rToT(1000,0,0) = (1,0,0)`; `rToT(0,1000,0) = (0,0,−1)`; `rToT(0,0,1000) = (0,1,0)`; khứ hồi `tToR(rToT(v))` sai số < 1e-9 trên 1000 vector ngẫu nhiên; `det(M) = +1`.
3. `coords.html`: robot yaw φ ∈ {−90°, −27.26°, 90°, 180°} → `Object3D.rotation.y = φ` đưa điểm BF `(0.4, 0)` tới đúng vị trí thế giới tính tay bằng `rToT` (sai số < 1e-9).
4. `coords.html`: điểm Tây `(−0.30, 0, 0)` quay `rotation.y = −π/2` → `(0, 0, −0.30)` (Bắc) ✔; 4 lần liên tiếp quay về điểm ban đầu (sai số < 1e-12 sau snap).
5. `rng`: cùng seed → cùng dãy; 10 000 mẫu với ngưỡng 0.15 cho tỷ lệ NG ∈ [14 %, 16 %].
6. Vòng lặp (test thuần): `simSpeed=3`, `dt_real=16 ms` → 5–6 bước `SIM_DT`/khung; `dt_real=1 s` → ≤ 8 bước (không "xoáy chết"); `simSpeed=0.2` → ~0.4 bước/khung tích lũy đúng.
7. `config.js`: test đếm đủ 4 trạm, 4 robot, 4 vùng AABB, 4 ô thùng; dữ liệu khớp bảng CLAUDE.md §4 (so sánh ≥ 20 giá trị mẫu).
8. Resize cửa sổ: canvas luôn lấp đầy, không méo tỉ lệ; FPS ≥ 55.

---

## Task 2 — Bố cục ô, mâm xoay 4 vị trí, camera presets, kiểm hình học

**Mục tiêu:** Dựng nền máy, mâm xoay 4 nest quay chính xác 90°/lần theo đúng chiều (Tây→Bắc→Đông→Nam), đánh dấu vị trí đế robot, 6 camera preset, lớp debug hiển thị vùng AABB.

**Việc cần làm**
- [x] `floorDeck.js`: sàn, bàn máy (`DECK_TOP_Y = 0.78`), 4 bệ đế robot đúng §4.4 (mặt bệ Y = 0.80), khung thép dưới băng tải (chưa có băng).
- [x] `rotaryTable.js`: tấm mâm bán kính 0.42, 4 nest 0.075×0.075 (sâu 3 mm) tại vòng R = 0.30, nhãn `S1…S4`; API `index()` (đặt mục tiêu `−n·π/2`, easing cosine, `T_INDEX = 1.0 s`), `isMoving`, `angle`, `nestWorldPos(j)`, `stationOfNest(j)`; **snap** khi kết thúc.
- [x] `cameras.js`: 6 preset §7 + chuyển cảnh mượt ~0.8 s (nội suy position & target; Top-Down có `up` đúng, lệch z nhỏ); phím tắt tạm `1…6`.
- [x] `zoneOverlay.js`: AABB 4 vùng §4.9 (4 màu bán trong suốt), marker đích chuẩn (xanh) tại `S1…S4`, `P1`, `LP`, `C4`, 4 ô thùng; chỉ hiện khi `?debug=1` hoặc phím `Z`.
- [x] `config.js → validateLayout()` **phần hình học**: 4 AABB đôi một rời nhau; mọi đế robot cách mép mâm ≥ 0.05 + bán kính đế; HOME nằm trong vùng của robot và cách tâm mâm ≥ 0.50; ném lỗi + overlay đỏ nếu vi phạm. (Phần tầm với/IK bổ sung ở Task 4.)
- [x] `tests/layout.html`.

**Tiêu chí kiểm thử**
1. `layout.html`: 6 cặp AABB giao nhau = **rỗng** (kiểm cả 6 cặp), khe hở ≥ 0.05 m ở mọi cặp.
2. Vị trí thế giới (`getWorldPosition`) của tâm 4 nest ở index 0 trùng `S1…S4` trong `config.js`, sai số < 1e-9.
3. Với `n = 1, 2, 3, 4`: nest `j` đứng đúng trạm `((j + n) mod 4) + 1` (sai số < 1e-9); `n = 1`: nest 0 từ Ô1 (Tây) sang **Ô2 (Bắc)** ✔ (chiều CW nhìn từ trên).
4. Sau 4 lần index liên tiếp, `rotation.y` snap về `−2π` hoặc 0 (chuẩn hóa) với sai số < 1e-12; không tích lũy lỗi sau 1000 lần index (test thuần).
5. Mỗi lần index kéo dài `1.0 s ± 1 bước` ở `simSpeed = 1`; ở 3.0× còn `0.333 s ± 1 bước`; vận tốc góc đầu/cuối = 0 (easing).
6. Camera: nhấn `1…6` → sau ≤ 1 s `camera.position`/`target` bằng preset (sai số < 1e-3); **Top-Down: Bắc ở phía trên màn hình, không lật/xoay đột ngột**; có thể quay OrbitControls tự do sau khi chuyển.
7. `?debug=1` hiện 4 AABB đúng màu & vị trí (kiểm bằng mắt + đối chiếu số tọa độ in ở overlay); tắt `debug` thì ẩn hoàn toàn.
8. Đế robot R1…R4 nằm đúng §4.4 (vị trí, yaw — R1 xoay −27.26° quay mặt về tâm mâm); FPS ≥ 58.

---

## Task 3 — Băng tải vào/ra, thiết bị phụ trợ, sản phẩm & mô hình trạng thái vật

**Mục tiêu:** Có băng tải vào (cảm biến `DI_11`, camera, cữ chặn), thùng phế phẩm, khay nắp, băng tải ra + thùng carton, các vật (thân, nắp, thùng) và `cellModel` quản lý sở hữu vật. Chưa có robot.

**Việc cần làm**
- [x] `infeedConveyor.js`: băng [−1.95, −0.92] × z = 0 (rộng 0.14), cuộn texture/vạch khi chạy; cữ chặn tại x = −0.95; **cảm biến quang** (tia đỏ tại x = −0.97, bật/tắt đèn LED) phát sự kiện `DI_11`; trụ camera (ống kính tại (−1.00, 1.25, 0), trụ phía +z 0.30) kèm tia nhìn xuống `P1`.
- [x] `fixtures.js`: thùng phế phẩm (−1.05, −0.40), khay/hộp cấp nắp `LP` (0.36, −0.70), đèn tháp (xanh/vàng/đỏ), tủ PLC/HMI trang trí ngoài vùng làm việc.
- [x] `outfeedConveyor.js`: băng [−0.05, 1.65] × z = 1.10 (rộng 0.22), sinh thùng rỗng tại x = 0.05, dừng tại `C4` (cảm biến `DI_14`), chạy ra, xóa tại x = 1.55; thùng carton 0.17×0.17×0.05 có 4 marker ô (ẩn).
- [x] `products.js`: thân vỏ (có lòng), nắp, nhãn OK/NG, thùng carton; **pool đối tượng** (không tạo mới mỗi lần).
- [x] `control/cellModel.js`: thực thể sản phẩm `{id, kind, isNG, owner}` với `owner ∈ {onBelt, inTool(Rk), inNest(j), inCarton(k), inBin, gone}`; API `spawnBody()`, `transfer(id, newOwner)` (assert chuyển hợp lệ); NG gán lúc sinh bằng `rng` (xác suất 0.15), **chỉ hiện** sau khi "camera chấm".
- [x] Phím debug tạm: `B` chạy/dừng băng vào, `O` chạy băng ra, `N` sinh vật.

**Tiêu chí kiểm thử**
1. Sinh thân tại x = −1.85, chạy ở 0.20 m/s: đo 3 s mô phỏng → quãng đường 0.60 ± 1 %.
2. Cảm biến kích khi **mép trước** (x_tâm + 0.03) chạm x = −0.97 ⇒ băng dừng, tâm thân dừng tại **x = −1.000 ± 0.0005 m** (sai số vị trí ≤ 0.5 mm); thời gian từ sinh tới dừng ≈ 4.25 s (±0.05).
3. Khoảng cách tâm–tâm giữa hai thân bất kỳ trên băng ≥ 0.15 m trong 60 s chạy.
4. Với seed 42, sinh 2000 thân: tỷ lệ NG ∈ **[13 %, 17 %]**; cùng seed → cùng dãy NG (so sánh 2 lần chạy).
5. Thùng: sinh tại x = 0.05 → dừng ở `C4` x = 0.400 ± 0.0005, `DI_14 = 1`; ra tới x ≥ 1.55 thì **bị xóa khỏi scene**; sau 50 thùng, số `scene.children` và `renderer.info.memory.geometries` **không tăng** (không rò rỉ).
6. `cellModel`: `transfer` sai (ví dụ `inBin → inNest`) ném lỗi; mọi vật có đúng 1 owner; test thuần Node-like (không DOM).
7. Mọi thiết bị mới nằm trong/gần vùng đúng §4.3 (đối chiếu số) và **không giao AABB** vùng của robot không sở hữu nó (băng vào ⟂ Z1 chỉ tại `P1`; băng ra ⟂ Z4 chỉ tại `C4`).
8. Số draw call < 150; FPS ≥ 58 với toàn bộ thiết bị.

---

## Task 4 — Thư viện động học FK/IK + quỹ đạo MOVJ/MOVL (toán thuần)

**Mục tiêu:** Có hàm FK/IK chính xác cho SCARA và 6-DOF, bộ nội suy MOVJ/MOVL, kiểm giới hạn; hoàn tất `validateLayout()` phần tầm với.

**Việc cần làm**
- [x] `kinematics/scaraKin.js`: `fk(q) → {x,y,z,yaw}` (BF, m), `ik({x,y,z,yaw}) → q | error`, cấu hình cố định `J1 = θ + α`; `z_TCP = 0.15 − J3`.
- [x] `kinematics/sixDofKin.js`: `fk(q, spec)` tổng quát (chuỗi biến đổi theo §3.3), trả cả hướng tool; `ik(target, spec)` giải tích **tool-down, elbow-up**: `J4 = 0`, `J5 = 90° − J2 − J3`, `yaw = J1 − J6`; lỗi mã hóa `UNREACHABLE | JOINT_LIMIT | SINGULAR` (không bao giờ trả `NaN`).
- [x] `kinematics/limits.js`: giới hạn khớp, tốc độ tối đa, `clamp`, `isInside`, `maxJointStep`.
- [x] `kinematics/trajectory.js`: profile hình thang/S-curve; `planMOVJ(qA, qB, vj%)` (các khớp đến cùng lúc); `planMOVL(poseA, poseB, v_mm_s)` (nội suy đường thẳng TCP + IK từng bước); API `sample(t)`; `duration`.
- [x] Hoàn thiện `validateLayout()`: duyệt mọi điểm §4.5 (kèm 4 góc R3, 4 ô R4, HOME, các điểm `Z_travel/H_APP`) → IK giải được, nằm trong giới hạn khớp, `r ≤ 85 %` tầm.
- [x] `tests/kin.html`.

**Tiêu chí kiểm thử**
1. **IK→FK** cho *mọi* điểm trong bảng §4.5 (+ biến thể Z_travel, Z_gắp, Z_đặt §4.7): sai số vị trí **< 0.01 mm**, sai số yaw < 0.01°.
2. **FK→IK→FK** trên 10 000 bộ khớp ngẫu nhiên trong giới hạn (chỉ lấy mẫu thuộc cấu hình elbow-up) cho mỗi loại robot: sai số < 1e-6 m.
3. Tool-down: vector trục tool (6-DOF) = `(0,0,−1)` ± 1e-9; kiểm đẳng thức `yaw = J1 − J6` và `J5 = 90° − J2 − J3` với 1000 mẫu.
4. Phần trăm tầm với tính được khớp bảng §4.5 (±0.5 %): R1 `P1` 80 %, `S1` 82.5 %, Bin 66 %; R2 `S2` 80 %, `LP` 72 %; R3 ≤ 84.6 %; R4 `S4`/`C4` 59 %, 4 ô 53–65 %. `validateLayout()` PASS.
5. Điểm ngoài tầm (ví dụ R2 tại r = 0.60 m; r < tầm tối thiểu) → trả `UNREACHABLE`/`SINGULAR`, **không NaN/Infinity**; điểm vượt giới hạn khớp → `JOINT_LIMIT`.
6. `planMOVL` đoạn thẳng 200 mm: 1000 mẫu có **độ lệch khỏi đường thẳng < 0.05 mm**; vận tốc TCP đỉnh ≤ `v` đặt (+0.1 %); mọi bước `|Δq| ≤ maxJointStep` tại `SIM_DT`.
7. `planMOVJ` 90° J1 ở 100 % với 300 °/s: thời gian ≥ 0.30 s (có gia/giảm tốc nên lớn hơn chút); mọi khớp **kết thúc trong cùng 1 bước**; không khớp nào vượt tốc độ tối đa × 1.001.
8. Mọi hàm là **hàm thuần**, `tests/kin.html` chạy < 3 s, không tham chiếu `THREE`/DOM trong `kinematics/` (kiểm bằng quét import).

---

## Task 5 — Robot 1: SCARA 4-DOF + đầu hút chân không

**Mục tiêu:** Mô hình SCARA bám đúng FK, gắn đúng vị trí/yaw, đầu hút gắp–thả có snap, chạy thử một chuyển động kịch bản.

**Việc cần làm**
- [x] `robots/robotBase.js`: nhóm `base` + `zUpRoot` (§3.2), `makeCylinderZ()`, vật liệu dùng chung, API `setJoints(q)`, `tcpObject` (Object3D tại đầu tool), `getTcpWorld()`.
- [x] `robots/scara4.js`: thân/cột, link1 (L1 = 0.30), link2 (L2 = 0.30), quill tịnh tiến (J3), đầu quay (J4); mặt phẳng tay Y = 1.02; màu trắng/xám + cam.
- [x] `robots/tools/vacuumHead.js`: đầu hút (đệm cao su), `attach(productId)` khi `OT#(1)` bật và TCP cách điểm hút ≤ 2 mm, `release()` → **snap** vào `Receptacle` gần nhất ≤ 10 mm (đăng ký nest/thùng phế/ô thùng); cập nhật `cellModel.transfer`.
- [x] Marker TCP (đỏ) & đích (xanh) khi `?debug=1`.
- [x] Kịch bản thử (phím `R` tạm): `HOME → P1 (hút) → S1 (nhả) → HOME → P1 (hút NG giả) → Bin (nhả) → HOME` bằng `trajectory.js` (chưa dùng INFORM).

**Tiêu chí kiểm thử**
1. **Mesh ↔ FK:** với 50 bộ khớp ngẫu nhiên hợp lệ, vị trí thế giới của `tcpObject` = `rToT(base + Rz(φ)·fk(q))`, sai số **≤ 0.1 mm** (đảm bảo yaw −27.26° và ánh xạ Z-up đúng).
2. Tại điểm `S1`: TCP thế giới = **(−0.300, 0.830, 0) ± 0.0005** (Y = 0.80 + 30 mm); tại `P1`: **(−1.000, 0.830, 0)**; tại Bin: Y = 0.920; HOME: BF (200, 0, 100) ⇒ cách tâm mâm ≥ 0.50 m.
3. Kịch bản: thân dừng tại `P1` → hút → đặt lên nest `S1`: tọa độ thế giới của thân = tâm nest (sai số **≤ 0.1 mm** nhờ snap), là **con của nest**, `cellModel.owner = inNest(j)`; nhánh NG: owner = `inBin`, vật nằm trong lòng thùng phế (Y trong [0.80, 0.90]).
4. Suốt kịch bản, TCP luôn trong AABB `Z1` (kiểm mỗi bước); không bước nào có `|Δq| > maxJointStep`; khớp không vượt giới hạn (±150°, ±150°, 0…0.15 m).
5. Thấy rõ: vật không "bay" (không nhảy vị trí > 1 mm giữa 2 khung khi gắp/thả ngoài lúc snap); đầu hút chỉ giữ vật khi `OT#(1)` bật.
6. Hộp bao (Box3) của SCARA: `max Y ≤ 1.10` < ống kính camera (Y = 1.25) — không giao với trụ camera trong cả kịch bản.
7. FPS ≥ 55 với robot đang chạy; không rò rỉ geometry khi chạy kịch bản 20 lần.

---

## Task 6 — Robot 2 & 3: 6-DOF kiểu MotoMINI (kẹp 2 ngón / đầu vít-laser)

**Mục tiêu:** Một lớp `Robot6Dof` dùng chung (theo `spec`) tạo R2 (kẹp) và R3 (vít/laser), IK tool-down, đặt đúng nắp lên thân; R3 chạy MOVL qua 4 góc.

**Việc cần làm**
- [x] `robots/robot6dof.js`: 6 khớp theo quy ước §3.3 (J2/J3/J5 quanh +Y cục bộ, J4/J6 quanh trục dọc), mesh thân–vai–cánh tay–cẳng tay–cổ tay; tham số hóa theo spec (`d1, a2, d4, d6, tool`), màu xanh Yaskawa + trắng.
- [x] `robots/tools/gripper2f.js`: 2 ngón mở 0.070 / kẹp 0.060, animate theo `OT#(1)`; kẹp nắp ở giữa độ dày, mang nắp như con của tool.
- [x] `robots/tools/screwLaserHead.js`: mũi vít xoay + tia laser (hình trụ mảnh phát sáng) + tia lửa tại TCP khi `OT#(2)` bật.
- [x] Gắn R2 tại (0, −0.70) yaw −90°, R3 tại (0.70, 0) yaw 180°.
- [x] Kịch bản thử: R2 `HOME → LP (kẹp nắp) → S2 (đặt lên thân) → HOME`; R3 `HOME → trên Ô3 → MOVL 4 góc → HOME` (thân + nắp được đặt sẵn bằng debug).

**Tiêu chí kiểm thử**
1. **Mesh ↔ FK** cho R2 và R3: 50 bộ khớp ngẫu nhiên hợp lệ → vị trí tip tool thế giới sai số **≤ 0.1 mm** (R2 yaw −90°, R3 yaw 180° — bắt lỗi ánh xạ hệ trục).
2. Với nghiệm IK tool-down, trục tool trong thế giới = **(0, −1, 0)** (sai số < 1e-6) cho mọi điểm làm việc.
3. R2 đặt nắp: tâm nắp thế giới = (0, 0.833, −0.30): **XY lệch ≤ 0.5 mm**, đáy nắp trùng mặt trên thân (Y = 0.830 ± 0.0001); nắp là **con của nest**, không xuyên thân (kiểm Box3 giao ≤ 0 thể tích).
4. R3: TCP đi qua đúng **4 góc** (±22 mm quanh tâm Ô3) theo thứ tự, mỗi góc sai số ≤ 0.5 mm; giữa 2 góc **lệch khỏi đường thẳng < 0.1 mm**; Y_TCP = 0.846 ± 0.0005 trong lúc contour; laser/mũi vít **chỉ hiện khi `OT#(2)` bật**.
5. TCP R2 luôn trong `Z2` (AABB) và R3 luôn trong `Z3` suốt kịch bản; HOME R2/R3 nằm trong vùng và cách tâm mâm ≥ 0.50 m.
6. Khớp không vượt giới hạn; không `|Δq| > maxJointStep`; tay kẹp nhả nắp → nắp **không rơi/trôi** (snap tại Ô2).
7. Số tam giác tăng hợp lý (mỗi robot < 25 k); FPS ≥ 55 khi cả R1, R2, R3 chạy kịch bản.

---

## Task 7 — Robot 4: 6-DOF cỡ lớn + giác hút; lắp đủ 4 robot, quét va chạm

**Mục tiêu:** R4 gắp thành phẩm tại Ô4 xếp 2×2 vào thùng; 4 robot cùng hiện diện và được chứng minh **không va chạm nhau** ở mọi chuyển động mẫu.

**Việc cần làm**
- [x] Dùng `Robot6Dof` với spec R4 (d1 = 0.30, a2 = 0.45, d4 = 0.40, d6 = 0.08, tool 0.18); đế tại (0, +0.80) yaw +90°.
- [x] `robots/tools/suctionPad.js`: giác hút (vòi xếp nếp + ống), `OT#(1)` bật/tắt, cùng cơ chế attach/snap với `Receptacle` là **4 ô thùng** (k0…k3) và nest.
- [x] Kịch bản: `HOME → trên S4 → hút thành phẩm → nâng Z_travel (200) → trên ô k → hạ → nhả → HOME`, lặp k = 0…3 (thùng được đặt sẵn tại `C4` bằng debug).
- [x] Tiện ích debug "đặt sẵn" (`Shift+1..4`): chuẩn bị sản phẩm tại S2/S3/S4, thùng tại C4 để thử từng robot.
- [x] `tests/sweep.html`: chạy đồng thời kịch bản mẫu của cả 4 robot và quét va chạm.

**Tiêu chí kiểm thử**
1. **Mesh ↔ FK** R4: 50 bộ khớp ngẫu nhiên → sai số **≤ 0.1 mm**; tool-down chính xác.
2. 4 sản phẩm lần lượt tới **đúng tâm 4 ô** (0.365/0.435, 1.065/1.135) với sai số **≤ 0.5 mm**, nằm gọn trong lòng thùng (đáy sản phẩm Y = 0.804), không đè nhau (khoảng cách tâm–tâm = 0.07).
3. Khi mang sản phẩm qua thành thùng: **đáy sản phẩm ≥ 0.89 m** (≥ đỉnh thùng 0.85 + 0.04) tại mọi bước; J1 xoay ~127° giữa `S4` và `C4` nằm trong ±170°.
4. Sau ô k3, cờ `carton.isFull = true` (chưa cần băng tải chạy).
5. **Quét va chạm đồng thời 4 robot:** chạy kịch bản mẫu của 4 robot cùng lúc (30 s mô phỏng, 1000+ khung): với mọi cặp robot, **0 khung** có hai hộp bao link (Box3 theo từng link) giao nhau; TCP mỗi robot luôn trong vùng AABB của nó; robot–thiết bị (băng tải, khay, thùng phế, camera, mâm) cũng 0 giao (trừ vật đang thao tác).
6. 4 robot ở HOME cùng lúc: không giao nhau và đều cách tâm mâm ≥ 0.50 m (tính theo TCP) — và **không link nào nằm trong đĩa mâm** (bán kính 0.42, Y < 1.0).
7. FPS ≥ 55 với 4 robot chuyển động; tổng draw call < 300; tam giác < 300 k (đọc từ `renderer.info`).

---

## Task 8 — Bộ thông dịch INFORM + bộ điều khiển YRC + chương trình 4 robot

**Mục tiêu:** Mỗi robot có một bộ điều khiển kiểu YRC1000micro chạy chương trình INFORM (chuỗi lệnh thật) theo thời gian mô phỏng, điều khiển robot qua `trajectory.js` và I/O `IN#/OT#`.

**Việc cần làm**
- [x] `control/inform/parser.js`: phân tích `NOP`, `MOVJ P### VJ=`, `MOVL P### V=`, `DOUT OT#(n) ON|OFF`, `TIMER T=`, `WAIT IN#(n)=ON|OFF`, `JUMP *LBL [IF IN#(n)=ON]`, `CALL JOB:`, `'comment`, `END`, nhãn `*LBL`; báo lỗi kèm số dòng.
- [x] `control/inform/interpreter.js`: thực thi tuần tự theo `SIM_DT`; trạng thái `currentLine`, `status (IDLE|RUNNING|WAITING|TIMER|DONE|ERROR|HOLD)`; `hold()/resume()`; phát sự kiện mỗi lệnh (cho UI Task 12).
- [x] `control/inform/positions.js`: bảng `P###` mỗi robot **sinh từ `config.js`** (BF, mm, độ): HOME, trên/dưới điểm gắp–đặt (`Z_travel`, `H_APP`, Z gắp/đặt §4.7), 4 góc R3, 4 ô R4.
- [x] `control/inform/programs/r1.js … r4.js`: mảng chuỗi INFORM đúng quy trình; mỗi job: `WAIT IN#(1)=ON` → (nếu `IN#(2)=OFF`: nhảy `*SKIP`) → chuỗi gắp/đặt theo mẫu §5.3 → về HOME → `DOUT OT#(3) ON` → `WAIT IN#(1)=OFF` → `DOUT OT#(3) OFF` → lặp. R1 rẽ nhánh theo `IN#(3)` (NG → Bin). R3 dùng `MOVL` qua 4 góc + `DOUT OT#(2)`.
- [x] `control/yrc.js`: ghép interpreter + `trajectory` + `limits` + I/O robot + tool; API `step(dt)`, `getJointState()`, `getTcp()`, `status`; `OT#(1)` điều khiển tool, tự kích `attach/release` tại điểm đúng.
- [x] `tests/inform.html`.

**Tiêu chí kiểm thử**
1. Parser: ≥ 15 dòng hợp lệ → AST đúng; ≥ 8 dòng lỗi (thiếu `P###`, `VJ` ngoài [0.01, 100], `OT#` sai chỉ số, nhãn không tồn tại…) → báo lỗi **đúng số dòng**; không bao giờ ném ngoại lệ không bắt được.
2. `TIMER T=0.50` tiêu tốn **0.500 s mô phỏng ± 1 bước** ở mọi `simSpeed ∈ {0.2, 1, 3}` (đo bằng thời gian mô phỏng, không đo thời gian thực).
3. `WAIT IN#(1)=ON`: chương trình **đứng yên** ở dòng đó (status `WAITING`, joint không đổi) đến khi test bật `IN#(1)`; `JUMP … IF` rẽ nhánh đúng cả hai hướng.
4. Mỗi chương trình robot chạy **độc lập** (I/O giả lập bởi test): R1 với `IN#(3)=0` → thân lên nest S1, `IN#(3)=1` → vào Bin; R2 → nắp lên thân Ô2 (≤ 0.5 mm); R3 → 4 góc bằng `MOVL` (độ lệch đường thẳng < 0.1 mm) + `OT#(2)` bật/tắt đúng thứ tự; R4 → 4 sản phẩm tại đúng 4 ô. Mỗi job kết thúc ở HOME với `OT#(3)=ON`, và `OT#(3)` về OFF khi `IN#(1)` về OFF.
5. `IN#(2)=OFF` (trạm trống): job kết thúc **trong < 0.1 s mô phỏng** với `OT#(3)=ON`, robot không rời HOME.
6. `hold()` giữa chừng một `MOVL`: khớp đứng yên **trong ≤ 1 bước**; `resume()` đi tiếp liên tục (không nhảy: `|Δq| ≤ maxJointStep`).
7. Điểm `P###` khớp `config.js` (sai số < 0.01 mm); quét mã `programs/*.js`: **không có số tọa độ** trong chương trình (chỉ `P###`, `VJ`, `V`, `T`, `OT#/IN#`).
8. Thời gian chạy 1 job ở 1.0× nằm trong [3 s, 9 s] cho mỗi robot; ở 2.0× còn ≈ một nửa (±5 %).

---

## Task 9 — PLC MP3300: I/O, interlock, tuần tự mâm xoay/băng tải (headless)

**Mục tiêu:** Logic điều khiển trung tâm hoàn chỉnh chạy được **không cần render**: Start/Stop/E-Stop, bắt tay `DI_12`, index mâm đúng điều kiện, băng tải, camera.

**Việc cần làm**
- [x] `control/ioMap.js`: bảng tín hiệu §6.2 (tên, địa chỉ, mô tả, mặc định), bus đọc/ghi, bắt cạnh lên/xuống, ghi lịch sử thay đổi (cho UI).
- [x] `control/plc.js`: máy trạng thái §6.3 (`IDLE/RUN/STOPPING/ESTOP`), chạy mỗi `SIM_DT`; điều khiển băng tải vào (`DO_00`), camera (`DO_08` → `DI_10` sau 0.8 s, kết quả OK/NG), tính `WORK flags`, cấp `DO_10…13`, thu `OT#(3)` ⇒ `DI_12`, kiểm `canIndex()`, phát `DO_01`, chờ `DI_13`, cấp thùng (`DO_02/03`).
- [x] `control/interlocks.js`: `canIndex()` (§5.5), HOME check, kiểm điều kiện Start (không E-Stop, robot ở HOME).
- [x] `control/zoneGuard.js`: kiểm TCP của 4 robot ∈ AABB vùng mình mỗi bước; vi phạm ⇒ `ZONE VIOLATION` + E-Stop chốt + ghi log.
- [x] `control/cellModel.js` hoàn thiện: chiếm chỗ 4 trạm (theo nest + index), `WORK flag` mỗi robot.
- [x] `tests/plc.html`: mô phỏng headless (không THREE), bộ điều khiển robot thật (Task 8) + robot "giả" (chỉ động học, không mesh).

**Tiêu chí kiểm thử**
1. Khởi động: xung `DI_00` → `RUN`, `DO_04` (đèn xanh) = 1; khi `DI_02 = 0` (E-Stop) → **trong ≤ 1 bước** mọi `DO_0x` chuyển động về 0, khớp/băng tải/mâm **đứng yên 2 s mô phỏng**, `DO_06 = 1`; nhả E-Stop **chưa** chạy lại tới khi `DI_03` (RESET) + `DI_00`; sau đó tiếp tục từ đúng trạng thái (không teleport: `|Δq| ≤ maxJointStep`).
2. `DI_01` (STOP) giữa chu kỳ → hoàn tất chu kỳ hiện tại, mâm **không** index thêm, về `IDLE`, `DO_05` (vàng) = 1.
3. `DI_12 = AND(OT#(3) R1…R4)`: ép một robot `OT#(3) = 0` → `DI_12 = 0`; **mâm không index** trong 10 s mô phỏng dù 3 robot còn lại xong (góc mâm không đổi).
4. Ép một robot **không ở HOME** (vượt ngoài đĩa) dù `DI_12 = 1` → `canIndex() = false`, `DO_01` không phát.
5. Mỗi lần index quay đúng **90° ± 1e-9**, `DI_13` lên sau `T_INDEX`; sau 4 lần, nest quay về trạng thái ban đầu; trạm trống (khởi động) → robot bỏ qua việc, chu kỳ không kẹt.
6. Camera: sau `DO_08`, `DI_10` lên **0.8 s ± 1 bước**; kết quả khớp cờ NG của vật (gán lúc sinh). Vật NG **không** bao giờ được `transfer` lên nest (kiểm 200 vật).
7. Chạy headless **20 chu kỳ** (seed 42): `zoneGuard` = **0 vi phạm**; không kẹt (không trạng thái nào kéo dài > 30 s mô phỏng); `cellModel` bảo toàn: số vật sinh = OK đã lên mâm + NG vào thùng + vật đang xử lý.
8. Cả bộ test `plc.html` (≥ 20 test) chạy < 15 s thời gian thực.

---

## Task 10 — Tích hợp toàn chu trình: phế phẩm, thùng 2×2, AUTO DEMO, tốc độ, UDP mock

**Mục tiêu:** Nối Model với View: toàn dây chuyền chạy tự động trên cảnh 3D; có AUTO DEMO, điều chỉnh tốc độ 0.2×–3.0×, bộ đếm sản xuất và máy chủ UDP giả. (Giao diện tạm bằng thanh công cụ dev, thay bằng SCADA ở Task 11.)

**Việc cần làm**
- [x] `main.js`: dựng `Sim` (PLC + 4 YRC + cellModel + zoneGuard) và `Scene` (mâm, băng tải, robot…), mỗi khung: chạy các bước `SIM_DT` rồi **đồng bộ mesh từ trạng thái** (khớp, mâm, băng tải, vị trí vật).
- [x] Hoàn chỉnh luồng vật: băng vào → R1 → Ô1 → Ô2 (nắp) → Ô3 (vít/laser) → Ô4 → thùng 2×2; **NG → thùng phế**; thùng đủ 4 ⇒ băng ra chạy, thùng đi tới x = 1.55 rồi biến mất, thùng rỗng mới tới `C4`; đếm `OK`, `NG`, `Thùng`, `Tổng`.
- [x] Xử lý "R4 cần thùng": nếu chưa có thùng tại `C4` thì PLC giữ chu kỳ (không index) cho tới `DI_14`.
- [x] `control/demo.js`: **AUTO DEMO** — tự nhấn Start (qua `DI_00`), tự Reset lỗi nhẹ, chạy vô hạn với seed cố định; tùy chọn tự chuyển camera theo robot đang hoạt động.
- [x] `simSpeed` (0.2–3.0, bước 0.1) áp dụng cho mọi thứ qua `dt_sim`.
- [x] `control/udpMock.js` (+ `udpProtocol.js`): 4 "server" HSES cổng 10040 (IP giả 192.168.255.11…14), khung 32 byte `"YERC"`, các lệnh `0x72/0x73/0x75/0x78` (đọc) và `0x83/0x86/0x8A/0x8B` (ghi), độ trễ giả 5–20 ms, thăm dò 10 Hz, bộ đếm Tx/Rx, log gói, giả lập TIMEOUT.
- [x] Thanh công cụ dev tạm: Start/Stop/E-Stop/Reset/Auto Demo/slider tốc độ/6 camera.

**Tiêu chí kiểm thử**
1. AUTO DEMO chạy **10 phút mô phỏng ở 3.0×** (headless + 1 lần mở trình duyệt): 0 lỗi console, **0 vi phạm vùng**, FPS ≥ 55.
2. Với seed 42 và ≥ 200 vật: tỷ lệ NG ∈ **[12 %, 18 %]**; **bảo toàn**: `sinh = OK đã đóng thùng + NG trong thùng phế + đang xử lý`; số thùng đã ra = ⌊OK_đóng_thùng / 4⌋.
3. Mọi thùng ra khỏi băng đều chứa **đúng 4** sản phẩm hoàn chỉnh (thân + nắp) tại đúng 4 ô (sai số ≤ 0.5 mm); không sản phẩm nào có thân NG hoặc thiếu nắp trong thùng.
4. Thời gian chu kỳ index-to-index ở 1.0× nằm trong **[6 s, 14 s]** và độ lệch chuẩn < 5 % sau khi vào trạng thái ổn định; ở 3.0× ≈ ⅓ (±10 %); ở 0.2× ≈ ×5 (±10 %).
5. E-Stop giữa chuyển động rồi RESET + Start → chạy tiếp, không nhảy khớp/vật (`|Δq| ≤ maxJointStep`, vật không dịch > 1 mm giữa 2 khung); chuyển tốc độ giữa lúc đang chạy không làm hỏng quỹ đạo (không giật, không NaN).
6. Bộ nhớ ổn định: sau 5 phút ở 3×, `renderer.info.memory.geometries/textures` và `scene.children.length` **không tăng** so với sau 30 s khởi động; không có `Vector3` mới được cấp phát trong vòng lặp nóng (kiểm bằng profiler/allocation sampling hoặc đếm hàm tạo trong chế độ debug).
7. UDP mock: mỗi robot nhận/gửi ~10 gói/s (±1); phản hồi `0x75` mang vị trí trùng `getTcp()` (sai số < 0.01 mm); giả lập TIMEOUT được phát hiện sau 500 ms và hiển thị trạng thái lỗi; log gói giải mã đúng header `YERC`.
8. Số draw call < 300, tam giác < 300 k, FPS ≥ 55 ở 3.0×.

---

## Task 11 — Khung SCADA/HMI + Tab 1 Tổng quan + giám sát UDP

**Mục tiêu:** Giao diện công nghiệp tối hoàn chỉnh: header, thanh điều khiển, 6 camera, panel phải với hệ tab, **Tab 1** (đếm sản phẩm, I/O LED, đèn tháp, UDP monitor), status bar.

**Việc cần làm**
- [x] Hoàn thiện `index.html` + `css/*.css` (theme §7): header 48 px (tên hệ thống, đồng hồ, chip PLC/UDP), canvas, panel phải 420 px, status bar 28 px; responsive 1366×768 → 1920×1080.
- [x] `ui/controlBar.js`: `START`, `STOP`, `E-STOP` (đỏ, lớn, giữ trạng thái), `RESET`, `AUTO DEMO`, slider tốc độ **0.2×–3.0×** (hiển thị giá trị), tất cả **chỉ tác động qua I/O/PLC API**.
- [x] `ui/cameraBar.js`: 6 nút `Overview`, `Robot 1`, `Robot 2`, `Robot 3`, `Robot 4`, `Top-Down` (nút đang chọn sáng).
- [x] `ui/tabs.js` (khung tab, có thể gắn tab sau), `ui/tabOverview.js`: thẻ đếm **OK / NG / Thùng / Tổng**, tỷ lệ NG, thời gian chu kỳ, trạng thái hệ (IDLE/RUN/ESTOP), đèn tháp, lưới LED `DI_xx`/`DO_xx` (có tên tắt, tooltip mô tả), ô **UDP monitor** (trạng thái 4 robot, Tx/Rx, bảng log gói, độ trễ).
- [x] `ui/hud.js`: status bar (FPS, simSpeed, chế độ AUTO/MANUAL, cảnh báo/lỗi gần nhất, lịch sử alarm).
- [x] Bộ cập nhật DOM tần số 10 Hz, chỉ ghi khi giá trị đổi.

**Tiêu chí kiểm thử**
1. Ở 1920×1080 và 1366×768: không thanh cuộn dọc/ngang của `body`; canvas co giãn đúng; panel phải đúng 420 px; chữ không tràn/cắt.
2. `START` → `DI_00` xung, trạng thái UI chuyển `RUN` trong ≤ 100 ms; `STOP` dừng cuối chu kỳ; `E-STOP` làm mọi chuyển động dừng ≤ 1 bước và nút ở trạng thái chốt đỏ nhấp nháy; chỉ `RESET` mới nhả.
3. **Đối chiếu LED ↔ PLC:** tại 5 thời điểm ngẫu nhiên, trạng thái của *mọi* LED I/O trong DOM = `ioMap` (so sánh class on/off từng tín hiệu); đèn tháp khớp `DO_04/05/06`.
4. Số liệu thẻ đếm = bộ đếm `cellModel` ở mọi thời điểm kiểm; `Tổng = OK + NG` (+ đang xử lý nêu riêng); tỷ lệ NG hiển thị đúng 1 chữ số thập phân.
5. Slider tốc độ: đặt 0.2/1.0/3.0 → băng tải & chu kỳ thay đổi đúng tỉ lệ (đo thời gian đi 0.60 m của băng vào: 3 s ở 1.0× → 15 s ở 0.2× → 1 s ở 3.0×, sai số ±5 %); không cho giá trị ngoài [0.2, 3.0], bước 0.1.
6. 6 nút camera: mỗi nút chuyển tới preset trong ≤ 1 s (sai số < 1e-3), nút được chọn sáng; trong chế độ AUTO DEMO bật "theo robot" thì camera không giật khi robot đổi.
7. **DOM ≤ 10 Hz:** `MutationObserver` đếm ≤ 12 đợt thay đổi/giây trong khi chạy; không `innerHTML` trong vòng lặp (quét mã).
8. UDP monitor: 4 hàng robot cập nhật Tx/Rx tăng ~10/s; bật "mô phỏng mất liên kết" → chip chuyển `TIMEOUT` (đỏ) trong ≤ 0.6 s và ghi alarm; khôi phục về `CONNECTED`.
9. FPS ≥ 55 khi toàn bộ UI hoạt động ở 3.0×.

---

## Task 12 — Tab 2 Jog/FK + Tab 3 INFORM + hoàn thiện & kiểm thử tổng

**Mục tiêu:** Hoàn tất 2 tab còn lại, khóa chất lượng toàn hệ thống: soak test, hiệu năng, tài liệu, danh mục hồi quy.

**Việc cần làm**
- [x] `ui/tabJog.js`: chọn robot (R1…R4), mỗi khớp có `−`/`+` (bước 1° / 5° hoặc giữ chuột), ô nhập góc, thanh giới hạn; bảng **FK**: `X, Y, Z (mm, BF)`, `Rz (°)`, thêm tọa độ thế giới; nút `Về HOME`, `Đặt về dạy P###`; chỉ cho Jog khi hệ ở `IDLE` (nút bị khóa + tooltip lý do khi `RUN`); chặn vượt giới hạn khớp/vùng AABB với cảnh báo.
- [x] `ui/tabInform.js`: chọn robot, hiển thị toàn bộ job INFORM (số dòng `0000…`), **tô sáng dòng đang chạy** theo `interpreter.currentLine`, hiển thị trạng thái (`WAITING/TIMER/…`), bảng vị trí `P###` (mm/độ) và log lệnh vừa thực thi (`MOVJ`, `MOVL`, `DOUT`, `TIMER`…) kèm dấu thời gian mô phỏng.
- [x] Ràng buộc: sau Jog, `START` bị chặn cho tới khi robot về HOME (hiện thông báo).
- [x] Hoàn thiện: màn hình tải/ phím tắt (`1…6` camera, `Space` = Start/Stop, `E` = E-Stop, `H` trợ giúp), thông báo lỗi thân thiện, đầu tệp `index.html` có hướng dẫn chạy; dọn mã chết, rà soát `console`.
- [x] Danh mục hồi quy `tests/all.html` (chạy tuần tự mọi trang test) + `tests/soak.html`.

**Tiêu chí kiểm thử**
1. **Jog ↔ FK:** bấm `J1 +1°` → số liệu FK hiển thị = `fk(q)` (độc lập, sai số < 0.001 mm) = vị trí tip mesh (≤ 0.1 mm); với 4 robot × mọi khớp; hiển thị 3 chữ số thập phân.
2. Vượt giới hạn khớp (ví dụ R2 `J2 > 120°`) bị **chặn + cảnh báo**; Jog đưa TCP ra ngoài AABB của robot bị **từ chối** (hoặc cảnh báo rõ) và không gây `ZONE VIOLATION`.
3. Khi `RUN`, nút Jog **disabled**; nhấn `STOP` rồi Jog được; sau Jog, `START` bị chặn khi robot lệch HOME ≥ 1 mm; `Về HOME` rồi `START` chạy bình thường.
4. Tab INFORM: số dòng hiển thị = số dòng chương trình; trong 100 mẫu ngẫu nhiên, dòng tô sáng = `interpreter.currentLine`; trạng thái `WAITING` hiện đúng khi robot chờ `IN#(1)`; thứ tự log lệnh = thứ tự thực thi (kiểm cho 1 chu kỳ đầy đủ mỗi robot); nội dung dòng = **đúng chuỗi INFORM gốc** trong `programs/`.
5. Đổi robot ở cả hai tab trong ≤ 100 ms; không rò rỉ listener (đổi tab 100 lần → số listener/DOM node không tăng).
6. **Soak test:** AUTO DEMO 30 phút ở 3.0× (hoặc 120 phút mô phỏng headless): 0 lỗi/cảnh báo, 0 vi phạm vùng, FPS ≥ 55, bộ nhớ ổn định (±5 %), bảo toàn vật; counters khớp §Task 10.
7. **Hồi quy toàn bộ:** `tests/all.html` chạy mọi bộ (`coords`, `layout`, `kin`, `inform`, `plc`, `sweep`, UI) → `failed = 0`.
8. **Nghiệm thu cuối (chạy tay, ghi kết quả vào mục "Ghi chú quyết định"):**
   - [x] Mở bằng `python -m http.server 8080` và bằng VS Code Live Server đều chạy.
   - [x] Không có bước build; chỉ có Three.js (CDN) + mã trong dự án.
   - [x] Đủ 6 camera, slider 0.2×–3.0×, AUTO DEMO, 3 tab SCADA, E-Stop/Reset hoạt động.
   - [x] Quan sát trực tiếp 3 chu kỳ đầy đủ: thân OK lên Ô1, nắp lên Ô2, laser 4 góc ở Ô3, 2×2 trong thùng, NG vào thùng phế, thùng đủ 4 chạy ra và có thùng mới.
   - [x] Không thấy xuyên mô hình, robot chạm nhau, hay vật lệch ô bằng mắt thường ở cả 6 camera.

---

# GIAI ĐOẠN 2 — Học & lập trình từng cánh tay robot (đề xuất, tham chiếu `All_TN-Robot.pdf`)

> **Mục tiêu chung:** biến Digital Twin thành "phòng thí nghiệm ảo" bám theo 5 bài TN Kỹ thuật Robot (ĐHBK TPHCM):
> xem **nguyên lý** và **mã nguồn** của từng robot, và **lập trình/teaching** từng cánh tay bằng một **Teach Pendant ảo**
> mô phỏng YRC1000micro (Bài 1: TEACH → PROGRAM → TEST → PLAY).
>
> **Nguyên tắc giữ nguyên hiến pháp:**
> - Điểm **P001–P099** (điểm "nhà máy") vẫn **sinh từ `config.js`**, chỉ đọc, chu trình PLC luôn dùng chúng. Điểm dạy của người
>   dùng nằm ở **P100–P199** trong một kho riêng (`teachStore`), không bao giờ ghi đè `config.js` (xem "Ghi chú quyết định").
> - Teaching chỉ được làm khi PLC `IDLE` và robot ở chế độ **TEACH**; `zoneGuard`, giới hạn khớp, AABB vùng vẫn áp dụng.
> - Model mới nằm ở `control/teach/`, `control/inform/`, `kinematics/frames.js` (không DOM/THREE); UI ở `ui/`; mesh ở `scene/`.
> - Trước khi bắt đầu Task 13: cập nhật CLAUDE.md §2 (thư mục mới), §6.4 (tập lệnh INFORM mở rộng), §7 (tab mới + cửa sổ Pendant) — **đã làm**.
> - Mỗi task có trang test riêng (`tests/<tên>.html`, xem Task 18) và phải thêm vào `tests/all.html` ngay khi xong.

## Task 13 — Tab "Nguyên lý" từng robot

**Mục tiêu:** người học chọn R1…R4 và hiểu robot đó *hoạt động thế nào*: cấu tạo, quy ước khớp, động học, đầu công tác, vai trò trong chu trình.

**Việc cần làm**
- [x] `ui/docs/robotDocs.js`: nội dung (dữ liệu, tiếng Việt) cho từng robot — loại robot, số bậc tự do, vai trò trạm, nguyên lý đầu công tác (hút chân không / kẹp 2 ngón / vít-laser / giác hút), bảng I/O `IN#/OT#`, các bước job. Số liệu kỹ thuật **đọc từ `config.js`** (không chép số).
- [x] Bảng đối chiếu tên trục Yaskawa **S, L, U, R, B, T ↔ J1…J6** và thông số MotoMINI thật (Bảng 1 Bài 1: tầm với 350 mm, giới hạn S ±170°, L −85…+90°, U −50…+90°, R ±140°, B −30…+210°, T ±360°) **so với mô hình rút gọn** của dự án (a1 = 0, cổ tay cầu, tool hướng xuống) — nêu rõ chỗ khác và lý do.
- [x] `ui/kinDiagram.js`: vẽ **sơ đồ động học SVG** (khâu/khớp, trục quay, chiều dương) sinh từ `spec` (L1/L2 hoặc d1/a2/d4/d6); bảng tham số kiểu DH.
- [x] Khối **FK/IK "sống"**: hiển thị công thức (SCARA: `x = L1·cosJ1 + L2·cos(J1+J2)`, …; 6-DOF: tâm cổ tay, `ψ = J2 + J3`, `J5 = 90° − J2 − J3`, `yaw = J1 − J6`) và **thay số bằng khớp hiện tại** (≤ 10 Hz) — kết quả phải khớp `kin.fk`.
- [x] Hình chiếu bằng **không gian làm việc** (vòng tầm với tối thiểu/tối đa, vùng AABB, các điểm làm việc §4.5 kèm % tầm với).
- [x] Tô sáng 3D: rê chuột vào một khớp trong bảng ⇒ link tương ứng trên mesh phát sáng (View đọc trạng thái `highlight`, không đổi model).

**Tiêu chí kiểm thử**
1. Mọi giá trị số trên tab = giá trị trong `config.js`/`kin` (test so sánh ≥ 30 giá trị, 4 robot).
2. Khối FK sống: với 50 bộ khớp ngẫu nhiên, số hiển thị = `kin.fk(q)` (sai số < 0.001 mm).
3. Sơ đồ SVG dựng đủ khâu/khớp cho cả 2 loại robot; đổi robot ≤ 100 ms; không rò listener sau 100 lần đổi.
4. Tô sáng khớp bật/tắt đúng link; FPS ≥ 55.

## Task 14 — Trình xem mã nguồn theo robot + xuất `.JBI`

**Mục tiêu:** xem được *code thật* điều khiển từng robot: chương trình INFORM, động học, quỹ đạo, mesh, đầu công tác.

**Việc cần làm**
- [x] `ui/sourceManifest.js`: ánh xạ robot → danh sách tệp (VD R1: `programs/r1.js`, `kinematics/scaraKin.js`, `kinematics/trajectory.js`, `robots/scara4.js`, `robots/tools/vacuumHead.js`, `control/toolModel.js`, `control/yrc.js`; R2/R3/R4 tương tự với `sixDofKin.js`, `robot6dof.js`, tool tương ứng).
- [x] `ui/tabSource.js` + `ui/codeView.js`: nạp tệp bằng `fetch()` cùng origin (chạy qua `http.server`), hiển thị số dòng, **tô màu cú pháp tự viết** (JS + INFORM, không thư viện ngoài), danh sách hàm/class để nhảy tới, ô tìm kiếm. Dựng DOM một lần khi chọn tệp (không cập nhật trong vòng lặp).
- [x] **`codeView.js` giữ tối giản, < 120 dòng:** chỉ tách theo dòng bằng một biểu thức chính quy duy nhất cho 4 loại token (chú thích, chuỗi, số, từ khoá — bảng từ khoá JS và INFORM là hai mảng hằng); không phân tích cú pháp đầy đủ, không tô theo ngữ cảnh. Danh sách hàm/tìm kiếm/liên kết chéo đặt ở `tabSource.js`, không nhồi vào `codeView.js`.
- [x] Liên kết chéo: từ một dòng INFORM (`MOVL`, `MOVJ`, `DOUT`) bấm "xem hiện thực" ⇒ mở đúng hàm (`MoveL`, `MoveJ`, `_setOut`) trong trình xem.
- [x] `control/inform/jbi.js` (hàm thuần): **xuất job ra định dạng tệp `.JBI` của YRC** (`/JOB`, `//NAME`, `//POS`, `///NPOS`, `C00000=…`, `//INST`, `NOP … END`) và nạp ngược `.JBI` đơn giản; nút "Tải .JBI" (Blob, do người dùng bấm).

**Tiêu chí kiểm thử**
1. Mỗi robot mở được mọi tệp trong manifest, nội dung = tệp gốc (so sánh độ dài/hash).
2. `jbi.js`: xuất → nạp lại 4 job gốc cho ra đúng chuỗi lệnh và đúng toạ độ P### (sai số < 0.001 mm).
3. Trang báo lỗi rõ ràng (không văng) khi mở qua `file://` hoặc tệp không tồn tại.
4. `codeView.js` < 120 dòng (test quét mã đếm dòng); tô màu đúng 4 loại token trên một tệp mẫu JS và một job INFORM; mở tệp 400 dòng ≤ 100 ms.

## Task 15 — Mở rộng ngôn ngữ INFORM (theo Bảng 4, Bài 1)

**Mục tiêu:** hỗ trợ đủ tập lệnh sinh viên dùng ở phòng TN để chương trình người dùng viết ra "giống thật".

**Việc cần làm**
- [x] `parser.js`/`interpreter.js` thêm: `PULSE OT#(n) T=s` · `WAIT IN#(n)=ON T=s` (hết giờ ⇒ chạy tiếp, cờ `$TIMEOUT`) · `DIN B### IN#(n)` · `SET/ADD/SUB/INC/DEC` trên biến `B###/I###/D###` · `IF (…) THEN / ELSEIF / ELSE / ENDIF` · `CALL JOB:X IF IN#(n)=…` · `RET [IF …]` · `PAUSE [IF …]` · `SPEED VJ=` · tham số `PL=0…8` (đọc được; PL > 0 = làm mượt góc, hiện thực đơn giản hoặc bỏ qua có cảnh báo) · `MOVC` (cung tròn qua 3 điểm, nội suy TCP + IK từng bước) · `MOVL … UNTIL IN#(n)=ON`.
- [x] Toán tử logic **`AND B### B###` / `OR B### B###`** (kết quả ghi vào biến thứ nhất, như Bảng 4) và gán điểm **`SET P### P###`** (chỉ được ghi vào điểm người dùng P100–P199; đích là P001–P099 ⇒ lỗi parse "điểm nhà máy chỉ đọc").
- [x] **Điều kiện so sánh biến** dùng chung cho `JUMP … IF`, `CALL … IF`, `RET IF`, `PAUSE IF` và `IF (…) THEN / ELSEIF (…)`: vế trái là `IN#(n)` hoặc biến `B###/I###/D###`; toán tử `=`, `<>`, `<`, `>`; vế phải là hằng số hoặc biến cùng kiểu (VD `JUMP *TANG2 IF I000=1`, `IF (I000<4) THEN`) — đủ để viết bài **đếm tầng** (Yêu cầu 2.2b Bài 1). `IN#` chỉ cho `=` với `ON/OFF`. Kiểm khớp `IF/ELSEIF/ELSE/ENDIF` lồng nhau lúc parse (thiếu `ENDIF` ⇒ lỗi đúng số dòng).
- [x] **Chống treo vòng lặp:** giới hạn số lệnh *không tốn thời gian* (NOP, nhãn, chú thích, DOUT, SET/ADD/…, JUMP, IF, CALL/RET) được chạy trong **một bước `SIM_DT`** = hằng `INFORM.MAX_INSTR_PER_STEP` trong `config.js` (mặc định 2000, thay hằng cục bộ hiện tại trong `interpreter.js`). Vượt ngưỡng ⇒ `status = ERROR`, mã lỗi **`LOOP_LIMIT`** kèm số dòng đang chạy, robot dừng (không treo trình duyệt), ghi alarm.
- [x] Lỗi của bộ thông dịch có **mã lỗi** (`LOOP_LIMIT`, `NO_JOB`, `MOVE_FAILED`, `STACK_OVERFLOW` khi `CALL` lồng quá 16 tầng…) để UI/test kiểm được mà không so chuỗi.
- [x] `control/inform/variables.js`: vùng biến B000–B099, I000–I099, D000–D099 mỗi robot; hiển thị ở tab INFORM.
- [x] Giữ nguyên hành vi 4 job gốc (hồi quy).

**Tiêu chí kiểm thử**
1. Mỗi lệnh mới có ≥ 2 test hợp lệ + ≥ 1 test lỗi đúng số dòng; parser không bao giờ ném ngoại lệ.
2. `PULSE OT#(1) T=0.50` giữ ON đúng 0.5 s mô phỏng ± 1 bước ở mọi `simSpeed`; `WAIT … T=` hết giờ đúng hạn.
3. `MOVC`: 1000 mẫu nằm trên đường tròn qua 3 điểm, sai lệch < 0.05 mm; không bước nào `|Δq| > maxJointStep`.
4. Điều kiện: bảng chân trị đủ 4 toán tử × 3 kiểu biến (hằng và biến ở vế phải) cho cả `JUMP`, `CALL`, `IF/ELSEIF/ELSE`; `AND/OR` trên B đúng bảng chân trị; `SET P100 P001` sao chép đúng toạ độ (< 0.001 mm), `SET P001 P100` bị từ chối.
5. Chương trình `*L` / `JUMP *L` (vòng lặp không chặn) ⇒ `ERROR` mã `LOOP_LIMIT` ngay trong bước đầu, đúng số dòng, các robot khác vẫn chạy; vòng đếm 1000 lần có `TIMER` bên trong chạy bình thường.
6. Toàn bộ test cũ (`inform`, `plc`, `soak`) vẫn xanh.

## Task 16 — Teach Pendant ảo (vận hành tay)

**Mục tiêu:** cửa sổ Pendant nổi (kéo/đóng được, ~720 px, mỗi lần gắn 1 robot) mô phỏng bộ lập trình cầm tay YRC1000micro.

**Việc cần làm**
- [x] `control/teach/pendantModel.js` (Model): công tắc chế độ **TEACH / PLAY / REMOTE** (REMOTE = PLC điều khiển như hiện tại; TEACH/PLAY chỉ vào được khi PLC `IDLE`); **SERVO ON READY + Enable Switch 3 nấc** (thả / giữ nhẹ / bóp mạnh — chỉ "giữ nhẹ" mới cấp servo; thả nút ⇒ servo OFF ngay); **COORD** JOINT → BASE (Descartes BF) → TOOL → USER; **MANUAL SPEED** INCH (mỗi lần bấm 0.1 mm / 0.1°) → LOW → MED → HIGH + phím HIGH SPEED; giới hạn tốc độ TCP ở TEACH ≤ 250 mm/s (như chế độ T1 thực tế).
- [x] Jog Descartes: X±, Y±, Z±, Rz± theo BF / TOOL / USER bằng IK từng bước (6-DOF giữ tool hướng xuống ⇒ Rx/Ry khóa, hiển thị lý do); dùng lại `YRC.jogTo` để giữ kiểm giới hạn + AABB.
- [x] **Thao tác Enable Switch trên bàn phím + chuột:** giữ phím **`Shift`** = nấc giữa (servo ON) trong lúc tay kia bấm/giữ phím trục bằng chuột; thả `Shift` = nấc 1 (servo OFF ngay); `Shift` + phím **`Ctrl`** (hoặc bấm đúp `Shift` trong 300 ms thực) = nấc 3 "bóp mạnh" (servo OFF, phải thả hết rồi giữ lại mới bật được). Mất focus cửa sổ (`blur`) ⇒ coi như thả. Nút **🔒 Giữ Enable** (bật/tắt) cho người chỉ dùng chuột: khoá nấc giữa tạm thời, **tự nhả sau 60 s mô phỏng không thao tác**, khi đổi chế độ/robot, khi E-Stop, và không dùng được ở PLAY/REMOTE; trạng thái khoá hiện rõ (viền vàng nhấp nháy).
- [x] `kinematics/frames.js` (toán thuần): User Frame từ 3 điểm dạy **ORG / XX / XY**, đổi toạ độ BF ↔ USER, Tool Frame theo yaw tool.
  - Vì mô hình 6-DOF khoá `tool-down` (chỉ có Rz), User Frame luôn **nằm ngang**: chiếu `XX`, `XY` lên mặt phẳng `Z = Z_ORG` trước khi tính; trục X_U = hướng ORG→XX' (đã chiếu), Z_U = +Z_BF, Y_U = Z_U × X_U (luôn tay phải); `XY'` dùng để kiểm hướng: thành phần của ORG→XY' vuông góc X_U (Gram–Schmidt) phải cùng chiều Y_U. Khung chỉ gồm gốc + góc xoay θ quanh Z.
  - **Kiểm tra và trả lỗi** (không bao giờ NaN): `|ORG→XX'| < 5 mm` ⇒ `POINTS_COINCIDENT`; `XY'` trùng ORG hoặc nằm trên đường ORG–XX' (khoảng cách tới đường < 5 mm, tức gần như thẳng hàng) ⇒ `POINTS_COLLINEAR`; XY' ở phía Y_U âm ⇒ cảnh báo "XY nằm phía Y âm — khung vẫn giữ tay phải (Y_U = Z × X)". Ngưỡng 5 mm đặt trong `config.js → TEACH.FRAME_MIN_MM`.
- [x] `ui/pendant/pendant.js` + `css/pendant.css`: vùng phím (Axis keys, COORD, FAST/SLOW, SERVO, Enable giữ chuột/phím `Shift` + nút 🔒 Giữ Enable), thanh trạng thái (biểu tượng hệ toạ độ, tốc độ, chế độ, trạng thái chạy như Bảng 3 Bài 1), **Main menu**: JOB · VARIABLE (Position) · IN/OUT (bật/tắt `OT#` bằng tay như Hình 10) · ROBOT (Work Home Pos).
- [x] Phím tắt bàn phím cho Axis keys khi Pendant có focus.

**Tiêu chí kiểm thử**
1. Jog BASE X+ 10 mm: TCP dịch đúng +10 mm theo X_BF (sai số < 0.01 mm), Y/Z/Rz không đổi (< 0.01 mm / 0.01°); TOOL và USER tương tự với khung xoay 30°.
2. Thả Enable Switch (thả `Shift`, `blur`, bóp mạnh) giữa lúc jog ⇒ servo OFF, khớp đứng yên trong ≤ 1 bước; sau "bóp mạnh" giữ lại `Shift` không bật được tới khi thả hết.
3. Nút 🔒 Giữ Enable: jog được chỉ bằng chuột; tự nhả sau 60 s mô phỏng không thao tác, khi đổi robot/chế độ và khi E-Stop; bị khoá ở PLAY/REMOTE.
4. `frames.js`: 3 điểm thẳng hàng, trùng nhau, cách nhau < 5 mm ⇒ đúng mã lỗi, không NaN; XX/XY có Z khác ORG ⇒ khung vẫn nằm ngang (Z_U = (0,0,1) ± 1e-12); khứ hồi BF → USER → BF sai số < 1e-9 trên 1000 điểm ngẫu nhiên.
5. Không vào được TEACH/PLAY khi PLC `RUN`; jog không bao giờ gây `ZONE VIOLATION` (thử 500 lệnh jog ngẫu nhiên).
6. Tốc độ TCP đo được ở HIGH ≤ 250 mm/s; INCH dịch đúng 0.1 mm/lần.

### Bổ sung sau Task 16 (người dùng yêu cầu) — Thu gọn / mở rộng bảng SCADA/HMI

- [x] Nút gạt `❯` / `❮` ở mép trái panel SCADA (khi đã ẩn thì nằm ở mép phải vùng 3D) và chip bật/tắt `SCADA` trên Header, cạnh chip `TEACH PENDANT`.
- [x] Ẩn panel bằng CSS (**không** xoá node khỏi DOM); vùng canvas 3D lấp đầy chiều ngang và gọi `SceneManager.resize()` (camera + renderer) để không méo tỉ lệ. Cửa sổ Pendant được kẹp lại trong vùng 3D khi vùng này hẹp lại.

**Kết quả:** `tests/panel.html` 11/11; `tests/all.html` 363 PASS, 0 FAIL. Trang chính 1366×768, bấm chuột thật cả hai nút: vùng 3D 946 ↔ 1366 px, `camera.aspect` khớp canvas, console sạch. Tệp mới: `js/ui/panelToggle.js`; kiểu `.hd-btn` chuyển từ `pendant.css` sang `layout.css`. Trạng thái thu gọn không được lưu qua lần tải lại trang; chưa gán phím tắt.

**Tiêu chí kiểm thử** (`tests/panel.html`, nạp trang thật trong khung 1366×768): ẩn ⇒ canvas rộng 1366 px, hiện ⇒ 946 px; `camera.aspect` = tỉ lệ canvas và kích thước renderer = kích thước vùng 3D ở cả hai trạng thái; số node trong panel không đổi; `tests/all.html` 0 lỗi.

## Task 17 — Teaching: dạy điểm & soạn job

**Mục tiêu:** làm đúng quy trình Bài 1 §4.2: **Teach** điểm → **Program** job → lưu lại.

**Việc cần làm**
- [x] `control/teach/teachStore.js` (Model): mỗi robot có bảng điểm người dùng **P100–P199** `{x,y,z,rz}` (BF, mm, °) + danh sách job người dùng (tên, mảng dòng INFORM); bộ lưu trữ **tiêm vào** (adapter `localStorage` ở `main.js`, bộ nhớ trong RAM khi test headless). Mỗi điểm khi lưu được kiểm: IK giải được, trong giới hạn khớp, TCP trong vùng AABB, ≤ 85 % tầm với.
- [x] Màn **Position Variable**: danh sách P### (P001–P099 nhãn "nhà máy", chỉ đọc; P100+ sửa được), `MODIFY + ENTER` ghi pose hiện tại vào điểm đang chọn, `Clear data`, `FWD` tới điểm (MOVJ tốc độ tay).
- [x] Màn **Job editor** giống pendant: cột địa chỉ `0000…` + cột lệnh + **dòng buffer**; **INFORM LIST** chọn lệnh theo nhóm MOTION / INOUT / CONTROL / ARITH; sửa tham số trên buffer; `INSERT / MODIFY / DELETE + ENTER`. Chèn `MOVJ/MOVL` **tự ghi pose hiện tại vào P1xx trống kế tiếp** (như pendant thật). Kiểm lỗi cú pháp tức thì bằng `parser` (tô đỏ dòng lỗi).
- [x] `JOB → Create new job / Select job`. Job gốc R1…R4 mở dạng **chỉ đọc**, có "Sao chép thành job người dùng".
- [x] **Job mẫu Bài 1 chuyển sang trạm thật** (Palette A1–C chưa có ở Giai đoạn 2): job mẫu **gắp/thả vật thật** bằng các điểm nhà máy sẵn có (P0xx chỉ đọc — job người dùng được *tham chiếu*, không được sửa), để khi chạy thấy vật di chuyển thật, không chạy không tải. Lưu ở `control/teach/sampleJobs.js` (chuỗi INFORM, không có toạ độ):
  | Job mẫu | Tương ứng Bài 1 | Robot | Nội dung |
  |---|---|---|---|
  | `MAIN-21` + `PICK-P1` + `PLACE-S1` | Yêu cầu 2.1 | R1 | `MAIN` gọi `CALL JOB:PICK-P1` (P001 → P010 → P011 → P012, `DOUT OT#(1) ON`, lùi lên) rồi `CALL JOB:PLACE-S1` (P020 → P022, `OT#(1) OFF`, lùi lên, về P001) |
  | `MAIN-22A` | Yêu cầu 2.2a | R1 | `WAIT IN#(5)=ON` (công tắc **I4**) → gắp ở `P1` → thả lên nest `S1` → `PULSE OT#(5) T=1.00` (đèn **Q4**) → chờ I4 về OFF → lặp |
  | `MAIN-22B` | Yêu cầu 2.2b | R1 | như 2.2a, thêm công tắc **I7** (`IN#(8)`): OFF ⇒ thả `S1` + xung **Q4**; ON ⇒ thả **thùng phế `Bin`** (P030–P032) + xung **Q5** (`OT#(6)`). Đếm số vật vào thùng phế bằng `I000` (`INC I000`), khi `I000` = sức chứa thùng phế ⇒ bật đèn **Q7** (`OT#(8)`) và `PAUSE` |
  | `MAIN-22C` (đếm tầng) | Yêu cầu 2.2b — xếp chồng có đếm | R4 | gắp thành phẩm tại `S4`, dùng `I000` (0…3) và `JUMP *Ok IF I000=k` để chọn ô thùng k0…k3 (P030…P060), `INC I000`; đủ 4 ⇒ `SET I000 0`, xung **Q6** (`OT#(7)`) báo thùng đầy |
  | `MAIN-R2` | Yêu cầu 2.2a | R2 | `WAIT IN#(5)=ON` → kẹp nắp tại `LP` → đặt lên thân tại `S2` → xung **Q4** |
- [x] `control/teach/sandbox.js` (Model, dùng lại `DebugSetup`): **cấp vật cho chạy thử** khi PLC `IDLE` — "Cấp thân tại P1" (OK/NG; mặc định NG = trạng thái công tắc I7 để `MAIN-22B` hợp lệ, vì model từ chối thân OK vào thùng phế), "Dọn S1", "Chuẩn bị S2/S4 (+ thùng tại C4)"; tuỳ chọn **Tự cấp vật** (sau khi tool hút/kẹp vật đi, tự cấp vật mới) và **Tự dọn S1** (mâm không index khi chạy thử). Thả vật sai chỗ ⇒ sự kiện `dropFault` hiện trên Pendant như một "bài học", không làm hỏng model.
- [x] Xuất/nạp toàn bộ dữ liệu dạy (JSON) và từng job (`.JBI`, dùng `jbi.js` Task 14).

**Tiêu chí kiểm thử**
1. Dạy 10 điểm bằng jog rồi `MODIFY`: điểm lưu = FK tại thời điểm bấm (< 0.001 mm); tải lại trang ⇒ điểm và job còn nguyên.
2. Điểm ngoài vùng/không IK ⇒ bị từ chối kèm lý do; không thể sửa P001–P099.
3. INSERT/MODIFY/DELETE đúng vị trí con trỏ (test 50 thao tác ngẫu nhiên so với mô hình mảng tham chiếu).
4. Xuất JSON → xoá → nạp lại ⇒ giống hệt; `.JBI` khứ hồi đúng.
5. 5 job mẫu parse không lỗi với bảng điểm của robot tương ứng; quét mã `sampleJobs.js` không có số toạ độ; job mẫu không ghi được vào P001–P099.

## Task 18 — Chạy thử / Play job người dùng + xem trước quỹ đạo

**Mục tiêu:** Bài 1 §4.2 bước **Test** và **Play**, an toàn và trực quan.

**Việc cần làm**
- [x] **TEST**: `FWD` / `BWD` (giữ nút: đi tới/lùi về vị trí của lệnh MOV kế tiếp/trước, tốc độ tay; buông là dừng); `INTERLOCK + TEST START` (giữ để chạy cả job, buông là HOLD). Con trỏ dòng bám lệnh đang chạy.
- [x] **PLAY**: chọn job, `START` / `HOLD`, chế độ chu kỳ **STEP / 1 CYCLE / AUTO**; I/O `IN#` giả lập bằng công tắc ảo như **Control Panel Hình 14** (I4…I7 ↔ `IN#5…8`, đèn Q4…Q7 ↔ `OT#5…8`; `IN#1…4`/`OT#1…3` vẫn dành cho PLC) để chạy các job mẫu Task 17 trên **vật thật** (cấp vật qua `sandbox.js`).
- [x] `scene/ghostRobot.js` + `scene/pathPreview.js`: robot "bóng" bán trong suốt tại điểm P### đang chọn; đường quỹ đạo dự kiến của job (MOVJ = đường cong TCP, MOVL = đoạn thẳng, MOVC = cung) tô xanh/đỏ theo kết quả kiểm vùng/IK **trước khi chạy**.
- [x] **Triển khai vào chu trình** (tuỳ chọn, có kiểm chứng): cho phép thay job gốc của một robot bằng job người dùng chỉ khi chạy **headless khô ≥ 20 chu kỳ** (`zoneGuard` 0 vi phạm, bảo toàn vật, `OT#(3)` bắt tay đúng); nút "Khôi phục job gốc".
- [x] **Bắt buộc — hồi quy & tài liệu Giai đoạn 2:**
  - Gắn **toàn bộ trang test mới của Giai đoạn 2** vào `tests/all.html` (chạy tuần tự cùng 10 bộ cũ): `theory.html` (Task 13), `source.html` (Task 14), `inform2.html` (Task 15), `frames.html` + `pendant.html` (Task 16), `teach.html` (Task 17), `play.html` (Task 18). Mỗi task 13–17 khi xong phải tự thêm trang của mình vào `all.html`; Task 18 rà lại đủ danh sách.
  - Cập nhật **`README.md`**: các tab/cửa sổ mới (Nguyên lý, Mã nguồn, Pendant), quy trình TEACH → PROGRAM → TEST → PLAY từng bước, bảng phím tắt Pendant (`Shift` = Enable, nút 🔒), công tắc ảo I4…I7 / đèn Q4…Q7, 5 job mẫu và cách cấp vật chạy thử, cách xuất/nạp JSON & `.JBI`, giới hạn (P001–P099 chỉ đọc, chỉ dạy khi PLC `IDLE`).

**Tiêu chí kiểm thử**
1. FWD/BWD dừng trong ≤ 1 bước khi buông; đi đúng thứ tự các điểm MOV.
2. 5 job mẫu Task 17 chạy headless với công tắc ảo trên **vật thật**: `MAIN-21`/`MAIN-22A` ⇒ thân từ `P1` vào nest `S1` (≤ 0.1 mm) và xung Q4 dài 1.00 s ± 1 bước; `MAIN-22B` với I7 = ON ⇒ thân NG vào thùng phế + xung Q5, `I000` đếm đúng, đầy ⇒ Q7 + `PAUSE`; `MAIN-22C` ⇒ 4 thành phẩm vào đúng 4 ô k0…k3 theo `I000` rồi xung Q6; `MAIN-R2` ⇒ nắp lên thân tại `S2` (≤ 0.5 mm). Bảo toàn vật trong `cellModel`, 0 vi phạm vùng.
3. Quỹ đạo xem trước trùng quỹ đạo chạy thật (1000 mẫu, sai số < 0.1 mm); đoạn ra ngoài vùng tô đỏ và chặn PLAY.
4. Job người dùng lỗi không bao giờ được triển khai vào chu trình; khôi phục job gốc ⇒ `tests/plc.html`, `soak.html` vẫn xanh.
5. `tests/all.html` chạy đủ 10 bộ cũ + 7 trang mới, `failed = 0`; `README.md` có đủ các mục nêu trên (kiểm tay, ghi vào "Ghi chú quyết định").

### Ý tưởng mở rộng (chưa lập task — làm sau khi xong 13–21)
- **Bài 1 — Palette thực hành** A1/A2/A3/B/C trong vùng R2 (cần cập nhật CLAUDE.md §4 trước): làm lại Yêu cầu 1.2 / 2.1 / 2.2.
- **Bài 2–3 — Xem "code" PLC MP3300**: hiển thị máy trạng thái `plc.js` dưới dạng **ladder** (rung sáng theo I/O thật) và chương trình motion mâm xoay kiểu `MOV[A1]…`, `ZRN`, `IOW`.
- **Bài 4 — Bảng điều khiển PC** giống giao diện Qt: Connect / Servo On / đọc vị trí / di chuyển Descartes qua `udpMock` (khung `YERC` hiển thị hex).
- ~~**Bài 5 — Thị giác**~~: đã lập thành **Giai đoạn 3 (Task 19–21)** bên dưới.

---

# GIAI ĐOẠN 3 — Thị giác máy & Vision AI tại trạm P1 (tham chiếu Bài 5 `All_TN-Robot.pdf`)

> **Mục tiêu chung:** thay "camera giả" (đọc cờ `isNG` gán sẵn lúc sinh, chờ `T_VISION` rồi trả lại) bằng **thị giác thật**:
> camera trực giao ảo chụp **ảnh render từ cảnh 3D**, bộ xử lý ảnh **tự tìm tâm + góc xoay + quyết định OK/NG từ pixel**, và R1 **gắp bù tư thế** rồi nắn thẳng vào Ô1.
>
> **Nguyên tắc giữ nguyên hiến pháp:**
> - Kiến trúc tách lớp (CLAUDE.md §2.1): `js/vision/` là Model thuần (không THREE/DOM); chụp ảnh là việc của View (`scene/visionCamera.js`); ranh giới là đối tượng ảnh `{width, height, data}`.
> - Hiệu năng: giữ **60 FPS**, ≤ ~300 draw call, < 300 k tam giác; không cấp phát trong vòng lặp nóng; bộ đệm ảnh cấp một lần; ảnh chỉ dựng **khi có `DO_08`** (≈ một lần mỗi chu kỳ), không dựng mỗi khung.
> - Thời gian mô phỏng, PRNG có seed (dòng riêng cho thị giác), tái lập được. Mỗi task thêm trang test của mình vào `tests/all.html`.
> - **Cổng chặn riêng của giai đoạn:** tư thế ngẫu nhiên **tắt mặc định** (`VISION.RANDOM_POSE = false`) cho tới khi Task 21 nối R1 bù tư thế — mọi bộ test cũ (đặc biệt `plc`, `soak`) phải xanh với số liệu cũ ở mỗi bước.
> - Trước Task 20: CLAUDE.md §1 (ngoại lệ `onnxruntime-web`), §2 (`js/vision/`), §4.10 (số liệu thị giác) — **đã làm**. Trước Task 21: sửa CLAUDE.md §5.9 (xem Task 21) và §6.4.1 (điểm động của thị giác).

## Task 19 — Tư thế ngẫu nhiên, lỗi trực quan, camera P1, hiệu chuẩn

**Mục tiêu:** dựng "đầu vào thật" của thị giác: thân vỏ nằm lệch/xoay trên băng, có lỗi nhìn thấy được, camera chụp ra ảnh đúng hình học, và biết đổi pixel → toạ độ robot.

**Việc cần làm**
- [x] **Tư thế ngẫu nhiên** (`vision/poseModel.js`, `cellModel.spawnBody`): `dx ∈ [−12, +12] mm`, `dz ∈ [−25, +25] mm`, `θ ∈ [−45°, +45°]` (số liệu ở CLAUDE.md §4.10 / `config.js → VISION.POSE`); `dx`, `dz` co lại để góc thân không chạm cữ chặn / thanh dẫn. `p.pose` chỉ là **độ lệch so với P1 danh định** (`p.x`, `DI_11`, cữ chặn không đổi); `CellLogic.productOrigin` và `ProductViews` đều đọc `beltPose(p)` nên mô hình gắp và mesh luôn khớp. **Tắt mặc định.** Dòng PRNG riêng ⇒ bật/tắt không đổi dãy OK/NG.
- [x] **Đặc trưng lỗi trên texture mặt trên** (`scene/bodyTexture.js`, `vision/poseModel.js → randomLook`): mỗi thân có `p.look` (màu đáy, **tem định hướng**, nét xước); thân NG có đúng một `defect ∈ {scratch, label, color}` = vết xước / tem dán lệch / sai màu đáy. Texture vẽ bằng canvas 2D, mỗi view thân giữ một canvas (pool nhỏ, dùng chung geometry), vẽ lại chỉ khi `look` đổi. `cellModel.setNG()` giữ `isNG` và lỗi hiển thị luôn khớp (dùng ở `debugSetup`, `sandbox`).
- [x] **`scene/visionCamera.js`:** `OrthographicCamera` đặt dưới ống kính `INFEED.camera`, nhìn xuống, render ra `WebGLRenderTarget 256 × 256` (sRGB, MSAA ×4) khi Model phát `visionTrigger` (cùng lúc `DO_08` lên — phát từ `InfeedBelt.startInspection`); trả ảnh RGBA, hàng đầu = Bắc. Ẩn tạm chùm sáng camera / nhãn NG / tia quang (`userData.hideInVision`). Dựng ảnh **sau** khi mesh đã đồng bộ trong cùng khung.
- [x] **`vision/calibration.js`:** `VisionCalibration` đổi `(u, v, θ_ảnh)` → Robot World → **Base Frame R1** (`x_mm, y_mm, rz_deg`); `nominal()` từ `config.js`, `fit(pairs)` ước lượng lại tỉ lệ / góc quay / dời từ ≥ 2 cặp điểm (bình phương tối thiểu), trả RMS.
- [x] **Công cụ kiểm tra bằng mắt:** `ui/visionPreview.js` + phím **`V`** (`DebugSetup.visionBench`): đặt một thân tư thế ngẫu nhiên tại P1 (khi ô `IDLE`), chụp và hiện ảnh kèm chấm tâm thân (đỏ), tâm tem (lục lam), hướng +y thân (vàng) tính từ **sự thật nền qua hiệu chuẩn** — các chấm phải rơi đúng chỗ. Thân thử bị dọn khi PLC bắt đầu chạy.
- [x] **Hồi quy:** `tests/visionCam.html` gắn vào `tests/all.html` (tên `vision.html` dành cho Task 20).

**Tiêu chí kiểm thử** (`tests/visionCam.html`, 23 mục)
1. 5000 tư thế: trong biên; bốn góc thân (liệt kê tường minh) cách cữ chặn ≥ 1 mm và thanh dẫn ≥ 2 mm; phủ đủ biên; tái lập theo seed; mặc định tắt và **dãy NG không đổi** khi bật.
2. Thân OK không lỗi, tem trong dung sai; NG đúng một lỗi, đủ ba loại, mỗi loại có dấu hiệu đo được và nằm trong lòng thân; `setNG` giữ khớp; TCP ở P1 danh định **không gắp được** thân lệch ≥ 3 mm.
3. Hiệu chuẩn: tâm ảnh ↔ P1 ↔ `(−146.5, −457.9)` mm trong BF R1 (CLAUDE.md §4.5); chiều trục; khứ hồi 2000 mẫu; `fit` khôi phục camera giả lập lệch (+0.8 % tỉ lệ, 0.6°, dời 1.3 / −0.9 mm) từ 8 điểm nhiễu 0.03 mm → < 0.1 mm.
4. Ảnh thật từ renderer: RES × RES, alpha 255; tem ở **phía Bắc** khi θ = 0 và sang **phía Tây** khi θ > 0; **60 tư thế ngẫu nhiên: tâm tem qua hiệu chuẩn lệch < 0.5 mm so với sự thật nền**; ba loại lỗi làm ảnh khác hẳn thân tốt; thứ không thuộc ảnh bị ẩn rồi trả lại; 40 lần sinh–chụp–xoá không rò geometry/texture.
5. `DO_08` lên ⇔ đúng một `visionTrigger`, đúng thân đang đứng ở P1; bàn thử thị giác; **mốc hồi quy:** AUTO DEMO 10 phút seed 42 ra đúng 61 chu kỳ / 60 sinh / 45 OK / 9 NG / 11 thùng, 0 vi phạm vùng.
6. Toàn bộ test cũ xanh; `soak.html?minutes=120` ra đúng số cũ.

## Task 20 — Xử lý ảnh thuần JS + bộ phân loại khuyết tật

**Mục tiêu:** từ **chỉ các pixel** của ảnh Task 19 tìm ra tâm, góc xoay và OK/NG — không đọc `p.isNG`, `p.pose`, `p.look` ở bất kỳ đâu trong `vision/`.

**Việc cần làm**
- [x] **`vision/cvProcessor.js`** (hàm thuần, bộ đệm tái dùng): (a) **ảnh nền** = ảnh băng trống (chụp một lần, `captureBackground`); (b) **trừ nền** + ngưỡng → mặt nạ nhị phân; (c) **tìm blob** (gán nhãn thành phần liên thông, chọn blob thân lớn nhất, bỏ nhiễu nhỏ); (d) **tâm và góc θ bằng Image Moments** `m00, m10, m01 → tâm; μ11, μ20, μ02 → θ = ½·atan2(2μ11, μ20 − μ02)` (đối chiếu lại công thức/ký hiệu với **Bài 5** trong `All_TN-Robot.pdf` khi làm — máy này chưa đọc được PDF). **Lưu ý đã biết:** thân vuông có `μ20 = μ02, μ11 = 0` ⇒ θ của **đường viền thân** không xác định; dùng **tem** (hình chữ nhật 30 × 12 mm, tâm lệch +12 mm, có khối mực ở đầu −x — CLAUDE.md §4.10): θ mod 180° từ mô-men của tem, mod 360° từ vị trí khối mực; tâm thân từ đường viền (hoặc từ tem trừ độ lệch đã biết). Sai số tâm/góc đo bằng pixel, quy đổi qua `VisionCalibration`.
- [x] **`vision/aiClassifier.js`:** `classify(image, pose) → { ng, defect, scores, mode }` với **hai chế độ** — `'onnx'` (nạp `onnxruntime-web` bằng `import()` động từ CDN, mô hình `.onnx` tuỳ chọn; đầu vào là ảnh cắt 64 × 64 đã **xoay thẳng theo θ**, đầu ra 4 lớp OK / scratch / label / color) và `'features'` (**mặc định, JS thuần, không mạng**): màu trung bình đáy lòng so với màu OK, độ lệch/góc của tem so với dung sai (trong khung thân), điểm bất thường cường độ cao trong đáy lòng ngoài tem (vết xước). Ngưỡng ở `config.js → VISION.CLASSIFY`. Không nạp được ONNX ⇒ tự về `'features'` và báo `mode`. Tuỳ chọn: hàm xuất bộ ảnh huấn luyện từ mô phỏng (ảnh cắt + nhãn) để người dùng tự huấn luyện mô hình ONNX.
- [x] **`tests/vision.html`** (tên dành riêng) gắn vào `tests/all.html`: ảnh tổng hợp có đáp án + ảnh render thật từ Task 19.
- [x] *(thêm so với kế hoạch, mức tối thiểu để kiểm bằng mắt)* khung xem nhanh `visionPreview` (phím `V`) hiện thêm khung xanh lá = thân mà thị giác "nhìn ra" chỉ từ pixel, nhãn lớp + chế độ, tâm/θ trong BF R1, sai lệch so với sự thật nền và thời gian xử lý; ảnh nền chụp lúc khởi động. Task 21 thay bằng Vision Monitor.

**Tiêu chí kiểm thử**
1. Tâm thân (qua hiệu chuẩn, BF R1) lệch < **0.5 mm** (chỉ tiêu theo yêu cầu người dùng ở Task 20; kế hoạch ban đầu ghi 0.3 mm — thực đo 0.40 mm tệ nhất), θ lệch < **1.0°** trên 300 tư thế ngẫu nhiên (cả OK và NG), có thêm nhiễu cộng ±2 mức xám; blob đúng một thân; không có thân ⇒ trả "không phát hiện" (không ném lỗi).
2. Phân loại bằng `'features'`: độ chính xác ≥ **98 %** trên 600 ảnh (300 OK + 100 mỗi loại lỗi), không quá 1 % OK bị loại nhầm; kết quả không đổi khi bật nhiễu ±2 mức xám.
3. **Quét mã:** `vision/cvProcessor.js`, `vision/aiClassifier.js` không tham chiếu `isNG`, `pose`, `look`, `defect` của model (chỉ nhận ảnh); `vision/` không import THREE/DOM.
4. Thời gian xử lý một ảnh 256 × 256 ≤ **10 ms** (JS thuần); không cấp phát trong vòng lặp xử lý (bộ đệm tái dùng); ONNX không có/ngoại tuyến ⇒ test vẫn xanh ở chế độ `'features'`.
5. `tests/all.html` đủ trang mới, `failed = 0`; `soak.html` số cũ.

## Task 21 — Nối PLC, R1 gắp bù tư thế, Vision Monitor

**Mục tiêu:** khép vòng: PLC bật `DO_08` → ảnh → kết quả thật → `DI_10` → R1 gắp đúng tư thế → nắn thẳng vào Ô1. Có cửa sổ giám sát.

**Việc cần làm**
- [x] **`vision/visionPipeline.js` + nối PLC:** `DO_08` ⇒ chụp ảnh (View) ⇒ xử lý + phân loại (Model) ⇒ `DI_10` lên khi có kết quả (thời gian = phơi sáng + xử lý, mô phỏng; thay `T_VISION` cứng); PLC/WORK flag dùng **kết quả của thị giác** (`ng`, `x, y, rz` trong BF R1), **không** dùng `p.isNG`. `p.isNG` trở thành **sự thật nền chỉ để thống kê** (bộ đếm mới: *bỏ sót NG* — OK-nhận-nhầm, *loại nhầm OK*).
- [x] **Sửa hiến pháp trước khi code:** CLAUDE.md **§5.9** "Vật NG không bao giờ lên mâm" ⇒ "vật mà **thị giác xếp loại NG** không bao giờ lên mâm"; `cellModel` phải cho phép thân NG thật bị bỏ sót đi tiếp (đếm riêng, không ném lỗi). CLAUDE.md **§6.4.1**: thêm lớp **điểm động của thị giác** (đề xuất `P090…P093`: trên điểm gắp / tiếp cận / gắp / nhấc, chỉ đọc với người dùng, do pipeline ghi mỗi chu kỳ), job gốc `programs/r1.js` dùng chúng thay `P1` cố định.
- [x] **R1 gắp bù tư thế:** điểm gắp động `(x, y, rz)` từ hiệu chuẩn; `MOVJ`/`MOVL` tiếp cận–gắp–nhấc vẫn theo mẫu §5.3; **nắn thẳng:** khi `MOVL` sang `S1` quay `J4` từ yaw gắp về yaw nest (vật là con của đầu hút nên xoay theo, không nhảy hình); kiểm giới hạn `J4 ±200°` và vùng `Z1` cho mọi `θ ∈ [−45°, +45°]` **trước khi** bật `RANDOM_POSE` mặc định. Thân NG: thả thùng phế như cũ.
- [x] **Vision Monitor (PIP)** `ui/visionMonitor.js` (thay `visionPreview.js`): cửa sổ nổi trên vùng 3D; ba chế độ xem **Ảnh gốc / Mặt nạ nhị phân / Khung xoay AI** (hộp xoay + tâm + θ + nhãn OK/NG + `mode` của bộ phân loại), nút **Chụp nền**, nút chụp tay, số liệu: thời gian xử lý, độ lệch (x, y, θ), số ảnh. Cập nhật DOM ≤ 10 Hz.
- [x] **`README.md`:** mô tả thị giác (đầu vào/đầu ra, trục ảnh, hiệu chuẩn, ONNX tuỳ chọn + fallback, phím `V`, Vision Monitor); ghi rõ giới hạn (ảnh mô phỏng, không phải camera thật).

**Tiêu chí kiểm thử**
1. Headless 100 chu kỳ **bật `RANDOM_POSE`** (seed 42): 0 vi phạm vùng, không báo động, bảo toàn vật, mỗi thân OK lên Ô1 có TCP–đích ≤ **1 mm** lúc thả (§5.8) và vào nest đúng; thân xếp loại NG vào thùng phế; bộ đếm *bỏ sót / loại nhầm* = 0 ở ngưỡng mặc định.
2. `DI_10` lên sau `DO_08` đúng thời gian mô phỏng; PLC không bao giờ đọc `p.isNG` (quét mã `control/plc.js`, `workFlags.js`).
3. `J4` không vượt giới hạn và không "nhảy 2π" giữa các mẫu quỹ đạo với mọi θ trong ±45°.
4. `soak.html?minutes=120` với `RANDOM_POSE` bật: 0 vi phạm vùng, không kẹt (không trạng thái > 30 s), heap ổn định; năng suất không giảm quá 5 % so với số cũ (681 chu kỳ / 120 phút).
5. Vision Monitor: DOM ≤ 10 Hz, ba chế độ xem đúng nội dung, chụp nền xong thì trừ nền sạch; FPS ≥ 55 (đo trên trang thật khi cửa sổ hiện); `tests/all.html` xanh toàn bộ.

---

## Ghi chú quyết định (cập nhật trong quá trình làm)

- *(Ghi lại mọi chỗ lệch kế hoạch, điều chỉnh số liệu và lý do; nếu đổi số liệu bố cục thì cập nhật CLAUDE.md §4 trước.)*
- **Task 1–2 (hoàn tất):**
  - Test tự động: `tests/coords.html` 21/21 PASS, `tests/layout.html` 14/14 PASS (chạy qua máy chủ tĩnh; máy này không có `python` nên dùng Node để thử — `python -m http.server`/Live Server vẫn là cách chạy chính thức). Các mục chỉ kiểm bằng mắt (trục màu, vùng AABB, nhãn, FPS trên máy thật) xem danh sách kiểm tra gửi kèm.
  - **Nest:** sàn nest = `WORK_Y` (0.800), mặt tấm mâm cao hơn 3 mm (0.803) để ô lõm 3 mm không làm lệch cao độ gắp/đặt §4.7. Đã ghi vào CLAUDE.md §4.2.
  - **Số liệu:** điểm `P1` của R1 trong Base Frame là (−146.5, −457.9) mm (bảng cũ ghi −146.6/−458.0 do làm tròn); đã sửa CLAUDE.md §4.5. Yaw R1 tính chính xác −27.258° (`−atan2(0.34, 0.66)`).
  - **Tệp bổ sung ngoài danh sách gốc:** `utils/fixedStepper.js` (vòng lặp bước cố định, tách ra để test), `utils/fpsMeter.js`, `scene/labels.js` (nhãn canvas), `ui/hud.js`, `ui/debugPanel.js`. `FloorDeck` đã tạo sẵn điểm gắn robot `mounts[id] = {root, zUp, marker}` cho Task 5–7.
  - **`checkLayout()`** trả danh sách lỗi (test được), `validateLayout()` ném `LayoutError`; phần tầm với/IK bổ sung ở Task 4.
  - Phím tắt tạm: `1…6` camera · `Z` vùng AABB + trục · `D` bảng debug · `I` index mâm · `-`/`=` tốc độ mô phỏng.
- **Task 3–4 (hoàn tất):**
  - Test tự động: `tests/cell.html` 21/21, `tests/kin.html` 18/18; `coords` 21/21 và `layout` 14/14 vẫn xanh. `validateLayout()` giờ gồm cả tầm với + IK (16 điểm × 3 cao độ + 4 HOME = 52 dòng `reachReport()`), không có cảnh báo.
  - **Giới hạn J2 của R1 nâng ±140° → ±150°** (config + CLAUDE.md §4.6): HOME (200, 0, 100) cần J2 = −141° (SCARA L1 = L2 nên gập sâu khi TCP gần đế). Không đổi HOME vì HOME phải cách tâm mâm ≥ 0.50 m.
  - **Mô hình kinematics:** `L6 = d6 + tool` (R2/R3 = 0.16, R4 = 0.26) nên cổ tay cao hơn TCP đoạn `L6`; IK có chuẩn hoá `J2, J3, J5` về (−π, π] để không sinh nghiệm lệch 2π khi cẳng tay gập ra sau. SCARA: cao độ tiếp cận bị chặn bởi hành trình quill (Z_BF ≤ 150 mm), nên tiếp cận thùng phế ở 120 mm.
  - **Cữ chặn tại P1:** băng bị ép chạy tiếp thì thân vẫn bị giữ đúng x = −1.000 (cữ chặn); thân chỉ lộ NG sau khi camera chấm (`inspected`). Sinh thân mới cần cách điểm sinh ≥ 0.20 m, tối đa 3 thân trên băng.
  - **Thùng carton:** thùng mới sinh khi thùng cũ còn cách đầu ra đúng bằng quãng điểm sinh → C4 (+1 mm dự phòng) nên không bao giờ tới C4 trước khi thùng cũ rời băng; `atFill` chỉ bật khi đã chốt đúng C4 (tránh `release` sớm một bước).
  - **Thùng phế:** model chỉ giữ 6 thân NG gần nhất (`BIN_CAPACITY`); các thân cũ bị dọn nhưng `stats.ngBinned` vẫn đếm đủ.
  - **Tệp bổ sung:** `control/conveyorModel.js` (InfeedBelt/OutfeedBelt — logic thuần), `kinematics/robotKin.js` (giao diện FK/IK theo cấu hình robot), `config.js` thêm `reachReport()`, `approachZ_mm()`, `travelZ_mm()`. `cellModel` có `debugPackInto()` / `debugDiscard()` chỉ dùng khi debug/test.
  - Phím debug thêm: `B` dừng/chạy băng vào · `N` sinh thân · `P` gắp thân ở P1 (OK bỏ, NG vào thùng phế) · `O` thả thùng ở C4 · `F` xếp thêm 1 sản phẩm vào thùng.
- **Task 5–6 (hoàn tất):**
  - Test tự động: `tests/robots.html` 23/23 PASS (mesh↔FK 50 mẫu × 4 robot ≤ 0.1 mm; TCP tại S1/P1/Bin/S2/LP/S3/S4/4 ô thùng; trục tool (0,−1,0); kịch bản R1/R2/R3/R4 riêng lẻ và cả 4 chạy song song; rò rỉ 20 lần). `kin` 18/18, `cell` 21/21, `layout` 14/14, `coords` 21/21 vẫn xanh. Console sạch; trang chính: 209 draw call, ~15.8 k tam giác (FPS thật phải đo trên máy người dùng — khung xem trước của công cụ chạy dựng phần mềm nên chỉ ~1 FPS).
  - **Làm trước một phần Task 7 theo yêu cầu người dùng** (dựng cả 4 robot): `Robot6Dof` dùng chung R2/R3/R4, `suctionPad.js`. Phần còn lại của Task 7 hoàn tất ở mục Task 7–10 bên dưới.
  - **Tệp mới (đã được refactor ở Task 8, xem dưới):** `robots/{robotBase,scara4,robot6dof,robotCell}.js`, `robots/tools/{toolBase,vacuumHead,gripper2f,screwLaserHead,suctionPad}.js`. `Workcell` là cầu nối tool ↔ `cellModel` (tìm vật trong dung sai 2 mm; tìm **Receptacle** nest / thùng phế / ô thùng / mặt thân trong bán kính 10 mm rồi `model.transfer` + snap bằng toạ độ chuẩn). `ProductViews.place(id)` thêm mới (snap tức thì).
  - **`config.js → TOOLING`** (mới): `pickTol` 2 mm, `snapRadius` 10 mm, `settleTime`, khe kẹp 0.070/0.060, tốc độ ngón, tốc độ quay mũi vít.
  - **Gắn vật:** vật gắp được là CON của `robot.anchor` (`Object3D.attach` giữ nguyên toạ độ thế giới ⇒ không nhảy, rồi trượt êm về vị trí giữ trong 0.1 s). Vị trí giữ: thân/thành phẩm = mặt trên (đáy cách TCP 30/36 mm), nắp = giữa độ dày (3 mm). Kẹp 2 ngón chỉ giữ chắc sau khi ngón đã khép xong. Thả ngoài mọi receptacle ⇒ sự kiện `dropFault` + vật bị loại khỏi model (không lơ lửng). Thân NG không bao giờ vào nest, OK không vào thùng phế (model từ chối).
  - **Yaw tool:** `alignedYaw(cfg)` chọn yaw BF để yaw thế giới của tool = 0 ⇒ vật gắp lên không xoay (R1 +27.26°, R2 +90°, R4 −90°). R3 không gắp vật nên lật 180° về 0 để J6 không bị IK quấn góc.
  - **Sửa kinematics (Task 4) cho liên tục:** IK chọn góc tương đương (mod 2π) **gần mẫu trước nhất** và còn trong giới hạn (`unwrapNear` trong `limits.js`; áp cho J4 SCARA và J6 6-DOF); `MoveL` nhận thêm tham số `q0` làm gợi ý. Lý do: J4 SCARA giới hạn ±200° nên đi qua ±180° bị IK quấn thành nhảy 2π giữa hai bước. Kết quả tại lệnh đơn lẻ (`kin.ik(t)` không có gợi ý) không đổi nên `kin.html` vẫn xanh.
  - **Thùng phế:** với yaw thế giới = 0, J4 tại thùng phế = 237° > 200° nên MOVL P1→Bin không đi liên tục được; điểm thả thùng phế xoay thêm −170° (vật phế phẩm xoay tuỳ ý) ⇒ J4 = 67.7°. NG thả từ trên xuống lòng thùng nên dịch ~0.1 m so với vị trí nhả (rơi + xếp theo ô thùng phế), không phải snap chính xác.
  - **Hộp bao SCARA:** quill vỏ cao nhất z_BF = 0.285 ⇒ Y = 1.085 ≤ 1.10 < ống kính camera 1.25. Trục quill là trụ co giãn theo J3 (scale theo Z).
  - **Phím thử (mới):** `R` / `T` / `Y` / `U` = kịch bản R1 / R2 / R3 / R4 · `G` = chạy cả 4 · `Shift+1…4` = đặt sẵn vật cho trạm S1…S4 · `Z` giờ bật/tắt cả marker TCP đỏ (cùng vùng AABB + trục). Mỗi kịch bản tự đặt sẵn vật cần thiết.
  - Bảng debug (`D`) thêm 4 dòng TCP (BF mm) + trạng thái kịch bản + vật đang giữ + lỗi kịch bản.
- **Task 7–9 (hoàn tất) + phần tích hợp của Task 10:**
  - Người dùng gọi "Task 8" là "PLC / Workcell Coordinator"; theo TASK.md đó là Task 9 (PLC), còn Task 8 là INFORM + YRC. Để chu trình khép kín chạy được phải có cả hai (PLC điều khiển robot qua `IN#/OT#`, robot chạy chương trình INFORM) nên đã làm đúng thứ tự **7 (phần còn lại) → 8 → 9** và **phần tích hợp của Task 10** (Sim + AUTO DEMO + thanh dev). (Lúc đó — đã hoàn tất ở mục "Task 10 (phần UDP) + Task 11–12" bên dưới) Task 10 vẫn chưa tick: chưa có `udpMock.js`, chưa kiểm tỉ lệ thời gian chu kỳ ở 0.2×/3×, chưa soak 5 phút ở 3× trên trình duyệt thật, chưa đo allocation.
  - Test (chạy qua máy chủ tĩnh): `robots` 24/24 · `inform` 16/16 · `plc` 22/22 · `sweep` 4/4 · `layout` 14 · `cell` 21 · `kin` 18 · `coords` 21 — tất cả PASS, console sạch.
  - **Kiến trúc (CLAUDE.md §2.1):** toàn bộ logic ở `control/` (Model thuần, không import three/scene/robots/ui — có test quét mã nguồn): `sim.js` (ghép), `plc.js`, `ioMap.js`, `interlocks.js`, `zoneGuard.js`, `workFlags.js` (WORK flag theo chiếm chỗ trạm = phần "cellModel hoàn thiện"), `yrc.js`, `inform/{parser,interpreter,positions}.js` + `inform/programs/r1…r4.js`, `tableModel.js`, `toolModel.js` (hút/kẹp/vít + snap), `cellLogic.js` (tìm vật & Receptacle), `demo.js` (AUTO DEMO + chạy tay job), `debugSetup.js`. View chỉ ĐỌC model: `RotaryTable` đọc `TableModel.angle`; `RobotCell` đọc `yrc.q` + `ToolModel`; `ProductViews` gắn vật `inTool` vào điểm giữ (anchor) của robot theo owner trong model (⇒ snap khi thả là tự nhiên, không còn view tự tính). Đã xoá `robots/{workcell,scenarioRunner,scenarios}.js` (kịch bản thử cũ) — phím R/T/Y/U nay chạy **job INFORM thật** của robot (khi PLC IDLE).
  - **PLC (§6.3):** `IDLE/RUN/STOPPING/ESTOP`; chu kỳ `SETUP → WORK → INDEX → RELEASE`. SETUP tính WORK flag, chờ camera (`WAIT_CAMERA`) hoặc thùng (`WAIT_CARTON`); WORK cấp `DO_10…13` (`IN#(1)`), chờ `DI_12` + `canIndex()`; INDEX `DO_01` → mâm 90° → `DI_13`; RELEASE hạ `IN#(1)` chờ cả 4 `OT#(3)` về OFF. `DI_04` (AUTO) mặc định 1; START cần `DI_04 = 1`. Băng tải chỉ chạy khi PLC RUN/STOPPING (IDLE/E-Stop: mô hình đứng yên, giữ nguyên trạng thái). E-Stop: `DI_02 = 0` (NC) hoặc báo động zoneGuard/lỗi robot ⇒ mọi robot `hold()`, `DO_00/01/02/03/08 = 0`, `DO_06 = 1`, chốt tới khi nhả E-Stop + `DI_03` (RESET) ⇒ IDLE (vẫn đóng băng) ⇒ `DI_00` mới tiếp tục từ đúng chỗ dừng.
  - **R4 chọn ô thùng:** thêm `IN#(4)` (bit1) cùng `IN#(3)` (bit0); k = bit0 + 2·bit1 (PLC lấy từ `carton.count`). Parser cho phép `IN#/OT#` 1…8. Đã ghi vào CLAUDE.md §6.2.
  - **Thời gian:** job mỗi robot ở 1.0× nằm trong 3–9 s (R4 3–12 s); chu kỳ index-to-index trung bình ≈ 10.3 s (9.4–13.6 s; chu kỳ dài do chờ thùng mới sau khi thùng đầy ra). Ở 2.0× số khung thực giảm ≈ một nửa (tốc độ mô phỏng chỉ đổi số bước/khung, thời gian mô phỏng của job không đổi).
  - **Soak headless (AUTO DEMO 15 phút mô phỏng, seed 42):** 89 chu kỳ, 0 vi phạm vùng, không báo động, bảo toàn vật (sinh = OK đóng thùng + NG vào thùng phế + đang xử lý), 16 thùng ra mỗi thùng đúng 4 sản phẩm, NG 15.9 %, trạng thái lâu nhất 9.1 s.
  - **Quét va chạm (`tests/sweep.html`):** hộp bao theo từng mesh link, giao > 2 mm trên cả 3 trục mới tính. 4 job chạy đồng thời 30 s và AUTO DEMO dưới PLC 40 s (≥ 1000 khung kiểm mỗi lần): 0 giao robot–robot, 0 giao robot–thiết bị (băng tải, khay, thùng phế, camera, tháp đèn, tấm mâm, thùng carton dựng từ 5 tấm), TCP luôn trong vùng. Mesh trong suốt (tia camera/quang) không tính là vật thể; thùng carton (mesh gộp) được dựng lại từ đáy + 4 thành vì hộp bao đặc sẽ báo giao giả khi giác hút vào lòng thùng. 4 robot ở HOME: không giao nhau, TCP ≥ 0.50 m, không link nào trong đĩa mâm. Toàn cảnh: 187 draw call, 13.2 k tam giác (có bóng đổ).
  - **Phím (mới):** `Space` START · `X` STOP · `E` E-STOP (chốt/nhả) · `C` RESET · `A` AUTO DEMO · `-`/`=` tốc độ · `R/T/Y/U/G` chạy tay job (PLC IDLE) · `Shift+1…4` đặt sẵn vật. Thanh dev nổi trên canvas có START/STOP/E-STOP/RESET/AUTO DEMO + thanh trượt tốc độ 0.2–3.0×.
  - Bỏ phím debug cũ `B/N/P/O/F/I` (băng tải/mâm do PLC điều khiển nay). `?seed=N` đặt seed PRNG.
- **Task 10 (phần UDP) + Task 11–12 (hoàn tất):**
  - Test tự động (chạy qua máy chủ tĩnh, `tests/all.html` chạy tuần tự): `coords` 21 · `layout` 14 · `cell` 21 · `kin` 18 · `robots` 24 · `inform` 16 · `plc` 22 · `sweep` 4 · **`udp` 22** · **`ui` 26** = 188 PASS, 0 FAIL. `tests/soak.html?minutes=120` (AUTO DEMO headless, seed 42): 681 chu kỳ, 0 vi phạm vùng, NG 13.9 %, 145 thùng ra (mỗi thùng đúng 4 sản phẩm), bảo toàn vật, heap ổn định.
  - **Chưa đo được trong môi trường làm việc** (khung xem trước dựng phần mềm ~1 FPS): FPS ≥ 55 / draw call ở 3.0× trên máy thật, soak 30 phút trên trình duyệt thật, profiler cấp phát Vector3. Người dùng đã báo FPS ổn định khi chạy AUTO DEMO; 5 mục nghiệm thu tay ở Task 12 §8 do người dùng tự xác nhận (xem mục "Nghiệm thu cuối" bên dưới).
  - **UDP:** `control/udpProtocol.js` (đóng/giải mã gói, hàm thuần) + `control/udpMock.js` (4 máy chủ + máy khách thăm dò). Header 32 byte = 24 byte header + 8 byte sub-header lệnh (CLAUDE.md §6.5); định danh `"YERC"` (uint32 LE = `0x43524559`). Lệnh đọc `0x72` (trạng thái), `0x73` (job: tên, dòng, bước, override), `0x75` (instance 101 = Descartes BF µm/0.0001°, 1 = xung), `0x78` (instance 1 = IN#, 2 = OT#); lệnh ghi `0x83` (SERVO ON/OFF), `0x86` (bắt đầu JOB = chạy tay một chu trình), `0x8A` (di chuyển Descartes MOVJ/MOVL), `0x8B` (di chuyển xung). Bố cục payload là **mô phỏng** theo tinh thần tài liệu Yaskawa (không bắt buộc khớp 100 %), ghi trong đầu tệp. Thăm dò 10 Hz/robot theo chu trình 8 lệnh (vị trí được hỏi nhiều nhất); độ trễ khứ hồi 5–20 ms (PRNG seed `UDP.SEED`); TIMEOUT khi không có phản hồi hợp lệ > 0.5 s (đo được 0.48 s) ⇒ ghi alarm (`plc.logAlarm`, không chốt E-Stop). Lệnh ghi chỉ chạy khi PLC IDLE (`Sim.manualStatus()`), từ chối bằng mã `0x1F`; điểm đích ngoài vùng AABB hoặc IK/giới hạn khớp hỏng → `0x20`. Hằng số trong `config.js → UDP`.
  - **Jog/di chuyển tay:** `YRC.jogTo(q)` (tiến dần, các khớp tới đích cùng lúc ở 40 % tốc độ tối đa, kiểm giới hạn khớp + vùng AABB cho cả đích lẫn từng bước ⇒ không bao giờ gây ZONE VIOLATION), `YRC.moveTo(pose, 'MOVJ'|'MOVL')`, `YRC.servoOn`, `YRC.homeQ`. `isHome()` = false khi đang jog. START bị chặn khi robot lệch HOME hoặc servo OFF (`interlocks.canStart`), kèm cảnh báo trong lịch sử alarm. `plc.alarms` giới hạn 200 mục (AUTO DEMO bấm START liên tục không làm phình).
  - **UI (`js/ui/`):** `dom.js` (ghi DOM có điều kiện), `tabs.js` (tab tạo bằng `create(view)`, chỉ tab hiện được cập nhật), `controlBar.js` + `cameraBar.js` (thay `devBar.js`, đã xoá), `tabOverview.js` (+ `udpMonitor.js`), `tabJog.js`, `tabInform.js`, `hud.js` (header chip PLC/UDP/chế độ, status bar, popup lịch sử alarm). Mọi nút chỉ đặt I/O (`DI_00/01/02/03`) hoặc gọi API của model. Tab INFORM chỉ lắng nghe sự kiện `exec` khi đang hiện (test: 100 lần đổi tab/robot không rò listener/DOM). "OK" = sản phẩm đã vào thùng (kể cả thùng chưa ra), "Đang xử lý" = Tổng − OK − NG. "Theo robot" (AUTO DEMO) giữ mỗi camera ≥ 6 s thực rồi mới chuyển sang robot đang RUNNING/TIMER; chọn camera tay sẽ tắt chế độ này.
  - **Phím:** `Space` = START khi dừng / STOP khi đang chạy · `H` bảng trợ giúp (Esc đóng) · phần còn lại giữ nguyên. Hotkey vẫn hoạt động sau khi bấm một nút (trừ Space trên nút đang focus, để tránh xung đôi). Màn hình tải tự báo lỗi nếu CDN/ES Module không tải được sau 8 s.
  - **Chỗ lệch kế hoạch:** (1) bảng FK hiển thị thêm toạ độ thế giới; "Đặt về dạy P###" làm bằng danh sách P### + nút "Tới P###" (MOVJ); (2) `tests/all.html` không bắt được console của iframe — cần mở `F12` khi chạy để kiểm "console sạch"; (3) `tests/ui.html` dùng DOM thật nhưng không dựng cảnh 3D (không đo FPS/draw call).
- **Nghiệm thu cuối (Task 12 §8) — do người dùng xác nhận:** đã chạy trực tiếp trên Live Server, quan sát 3 chu kỳ đầy đủ ở cả 6 góc camera; cả 5 mục nghiệm thu tay đều đạt, FPS mượt. Toàn bộ TASK.md (Task 1–12) hoàn tất. Tài liệu vận hành: `README.md`; khởi chạy nhanh trên Windows: `CHAY_HE_THONG.bat` (dùng Python, hoặc Node qua `tools/serve.cjs` nếu máy không có Python).
- Quyết định thiết kế mặc định đã chốt khi lập kế hoạch:
  - Đơn vị 1 unit Three = 1 m; mặt phẳng làm việc Y = 0.80; robot dựng trong nhóm Z-up (`rotation.x = −π/2`).
  - Camera thị giác kiểm tra tại điểm dừng `P1` (cantilever phía Nam, Y = 1.25) để không vướng cánh tay SCARA.
  - PLC ↔ robot dùng **I/O cứng** (`DO_1x → IN#`, `OT#(3) → DI_12`); UDP 10040 chỉ dùng để **giám sát** trạng thái/vị trí (mock trong trình duyệt).
  - IK 6-DOF giải tích với mô hình rút gọn (a1 = 0, cổ tay cầu) và tool luôn hướng xuống; cấu hình khuỷu cố định.
  - Nắp được cấp từ hộp cấp liệu tự refill (vô hạn) để chu trình không dừng vì hết nắp.
- **Giai đoạn 2 (đề xuất, chưa làm) — tham chiếu `All_TN-Robot.pdf` (5 bài TN Kỹ thuật Robot, ĐHBK TPHCM):**
  - **Điểm dạy và "một nguồn toạ độ" (CLAUDE.md §5.1):** teaching tạo ra toạ độ không có trong `config.js`. Cách giải quyết: chia hai lớp — P001–P099 = điểm nhà máy (sinh từ `config.js`, chỉ đọc, chu trình PLC luôn dùng); P100–P199 = điểm người dùng trong `teachStore` (lưu `localStorage`/JSON), mỗi điểm phải qua cùng các kiểm tra của `validateLayout()` (IK, giới hạn khớp, vùng AABB, ≤ 85 % tầm với). Job gốc chỉ được thay bằng job người dùng sau khi chạy headless khô đạt (Task 18).
  - **Mô hình rút gọn và MotoMINI thật:** tài liệu ghi MotoMINI tầm với 350 mm, giới hạn S/L/U/R/B/T khác mô hình dự án (R2/R3 tầm ngang 500 mm, a1 = 0, tool hướng xuống). Giữ nguyên mô hình (bố cục §4 đã kiểm chứng), tab "Nguyên lý" ghi rõ chỗ khác nhau.
  - **Pendant là cửa sổ nổi** (~720 px), không nhét vào panel 420 px, vì cần đủ chỗ cho phím trục, màn job và dòng buffer.
  - **Chỉnh sửa kế hoạch theo góp ý người dùng (trước khi bắt đầu Task 13):** (1) tiêu đề TASK.md đổi thành 18 nhiệm vụ; Task 18 bắt buộc gắn 7 trang test mới vào `tests/all.html` và cập nhật `README.md`. (2) Task 15 thêm `AND/OR`, `SET P### P###` (chỉ ghi P100+), so sánh biến `= <> < >` trong `JUMP/CALL/IF/RET/PAUSE`, mã lỗi `LOOP_LIMIT` với hằng `INFORM.MAX_INSTR_PER_STEP`. (3) Task 16: `Shift` = nấc giữa Enable, nút 🔒 Giữ Enable tự nhả; `frames.js` chiếu XX/XY lên `Z = Z_ORG`, báo `POINTS_COINCIDENT`/`POINTS_COLLINEAR` (ngưỡng `TEACH.FRAME_MIN_MM` = 5 mm). (4) Job mẫu Bài 1 chạy trên trạm thật (P1 → S1/Bin, LP → S2, S4 → 4 ô thùng) với công tắc ảo I4…I7 / đèn Q4…Q7 = `IN#5…8` / `OT#5…8`; cấp vật qua `sandbox.js` (dùng lại `DebugSetup`). Thân OK không được vào thùng phế (quy tắc model giữ nguyên), nên mặc định thân cấp tại P1 có NG = trạng thái I7. (5) `codeView.js` < 120 dòng.
  - **Task 13 (hoàn tất):**
    - Test tự động (máy chủ tĩnh Node): `tests/theory.html` 17/17; `tests/all.html` 205 PASS, 0 FAIL, console sạch. Trang chính kiểm ở 1366×768: 4 nút tab không tràn; rê chuột thật vào hàng J2 của R2 ⇒ đúng cánh tay trên sáng; khối FK sống lấy 200 mẫu khi AUTO DEMO (model được test đẩy chạy), 169 tư thế khác nhau, sai số ≤ 0.0005 mm, 0 vi phạm vùng.
    - **Nghiệm thu tay — do người dùng xác nhận:** kiểm trực tiếp tab "4 · Nguyên lý" khi chạy AUTO DEMO: tô sáng khớp 3D đúng, bố cục gọn, FPS trên 60 (vế "FPS ≥ 55" của tiêu chí 4; khung xem trước của công cụ không đo được).
    - Tệp thêm ngoài danh sách gốc: `kinematics/dh.js` (bảng DH chuẩn + `dhFK` để đối chiếu số với `kin.fk`, `reachRadii`), `ui/docs/fkExplain.js` (diễn giải FK/IK thay số), `ui/docs/motominiRef.js` (số liệu MotoMINI **thật** chép từ Bảng 1 — chỉ để đối chiếu nên không đưa vào `config.js`), `ui/workspaceMap.js`, `ui/svg.js`. `config.js` thêm `PALETTE.highlight`.
    - FK thay số dùng dạng đóng đúng cho **mọi** bộ khớp (kể cả J4 ≠ 0). IK chỉ diễn giải khi tool hướng xuống; tư thế khác thì ghi rõ "không áp dụng". Vòng trong của hình không gian làm việc là khoảng cách vai–cổ tay nhỏ nhất theo giới hạn khớp (R2/R3 20 mm, R4 50 mm), không phải ranh giới ngang của TCP.
    - Tô sáng: đổi vật liệu **từng mesh** sang một vật liệu tô sáng riêng rồi khôi phục (vật liệu `getMat` dùng chung giữa các robot nên không được sửa). J3 của SCARA = trục quill, J4 = đầu hút; J6 của 6-DOF gồm mặt bích + tool.
    - Nhãn tab 1 rút gọn thành "1 · Tổng quan" để đủ chỗ trong panel 420 px (Task 14 thêm tab thứ 5 cần kiểm lại bề ngang).
    - Thêm `.claude/launch.json` (chạy `node tools/serve.cjs 8123`) để mở trang trong khung preview.
  - **Task 14 (hoàn tất):**
    - **Nghiệm thu tay — do người dùng xác nhận:** kiểm trực tiếp tab "5 · Mã nguồn" khi chạy AUTO DEMO: liên kết chéo ↗ đúng, tải `.JBI` ổn định, FPS trên 60.
    - Test tự động (máy chủ tĩnh Node): `tests/source.html` 28/28; `tests/all.html` 233 PASS, 0 FAIL; console sạch. `codeView.js` 97 dòng. Trang chính ở 1366×768: 5 nút tab không tràn, `body` không cuộn; bấm chuột thật vào ↗ ở dòng `MOVL` mở đúng `class MoveL`; gõ trong ô tìm kiếm không kích phím tắt.
    - **Chưa đo:** FPS ≥ 55 trên trang thật (điều kiện hoàn tất chung) ⇒ bảng theo dõi chưa tick `[x]`. Trường hợp `file://` chỉ kiểm bằng test tiêm `protocol` (mở thật bằng `file://` thì ES Module không chạy, màn hình tải của `index.html` đã báo sẵn).
    - **`.JBI` và tên điểm:** trong tệp job, lệnh di chuyển trỏ vị trí cục bộ `C#####` nên mất tên `P###`. Ngay sau `NOP` ghi các dòng chú thích INFORM `'PMAP C00000=P010` để nạp ngược không mất gì. Tệp không có PMAP ⇒ cấp tên P100 trở đi. Khi xuất luôn bọc thêm đúng một `NOP` đầu và một `END` cuối, khi nạp bỏ đúng một cặp. Mỗi P### khác nhau dùng một C#####.
    - **Giới hạn:** chỉ hỗ trợ vị trí Descartes `BASE`/`ROBOT`, tool hướng xuống (`PULSE` bị từ chối). Bố cục là mô phỏng, **chưa nạp thử vào bộ YRC1000micro thật**. Giữ nguyên chữ trong chú thích; job R1 có ký tự "Ô1" không phải ASCII. Giao diện chỉ có nút tải; nạp `.JBI` từ giao diện thuộc Task 17 (hàm `importJbi` đã có và đã test).
    - Danh mục mã nguồn gồm thêm 2 mục ảo: **job INFORM đang nạp** (đánh số 0000, có nút ↗) và **xem trước .JBI**; ngoài danh sách gốc còn `parser.js`, `interpreter.js`, `positions.js`, `jbi.js`, `limits.js`, `robotBase.js`. Tệp mã chỉ được đọc khi tab mở lần đầu.
    - Thanh tab: giảm chữ xuống 11 px, bề rộng theo nhãn, để đủ 5 tab trong panel 420 px.
  - **Task 15 (hoàn tất):**
    - **Nghiệm thu tay — do người dùng xác nhận:** kiểm trực tiếp tab "3 · INFORM" trên trình duyệt với `?debug=1` và AUTO DEMO: bảng biến cập nhật đúng khi đổi giá trị qua Console, bố cục gọn, FPS trên 60.
    - Test tự động (máy chủ tĩnh Node): `tests/inform2.html` 52/52; `tests/all.html` 285 PASS, 0 FAIL. `tests/soak.html?minutes=120` (seed 42) ra đúng các số đã ghi trước Task 15 (681 chu kỳ, NG 13.9 %, 145 thùng ra, 0 vi phạm vùng) ⇒ 4 job gốc không đổi hành vi. Trang chính ở 1366×768: bảng biến không tràn, `body` không cuộn, console sạch.
    - **`PULSE` không chặn** (job chạy tiếp ngay, ngõ ra tự tắt sau T giây). Xung vẫn đếm khi job `DONE`/`PAUSED`, đứng khi `hold()`/E-Stop; `DOUT` lên cùng `OT#` huỷ xung; `start()` lại thì tắt mọi xung đang chạy.
    - **Cờ `$TIMEOUT`:** để job đọc được cờ, điều kiện chấp nhận thêm `$TIMEOUT=ON|OFF` (ngoài `IN#` và biến). Chỉ `WAIT … T=` thay đổi cờ; `start()` xoá cờ.
    - **`SPEED VJ=`:** `MOVJ` được phép bỏ `VJ=` và khi đó dùng tốc độ của `SPEED` gần nhất (chưa chạy `SPEED` ⇒ `INFORM.DEFAULT_VJ` = 25 %). `MOVJ` có ghi `VJ=` không bị ảnh hưởng. `MOVL`/`MOVC` vẫn bắt buộc `V=`.
    - **`MOVC`:** theo cách nhóm của pendant: ≥ 3 lệnh liên tiếp (chỉ chú thích / dòng trống được xen giữa). Lệnh đầu đi thẳng tới P0; đoạn P(k−1)→P(k) dùng đường tròn qua P(k−1), P(k), P(k+1); đoạn cuối dùng 3 điểm cuối. Nhóm < 3 lệnh là **lỗi parse** (không âm thầm đi thẳng). 3 điểm trùng / thẳng hàng (< `INFORM.ARC_MIN_GAP` 0.5 mm) hoặc TCP không ở điểm đầu cung ⇒ `MOVE_FAILED`.
    - **`MOVL … UNTIL`:** điều kiện đúng thì dừng ngay trong bước đó (không có đoạn giảm tốc), job chạy lệnh kế; đúng sẵn từ đầu thì không chuyển động.
    - **`PL=1…8`:** bỏ qua, ghi vào `parseProgram().warnings` (màn soạn job ở Task 17 sẽ hiển thị).
    - **Biến:** B 0…255, I −32768…32767, D 32 bit có dấu. Hằng ngoài miền ⇒ lỗi parse; kết quả phép toán ngoài miền ⇒ lỗi chạy `VAR_OVERFLOW` (không quay vòng số). Phép toán và so sánh yêu cầu cùng loại biến; `AND`/`OR` là phép theo bit trên byte. Biến giữ nguyên khi job khởi động lại.
    - **Mã lỗi:** `LOOP_LIMIT`, `NO_JOB`, `MOVE_FAILED`, `STACK_OVERFLOW`, `VAR_OVERFLOW`, `NO_POSITION`. Lỗi thuần của bộ thông dịch chỉ dừng robot đó và ghi alarm (`plc.logAlarm`), không chốt E-Stop; chu trình PLC đứng chờ `OT#(3)` của robot lỗi. `MOVE_FAILED`/`NO_POSITION` do chuyển động vẫn đặt `yrc.fault` ⇒ PLC chốt E-Stop như trước (trạng thái bộ thông dịch nay là `ERROR` thay vì `HOLD`).
    - `PAUSE` có trạng thái riêng `PAUSED` (không dùng chung `HOLD`, để E-Stop/RESET không vô tình chạy tiếp). Mới có API `unpause()`; nút trên giao diện thuộc Task 18.
    - `CALL JOB:` chấp nhận dấu `-` trong tên (job mẫu `PICK-P1`, `PLACE-S1` của Task 17).
    - Tệp thêm ngoài danh sách gốc: `control/inform/conditions.js` (điều kiện dùng chung), `ui/varPanel.js`. `config.js` thêm `INFORM` và `TEACH.USER_P_RANGE`. `trajectory.js` thêm `MoveC`, `circleThrough`. Liên kết chéo ↗ (Task 14) giữ nguyên `MOVJ`/`MOVL`/`DOUT`.
  - **Task 16 (hoàn tất):**
    - **Nghiệm thu tay — do người dùng xác nhận:** kiểm trực tiếp Teach Pendant trên trình duyệt với các cánh tay robot: điều khiển tay mượt, Enable Switch hoạt động đúng, hệ thống đạt **104 FPS** (yêu cầu ≥ 55).
    - Test tự động (máy chủ tĩnh Node): `tests/frames.html` 14/14, `tests/pendant.html` 53/53, `tests/all.html` 352 PASS, 0 FAIL. `tests/soak.html?minutes=120` (seed 42) ra đúng số cũ (681 chu kỳ, NG 13.9 %, 145 thùng ra, 0 vi phạm vùng). Trang chính 1366×768: Pendant 720 px (cao 487–529 px) nằm gọn trong viewport, không cuộn; bấm chuột thật INCH J1 +0.1°, phím `Z` trả về đúng 0; START bị chặn khi TEACH; phím `P` đóng và gạt về REMOTE; console sạch. **Chưa đối chiếu hình:** máy làm việc thiếu `pdftoppm` nên không mở được `All_TN-Robot.pdf`; thanh trạng thái (Bảng 3) và màn IN/OUT (Hình 10) làm theo mô tả trong TASK.md.
    - **Liên động khi TEACH/PLAY** (`plc.remote = false`): START, AUTO DEMO, job tay R/T/Y/U, jog Tab 2 và lệnh HSES `0x83/0x86/0x8A/0x8B` đều bị khoá. Mỗi lần khoá chế độ đi qua ranh giới REMOTE thì tắt AUTO DEMO (gạt khoá không bao giờ làm ô tự chạy; lỗi này do test phát hiện). `canStart` thêm điều kiện không tool nào đang giữ vật.
    - **E-Stop lúc đang TEACH/PLAY:** sau RESET không để PLC `frozen` (không có chu kỳ dở), nếu không sẽ kẹt vì START bị chặn ở TEACH. Hành vi E-Stop ở REMOTE giữ nguyên. `YRC.step` khi servo OFF vẫn cập nhật tool (khí nén: ngón kẹp, giác hút).
    - **Jog Descartes chỉ chạy khi khớp hiện tại đúng là nghiệm IK** (`TEACH.CONFIG_TOL`): sau jog JOINT làm tool nghiêng hoặc SCARA có J2 > 0, bước IK đầu tiên sẽ làm khớp nhảy / lật khuỷu nên bị từ chối kèm lý do. Thêm nút giữ **"Dựng tool thẳng xuống"** (ngoài danh sách gốc) trong ROBOT để sửa tool nghiêng. Nghiệm gián đoạn (J6 / J4 tới giới hạn) ⇒ dừng, không quay ngược 360°.
    - **User Frame** dạy ngay trên Pendant: ROBOT → ghi ORG / XX / XY → Tạo khung (TASK chỉ ghi Work Home Pos nhưng thiếu màn này thì không jog USER được). Khung lưu trong RAM, riêng từng robot; Task 17 sẽ lưu lại. Thêm mã `INVALID_POINT` cho điểm thiếu / không phải số.
    - **TOOL:** Z_T hướng theo tool (xuống) ⇒ Z+ đi xuống, Rz+ ngược Rz của BASE (cùng chiều J6), đúng quy tắc bàn tay phải.
    - **An toàn thêm:** `blur` nhả cả 🔒; đóng cửa sổ = gạt về REMOTE; đổi hệ toạ độ dừng chuyển động; mất servo thì phải nhấn lại phím trục mới chạy; khi về REMOTE tắt các `OT#` đã bật tay, riêng tool đang giữ vật thì không tự thả; `Shift+1…4` không đặt vật khi `Shift` đang là Enable.
    - **Tốc độ tay** (`config.js → TEACH.SPEED`): LOW/MED/HIGH/HIGH SPEED = Descartes 20/80/200/250 mm/s · Rz 10/30/60/90 °/s · khớp 5/20/45/90 °/s · J3 SCARA 10/40/100/200 mm/s; mọi chuyển động kẹp TCP ≤ 250 mm/s. INCH đi với tốc độ LOW.
    - **Phím** (Pendant có focus, TEACH): trục 1…6 −/+ = `Z/A X/S C/D V/F B/G N/H` · Space = HIGH SPEED · `,` `.` = SLOW / FAST. Không dùng `E` (giữ cho E-STOP chung). `P` mở/đóng Pendant.
    - Màn **JOB** và **VARIABLE** hiện chỉ xem (soạn/sửa thuộc Task 17). **PLAY** mới có trạng thái chế độ + SERVO ON (chạy job thuộc Task 18).
    - Tệp thêm ngoài danh sách gốc (tách để mỗi tệp ≤ 400 dòng, đã ghi vào CLAUDE.md §2): `control/teach/{enableSwitch,jogController,manualJog,userFrames,pendantDisplay}.js`, `ui/pendant/{keypad,screens,pendantInput,holdButton}.js`.
  - **Task 17 (hoàn tất):**
    - **Nghiệm thu tay — do người dùng xác nhận:** kiểm trực tiếp trên trình duyệt: dạy điểm P100+, giữ FWD di chuyển tới điểm, soạn lệnh trên dòng BUFFER, xuất/nạp tệp JSON và `.JBI` đều hoạt động chính xác; **FPS đạt trên 60** (yêu cầu ≥ 55). Hai mục "Chưa đo" ghi bên dưới (FPS trang thật, hộp chọn tệp / nút tải) được đóng bằng lần nghiệm thu này.
    - Test tự động (máy chủ tĩnh Node): `tests/teach.html` 53/53, `tests/all.html` 416 PASS, 0 FAIL; console sạch. `tests/soak.html?minutes=120` (seed 42) ra đúng số cũ (681 chu kỳ, NG 13.9 %, 145 thùng ra, 0 vi phạm vùng). Trang chính 1366×768: dạy P100 bằng chuột thật; gõ lệnh vào BUFFER bằng bàn phím thật khi servo đang có điện ⇒ robot không nhúc nhích; **tải lại trang ⇒ điểm và job còn nguyên** (adapter `localStorage` thật).
    - **Chưa đo ở môi trường làm việc** (khung xem trước chỉ ~2 FPS; đã được người dùng đo / thử tay ở trên): FPS trên trang thật, hộp chọn tệp và nút tải tệp trên Pendant (phần xuất/nạp được test qua Model).
    - 5 job mẫu đã chạy headless trên vật thật (test nạp thẳng vào bộ thông dịch; nút FWD/BWD, TEST START, PLAY vẫn thuộc Task 18).
    - **`P***`:** lệnh MOV lấy từ INFORM LIST mang ô giữ chỗ `P***`. INSERT ghi tư thế hiện tại vào ô P1xx trống kế tiếp; gõ P### tường minh thì chỉ tham chiếu. MODIFY với `P***` giữ nguyên điểm của dòng. MODIFY không ghi lại toạ độ (đổi toạ độ ở Position Variable). INSERT chèn **sau** dòng con trỏ; con trỏ ở END thì chèn trước END. Dòng NOP đầu và END cuối không sửa / xoá được.
    - Dòng sai cú pháp của riêng nó thì ENTER bị từ chối; lỗi phụ thuộc ngữ cảnh (thiếu ENDIF / nhãn / job được CALL, MOVC < 3, điểm chưa dạy) cho phép chèn và tô đỏ trong danh sách. `parser.js` gắn thêm cờ `structural` cho loại sau. `PL>0` tô vàng.
    - **Dạy điểm** bị từ chối khi tool nghiêng (P### chỉ lưu x, y, z, rz với tool hướng xuống). "Ô trống kế tiếp" bỏ qua ô đang được job nhắc tới.
    - **Hai bước + ENTER** áp dụng cho MODIFY / INSERT / DELETE / CLEAR DATA, và thêm cho **Xoá job** (mục thêm ngoài danh sách gốc) cùng **Nạp JSON** (vì thay toàn bộ dữ liệu). Đổi robot / chế độ / con trỏ / màn hình thì phím đang chờ bị huỷ.
    - **JSON** gồm cả User Frame (điểm theo mm); nạp hỏng một mục là từ chối cả tệp. Dữ liệu lưu trong trình duyệt bị hỏng thì giữ phần còn tốt, sao bản gốc sang khoá `….bak` và ghi alarm. Điểm do `SET P1##` ghi cũng được lưu.
    - **Nạp `.JBI`** không ghi đè gì: vị trí lệch được cấp ô P1xx mới (sửa tham chiếu trong job), trùng tên job thì thêm hậu tố, tệp của robot khác bị từ chối. Giới hạn: điểm P1xx chỉ làm nguồn của `SET P…` (không có lệnh MOV nào trỏ tới) không nằm trong tệp `.JBI`.
    - **Job mẫu:** `MAIN-22B` dùng `IF (I000>5)` thay cho `=6` (biến giữ nguyên qua lần chạy lại nên không được bỏ lỡ mốc đầy); job đọc I7 **sau** khi gắp, nên gạt I7 lúc R1 đã giữ vật sẽ thành một "bài học". `MAIN-22C` làm đúng bảng, không chờ I4 ⇒ cần bật "Tự cấp phôi".
    - **Bảng thử** là tab con trong IN/OUT (Main menu giữ 4 mục). Một bảng công tắc chung nối vào IN#5…8 của cả 4 robot. Tự cấp phôi chỉ chạy sau khi TCP rời điểm gắp ≥ `SANDBOX.CLEAR_DIST` (0.12 m); tự dọn S1 xảy ra khi R1 gắp thân kế (thân vừa đặt vẫn nhìn thấy được). Gạt I7 đổi luôn thân đang chờ ở P1 (chỉ khi ô rảnh).
    - `cellModel.stats.discarded` đếm thân bị dọn / thả sai; tab Tổng quan: Tổng = sinh − bị dọn. Xử lý `dropFault` chuyển từ `pendantModel.js` sang `sandbox.js`, nay hiện bài học cho cả robot không gắn Pendant.
    - **Bàn phím:** đang gõ trong ô chữ thì Pendant không nhận phím nào (Shift không phải Enable) và buông ngay phím trục đang giữ.
    - Tệp thêm ngoài danh sách gốc (đã ghi vào CLAUDE.md §2): `control/teach/{teaching,teachData,pointCheck,pointEditor,jobEditor,jobSyntax,jobFiles,informList}.js`, `ui/pendant/{jobScreen,variableScreen,trialScreen,widgets}.js`, `ui/files.js` (`downloadText` chuyển từ `tabSource.js`). `config.js` thêm `PANEL_IO`, `SANDBOX`, `TEACH.{STORAGE_KEY,VERTICAL_TOL,JBI_SAME_TOL}`.
  - **Task 18 (hoàn tất — người dùng yêu cầu tick `[x]` ngày 2026-12-02; nghiệm thu bổ sung bên dưới):**
    - **Nghiệm thu bổ sung 2026-12-02 (headless, seed 42, AUTO DEMO):** chạy 30 phút mô phỏng — 172 sinh, 144 OK, 23 NG, chu kỳ trung bình 10.65 s, **0 vi phạm vùng**; `tests/soak.html?minutes=120` — 681 chu kỳ, NG 13.9 %, 145 thùng ra, **0 vi phạm vùng**, không báo động, heap 24 MB. **Vẫn chưa đo FPS ≥ 55 trên trang thật khi cửa sổ hiện** (xem dòng "Chưa đo" dưới): mục này được chuyển thành tiêu chí của Task 21.
    - Test tự động (máy chủ tĩnh Node): `tests/play.html` 53/53; `tests/all.html` 469 PASS, 0 FAIL (18 trang: 10 bộ Giai đoạn 1, đủ 7 trang Giai đoạn 2, `panel`); console sạch. `tests/soak.html?minutes=120` (seed 42) ra đúng số cũ (681 chu kỳ, NG 13.9 %, 145 thùng ra, 0 vi phạm vùng). Quỹ đạo xem trước so với chạy thật: 6584 mẫu, lệch lớn nhất 0.040 mm (cung MOVC của R3; các job khác ≤ 0.006 mm). Tính quỹ đạo ≤ 5.5 ms, chỉ tính lại khi đổi.
    - Thử trên trang thật 1366×768 (khung trình duyệt của công cụ), bấm chuột thật: xem trước xanh + robot bóng của R4 hiện đúng (200 draw call, ~15.2 k tam giác); PLAY `MAIN-22C` chạy; sao chép job gốc R2 → chạy khô trong vòng lặp chính ĐẠT 20 chu kỳ → Triển khai → REMOTE → START, chu trình chạy `R2-COPY`, 0 vi phạm vùng, console sạch. Thao tác **giữ** (FWD/BWD, TEST START, phím Q/W/I/T) kiểm bằng sự kiện con trỏ / bàn phím trong `play.html`, chưa giữ bằng tay trên trang thật.
    - **Chưa đo:** FPS ≥ 55 trên trang thật (khung công cụ bị ẩn nên trình duyệt bóp `requestAnimationFrame`; đo riêng: vẽ 1.3 ms/khung khi có xem trước, 1.0 ms khi không) ⇒ bảng theo dõi chưa tick `[x]`.
    - **README (tiêu chí 5, kiểm tay):** có đủ tab Nguyên lý / Mã nguồn / Pendant (§4–5), quy trình TEACH → PROGRAM → TEST → PLAY (§5.1), bảng phím tắt gồm `Shift` và 🔒 (§5.3), I4…I7 / Q4…Q7 và cấp vật (§5.4), 5 job mẫu (§5.5), triển khai (§5.6), JSON / `.JBI` (§5.7), giới hạn (§5.8).
    - **Quyết định / chỗ lệch:**
      - **INTERLOCK** có cả nút bật/tắt (người chỉ dùng chuột không giữ được hai nút) lẫn phím `I`; chỉ cần lúc nhấn TEST START; tự tắt khi xong, đổi chế độ / robot, E-Stop, mất focus.
      - **FWD / BWD:** mỗi lần giữ đi một bước theo thứ tự viết, `CALL` mở tại chỗ, không xét điều kiện, không chạy lệnh ngoài MOV. BWD đi ngược đúng kiểu nội suy của đoạn vừa tới (cung MOVC đi ngược chiều).
      - **Khác pendant thật:** dời con trỏ khi HOLD rồi chạy tiếp thì chạy lại từ **đầu** job đang xem (không chạy từ dòng con trỏ). Jog robot hoặc sửa job / điểm khi HOLD thì huỷ lượt chạy.
      - Job người dùng chạy trên bộ thông dịch riêng (`YRC.attachRun`); chuyển động có chặn chỉ co giãn thời gian nên giữ nguyên hình dạng đường đi. Thêm mã lỗi `ZONE_BLOCKED`. Lỗi job người dùng không đặt `yrc.fault`.
      - Preview đỏ chỉ chặn **PLAY**; TEST / FWD dựa vào chặn lúc chạy. Preview đi mọi nhánh (thận trọng); `UNTIL` vẽ cả đoạn; quá `PREVIEW.MAX_STATES` thì coi là chưa kiểm hết và chặn PLAY.
      - Mất focus cửa sổ không dừng PLAY (chỉ dừng chuyển động tay và TEST). PLAY dừng khi mất servo, E-Stop (RESET xong **không** tự chạy tiếp), HOLD, đổi chế độ / robot.
      - **Chạy khô:** ô thứ hai (seed 42, chép dữ liệu dạy, biến, công tắc, các job đang triển khai), 20…80 chu kỳ; đòi đủ tình huống (R1: OK và NG; R4: 4 ô; R2/R3: ≥ 5 lần). `OT#(3)` được kiểm bằng trạng thái vật (nắp, siết, ô thùng…), không tin lời job. Job triển khai phải tự lặp. Ngoài chữ ký job + điểm, kết quả còn hết hiệu lực khi job chu trình của robot khác hoặc biến của robot đổi (thêm so với kế hoạch).
      - Tệp thêm ngoài danh sách gốc (đã ghi vào CLAUDE.md §2): `control/inform/motion.js` (tách phần dựng quỹ đạo khỏi `yrc.js`), `control/userMotion.js`, `control/teach/{jobRunner,stepRun,jobProgram,pathPlan,previewModel,dryRun,deploy}.js`, `ui/pendant/playPanel.js`. Thao tác User Frame chuyển từ `pendantModel.js` sang `userFrames.js` để tệp ≤ 400 dòng. `config.js` thêm `PREVIEW`, `DEPLOY`.
  - **Task 19 (hoàn tất):**
    - Test tự động (máy chủ tĩnh Node): `tests/visionCam.html` 23/23; `tests/all.html` **492 PASS, 0 FAIL** (19 trang); console sạch. Trên trang thật (`?debug=1`): 235 draw call, 18.2 k tam giác, vẽ 1.6 ms/khung; **FPS thật vẫn chưa đo được** vì khung trình duyệt của công cụ bị ẩn. **Sai số đầu–cuối** (ảnh render thật → tâm tem → `VisionCalibration` → so với sự thật nền) trên 60 tư thế ngẫu nhiên: lớn nhất **0.24 mm**, trung bình **0.06 mm** (< 0.5 mm); bộ đo góc thô của test lệch tối đa 1.4° (pixel 0.78 mm — độ chính xác góc chuẩn là việc của Task 20). Chụp một ảnh 256×256 ≈ **6.6 ms**; 40 lần sinh–chụp–xoá không rò geometry/texture. Soak 120 phút (seed 42) ra đúng số cũ (681 chu kỳ, 145 thùng, 0 vi phạm vùng).
    - **Chọn thiết kế (chỗ không nằm sẵn trong yêu cầu):**
      - `p.pose` là **độ lệch so với P1 danh định**, không thay `p.x`: cảm biến `DI_11`, cữ chặn và mọi test cũ không đổi. `dx`, `dz` ở trục Three (đúng như yêu cầu; Y_robot = −dz). `dx` **co lại** khi thân xoay (θ = 45° ⇒ `dx ≤ +6.6 mm`) để góc thân không xuyên cữ chặn cách tâm 50 mm; `dz` không bị co ở các giới hạn đã chọn.
      - **Tắt mặc định** (`VISION.RANDOM_POSE = false`): R1 chưa bù tư thế (Task 21), bật lên thì TCP tại P1 danh định không gắp được thân lệch > 2 mm (`pickTol`). Bật bằng `new Sim({ randomPose: true })` / `new CellModel({ randomPose: true })`.
      - **PRNG riêng** cho tư thế + lỗi (`rng.seed ^ 0x5bd1e995`): bật/tắt thị giác không đổi dãy OK/NG của dòng chính (có test). `cellModel.setNG()` (mới) thay cho gán `isNG` ở `debugSetup`, `sandbox`, `debugPackInto` để lỗi hiển thị luôn khớp nhãn.
      - **Tem định hướng:** thân vuông có `μ20 = μ02` nên không thể suy θ từ đường viền (đã ghi cho Task 20); thêm **tem** 30×12 mm lệch +12 mm kèm khối mực ở đầu −x. Vết xước vẽ **dưới** tem (tem dán đè) để tem luôn nguyên vẹn. Ánh sáng vết xước sáng (`glint`) cố ý tối hơn tem trắng để ngưỡng trắng tách được. Texture là `MeshBasicMaterial` (không phụ thuộc đèn ⇒ màu trong ảnh ổn định); mặt trên thân tư thế 0 trong ảnh có màu đáy đúng `#8a94a0`.
      - **Ảnh:** dựng trong vòng lặp chính **sau** `products.sync()` (không phải ngay trong callback sự kiện) để mesh đã khớp model. Camera trực giao hạ 0.02 m dưới ống kính. Nhãn NG đỏ, chùm sáng camera, tia quang, vùng/trục debug có `userData.hideInVision`.
      - *(Hiệu đính ở Task 20: cữ chặn dày 10 mm nên khoảng cách dùng là 45 mm tới mặt tựa, `dx ≤ +1.6` ở θ = 45°; xem ghi chú Task 20.)*
      - **Bàn thử `V`** chỉ dùng được khi PLC `IDLE`; thân thử bị `Sim.step` dọn ngay khi PLC `running` (tính vào `stats.discarded`) để không lọt vào chu trình khi R1 chưa bù tư thế.
      - **Lỗi đã gặp và sửa trong lúc làm:** (1) mỗi decal tạo một `PlaneGeometry` ⇒ `robots.html` báo rò 123 → 129 geometry; nay dùng chung một geometry. (2) Test đầu–cuối ban đầu đo tâm bằng pixel trắng của tem nên lệch hệ thống +0.43 mm (ngưỡng ăn mòn quanh khối mực in ở một đầu); nay **lấp lỗ** để lấy hình chữ nhật đặc của tem ⇒ lệch trung bình 0.06 mm. Hai điều này là bài học cho `cvProcessor` (Task 20). (3) Mốc hồi quy phải dùng `computeCounters` (OK = đã vào thùng, kể cả thùng chưa ra), không phải `stats.okPacked` (chỉ thùng đã ra).
      - Tệp mới: `js/vision/{poseModel,calibration}.js`, `js/scene/{bodyTexture,visionCamera}.js`, `js/ui/visionPreview.js`, `css/vision.css`, `tests/visionCam.html`. Sửa: `config.js` (thêm `VISION`), `cellModel.js`, `cellLogic.js`, `conveyorModel.js` (phát `visionTrigger`), `debugSetup.js`, `sim.js`, `teach/sandbox.js`, `scene/{products,infeedConveyor}.js`, `main.js`, `index.html`. CLAUDE.md: §1 (ngoại lệ ONNX), §2 + §2.1, mới **§4.10**.
  - **Task 20 (hoàn tất):**
    - Test tự động (máy chủ tĩnh Node): `tests/vision.html` **17/17**; `tests/all.html` **509 PASS, 0 FAIL** (20 trang); `soak.html?minutes=120` ra đúng số cũ (681 chu kỳ, 145 thùng, 0 vi phạm vùng); console sạch. Số đo trên **ảnh render thật** (300 tư thế ngẫu nhiên, OK + NG): tâm trong BF R1 lệch lớn nhất **0.40 mm** (trung bình 0.06), θ lệch lớn nhất **0.33°** (trung bình 0.03°), mọi θ phân giải đủ 360° (không mẫu nào thiếu tem); thêm nhiễu cộng ±2 mức xám: 0.34 mm / 0.49°. **Ma trận nhầm lẫn 600 ảnh (có nhiễu ±2): 100 %** (300 OK + 100 mỗi loại lỗi, 0 OK bị loại nhầm). Xử lý + phân loại một ảnh ≈ **2.8 ms** (ngưỡng 10 ms). Trên trang thật (`?debug=1`, phím `V`, 8 thân liên tiếp): đúng lớp cả 8, lệch ≤ 0.09 mm / ≤ 0.08°.
    - **Lưu ý trung thực về 100 %:** ngưỡng phân loại được đặt theo phạm vi tham số của bộ sinh lỗi (tem OK ≤ 1.4 mm / 1.5° so với NG ≥ 4.5 mm / 6°; S đáy OK 0.14 so với ≥ 0.49…), nên đạt 100 % trên ảnh mô phỏng là **có chủ ý và có biên độ**, không chứng minh gì về camera thật — camera thật cần hiệu chỉnh lại ngưỡng (`VISION.CLASSIFY`) hoặc huấn luyện mô hình ONNX trên ảnh thật.
    - **Chọn thiết kế:**
      - **θ của thân = mô-men bậc 4 (mod 90°) + tem (chọn chiều/quadrant)**, không chỉ ½·atan2(2μ11, μ20 − μ02) như công thức chuẩn: công thức bậc 2 trên **thân** cho `μ20 = μ02, μ11 = 0` (vô định), nên chỉ dùng được trên **tem**; mà tem có thể dán lệch tới 15° (lỗi NG_MISALIGN) nên không thể dùng làm góc thân chính xác. Mô-men bậc 4 dùng mọi pixel nên sai số dưới 0.1° ở ảnh sạch. Công thức bậc 2 vẫn được hiện thực đúng nguyên văn (`BlobTools.moments`, trục chính của tem) và có test riêng (36 góc, < 0.5°). **Chưa đối chiếu được ký hiệu với Bài 5 trong PDF** (máy thiếu `pdftoppm`); tên hàm/trường theo công thức người dùng gửi.
      - **Trừ nền chỉ lấy phần sáng hơn nền** và thêm sàn độ sáng tuyệt đối `FG_MIN_SUM = 230`: bóng đổ của thân (tối hơn nền) không lọt vào blob (nếu lọt, tâm lệch vài mm); vạch cuộn của băng khi băng đã chạy lệch pha so với ảnh nền có thể vượt ngưỡng `FG_DELTA` (đo được tối đa tổng 206) nên cần sàn này — có test 5 pha khác nhau. 230 được chọn sát trên 206 (đã thử 280, không cải thiện). Sai số tâm tệ nhất 0.40 mm (so với 0.16 mm ở lần đo đầu) xuất hiện cùng lúc với việc đổi dãy tư thế sau khi sửa cữ chặn; chưa tìm ra nguyên nhân chính xác (nghi mép thân sát mặt cữ chặn đỏ làm ngưỡng "sáng hơn nền" bào mòn một phía) — vẫn trong chỉ tiêu 0.5 mm nhưng là chỗ cần để mắt khi Task 21 đặt dung sai gắp.
      - **ROI** 96×96 px (≈ 75 mm) xoay thẳng bằng nội suy song tuyến; bộ phân loại làm việc hoàn toàn trong khung thân nên độc lập tư thế. Vùng xét màu/xước bỏ dải sát thành 2.5 mm và chỗ tem (hình chữ nhật xoay nới 2.5 mm).
      - **Màu đáy = trung vị từng kênh** (bền với vết xước) → HSV; vết xước = pixel lệch độ sáng so với trung vị; mất tem = lỗi NG_MISALIGN (điểm 9).
      - **ONNX:** `AiClassifier.enableOnnx({ modelUrl, loadOrt })` nạp `onnxruntime-web` bằng `import()` động; `index.html` có mục importmap `onnxruntime-web@1.18.0/dist/esm/ort.min.js` (đã kiểm tệp tồn tại trên CDN). **Đường ONNX chỉ được kiểm bằng runtime giả** (kích thước tensor, thứ tự lớp, softmax, các kiểu lỗi ⇒ về `'features'`); **chưa có mô hình `.onnx` thật và chưa chạy qua `onnxruntime-web` thật.** `classify()` luôn đồng bộ bằng đặc trưng ảnh; `classifyAsync()` ưu tiên ONNX.
      - **Sửa Task 19 cho khớp thực tế (phát hiện khi làm Task 20):** (1) cữ chặn dày 10 mm nên mặt tựa cách P1 **45 mm** chứ không phải 50 mm — góc thân bị chặn theo mặt tựa (`INFEED.stopperThickness` mới; θ = 45° ⇒ `dx ≤ +1.6 mm`, không còn xuyên cữ); (2) thân NG kiểu xước được bốc lại cho tới khi phần xước **nhìn thấy ngoài chỗ tem che ≥ 12 mm** (`SCRATCH.minVisible_mm`), vì vết xước nằm gọn dưới tem thì không ai (kể cả thị giác) thấy được. Hai thay đổi này đổi dãy tư thế/lỗi theo seed của thị giác (không đổi dãy OK/NG chính).
      - **Ảnh nền chụp ngay lúc khởi động** trong `main.js` (không đợi khung đầu: pane ẩn có thể để khung đầu chạy muộn, sau khi đã có thân). Task 21 thêm nút **Chụp nền**.
      - Tệp mới: `js/vision/{cvProcessor,aiClassifier}.js`, `tests/vision.html`. Sửa: `config.js` (`VISION.CV`, `VISION.CLASSIFY`, `INFEED.stopperThickness`, `SCRATCH.minVisible_mm`), `poseModel.js`, `infeedConveyor.js`, `visionPreview.js`, `vision.css`, `main.js`, `index.html`, `tests/visionCam.html`, `tests/all.html`; CLAUDE.md §4.10.
  - **Task 21 (hoàn tất — Giai đoạn 3 xong):**
    - Test tự động (máy chủ tĩnh Node): `tests/visionCell.html` **14/14**; `tests/all.html` **523 PASS, 0 FAIL** (21 trang); console sạch. **Soak AUTO DEMO headless, seed 42, tư thế ngẫu nhiên BẬT:** 30 phút — 175 chu kỳ, 174 sinh, 145 OK, 23 NG, 36 thùng, **0 vi phạm vùng**, 0 nhận nhầm; 120 phút — 689 chu kỳ, 146 thùng, **0 vi phạm vùng** (mốc cũ khi tắt tư thế: 681 / 145 ⇒ không giảm năng suất; 30 phút bật vs tắt: 175 vs 175 chu kỳ). Mốc hồi quy 10 phút tắt tư thế đổi từ 61/60/45 thành **62/61/46** (xem "MOVJ" dưới).
    - **Quét tư thế (oracle, 19 góc θ ∈ [−45°, +45°] bước 5° × 3 vị trí lệch gồm cả hai biên dx/dz):** thân OK vào nest 57/57, TCP–đích tối đa ≈ 0 mm (snap ≤ 1 mm là điều kiện), yaw thân lúc thả ≈ 0° (oracle chính xác tuyệt đối), **J4 ∈ [−12.3°, +182.0°]** (giới hạn ±200°, biên an toàn ≥ 18°), J4 không bao giờ nhảy sang nghiệm tương đương (bước lớn nhất 1.83°, giới hạn tốc độ khớp 6°/bước); k = 0 và k = 1 đều xuất hiện. Thân NG ở 7 tư thế → thùng phế, 0 vi phạm vùng Z1. 100 chu kỳ AUTO DEMO tư thế bật: mọi lần đặt ≤ 1 mm, yaw ≤ 1°.
    - **Chế độ ẢNH thật** (WebGL, cảnh đầy đủ có cả 4 robot, 30 chu kỳ AUTO DEMO): 26 thân được chấm bằng **pixel**, 22 vào nest (TCP–đích ≈ 0 mm, **yaw thân lúc thả ≤ 0.48°**), 3 vào thùng phế, **0 bỏ sót / 0 loại nhầm / 0 không thấy**, 0 vi phạm vùng, xử lý TB ≈ 6 ms. Đủ ba loại lỗi được nhận ra ở mọi tư thế. Trên trang thật (`?debug=1`, đẩy khung tay vì khung công cụ bị ẩn): Vision Monitor hiển thị đúng ba chế độ xem, nhãn, tâm, θ, kế hoạch gắp, bộ đếm.
    - **Chọn thiết kế / chỗ lệch kế hoạch:**
      - **Điểm động `P090–P095`** (kế hoạch ghi P090…P093): thêm cặp đặt vì yaw đặt phải bù độ gập 90° của lúc gắp. Chỉ PLC ghi (đầu mỗi chu kỳ, từ `verdict.plan`); hết chu kỳ và ở mọi đường không qua camera (R/T/Y/U, sandbox) về điểm nhà máy. Thông tin PLC → R1 đi bằng **điểm động + `IN#(3)`**, không có thanh ghi riêng (đã ghi CLAUDE.md §6.4.1).
      - **`verdictNG(p)`** (CLAUDE.md §5.9): PLC / `workFlags` / receptacle dùng kết luận của camera; `p.isNG` chỉ còn là sự thật nền để thống kê (`model.visionStats`: đã chấm · đúng · bỏ sót · loại nhầm · không thấy) — có test quét mã `plc.js`, `workFlags.js`, `cellLogic.js`, `interlocks.js` không còn chữ `isNG`. Chưa có kết luận (đường debug) thì rơi về `isNG` nên mọi test cũ giữ nguyên. Đã **ép sai** camera 100 % trong 400 s: PLC vẫn chạy ≥ 20 chu kỳ, không báo động, bảo toàn vật, đếm đúng bỏ sót / loại nhầm.
      - **Hai chế độ `VisionPipeline`:** `image` (có View: `deliver(ảnh, id)` xử lý pixel; `take()` chờ tới khi có ảnh) và **`oracle`** (headless: kết luận + toạ độ lấy từ sự thật nền, chính xác tuyệt đối) — để mô hình điều khiển / robot kiểm được không cần WebGL. Hiển thị trên Vision Monitor bằng nhãn `ẢNH` / `ORACLE`. Hạn chế: test headless **không** kiểm xử lý ảnh; phần đó nằm ở `vision.html` và các test chế độ ảnh của `visionCell.html`.
      - **Mặc định tư thế:** thư viện (`VISION.RANDOM_POSE`, `new Sim()`, mọi trang test cũ) vẫn **tắt**; ứng dụng (`main.js`) **bật**, `?pose=0` hoặc công tắc trên Vision Monitor để tắt. Lý do: các trang test cũ và job Pendant giả định thân đặt thẳng. `soak.html` mặc định BẬT (`&pose=0` = mốc cũ). Ô chạy khô của Pendant kế thừa chế độ tư thế của ô thật. `DebugSetup.prepareP1` nắn thẳng thân ("đặt sẵn" luôn thẳng).
      - **Gập θ − 90°·k:** với θ lớn J4 tại P1 (171.7° + θ) vượt +200°; gắp ở θ − 90° (k = 1) và đặt với yaw danh định − 90° ⇒ tem phía Bắc trong nest, không có cú "nhảy hình" khi thả. Thân cầm lệch yaw so với đầu hút (`p.gripYaw`, View đọc); `ToolModel` nhớ nó lúc gắp. `PickPlanner` kiểm bằng IK thật (J4 dự đoán trong biên 15° và bám dự đoán liên tục ≤ 30°).
      - **Lỗi tìm ra khi làm (cả hai không thể thấy ở test cũ):** (1) **`MOVL P010` đầu tiên từ HOME** — đường thẳng HOME → P1 chỉ cách đầu SCARA ~160 mm, J2 ≈ 149° trên giới hạn 150°; lệch 25 mm là `JOINT_LIMIT`. Job R1 nay đi **`MOVJ P090 VJ=40.0`** từ HOME (đúng mẫu §5.3: MOVJ lên trên điểm rồi MOVL xuống) ⇒ nhanh hơn một chút (+1 chu kỳ / 10 phút). (2) **Cánh tay R1 che ống kính:** thân kế tiếp tới P1 khi R1 còn đang lùi, camera chụp thấy cánh tay ⇒ kết luận sai (thấy trên trang thật: 1 "loại nhầm"). Nay PLC chỉ bật `DO_08` khi **R1 ở HOME**; không tốn thời gian vì phơi sáng 0.8 s trùng với pha INDEX 1.0 s (30 phút: 175 chu kỳ như trước). Test chế độ ảnh dùng cảnh có 4 robot nên bắt được lỗi loại này; có test riêng cho interlock.
      - **Không thấy thân:** chụp lại tối đa 3 lần (`VISION.PICK.MAX_TRIES`), sau đó dọn thân khỏi băng, đếm `notFound`, phát `visionFault`; không chốt E-Stop (có test).
      - **Vision Monitor** thay `visionPreview.js` (đã xoá). Tự cập nhật theo kết quả mới; nút Chụp nền chỉ khi `IDLE` + chế độ ảnh + không có thân trong vùng nhìn; phím `V` mở monitor + chụp thử.
      - **Độ tin cậy** của chế độ `features` là một số tự định nghĩa (0.5 + 0.5·|log₂ tỉ số điểm / ngưỡng|, kẹp ≤ 1) — không phải xác suất hiệu chuẩn; chế độ `onnx` dùng softmax.
    - **Chưa làm:** mô hình ONNX thật (đường ONNX mới kiểm bằng runtime giả). Thân nghiêng ngoài ±45° / thân không vuông. *(FPS trên trang thật: đã được người dùng xác nhận — xem "Nghiệm thu Giai đoạn 3" dưới.)*
  - **Nghiệm thu Giai đoạn 3 (Task 19–21) — người dùng xác nhận trên trình duyệt thật, 2026-12-04:**
    - Vision Monitor hiển thị mượt ở **60 FPS** (đáp ứng tiêu chí FPS ≥ 55 còn treo từ Task 18 và tiêu chí 5 của Task 21).
    - R1 SCARA **gắp bù đúng góc lệch** của thân trên băng tải và đặt ngay ngắn vào Ô1.
    - Bộ đếm độ chính xác thị giác giữ **0 bỏ sót / 0 loại nhầm**.
    - Trước đó: Task 19 (ảnh camera P1, các dạng lỗi bề mặt, tâm / vạch định hướng đúng, > 60 FPS) và Task 20 (khung nhận diện ôm sát phôi, phân loại đúng các dạng lỗi, xử lý ≈ 2.8 ms) cũng đã được người dùng kiểm tra trực quan.
    - Giai đoạn 3 được commit gộp một lần theo yêu cầu người dùng (`task-19-21: …`), thay cho quy ước một commit mỗi task ở CLAUDE.md §10.4.
    - Tệp mới: `js/vision/{visionPipeline,pickPlanner}.js`, `js/ui/visionMonitor.js`, `tests/visionCell.html`. Sửa: `config.js` (`VISION.PICK`), `cellModel.js` (`verdictNG`, `setVerdict`, `visionStats`, `gripYaw`), `cellLogic.js`, `toolModel.js`, `conveyorModel.js` (`attachVision`), `plc.js`, `workFlags.js`, `yrc.js` (`setVisionPick`, `getToolYawWorld`), `inform/positions.js` (P090–P095), `inform/programs/r1.js`, `sim.js`, `debugSetup.js`, `demo.js`, `aiClassifier.js` (`confidence`), `calibration.js` (`worldMmToBf`), `scene/products.js`, `main.js`, `css/vision.css`, `tests/{soak,visionCam,teach,all}.html`, `README.md` (mục 6A), CLAUDE.md (§2, §4.10, §5.9, §6.3, §6.4.1, §7). Đã xoá `ui/visionPreview.js`.
  - **Hằng mới sẽ thêm vào `config.js` khi làm task tương ứng:** `INFORM.MAX_INSTR_PER_STEP` (2000), `INFORM.CALL_DEPTH_MAX` (16), `TEACH.FRAME_MIN_MM` (5), `TEACH.MAX_TCP_SPEED_MM_S` (250), `TEACH.ENABLE_LATCH_TIMEOUT_S` (60), `TEACH.USER_P_RANGE` (100…199), `PANEL_IO` (I4…I7 ↔ `IN#5…8`, Q4…Q7 ↔ `OT#5…8`).
