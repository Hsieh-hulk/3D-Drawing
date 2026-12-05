# Antigravity 驗證提示詞：物件分組（PR #23）

```
<task>
Verify the "object grouping" feature of the deployed site against the checklist below. This is a READ-ONLY verification: do NOT modify, create, or delete any project file, do NOT install dependencies, do NOT commit or push. Report PASS / FAIL / [uncertain] per item with evidence.
</task>

<context>
- App: browser-based 3D space-vector drawing tool, deployed at https://hsieh-hulk.github.io/3D-Drawing/ (also runnable locally with `npm run dev`).
- Feature (merged in PR #23, commit e12eb92): the object list shows a parent/child tree. A solid (e.g. 正立方體 ABCD-EFGH) has the planes/segments/vectors built ONLY on its vertices nested underneath, plus a folded "頂點 N" toggle that lists its vertices.
- Solid vertices are LOCKED: no trash button (a lock icon instead), Delete/Backspace refuses, store removeObject refuses.
- New "拆解" (ungroup) button on the solid row: turns the solid into plain points + segments (12 for a cube) + planes (for coloured faces), as ONE undo step.
- Deleting the solid removes its vertices and the objects built only on it; the confirm text states the count. Vertices still used by objects outside the group are kept.
- Grouping is derived from references (no save-format change), so old saved projects should just render as a tree.
- Relevant code: src/model/scene.ts (groupBySolid, isSolidVertex, ungroupSolid, removeObject), src/ui/ObjectList.tsx, src/ui/confirmRemove.ts, src/store/useAppStore.ts, tests/solidGroups.test.ts.
</context>

<checklist>
A. Tree display
 1. Add 正立方體 (edge 2) via 幾何體模板. List shows one "幾何體" section; no separate "點" section for A–H.
 2. Enter `平面 FEG` in the quick input. The plane appears indented under the cube, not in a top-level "平面" section.
 3. Enter `線段 AC`. It also nests under the cube.
 4. Enter `P(5,5,5)` then `線段 AP`. The segment and P stay TOP-LEVEL (they touch a free point).
 5. "頂點 8" is folded by default; clicking expands/collapses it; vertices are listed A..H in order.
 6. Click vertex F in the 3D view: the list auto-expands and scrolls to row F.
B. Locking
 7. Each vertex row shows a lock icon with a tooltip, and no trash button; hide/show and coordinate/name editing still work.
 8. Select a vertex row and press Delete and Backspace: nothing is deleted, no confirm dialog.
 9. Free point P still has a working trash button.
 10. The nested plane FEG can be deleted on its own; the cube and its 8 vertices remain.
C. Ungroup
 11. Click 拆解 on the cube: sections become 平面 / 點 8 / 線段／直線 12; the drawing looks identical (same edges, same coloured faces).
 12. Colour a cube face first (select the cube, pick a face colour), then ungroup: that face becomes a plane with the same colour.
 13. After ungrouping, any single point can be deleted (with the existing "also deletes N objects" confirm if used).
 14. One click on 復原 restores the intact cube (solid + nested tree); 重做 ungroups again.
D. Deleting the solid
 15. Delete the cube with plane FEG nested: confirm text mentions deleting vertices and "1 個依它建立的物件" and suggests 拆解; accepting removes cube, vertices, plane. Undo restores all.
 16. Cancel the confirm: nothing changes.
 17. With a vector from a cube vertex to free point P, deleting the cube keeps that vertex (still used outside) and the vector.
E. Persistence & compatibility
 18. Reload the page: tree renders the same (autosave). Export a project file (儲存), clear, re-open it (開啟): same tree.
 19. Two solids (add a second cube/pyramid): each gets its own group; vertices appear under the right solid.
F. Responsive / a11y
 20. At 375px, 768px and 1440px: no horizontal page scroll, indentation not clipped, row buttons ≥ 44px tap size.
 21. Keyboard: Tab reaches the 頂點 toggle (aria-expanded updates) and 拆解 button; lock icon has an accessible label.
 22. Browser console: no errors during all of the above.
G. Automated
 23. Run `npm run typecheck` and `npm test` (read-only, must not change tracked files). Expect all green (234 tests, incl. tests/solidGroups.test.ts).
</checklist>

<method>
- Start with an Artifact task list, then execute it. Use the browser agent for UI steps and capture a screenshot for every FAIL.
- Ask before running any destructive terminal command. Never print or record secrets or tokens.
- State only what you verified; mark anything unverified as [uncertain]. Do not invent file names, line numbers or behaviour.
</method>

<output_format>
One Artifact report in Traditional Chinese (technical terms may stay in English): a table `# | Item | PASS/FAIL/[uncertain] | Evidence`, then a list of any bugs found with repro steps, expected vs actual, and the suspected file.
</output_format>
```
