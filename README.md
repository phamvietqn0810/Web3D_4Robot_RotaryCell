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
| Panel SCADA 420 px | 5 tab (mục 4); thu gọn / mở rộng bằng nút `❯` `❮` ở mép panel hoặc chip **SCADA** trên Header |
| Cửa sổ Teach Pendant | Cửa sổ nổi kéo / đóng được; mở bằng chip **TEACH PENDANT** hoặc phím `P` (mục 5) |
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
| `V` | Mở **Vision Monitor** và chụp thử: một thân tư thế ngẫu nhiên tại P1 (chỉ khi PLC `IDLE`) |
| `Z` | Bật/tắt vùng AABB, trục và marker TCP |
| `D` | Bật/tắt bảng debug |
| `P` | Mở / đóng Teach Pendant (đóng = gạt về REMOTE) |
| `H` / `Esc` | Bật/tắt bảng trợ giúp |

Phím không có tác dụng khi đang gõ vào ô nhập số/chọn. Phím riêng của Pendant ở mục 5.

## 4. Năm tab SCADA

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
Chọn robot để xem job INFORM đang chạy (đúng chuỗi lệnh gốc, số dòng `0000…`): dòng hiện hành được **tô sáng**, kèm trạng thái (`RUNNING`/`WAITING`/`TIMER`/…), LED `IN#(1..8)` / `OT#(1..8)`, vùng biến `B/I/D`, bảng điểm `P###` (mm/°, Base Frame; dòng đang dùng được tô) và log các lệnh vừa thực thi kèm thời gian mô phỏng. Khi Pendant đang TEST / PLAY, hoặc robot đang dùng job đã triển khai, tab hiện đúng job đó (kể cả job được `CALL`).

### Tab 4 — Nguyên lý
Chọn `R1`…`R4`: vai trò trạm, nguyên lý đầu công tác, bảng I/O, đối chiếu trục Yaskawa S/L/U/R/B/T ↔ J1…J6 và MotoMINI thật ↔ mô hình rút gọn, sơ đồ động học SVG, công thức FK/IK **thay số theo khớp hiện tại**, hình chiếu không gian làm việc. Rê chuột vào một khớp trong bảng thì khâu tương ứng trên mô hình 3D phát sáng.

### Tab 5 — Mã nguồn
Xem mã thật điều khiển từng robot (INFORM, động học, quỹ đạo, mesh, đầu công tác) có số dòng, tô màu, danh sách hàm và ô tìm kiếm. Nút `↗` ở dòng `MOVJ` / `MOVL` / `DOUT` mở đúng hàm hiện thực; nút **Tải .JBI** xuất job gốc của robot.

## 5. Teach Pendant — lập trình từng cánh tay (Giai đoạn 2)

Pendant mô phỏng bộ lập trình cầm tay YRC1000micro, mỗi lần gắn **một** robot (`R1`…`R4` trên thanh tiêu đề).

| Chế độ | Ý nghĩa |
|---|---|
| **REMOTE** | PLC điều khiển ô như bình thường (mặc định) |
| **TEACH** | Chạy tay, dạy điểm, soạn job, **TEST** (FWD / BWD, TEST START) |
| **PLAY** | Chạy job người dùng ở tốc độ lập trình; chạy khô và triển khai vào chu trình |

TEACH và PLAY **chỉ vào được khi PLC `IDLE`** (không chạy, không đóng băng giữa chu kỳ, không E-STOP). Khi đó START, AUTO DEMO, phím `R/T/Y/U/G`, jog ở Tab 2 và lệnh HSES ghi đều bị khoá.

### 5.1 Quy trình TEACH → PROGRAM → TEST → PLAY

**Bước 0 — Chuẩn bị.** Nhấn `P` → chọn robot → **TEACH** → **SERVO ON READY** → giữ `Shift` (hoặc bấm **🔒 Giữ Enable** nếu chỉ dùng chuột). Đèn Servo chuyển `ON`.

**Bước 1 — TEACH (dạy điểm).**
1. Chọn hệ toạ độ bằng **COORD** (JOINT → BASE → TOOL → USER) và tốc độ bằng **FAST / SLOW** (INCH · LOW · MED · HIGH).
2. Giữ phím trục để đưa TCP tới vị trí cần dạy.
3. Màn **VARIABLE**: chọn ô `P100`–`P199` (hoặc **Ô P1xx trống kế tiếp**) → **MODIFY** → **ENTER**. Giữ **▶ FWD** để đi tới điểm đang chọn.

