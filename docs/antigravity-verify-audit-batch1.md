# Antigravity 驗證提示詞:審查批次 1(分支 fix/audit-batch1)

```
<task>
Verify five fixes on branch fix/audit-batch1 of the 3D space-vector drawing app. READ-ONLY: do not modify project files, do not commit or push. Run `npm run typecheck`, `npm test`, `npm run build`, then `npm run dev` and use the browser at 375px and 1440px.
</task>
<checks>
1. Toast fades: choose 「拉線」, drag between two points -> bottom pill "已新增線段 XY" fades out after ~3s. Press undo / 全部清除 -> any pill disappears immediately. Error pills stay until the next action.
2. Distance formula: select a point and a plane in the object list -> the working shows "平面 ax + by + cz = k，d = |ax₀ + by₀ + cz₀ − k| / √(a²+b²+c²)" (k, not d, as the constant).
3. Top view (上視圖) with points stacked vertically (e.g. A(1,1,0) and E(1,1,3)) -> one merged label "E / A"-style (names joined by " / "), not overlapping text. Points 10px apart must NOT merge.
4. 設定 -> turn on 顯示點座標. In the object list each point row shows a "(,)" button; pressing it hides only that point's coordinates (label keeps its name). Reload keeps the setting; SVG/PDF export honours it.
5. 「顯示全部物件」 (fit-all) in textbook and top views at 375px and 1440px: no vertex label or point is hidden under the top-left tool buttons, top-right view tools or the bottom hint bar.
</checks>
<output_format>Traditional Chinese table: check | PASS/FAIL | evidence (screenshot or file:line). Report unverified items as [uncertain].</output_format>
```
