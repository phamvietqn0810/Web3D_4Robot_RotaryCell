// Danh mục mã nguồn điều khiển từng robot (đường dẫn tính từ thư mục js/) + bảng liên kết chéo INFORM → hàm hiện thực.
// Mục "ảo" (virtual) không phải tệp: job INFORM đang nạp trong bộ điều khiển và bản xem trước tệp .JBI.

const file = (path, note, lang = 'js') => ({ key: path, path, note, lang, virtual: false });
const virtual = (key, label, note) => ({ key, path: label, note, lang: 'inform', virtual: true });

const PARTS = Object.freeze({
  R1: { kin: ['kinematics/scaraKin.js', 'FK/IK SCARA'], mesh: 'robots/scara4.js', tool: 'robots/tools/vacuumHead.js' },
  R2: { kin: ['kinematics/sixDofKin.js', 'FK/IK 6 bậc tự do'], mesh: 'robots/robot6dof.js', tool: 'robots/tools/gripper2f.js' },
  R3: { kin: ['kinematics/sixDofKin.js', 'FK/IK 6 bậc tự do'], mesh: 'robots/robot6dof.js', tool: 'robots/tools/screwLaserHead.js' },
  R4: { kin: ['kinematics/sixDofKin.js', 'FK/IK 6 bậc tự do'], mesh: 'robots/robot6dof.js', tool: 'robots/tools/suctionPad.js' },
});

/**
 * @param {string} robotId 'R1'…'R4'
 * @returns {{title:string, files:{key:string,path:string,note:string,lang:string,virtual:boolean}[]}[]} nhóm tệp
 */
export function sourceManifest(robotId) {
  const p = PARTS[robotId];
  if (!p) throw new Error(`Không có danh mục mã nguồn cho ${robotId}`);
  return [
    {
      title: 'Chương trình INFORM',
      files: [
        virtual('job', `JOB ${robotId} (INFORM)`, 'job đang nạp trong bộ điều khiển — bấm ↗ để xem hàm hiện thực lệnh'),
        virtual('jbi', `${robotId}.JBI (xem trước)`, 'định dạng tệp job của YRC1000micro'),
        file(`control/inform/programs/${robotId.toLowerCase()}.js`, 'chuỗi INFORM của job'),
        file('control/inform/positions.js', 'sinh bảng P### từ config.js'),
        file('control/inform/parser.js', 'phân tích cú pháp INFORM'),
        file('control/inform/interpreter.js', 'thực thi từng dòng lệnh'),
        file('control/inform/conditions.js', 'điều kiện IF / JUMP / CALL / RET / PAUSE'),
        file('control/inform/variables.js', 'vùng biến B / I / D'),
        file('control/inform/jbi.js', 'xuất / nạp tệp .JBI'),
      ],
    },
    {
      title: 'Bộ điều khiển & đầu công tác',
      files: [
        file('control/yrc.js', 'bộ điều khiển kiểu YRC: chuyển động + I/O'),
        file('control/toolModel.js', 'logic hút / kẹp / vít và chốt vật'),
      ],
    },
    {
      title: 'Động học & quỹ đạo',
      files: [
        file(p.kin[0], p.kin[1]),
        file('kinematics/trajectory.js', 'MOVJ / MOVL / MOVC'),
        file('kinematics/limits.js', 'giới hạn khớp, tốc độ'),
      ],
    },
    {
      title: 'Mô hình 3D (View)',
      files: [
        file(p.mesh, 'mesh & chuỗi khớp'),
        file('robots/robotBase.js', 'lớp nền mesh robot'),
        file(p.tool, 'mesh đầu công tác'),
      ],
    },
  ];
}

/** Mọi mục của robot (phẳng). */
export function sourceEntries(robotId) {
  return sourceManifest(robotId).flatMap((g) => g.files);
}

/** Lệnh INFORM → nơi hiện thực (tên lớp / phương thức tìm trong tệp đích). */
export const XREF = Object.freeze({
  MOVJ: Object.freeze({ path: 'kinematics/trajectory.js', symbol: 'MoveJ' }),
  MOVL: Object.freeze({ path: 'kinematics/trajectory.js', symbol: 'MoveL' }),
  DOUT: Object.freeze({ path: 'control/yrc.js', symbol: '_setOut' }),
});

/** URL cùng origin của một tệp trong js/. */
export function sourceUrl(path) {
  return new URL(`../${path}`, import.meta.url).href;
}