**Bước 2 — PROGRAM (soạn job).**
1. Màn **JOB** → **Tạo job**, hoặc chọn job gốc rồi **Sao chép thành job người dùng**, hoặc **Job mẫu Bài 1**.
2. **INFORM LIST** → chọn lệnh → sửa tham số trên dòng **BUFFER** → **INSERT** / **MODIFY** / **DELETE** → **ENTER**. Bấm cột lệnh để đưa dòng lên BUFFER, bấm cột địa chỉ để chỉ dời con trỏ.
3. Chèn lệnh MOV có `P***` thì tư thế hiện tại được ghi vào ô P1xx trống kế tiếp. Dòng lỗi tô đỏ, cảnh báo tô vàng.

**Bước 3 — TEST (chạy thử ở TEACH, TCP ≤ 250 mm/s).**
- **FWD / BWD:** giữ để đi tới lệnh MOV kế tiếp / lùi về lệnh MOV trước, ở tốc độ tay; buông là dừng; mỗi lần giữ đi **một** bước (buông giữa đường rồi giữ lại thì đi nốt). Thứ tự là thứ tự viết trong job, `CALL` được mở ra tại chỗ; chỉ di chuyển, **không** chạy `DOUT` / `TIMER` / điều kiện.
- **TEST START:** bấm **INTERLOCK** (hoặc giữ `I`) rồi **giữ** **TEST START** (`T`) để chạy cả job. Buông, nhả Enable hay E-STOP là **HOLD**; giữ lại (kèm INTERLOCK) để chạy tiếp.

**Bước 4 — PLAY.** Chọn job ở màn **JOB** → gạt **PLAY** → **SERVO ON READY** (không cần Enable) → chọn chu kỳ → **▶ START**; **❚❚ HOLD** tạm dừng, START chạy tiếp.

| Chu kỳ | Hành vi |
|---|---|
| `STEP` | Mỗi lần START chạy đúng một lệnh (bỏ qua `NOP`, chú thích, nhãn) |
| `1 CYCLE` | Chạy một lượt tới `END` rồi dừng |
| `AUTO` | Tới `END` thì chạy lại từ đầu cho tới khi HOLD |

Con trỏ dòng bám lệnh đang chạy, kể cả trong job được `CALL`. Lệnh `PAUSE` trong job dừng chờ START. Khi đang HOLD, nếu **dời con trỏ** sang chỗ khác thì lần chạy kế bắt đầu lại từ đầu job đang xem; nếu **sửa job / điểm** hoặc **jog robot** thì lượt chạy bị huỷ. Đổi chế độ / robot cũng huỷ lượt chạy.

Job người dùng lỗi (vòng lặp treo, tràn biến, sắp ra khỏi vùng…) **chỉ dừng job đó**, ghi alarm, không chốt E-STOP. Chuyển động của TEST / PLAY / FWD bị chặn **trước khi** TCP ra khỏi vùng làm việc.

### 5.2 Xem trước quỹ đạo trong cảnh 3D
Khi Pendant mở (nút **👁 3D** để tắt / bật):
- **Robot "bóng"** bán trong suốt đứng tại điểm `P###` đang chọn (ô trên màn VARIABLE, hoặc dòng MOV tại con trỏ ở màn JOB). Robot thật đã đứng đúng chỗ thì bóng ẩn.
- **Đường quỹ đạo dự kiến** của job đang xem, tính từ tư thế hiện tại: `MOVJ` là đường cong của TCP, `MOVL` đoạn thẳng, `MOVC` cung tròn. **Xanh** = hợp lệ; **đỏ** = ra ngoài vùng, vượt giới hạn khớp hoặc lỗi IK. Dòng chữ dưới vùng phím nêu đoạn lỗi đầu tiên.
- Có đoạn đỏ thì **PLAY bị chặn**. TEST và FWD vẫn dùng được nhưng robot dừng trước ranh giới.
- Xem trước đi theo **mọi nhánh** `JUMP` / `CALL` / `IF` nên có thể báo đỏ cả nhánh không xảy ra khi chạy. Với `MOVL … UNTIL`, đường vẽ là cả đoạn tới điểm đích.

