# Digital Twin 3D — Ô lắp ráp · kiểm tra · đóng gói với 4 Robot quanh Mâm xoay

Mô phỏng thời gian thực (mục tiêu 60 FPS) chạy ngay trên trình duyệt: PLC kiểu **Yaskawa MP3300**, 4 bộ điều khiển robot kiểu **YRC1000micro** (chạy chương trình INFORM thật), giao diện **SCADA/HMI** theo theme công nghiệp tối. Không cần build, không cần `npm`.

```
Băng tải vào ─► [R1 SCARA] ─► Ô1 ─► (xoay 90°) ─► Ô2 [R2: đặt nắp]
                                  ─► Ô3 [R3: vít/laser, MOVL 4 góc]
                                  ─► Ô4 [R4: xếp 2×2] ─► Băng tải ra + thùng carton
                 NG ─► Thùng phế phẩm
```

## 1. Khởi chạy nhanh

### Cách 1 — Windows (khuyên dùng)
Bấm đúp **`CHAY_HE_THONG.bat`**. Tệp sẽ tự chọn máy chủ (Python → Node.js), tìm cổng trống từ 8080, rồi mở trình duyệt. Đóng cửa sổ đen (hoặc `Ctrl+C`) để tắt hệ thống.

### Cách 2 — Thủ công
ES Module **không chạy được qua `file://`** (bấm đúp `index.html` sẽ không chạy). Mở thư mục dự án và chạy một trong hai:

```powershell
python -m http.server 8080
```

rồi mở <http://localhost:8080>. Hoặc dùng VS Code → chuột phải `index.html` → **Open with Live Server**. Không có Python? Dùng Node.js:

```powershell
node tools/serve.cjs 8080
```

### Yêu cầu
- Trình duyệt hiện đại (Chrome / Edge / Firefox mới) có WebGL.
- **Internet ở lần đầu**: Three.js 0.160.0 nạp từ CDN `cdn.jsdelivr.net` qua `importmap`. Không có mạng thì màn hình tải sẽ báo lỗi sau 8 giây.
- Khuyên dùng card đồ họa rời/tích hợp có tăng tốc phần cứng; bật "Hardware acceleration" của trình duyệt.

## 2. Vận hành nhanh (3 bước)

1. Nhấn **START** (hoặc `Space`) — hoặc **AUTO DEMO** (phím `A`) để hệ tự START/RESET và chạy liên tục.
2. Kéo thanh **Tốc độ** (0.2× – 3.0×) tùy ý; chọn góc nhìn bằng thanh camera phía dưới hoặc phím `1…6`.
3. Theo dõi bộ đếm, LED I/O và giám sát UDP ở panel SCADA bên phải (Tab 1).

## 3. Giao diện

| Vùng | Nội dung |
|---|---|
| Header | Tên hệ thống, chip **PLC** (IDLE/RUN/ESTOP), **UDP** (n/4), chế độ AUTO/AUTO DEMO, đồng hồ |
| Thanh điều khiển (góc trên phải canvas) | `START` · `STOP` · `E-STOP` (chốt, nhấp nháy khi nhấn) · `RESET` · `AUTO DEMO` · thanh trượt tốc độ |
| Thanh camera (dưới canvas) | `Overview` · `Robot 1…4` · `Top-Down` · ô **Theo robot** (khi AUTO DEMO) |
| Panel SCADA 420 px | 3 tab (mục 4) |
| Status bar | FPS, tốc độ, chế độ, góc mâm, camera, cảnh báo gần nhất (bấm để xem lịch sử alarm) |

### Nút điều khiển — chúng làm gì
Mọi nút chỉ **đặt tín hiệu I/O** của PLC, giống thao tác thật:

| Nút | Tín hiệu | Ý nghĩa |
|---|---|---|
| START | `DI_00` (xung) | Chạy chu kỳ (cần robot ở HOME, servo ON, không E-STOP) |
| STOP | `DI_01` (xung) | Dừng **cuối chu kỳ hiện tại** rồi về IDLE |
| E-STOP | `DI_02` (NC, chốt) | Dừng khẩn: mọi chuyển động đứng yên trong ≤ 1 bước mô phỏng, đèn đỏ |
| RESET | `DI_03` (xung) | Xóa lỗi / báo động sau khi đã nhả E-STOP |
| AUTO DEMO | cờ demo | Tự START, tự RESET lỗi nhẹ, chạy vô hạn |

### Quy trình sau E-STOP
`E-STOP` (nhấn) → xử lý sự cố → `E-STOP` (nhả, phím `E` lần nữa) → `RESET` → `START`. Hệ **tiếp tục từ đúng chỗ dừng**, không nhảy khớp hay vật. (Trong AUTO DEMO, báo động mềm như ZONE VIOLATION sẽ được tự RESET; E-STOP vật lý thì phải nhả tay.)

### Phím tắt (nhấn `H` để xem trong ứng dụng)

