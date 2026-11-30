import type { KeypadAction } from './keypadEdit';
import { CONTROL_KEYS, DIGIT_KEYS, FUNCTION_KEYS, symbolKeys, type KeyDef } from './keypadLayout';

interface Props {
  nextName: string;
  onKey: (action: KeypadAction) => void;
  onEnter: () => void;
}

/**
 * Bottom keyboard so coordinates and equations can be entered without the system keyboard.
 * Layout: functions | symbols | digits | controls (narrow docks turn the functions into a scrolling strip).
 */
export function NumericKeypad({ nextName, onKey, onEnter }: Props) {
  const renderKey = (k: KeyDef) => (
    <button
      key={k.aria}
      type="button"
      className={`kbd-key key-${k.kind}${k.span ? ` key-span${k.span}` : ''}${k.tall ? ' key-tall' : ''}`}
      onPointerDown={(e) => e.preventDefault()} // keep focus and caret on the input
      onClick={() => (k.enter ? onEnter() : k.action && onKey(k.action))}
      aria-label={k.aria}
    >
      {k.label}
    </button>
  );

  return (
    <div className="keypad" role="group" aria-label="螢幕鍵盤">
      <div className="kbd-block kbd-block--func" role="group" aria-label="函數">
        {FUNCTION_KEYS.map(renderKey)}
      </div>
      <div className="kbd-block kbd-block--symbols">{symbolKeys(nextName).map(renderKey)}</div>
      <div className="kbd-block kbd-block--digits">{DIGIT_KEYS.map(renderKey)}</div>
      <div className="kbd-block kbd-block--fn">{CONTROL_KEYS.map(renderKey)}</div>
    </div>
  );
}