### 5.3 Phím tắt Pendant
`Shift` hoạt động khi Pendant đang mở ở TEACH. Các phím còn lại cần Pendant **có focus** (bấm vào cửa sổ); khi gõ trong ô chữ, Pendant không nhận phím nào.

| Phím | Chức năng |
|---|---|
| `Shift` (giữ) | Enable Switch **nấc giữa** (cấp servo); thả là servo OFF ngay |
| `Shift` + `Ctrl`, hoặc bấm đúp `Shift` | "Bóp mạnh" — servo OFF; phải thả hết rồi giữ lại |
| **🔒 Giữ Enable** (nút) | Khoá nấc giữa cho người chỉ dùng chuột (chỉ TEACH). Tự nhả sau 60 s mô phỏng không thao tác, khi đổi robot / chế độ, E-STOP, mất focus. Viền vàng nhấp nháy khi đang khoá |
| `Z`/`A` · `X`/`S` · `C`/`D` · `V`/`F` · `B`/`G` · `N`/`H` | Trục 1…6 chiều − / + |
| `Space` (giữ) | HIGH SPEED |
| `,` / `.` | SLOW / FAST |
| `Q` / `W` (giữ) | BWD / FWD |
| `I` (giữ) | INTERLOCK |
| `T` (giữ) | TEST START (cùng INTERLOCK) |

### 5.4 Công tắc ảo, đèn và cấp vật chạy thử
`I4`…`I7` ↔ `IN#(5)`…`IN#(8)` (một bảng chung cho cả 4 robot); đèn `Q4`…`Q7` ↔ `OT#(5)`…`OT#(8)` (của robot đang gắn Pendant). `IN#(1–4)` và `OT#(1–3)` dành cho PLC / đầu công tác.

Bảng thử nằm ở **IN/OUT → Bảng thử** (bảng PLAY cũng có công tắc và đèn thu gọn). Chỉ cấp vật được khi PLC `IDLE`:

| Nút | Tác dụng |
|---|---|
| **Cấp thân tại P1** | Thân OK, hoặc NG nếu `I7` đang ON (gạt `I7` đổi luôn thân đang chờ) |
| **Dọn S1** | Làm trống nest ở Ô1 |
| **Chuẩn bị S2** | Đặt thân chưa nắp ở Ô2 (nắp luôn sẵn ở khay) |
| **Chuẩn bị S4 + thùng** | Đặt thành phẩm ở Ô4 và thùng còn chỗ tại `C4` (thay thùng đầy) |
| ☐ **Tự cấp phôi** | Tool gắp vật đi thì cấp vật mới sau khi tay đã rời xa |
| ☐ **Tự dọn S1** | R1 gắp thân mới thì dọn thân cũ ở Ô1 (mâm không quay khi chạy thử) |

Thả vật sai chỗ thì Pendant hiện **"bài học"** giải thích lý do.

### 5.5 Năm job mẫu Bài 1
Nạp bằng **Job mẫu Bài 1** (màn JOB, ở TEACH) sau khi chọn robot R1, R2 hoặc R4. Job mẫu chỉ dùng điểm nhà máy.

| Job (robot) | Cấp vật trước khi START | Thao tác khi chạy | Kết quả |
|---|---|---|---|
| `MAIN-21` (R1, gọi `PICK-P1` + `PLACE-S1`) | Cấp thân tại P1 (`I7` OFF) | PLAY `1 CYCLE` | Thân từ `P1` vào nest `S1` |
| `MAIN-22A` (R1) | ☑ Tự cấp phôi, ☑ Tự dọn S1, Cấp thân tại P1 | Bật `I4`, chờ `Q4`, tắt `I4`, lặp lại | Mỗi lần một thân sang `S1`, `Q4` sáng 1.00 s |
| `MAIN-22B` (R1) | Như trên | `I7` OFF/ON rồi gạt `I4` | OFF ⇒ `S1` + `Q4`; ON ⇒ thùng phế + `Q5`, `I000` đếm; đầy ⇒ `Q7` + `PAUSE` (START chạy tiếp) |
| `MAIN-22C` (R4, đếm tầng) | ☑ Tự cấp phôi, Chuẩn bị S4 + thùng | PLAY `1 CYCLE`; lượt sau nhấn lại Chuẩn bị S4 + thùng | 4 thành phẩm vào ô `k0`→`k3` theo `I000`, rồi `Q6` |
| `MAIN-R2` (R2) | ☑ Tự cấp phôi, Chuẩn bị S2 | Bật `I4`, chờ `Q4`, tắt `I4` | Nắp được đặt lên thân ở `S2` |

