# TASK.md — Kế hoạch 12 nhiệm vụ: Web 3D Digital Twin 4 Robot + Mâm xoay

> Đọc **CLAUDE.md** trước khi làm bất kỳ task nào (kiến trúc, hệ trục, bảng tọa độ, quy tắc).
> Làm **tuần tự Task 1 → 12**. Chỉ đánh dấu `[x]` khi **toàn bộ tiêu chí kiểm thử** của task đạt **và** mọi test của các task trước vẫn xanh.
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
| 12 | Tab 2 Jog/FK + Tab 3 INFORM + hoàn thiện & kiểm thử tổng | Giao diện 

Sơ đồ: `1 → 2 → 3 ─┐` · `1 → 4 ─┴→ 5 → 6 → 7 → 8 → 9 → 10 → 11 → 12`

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
