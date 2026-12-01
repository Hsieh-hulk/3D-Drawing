# Antigravity 驗證提示詞:標籤可拖曳與滑過顯示高度(分支 feat/label-drag-hover)

```
<task>
Verify draggable point labels and the hover height tag on branch feat/label-drag-hover of the 3D space-vector drawing app. READ-ONLY: do not modify project files, do not commit or push. Run `npm run typecheck`, `npm test`, `npm run build`, then `npm run dev` and use the browser at 375px and 1440px.
</task>
<checks>
1. Hover height (mouse): hover a point -> a small dark tag above it reads "R  z = 3". In the top view with stacked points (A under E) the tag lists every point at that spot, highest first ("E  z = 3　A  z = 0"). It disappears when the mouse leaves the point or the drawing, is not shown while dragging a point, and is not shown in the 拉線 / 建面 / 量測 tools.
2. Drag a label: with no tool active, press on a point's NAME label (not the dot) and drag -> the label follows the pointer, the point does not move, the view does not rotate. One drag is one undo step; Ctrl+Z puts the label back; Esc mid-drag cancels. A plain tap on a label selects its point.
3. A dragged label stays where it was put (not auto-moved off axes), no longer merges into an "E / A" label (the other point's label stays), survives reload/autosave and 儲存→開啟 of a project file, and appears at the same relative spot in SVG/PDF export.
4. In the object list, a point with a moved label shows a "↺" button; it restores the automatic position (undoable). Points never moved show no such button.
5. Touch (375px): a label can be dragged with a finger; labels do not steal drags that start on the dot or the x/y/z handles; pinch/rotate on empty space still works.
6. Regression: point dragging, axis handles, measure tool, fit-all, per-point coordinate hiding (“(,)”) still work.
</checks>
<output_format>Traditional Chinese table: check | PASS/FAIL | evidence (screenshot or file:line). Report unverified items as [uncertain].</output_format>
```
