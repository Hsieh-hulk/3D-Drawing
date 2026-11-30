# Antigravity 驗證提示詞：量測與計算資訊卡

```
<task>
Verify the measurement info card on branch feat/measure of the 3D space-vector drawing app against the checklist below. READ-ONLY: do NOT modify, create, or delete any project file, do NOT install dependencies, do NOT commit or push. Run it locally with `npm run dev` (http://localhost:5190/3D-Drawing/ or the port Vite prints). Report PASS / FAIL / [uncertain] per item with evidence (screenshots or the card's text).
</task>

<context>
- Branch: feat/measure (stacked on fix/ui-polish-batch1; neither merged nor deployed).
- Feature: selecting a point / vector / segment / line / plane row in the object list (or the object in the 3D view) shows a card under that row: its own measurements, a 「和 [對象 ▾]」 dropdown to pick a comparison object, the comparison results, and an 「算式」 button that expands textbook-style working for every result.
- Solids and equations get no card. Exact values are shown as radicals/fractions when they are single terms (√5, 2√3/3), special angles as 30°/45°/60°/90°…, other values as decimals (≤4 places, angles ≤2 places).
- Code: src/model/measure.ts, src/model/exactForm.ts, src/ui/MeasureCard.tsx, src/ui/ObjectList.tsx; tests: tests/measure.test.ts, tests/exactForm.test.ts.
</context>

<checklist>
A. Own measurements
 1. Enter A(1,0,0), B(0,1,0), C(0,0,1), 平面 ABC; select the plane row → 方程式 x + y + z = 1, 法向量 (1, 1, 1).
 2. Enter u = (1,2,2); select u → 分量 (1, 2, 2), 長度 3; 「算式」 shows |u| = √(1² + 2² + 2²) = √9 = 3.
 3. Enter G(2,2,2) and 線段 AG with A(0,0,0) (use a fresh drawing) → 長度 2√3.
 4. Plane through points named A', B', C' → working reads 「n = A'B'→ × A'C'→」 and 「代入 A'」.
B. Comparisons
 5. P(1,1,1), choose 平面 ABC as 對象 → 距離 2√3/3.
 6. u = (1,2,2), v = (2,0,1), select u, choose 向量 v → 內積 4, 夾角 53.4°, 外積 (2, 3, -4); working shows θ = arccos(0.5963) ≈ 53.4°.
 7. u = (1,-1,0), v = (1,1,1) → working reads 「u·v = 1·1 + (-1)·1 + 0·1」 (negatives bracketed, never 「+ -」 or 「·-」).
 8. 直線 AB with A(0,0,0) B(1,0,0) and 直線 EF with E(0,1,1) F(0,2,1) → 位置關係 歪斜, 夾角 90°, 距離 1.
 9. 線段 AB and point P(3,1,0) → 距離 1 with the note 「以線段 AB 所在直線計算」 in the working.
 10. Two planes z = 0 and z = 2 → 位置關係 平行, 距離 2.
 11. z = (0,0,0) compared with another vector → 「零向量，沒有方向，無法計算夾角」.
C. UI behaviour
 12. Opening 「算式」 then selecting another object keeps the working open.
 13. Delete the currently chosen comparison object → dropdown falls back to the first remaining option, no blank or crash.
 14. Clicking inside the card (text, dropdown) does not deselect the row.
 15. Mobile width (375px): card fits, no horizontal scroll.
 16. Selecting a solid or an equation shows no card.
 17. `npm test` and `npm run build` pass.
</checklist>

<output>
A table: item | PASS/FAIL/[uncertain] | evidence. Then a short list of any FAIL details with reproduction steps. Do not attempt fixes.
</output>
```