Gạt `I7` **trước** khi bật `I4`: gạt lúc R1 đã giữ vật sẽ thành một "bài học".

### 5.6 Triển khai job người dùng vào chu trình (tuỳ chọn)
Job trong chu trình phải giữ đúng bắt tay với PLC và **tự lặp**, nên cách dễ nhất là **sao chép job gốc** rồi sửa.
1. Ở **PLAY**, chọn job → **Chạy khô**. Một bản sao của ô chạy ngầm job đó **≥ 20 chu kỳ** (tối đa 80 nếu chưa gặp đủ tình huống: R1 cả OK lẫn NG, R4 đủ 4 ô thùng). Ô thật không bị đụng tới.
2. Chỉ **ĐẠT** khi: 0 vi phạm vùng, không báo động / lỗi job, không thả sai chỗ, bảo toàn vật, và `OT#(3)` đúng — chỉ bật sau khi PLC cấp lệnh **và việc của trạm đã xong**, chỉ tắt sau khi PLC hạ lệnh. Không đạt thì lý do hiện ngay trên Pendant.
3. **Triển khai** (PLC `IDLE`, robot ở HOME, tool rỗng) → gạt **REMOTE** → **START**.
4. **Khôi phục job gốc** bất cứ khi nào ô rảnh.

Kết quả chạy khô hết hiệu lực nếu job, điểm nó dùng, job chu trình của robot khác hoặc biến `B/I/D` của robot đã đổi. Sửa / xoá job đang triển khai (kể cả nạp tệp JSON) thì hệ **tự khôi phục job gốc**. Tải lại trang cũng trở về job gốc.

### 5.7 Lưu, xuất và nạp
- Điểm P1xx, job người dùng và User Frame tự lưu trong trình duyệt (`localStorage`).
- **⬇ JSON / ⬆ JSON:** xuất / thay **toàn bộ** dữ liệu dạy (nạp cần ENTER; tệp hỏng bị từ chối cả tệp).
- **⬇ .JBI / ⬆ .JBI:** xuất job đang xem / nạp một tệp thành job người dùng. Nạp không ghi đè: điểm lệch được cấp ô P1xx mới, trùng tên job thì thêm hậu tố, tệp của robot khác bị từ chối. Điểm chỉ làm nguồn của `SET P…` không nằm trong tệp `.JBI`. Bố cục tệp là mô phỏng, **chưa nạp thử vào bộ YRC1000micro thật**.

### 5.8 Giới hạn
- `P001`–`P099` là điểm nhà máy sinh từ `config.js`, **chỉ đọc**; job gốc cũng chỉ đọc.
- Chỉ dạy điểm và soạn job ở **TEACH khi PLC `IDLE`**. Điểm dạy phải giải được IK, trong giới hạn khớp, trong vùng làm việc, ≤ 85 % tầm với và tool thẳng đứng.
- Mô hình 6-DOF giữ tool hướng xuống nên không có Rx / Ry; R2/R3 là mô hình rút gọn, khác MotoMINI thật (xem Tab 4).
- `PL > 0` được bỏ qua kèm cảnh báo.

## 6. Dây chuyền hoạt động thế nào
Chu kỳ PLC: `SETUP → WORK → INDEX → RELEASE`.
1. **SETUP:** tính cờ "có việc" cho từng trạm; chờ camera chấm OK/NG và chờ thùng carton nếu R4 cần.
2. **WORK:** cấp `DO_10…13` cho R1…R4 chạy job song song; mỗi robot xong thì báo `OT#(3)`, PLC thu thành `DI_12`.
3. **INDEX:** chỉ khi `DI_12 = 1`, cả 4 robot ở HOME, không E-STOP, không tool nào đang giữ vật → mâm quay 90° (CW nhìn từ trên).
4. **RELEASE:** hạ lệnh, chờ robot về trạng thái chờ.

Luồng vật: băng tải vào → camera chấm → **R1** hút thân lên **Ô1** (hoặc thả vào thùng phế nếu NG) → **R2** đặt nắp ở **Ô2** → **R3** siết/laser 4 góc bằng `MOVL` ở **Ô3** → **R4** hút thành phẩm ở **Ô4** xếp 2×2 vào thùng → thùng đủ 4 chạy ra, thùng mới tới vị trí.

