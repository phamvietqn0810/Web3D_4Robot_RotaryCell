// Danh mục job INFORM theo robot. Job chính của mỗi robot là một vòng lặp vô hạn chờ IN#(1).
import { R1_PROGRAM } from './r1.js';
import { R2_PROGRAM } from './r2.js';
import { R3_PROGRAM } from './r3.js';
import { R4_PROGRAM } from './r4.js';

export const PROGRAMS = Object.freeze({
  R1: R1_PROGRAM,
  R2: R2_PROGRAM,
  R3: R3_PROGRAM,
  R4: R4_PROGRAM,
});
