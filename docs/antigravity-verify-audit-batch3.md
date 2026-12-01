# Antigravity 驗證提示詞:審查批次 3(分支 fix/audit-batch3,疊在 batch2 上)

```
<task>
Verify the resizable side panel, typing feedback and vector typesetting on branch fix/audit-batch3 of the 3D space-vector drawing app. READ-ONLY: do not modify project files, do not commit or push. Run `npm run typecheck`, `npm test`, `npm run build`, then `npm run dev` and use the browser at 375px, 768px and 1440px.
</task>
<checks>
1. Resizable panel (desktop widths >= 1024px landscape): a thin handle sits between the left panel and the drawing. Drag it -> panel width changes between 280 and 560px and the drawing canvas resizes with it; the width survives a reload; double-click (or Home / Esc while focused) restores the default; ArrowLeft/Right change it by 16px (Shift 48px). The drawing never gets narrower than ~360px. The handle is hidden when the panel is collapsed and in the stacked phone/portrait layout.
2. Error location: in 快速輸入 type `A(1, 2, #)` and press Enter -> the message ends with "（問題在第 N 個字元）" and that character is selected in the field. Also try `A(1, foo, 3)`, `A[1,2,3]`, `A(1, 2, 3` (unpaired bracket highlighted). Errors about the whole input (e.g. `A(1, 2)`) show no position.
3. Live preview: while typing a valid `W(0.5,1.5,0)`, `AB` (vector), `線段 AB` or `平面 ABC`, a faint blue dashed preview appears in the figure; it disappears when the text becomes invalid, is cleared, or is submitted. Equations show no preview.
4. Vector typesetting: in the measure card's 「算式」 vector names show an arrow above them (e.g. AB, u, n₁), the same as the object list, never a trailing "→". Check vector–vector, vector–segment, plane normal, and line–line working.
5. Regression: measure tool, fit-all and export still work; no console errors.
</checks>
<output_format>Traditional Chinese table: check | PASS/FAIL | evidence (screenshot or file:line). Report unverified items as [uncertain].</output_format>
```