Các vùng làm việc của 4 robot không giao nhau; `zoneGuard` kiểm TCP mỗi bước mô phỏng, vi phạm sẽ báo `ZONE VIOLATION` và chốt E-STOP.

## 6A. Thị giác máy & Vision AI tại trạm P1 (Giai đoạn 3)

**Vào / ra.** Đầu vào: ảnh 256 × 256 do **camera ảo trực giao** (đặt dưới ống kính phía trên P1) chụp từ chính cảnh 3D, 0.78 mm/pixel. Đầu ra cho PLC: kết luận **OK / NG** (kèm loại lỗi và độ tin cậy) và **tâm + góc** của thân trong Base Frame R1.

**Luồng mỗi chu kỳ.** Thân dừng ở P1 (`DI_11`) và R1 đã về HOME (cánh tay không che ống kính) → PLC bật `DO_08` → View chụp ảnh → **trừ nền → tìm blob → Image Moments (tâm + góc θ) → cắt ROI 96 × 96 xoay thẳng → phân loại** → sau `T_VISION` (0.8 s mô phỏng) và khi đã có kết quả, `DI_10` lên, `IN#(3)` của R1 = kết luận NG của camera. PLC ghi **điểm gắp động** `P090–P092` (và yaw đặt `P093–P095`) cho R1 từ kết quả ảnh; job R1 dùng các điểm này. R1 gắp **đúng tư thế** (thân lệch ±12 / ±25 mm, xoay ±45°), rồi **nắn thẳng** khi đặt vào Ô1; thân kết luận NG đi thùng phế.

- **Tư thế ngẫu nhiên** của thân trên băng tải vào **bật mặc định** trong ứng dụng (`?pose=0` hoặc tắt công tắc để quay về thân đặt thẳng). Thân đặt tay (R/T/Y/U, Shift+1…4, Pendant) luôn thẳng.
- **Lỗi nhìn thấy được** trên mặt thân NG: vết xước, tem dán lệch, đáy sai màu. Thân có tem định hướng để biết hướng trên cả 360°.
- **Gắp xoay:** thân vuông đối xứng 90° nên với θ lớn R1 gắp ở `θ − 90°` (để khớp J4 không chạm ±200°) và đặt với yaw bù lại — thân vẫn vào nest ngay ngắn.
- **Camera nhận nhầm không làm kẹt PLC:** thân NG bị kết luận OK ("bỏ sót") đi tiếp như thân OK; thân OK bị kết luận NG ("loại nhầm") vào thùng phế; cả hai được đếm riêng.

### Vision Monitor (PIP)
Cửa sổ nổi ở góc phải trên vùng 3D (mở bằng phím `V`; nút ▾ thu gọn / ▸ mở rộng, ✕ đóng). Tự cập nhật mỗi lần P1 chụp ảnh.

| Phần tử | Tác dụng |
|---|---|
| **Ảnh gốc / Mặt nạ / Kết quả AI** | ba chế độ xem: ảnh camera · mặt nạ nhị phân của thân sau trừ nền · ảnh kèm khung xoay (đỏ = NG, xanh lá = OK), tâm, hướng +y của thân và nhãn lớp |
| Dòng kết luận | lớp (`OK`, `NG_SCRATCH`, `NG_MISALIGN`, `NG_COLOR`) + độ tin cậy |
| Dòng số liệu | tâm `(x, y)` mm và θ trong Base Frame R1 · yaw gắp / đặt, k, J4 dự đoán · thời gian xử lý (ms thật) và chế độ · điểm lỗi (≥ 1 = NG) |
| Độ chính xác | đã chấm · đúng · **bỏ sót** · **loại nhầm** (so kết luận với sự thật nền của mô phỏng) |
| **Chụp nền** | `Get Background`: lưu ảnh băng trống làm nền (chỉ khi `IDLE` và không còn thân trong vùng nhìn). Ảnh nền đầu tiên được chụp lúc khởi động |
| **Chụp thử (V)** | đặt một thân tư thế ngẫu nhiên tại P1 và chụp (chỉ khi `IDLE`; thân thử bị dọn khi START) |
| **Tư thế ngẫu nhiên** | bật / tắt cho các thân sinh **sau đó** (thân đang trên băng giữ nguyên) |

