// INFORM LIST của pendant: lệnh mẫu theo nhóm MOTION / INOUT / CONTROL / ARITH. Chọn một mục = đưa lên dòng buffer,
// người dùng sửa tham số rồi INSERT / MODIFY + ENTER. Mọi mẫu đều đúng cú pháp ngay khi chọn.

/** @type {ReadonlyArray<{group:string, items:ReadonlyArray<string>}>} */
export const INFORM_LIST = Object.freeze([
  ['MOTION', [
    'MOVJ P*** VJ=25.00', 'MOVL P*** V=150.0', 'MOVC P*** V=100.0', 'MOVL P*** V=100.0 UNTIL IN#(5)=ON', 'SPEED VJ=25.00',
  ]],
  ['INOUT', [
    'DOUT OT#(1) ON', 'DOUT OT#(1) OFF', 'PULSE OT#(5) T=1.00', 'DIN B000 IN#(5)', 'WAIT IN#(5)=ON',
    'WAIT IN#(5)=ON T=5.00',
  ]],
  ['CONTROL', [
    'TIMER T=0.50', '*LABEL', 'JUMP *LABEL', 'JUMP *LABEL IF IN#(5)=ON', 'CALL JOB:PICK-P1', 'RET', 'PAUSE',
    'IF (I000=0) THEN', 'ELSEIF (I000=1) THEN', 'ELSE', 'ENDIF', 'NOP', "'comment",
  ]],
  ['ARITH', [
    'SET I000 0', 'ADD I000 1', 'SUB I000 1', 'INC I000', 'DEC I000', 'AND B000 B001', 'OR B000 B001', 'SET P100 P001',
  ]],
].map(([group, items]) => Object.freeze({ group, items: Object.freeze(items) })));