| Phím | Chức năng |
|---|---|
| `1` … `6` | Camera: Overview, Robot 1…4, Top-Down |
| `Space` | START khi đang dừng · STOP khi đang chạy |
| `X` | STOP (cuối chu kỳ) |
| `E` | E-STOP chốt / nhả |
| `C` | RESET |
| `A` | AUTO DEMO bật/tắt |
| `-` / `=` | Giảm / tăng tốc độ mô phỏng (bước 0.1×) |
| `R` `T` `Y` `U` | Chạy tay một chu trình job R1 / R2 / R3 / R4 (khi PLC IDLE) |
| `G` | Chạy tay cả 4 job |
| `Shift` + `1…4` | Đặt sẵn vật tại trạm S1…S4 để thử từng robot |
| `Z` | Bật/tắt vùng AABB, trục và marker TCP |
| `D` | Bật/tắt bảng debug |
| `H` / `Esc` | Bật/tắt bảng trợ giúp |

Phím không có tác dụng khi đang gõ vào ô nhập số/chọn.

## 4. Ba tab SCADA

### Tab 1 — Tổng quan & I/O
- **Trạng thái hệ** (IDLE/RUN/ESTOP, pha chu kỳ, lý do chờ), AUTO/MANUAL, **đèn tháp** (xanh = chạy · vàng = chờ/dừng · đỏ = E-STOP/báo động).
- **Bộ đếm:** Tổng phôi · OK (đã vào thùng, kể cả thùng chưa ra) · NG (đã vào thùng phế) · Tỷ lệ NG · Thùng xuất · Đang xử lý (= Tổng − OK − NG) · Chu kỳ cuối / TB · Số chu kỳ · FPS. Rê chuột lên thẻ để xem định nghĩa.
- **LED I/O PLC MP3300:** toàn bộ `DI_xx` / `DO_xx` theo thời gian thực (rê chuột để xem mô tả).
- **Giám sát UDP · HSES cổng 10040:** trạng thái 4 robot (`CONNECTED`/`TIMEOUT`), IP giả `192.168.255.11…14`, Tx/Rx, độ trễ, vị trí lấy từ chính phản hồi, nút **Ngắt/Nối lại** để giả lập mất liên kết (TIMEOUT sau 0.5 s, ghi alarm), log gói; bấm một dòng log để xem khung **hex** (header 32 byte bắt đầu `59 45 52 43` = "YERC").

### Tab 2 — Jog & FK (điều khiển tay)
1. Chọn robot `R1`…`R4`.
2. Mỗi khớp có thanh trượt, nút `−`/`+` (bước **1°** hoặc **5°**; J3 của SCARA tính bằng **mm**; giữ chuột để lặp) và ô nhập giá trị.
3. Bảng **FK** hiển thị `X, Y, Z (mm)` và `Rz (°)` của TCP trong Base Frame của robot, cùng toạ độ thế giới (m).
4. **Về HOME**, hoặc chọn một `P###` trong danh sách rồi **Tới P###**. Nút **SERVO** gửi lệnh HSES `0x83`.

Ràng buộc an toàn:
- Chỉ jog được khi PLC ở **IDLE** (khi RUN các nút bị khóa, rê chuột để xem lý do).
- Vượt giới hạn khớp hoặc đưa TCP ra ngoài vùng làm việc của robot sẽ **bị chặn + cảnh báo**.
- Sau khi jog, **START bị chặn** cho tới khi robot về HOME (status bar báo "robot chưa ở HOME") — bấm **Về HOME** rồi START.

### Tab 3 — INFORM
Chọn robot để xem job INFORM đang chạy (đúng chuỗi lệnh gốc, số dòng `0000…`): dòng hiện hành được **tô sáng**, kèm trạng thái (`RUNNING`/`WAITING`/`TIMER`/…), LED `IN#(1..8)` / `OT#(1..8)`, bảng điểm dạy `P###` (mm/°, Base Frame; dòng đang dùng được tô) và log các lệnh vừa thực thi kèm thời gian mô phỏng.

## 5. Dây chuyền hoạt động thế nào
Chu kỳ PLC: `SETUP → WORK → INDEX → RELEASE`.
1. **SETUP:** tính cờ "có việc" cho từng trạm; chờ camera chấm OK/NG và chờ thùng carton nếu R4 cần.
2. **WORK:** cấp `DO_10…13` cho R1…R4 chạy job song song; mỗi robot xong thì báo `OT#(3)`, PLC thu thành `DI_12`.
3. **INDEX:** chỉ khi `DI_12 = 1`, cả 4 robot ở HOME, không E-STOP, không tool nào đang giữ vật → mâm quay 90° (CW nhìn từ trên).
4. **RELEASE:** hạ lệnh, chờ robot về trạng thái chờ.

Luồng vật: băng tải vào → camera chấm → **R1** hút thân lên **Ô1** (hoặc thả vào thùng phế nếu NG) → **R2** đặt nắp ở **Ô2** → **R3** siết/laser 4 góc bằng `MOVL` ở **Ô3** → **R4** hút thành phẩm ở **Ô4** xếp 2×2 vào thùng → thùng đủ 4 chạy ra, thùng mới tới vị trí.

