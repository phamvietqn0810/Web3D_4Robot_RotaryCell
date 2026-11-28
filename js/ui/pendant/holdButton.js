// Nút "nhấn giữ" của Pendant (phím trục, Enable, HIGH SPEED, FWD): nhấn = down(), buông / rời nút = up().
// Không bao giờ dùng thuộc tính `disabled` cho nút giữ (nút bị disabled không phát pointerup ⇒ kẹt phím);
// trạng thái khoá chỉ là class + aria-disabled, còn model là nơi từ chối.

/** @returns {() => void} hàm buông cưỡng bức (mất focus cửa sổ) */
export function bindHold(btn, down, up) {
  let active = false;
  const stop = () => {
    if (!active) return;
    active = false;
    btn.classList.remove('pressed');
    window.removeEventListener('pointerup', stop);
    up();
  };
  btn.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || active) return;
    e.preventDefault();                 // không bôi đen chữ khi đang giữ Shift
    active = true;
    btn.classList.add('pressed');
    window.addEventListener('pointerup', stop);
    down();
  });
  for (const type of ['pointerup', 'pointerleave', 'pointercancel']) btn.addEventListener(type, stop);
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
  return stop;
}