Nhãn `ẢNH` / `ORACLE` ở tiêu đề: `ẢNH` = kết quả từ pixel (ứng dụng); `ORACLE` chỉ có khi chạy headless (không có camera): kết luận lấy từ sự thật nền để kiểm mô hình điều khiển.

### Vision AI: ONNX tuỳ chọn
Bộ phân loại mặc định là **đặc trưng ảnh bằng JS thuần** (màu đáy theo HSV, vết xước theo lệch độ sáng, vị trí/góc tem) — không cần mạng. Có thể gắn mô hình ONNX của bạn (`onnxruntime-web` nạp từ CDN bằng `import()` động): đầu vào `[1,3,64,64]` float32 ∈ [0,1] (cắt giữa ROI đã xoay thẳng), đầu ra 4 logit theo thứ tự `OK, NG_SCRATCH, NG_MISALIGN, NG_COLOR`; gọi `sim.vision.cls.enableOnnx({ modelUrl })`. Mọi lỗi (offline, thiếu mô hình…) tự về JS thuần. **Chưa có mô hình `.onnx` đi kèm** — đường ONNX mới được kiểm bằng runtime giả.

### Giới hạn
- Ảnh là **ảnh mô phỏng** từ cảnh 3D, ánh sáng cố định và lỗi do bộ sinh tạo ra: kết quả phân loại ~100 % ở đây **không** nói gì về camera thật; ngưỡng ở `config.js → VISION.CLASSIFY` phải hiệu chỉnh lại trên ảnh thật.
- R1 chưa gắp thân nghiêng hơn ±45° hay thân không vuông; thân không thấy trong ảnh sau 3 lần chụp bị dọn (báo trong bộ đếm).
- Job R1 do người dùng triển khai (Pendant) phải tự xử lý tư thế (dùng `P090–P095`), nếu không ô chạy khô sẽ không đạt khi tư thế ngẫu nhiên đang bật.

## 7. Tham số URL

| Tham số | Tác dụng |
|---|---|
| `?debug=1` | Hiện trục, vùng AABB, marker đích/TCP, bảng số liệu (FPS, draw call, I/O…) và `window.__cell` để truy cập mô hình từ console |
| `?seed=N` | Đặt seed PRNG (tái lập được chuỗi OK/NG); mặc định 42 |
| `?pose=0` | Tắt tư thế ngẫu nhiên của thân trên băng tải (mặc định BẬT) — để đối chiếu với thân đặt thẳng |

Ví dụ: `http://localhost:8080/index.html?debug=1&seed=7`.

## 8. Kiểm thử

Mở qua máy chủ như trên:

| Trang | Nội dung |
|---|---|
| `/tests/all.html` | **Hồi quy toàn bộ**: chạy tuần tự 21 trang (10 bộ Giai đoạn 1, 7 trang Giai đoạn 2, `panel`, 3 trang Giai đoạn 3), báo `passed/failed` |
| `/tests/visionCam.html` `vision` `visionCell` | Giai đoạn 3: tư thế ngẫu nhiên + camera + hiệu chuẩn · xử lý ảnh + phân loại (ma trận nhầm lẫn) · PLC + R1 gắp bù tư thế + Vision Monitor |
| `/tests/theory.html` `source` `inform2` `frames` `pendant` `teach` `play` | 7 trang Giai đoạn 2: tab Nguyên lý, Mã nguồn, INFORM mở rộng, khung toạ độ, Pendant, dạy & soạn job, TEST / PLAY / xem trước / triển khai |
| `/tests/panel.html` | Thu gọn / mở rộng panel SCADA |
| `/tests/soak.html?minutes=120` | Soak AUTO DEMO headless (mặc định 30 phút mô phỏng, tư thế ngẫu nhiên BẬT; `&pose=0` để tắt): vùng, bảo toàn vật, tỷ lệ NG, không nhận nhầm, cấu trúc dữ liệu không phình |
| `/tests/coords.html` `layout` `cell` `kin` `robots` `inform` `plc` `sweep` `udp` `ui` | Từng bộ riêng (hệ trục, bố cục, mô hình vật, động học, robot, INFORM, PLC, quét va chạm, UDP, giao diện) |

Mỗi trang đặt `window.__TEST_RESULT__ = { passed, failed, failures }`. Kiểm console (F12) phải sạch khi chạy.

## 9. Cấu trúc thư mục