Các vùng làm việc của 4 robot không giao nhau; `zoneGuard` kiểm TCP mỗi bước mô phỏng, vi phạm sẽ báo `ZONE VIOLATION` và chốt E-STOP.

## 6. Tham số URL

| Tham số | Tác dụng |
|---|---|
| `?debug=1` | Hiện trục, vùng AABB, marker đích/TCP, bảng số liệu (FPS, draw call, I/O…) và `window.__cell` để truy cập mô hình từ console |
| `?seed=N` | Đặt seed PRNG (tái lập được chuỗi OK/NG); mặc định 42 |

Ví dụ: `http://localhost:8080/index.html?debug=1&seed=7`.

## 7. Kiểm thử

Mở qua máy chủ như trên:

| Trang | Nội dung |
|---|---|
| `/tests/all.html` | **Hồi quy toàn bộ**: chạy tuần tự 10 bộ test, báo `passed/failed` |
| `/tests/soak.html?minutes=120` | Soak AUTO DEMO headless (mặc định 30 phút mô phỏng): vùng, bảo toàn vật, tỷ lệ NG, cấu trúc dữ liệu không phình |
| `/tests/coords.html` `layout` `cell` `kin` `robots` `inform` `plc` `sweep` `udp` `ui` | Từng bộ riêng (hệ trục, bố cục, mô hình vật, động học, robot, INFORM, PLC, quét va chạm, UDP, giao diện) |

Mỗi trang đặt `window.__TEST_RESULT__ = { passed, failed, failures }`. Kiểm console (F12) phải sạch khi chạy.

## 8. Cấu trúc thư mục

```
index.html            khung trang + importmap + panel SCADA
CHAY_HE_THONG.bat     khởi chạy nhanh trên Windows
tools/serve.cjs       máy chủ tĩnh dự phòng (Node.js)
css/                  theme.css · layout.css · components.css
js/
  main.js             nối các lớp + vòng lặp (không chứa logic nghiệp vụ)
  config.js           ★ nguồn sự thật: tọa độ, kích thước, spec robot, UDP, timing
  utils/              coords (đổi hệ trục), math, rng (seed), eventBus, fixedStepper…
  kinematics/         FK/IK, quỹ đạo MOVJ/MOVL, giới hạn khớp (toán thuần)
  control/            PLC, ioMap, interlocks, YRC, INFORM (parser/interpreter/programs),
                      cellModel, zoneGuard, UDP mock (udpMock + udpProtocol), demo, sim
  scene/ robots/      mesh Three.js (chỉ đọc trạng thái từ control)
  ui/                 SCADA/HMI: controlBar, cameraBar, tabs, tabOverview, tabJog, tabInform, udpMonitor, hud
tests/                các trang test tự chạy
CLAUDE.md  TASK.md    quy ước dự án và nhật ký 12 nhiệm vụ
```

Kiến trúc một chiều: `control` (Model) **không** import `scene`/`robots`/`ui`; View và UI chỉ đọc trạng thái. Nhờ vậy toàn bộ logic chạy được headless để kiểm thử.

## 9. Quy ước nhanh
- Hệ trục: Three.js Y-lên, đơn vị **mét**; robot/PLC/INFORM Z-lên, đơn vị **mm** và **độ**. Chỉ `utils/coords.js` được đổi hệ trục.
- Mọi toạ độ nằm trong `js/config.js` (bảng ở `CLAUDE.md` §4). Muốn đổi bố cục: sửa bảng → `config.js` → chạy `tests/layout.html`.
- Tọa độ điểm dạy `P###` và INFORM tính trong **Base Frame** của từng robot (+X hướng về tâm mâm).

## 10. Xử lý sự cố

| Triệu chứng | Cách xử lý |
|---|---|
| Màn hình tải đứng mãi / báo "Chưa khởi động được" | Kiểm tra Internet (Three.js nạp từ CDN) và console (F12). Đừng mở bằng `file://` |
| Overlay đỏ "LỖI KHỞI ĐỘNG / BỐ CỤC" | `validateLayout()` phát hiện bố cục vi phạm; đọc nội dung trong overlay, sửa `config.js` |
| `.bat` báo không tìm thấy Python/Node | Cài [Python 3](https://www.python.org/downloads/) (tích "Add python.exe to PATH") hoặc Node.js; hoặc dùng Live Server. Lưu ý: lối tắt Python của Microsoft Store không dùng được |
| Cổng 8080 bị chiếm | `.bat` tự thử 8081…8089; chạy tay thì đổi số cổng |
| FPS thấp | Bật tăng tốc phần cứng; đóng tab nặng; hạ tốc độ mô phỏng; không để bảng debug mở |
| START không chạy | Xem status bar: robot chưa ở HOME (dùng **Về HOME**), servo OFF, hoặc E-STOP chưa nhả/RESET |
| Nút Jog bị khóa | Hệ đang RUN/dừng giữa chu kỳ — nhấn STOP, chờ về IDLE (di chuột lên nút để xem lý do) |
| `UDP TIMEOUT` | Bạn (hoặc test) đang bấm "Ngắt"; bấm **Nối lại** |
