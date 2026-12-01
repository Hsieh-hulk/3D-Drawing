# Antigravity 驗證提示詞:審查批次 2(分支 fix/audit-batch2,疊在 batch1 上)

```
<task>
Verify the measure tool, result overlays and readability changes on branch fix/audit-batch2 of the 3D space-vector drawing app. READ-ONLY: do not modify project files, do not commit or push. Run `npm run typecheck`, `npm test`, `npm run build`, then `npm run dev` and use the browser at 375px and 1440px.
</task>
<checks>
1. Measure tool: the viewport toolbar has 「↔ 量測」. Turn it on, tap a point -> a card shows its coordinates and "再點第二個物件來比較"; tap a second object -> distance/angle with 「算式」 working. A third tap starts over; 「重選」, tapping empty space, Esc and turning the tool off all clear the picks. Picked objects are outlined in orange. Dragging a point must NOT move it while the tool is on.
2. Unsupported pairs (e.g. a point and a vector) show a plain notice instead of an empty card.
3. Overlays: point–plane and point–segment distance draw a dashed perpendicular and a foot dot (segment case also a right-angle mark); two vectors/lines draw an angle arc; a plane alone shows a normal arrow; line–plane marks the intersection point. The same overlays appear when comparing in the object-list info card, and disappear when the card closes or selection changes. They never appear in SVG/PDF export.
4. Fit-all (顯示全部物件): with the measure card open, objects end up above the card; at 375px nothing sits under the toolbars, zoom column or hint bar. (This also re-checks batch 1 item 5.)
5. Readability: axis tick numbers are larger (13px) and darker; the bottom hint text is larger and darker; the left panel toggle tab is 32px wide (36px on touch) with a ≥44px hit area.
</checks>
<output_format>Traditional Chinese table: check | PASS/FAIL | evidence (screenshot or file:line). Report unverified items as [uncertain].</output_format>
```