```
index.html            khung trang + importmap + panel SCADA
CHAY_HE_THONG.bat     khởi chạy nhanh trên Windows
tools/serve.cjs       máy chủ tĩnh dự phòng (Node.js)
css/                  theme.css · layout.css · components.css · pendant.css · vision.css
js/
  main.js             nối các lớp + vòng lặp (không chứa logic nghiệp vụ)
  config.js           ★ nguồn sự thật: tọa độ, kích thước, spec robot, UDP, timing
  utils/              coords (đổi hệ trục), math, rng (seed), eventBus, fixedStepper…
  kinematics/         FK/IK, quỹ đạo MOVJ/MOVL, giới hạn khớp (toán thuần)
  vision/             thị giác (Model thuần): poseModel, calibration, cvProcessor, aiClassifier, pickPlanner, visionPipeline
  control/            PLC, ioMap, interlocks, YRC (+ userMotion), INFORM (parser/interpreter/motion/jbi/programs),
                      cellModel, zoneGuard, UDP mock (udpMock + udpProtocol), demo, sim
  control/teach/      Pendant, dạy & soạn job, TEST/PLAY (jobRunner, stepRun), xem trước (pathPlan),
                      chạy khô & triển khai (dryRun, deploy), sandbox
  scene/ robots/      mesh Three.js (chỉ đọc trạng thái từ control), kể cả ghostRobot + pathPreview
  ui/                 SCADA/HMI: các tab, thanh điều khiển, hud · ui/pendant/ cửa sổ Teach Pendant
tests/                các trang test tự chạy
CLAUDE.md  TASK.md    quy ước dự án và nhật ký 21 nhiệm vụ
```

Kiến trúc một chiều: `control` (Model) **không** import `scene`/`robots`/`ui`; View và UI chỉ đọc trạng thái. Nhờ vậy toàn bộ logic chạy được headless để kiểm thử.

## 10. Quy ước nhanh
- Hệ trục: Three.js Y-lên, đơn vị **mét**; robot/PLC/INFORM Z-lên, đơn vị **mm** và **độ**. Chỉ `utils/coords.js` được đổi hệ trục.
- Mọi toạ độ nằm trong `js/config.js` (bảng ở `CLAUDE.md` §4). Muốn đổi bố cục: sửa bảng → `config.js` → chạy `tests/layout.html`.
- Tọa độ điểm dạy `P###` và INFORM tính trong **Base Frame** của từng robot (+X hướng về tâm mâm).

## 11. Xử lý sự cố

| Triệu chứng | Cách xử lý |
|---|---|
| Màn hình tải đứng mãi / báo "Chưa khởi động được" | Kiểm tra Internet (Three.js nạp từ CDN) và console (F12). Đừng mở bằng `file://` |
| Overlay đỏ "LỖI KHỞI ĐỘNG / BỐ CỤC" | `validateLayout()` phát hiện bố cục vi phạm; đọc nội dung trong overlay, sửa `config.js` |
| `.bat` báo không tìm thấy Python/Node | Cài [Python 3](https://www.python.org/downloads/) (tích "Add python.exe to PATH") hoặc Node.js; hoặc dùng Live Server. Lưu ý: lối tắt Python của Microsoft Store không dùng được |
| Cổng 8080 bị chiếm | `.bat` tự thử 8081…8089; chạy tay thì đổi số cổng |
| FPS thấp | Bật tăng tốc phần cứng; đóng tab nặng; hạ tốc độ mô phỏng; không để bảng debug mở |
| START không chạy | Xem status bar: robot chưa ở HOME (dùng **Về HOME**), servo OFF, E-STOP chưa nhả/RESET, tool đang giữ vật, hoặc Pendant đang ở TEACH/PLAY (gạt về REMOTE) |
| PLAY báo "bị chặn — quỹ đạo" | Có đoạn đỏ trong xem trước: sửa dòng được nêu (đổi `MOVJ` thành `MOVL`, hoặc dạy lại điểm) |
| "Không triển khai được" | Rê chuột vào nút **Triển khai** để xem lý do (chưa chạy khô, đã đổi sau khi chạy khô, robot chưa ở HOME…) |
| Nút Jog bị khóa | Hệ đang RUN/dừng giữa chu kỳ — nhấn STOP, chờ về IDLE (di chuột lên nút để xem lý do) |
| `UDP TIMEOUT` | Bạn (hoặc test) đang bấm "Ngắt"; bấm **Nối lại** |
