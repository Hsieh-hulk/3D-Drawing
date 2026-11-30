# Antigravity 驗證提示詞：畫面與操作小修（改進清單第 7–13 項）

```
<task>
Verify the UI polish batch on branch fix/ui-polish-batch1 of the 3D space-vector drawing app against the checklist below. READ-ONLY: do NOT modify, create, or delete any project file, do NOT install dependencies, do NOT commit or push. Run it locally with `npm run dev` (http://localhost:5190/3D-Drawing/ or the port Vite prints). Report PASS / FAIL / [uncertain] per item with evidence (screenshots or measured values).
</task>

<context>
- Branch: fix/ui-polish-batch1 (not merged to main, not deployed).
- Changes:
  1. Label layout (src/render2d/paint.ts placeLabels): point labels avoid axis lines; tick numbers keep 4px clear of points/labels; tick numbers inside a solid's outline are dropped. Same painter is used for PNG/SVG/PDF export.
  2. The 「▱ 平面：在圖上點選 3 點以上」 button (src/ui/ConnectForm.tsx) now uses the same outline button style as 線段/直線.
  3. Export dialog (src/ui/ExportDialog.tsx, styles.css): at viewport width ≥ 900px it is two columns (preview left, options right).
  4. Device-aware content (src/ui/device.ts, pointer: coarse): desktop → 「下載」 is the primary export button, a secondary 「分享」 only if the browser can share files, no GoodNotes/iPad hints; touch → share first (when supported) and GoodNotes hints shown. Viewport hint says 「滾輪縮放」 on mouse devices and 「雙指縮放」 on touch.
  5. Quick input placeholder is 「例：A(1,2,3)」.
  6. Editing or clearing the quick input removes a previous error (red border + message). Same for solid template params and the 從/到 selects.
  7. Panel collapse tab is 36px wide on coarse-pointer devices (24px on desktop), touch area ≥ 44px.
</context>

<checklist>
A. Labels
 1. Open 幾何體模板, add 正立方體 (edge 2), then enter P(5,5,5). Zoom in (＋ three times). No axis tick number is drawn inside the cube outline.
 2. Point labels D and E are not crossed by the y / z axis line; no tick number touches a point label.
 3. Tick numbers outside the cube (e.g. y = 2.5, 3) are still shown.
 4. Export → PNG preview shows the same label behaviour.
B. Panel
 5. 「▱ 平面…」 button has the same border, radius and height as 線段/直線; clicking it turns on the face tool (highlighted); Esc turns it off.
 6. Type A(1,2 and press 新增 → red border + 「括號沒有成對…」. Delete one character or clear the field → border and message disappear.
 7. At window width 1100px (panel 320px) and 1330px (panel 340px) the placeholder 「例：A(1,2,3)」 is fully visible.
C. Export dialog
 8. At 1330×735 the dialog shows preview left, options right; every option and the 下載 button are visible without scrolling.
 9. Below 900px wide it falls back to the single column layout.
 10. On desktop (mouse): primary button is 下載; no GoodNotes / iPad hint text.
 11. With mobile emulation (touch, reload after switching): GoodNotes hints appear; if the browser supports file sharing, 「分享到其他 App」 is primary.
D. Other
 12. Bottom-left viewport hint reads 「拖曳旋轉・滾輪縮放…」 on desktop.
 13. `npm test` and `npm run build` pass.
</checklist>

<output>
A table: item | PASS/FAIL/[uncertain] | evidence. Then a short list of any FAIL details with reproduction steps. Do not attempt fixes.
</output>
```
