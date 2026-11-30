/** Key data for the on-screen keyboard, kept free of React so the layout can be unit tested. */
import type { KeypadAction } from './keypadEdit';

/** Visual role of a key; each kind gets its own font and tint. */
export type KeyKind = 'num' | 'op' | 'var' | 'func' | 'ctrl' | 'enter';

export interface KeyDef {
  label: string;
  aria: string;
  kind: KeyKind;
  action?: KeypadAction;
  /** Enter key: submits the form instead of editing the text. */
  enter?: boolean;
  /** Grid columns the key spans (default 1). */
  span?: 2 | 3 | 4;
  /** Spans two rows. */
  tall?: boolean;
}

const key = (kind: KeyKind, label: string, aria: string, text = label, span?: KeyDef['span']): KeyDef => ({
  label,
  aria,
  kind,
  action: { type: 'insert', text },
  span,
});

/** Function key: inserts the name and an opening bracket, like the next-point key inserts "A(". */
const fn = (name: string, aria: string): KeyDef => key('func', name, aria, `${name}(`);

/** Left block (4 × 4): functions, constants and powers. */
export const FUNCTION_KEYS: KeyDef[] = [
  fn('sin', '輸入正弦 sin'),
  fn('cos', '輸入餘弦 cos'),
  fn('tan', '輸入正切 tan'),
  key('op', '°', '輸入度數符號'),
  fn('asin', '輸入反正弦 asin'),
  fn('acos', '輸入反餘弦 acos'),
  fn('atan', '輸入反正切 atan'),
  key('var', 'π', '輸入 π'),
  fn('ln', '輸入自然對數 ln'),
  fn('log', '輸入常用對數 log'),
  fn('exp', '輸入指數函數 exp'),
  key('var', 'e', '輸入常數 e'),
  key('op', '√', '輸入根號'),
  fn('abs', '輸入絕對值 abs'),
  key('op', 'a²', '輸入平方', '^2'),
  key('op', 'aᵇ', '輸入次方', '^'),
];

/** Second block (4 × 4): variables, brackets, operators and separators. The last row is the next-point key. */
export function symbolKeys(nextName: string): KeyDef[] {
  return [
    key('var', 'x', '輸入 x'),
    key('var', 'y', '輸入 y'),
    key('op', '(', '輸入左括號'),
    key('op', ')', '輸入右括號'),
    key('op', '+', '輸入加號'),
    key('op', '−', '輸入減號或負號', '-'),
    key('op', '×', '輸入乘號', '*'),
    key('op', '÷', '輸入除號或分數線', '/'),
    key('op', ',', '輸入逗號'),
    key('op', '.', '輸入小數點'),
    key('op', '=', '輸入等號'),
    { label: '清除', aria: '清除全部', kind: 'ctrl', action: { type: 'clear' } },
    { ...key('ctrl', `${nextName}(`, `插入下一個點名 ${nextName}`), span: 4 },
  ];
}

/** Third block (3 × 4): digits. */
export const DIGIT_KEYS: KeyDef[] = [
  ...['7', '8', '9', '4', '5', '6', '1', '2', '3'].map((d) => key('num', d, `輸入 ${d}`)),
  key('num', '0', '輸入 0', '0', 3),
];

/** Right block (2 × 4): cursor, delete and enter. */
export const CONTROL_KEYS: KeyDef[] = [
  { label: '◀', aria: '游標左移', kind: 'ctrl', action: { type: 'left' } },
  { label: '▶', aria: '游標右移', kind: 'ctrl', action: { type: 'right' } },
  { label: '⌫', aria: '刪除前一個字', kind: 'ctrl', action: { type: 'backspace' }, span: 2 },
  { label: '↵', aria: '新增（Enter）', kind: 'enter', enter: true, span: 2, tall: true },
];
