# 物件清單併入「輸入」分頁 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 移除「物件」分頁，分類物件清單直接顯示在「輸入」分頁下方。

**Architecture:** `PanelTab` 只剩 `input | templates`。`ObjectPanel` 把清單與檔案按鈕併入輸入分頁；`QuickInput` 的標題、輸入列、訊息列包進一個 sticky 區塊。模型層、store、存檔格式不動。

**Tech Stack:** React 19, zustand, vitest, plain CSS

**Spec:** `docs/superpowers/specs/2026-12-05-merge-objects-into-input-design.md`

## Global Constraints

- 清單維持現有分類、順序與幾何體樹狀結構；列內功能不改。
- 模板分頁與畫圖區寬度不變；不新增套件。
- 分支沿用 `fix/simplify-input-panel`；其中已有未提交的改動（移除範例 chip 與建面按鈕），不得還原；`docs/antigravity-*.md` 兩個未追蹤檔不納入 commit。
- 只在本機：不 push、不開 PR，除非使用者決定。

## 角色參與

| 角色 | 階段 | 目的 | 權限 | 範圍 | 產出 |
|---|---|---|---|---|---|
| Code Reviewer | 實作完成後 | 審查 diff | R | `src/`, `tests/` | 問題清單 |

## Review Focus

- 手機開著螢幕鍵盤編輯清單裡的座標欄位：固定區塊不可蓋住正在編輯的欄位。
- 輸入重複物件：清單捲到既有列時，錯誤訊息與「查看 ›」仍看得到。
- 在圖上點很下面的物件：該列捲入後不被固定區塊遮住。
- 瀏覽器存著舊值 `panel.tab=objects`：開啟後顯示輸入分頁，不是空白面板。
- 在模板分頁點圖上物件：切到輸入分頁並顯示該列；建面工具／放點模式中則不切。

---

### Task 1: Remove the objects tab

**Files:**
- Modify: `src/ui/panelTab.ts`, `src/ui/NavRail.tsx`, `src/ui/DuplicateNotice.tsx`, `src/ui/ObjectPanel.tsx`, `src/ui/icons.tsx` (delete `ObjectsIcon` if unused)
- Test: `tests/panelTab.test.ts`

**Interfaces:**
- Produces: `type PanelTab = 'input' | 'templates'`；`revealSelection` 切到 `'input'`。

- [ ] **Step 1: Update the tests**

```ts
// parseStoredTab
expect(parseStoredTab('templates')).toBe('templates');
expect(parseStoredTab('objects')).toBe('input'); // value saved by an older version

it('picking an object on the drawing shows the input tab without unfolding the panel', () => {
  usePanelStore.setState({ tab: 'templates', open: false, collapsed: true });
  usePanelStore.getState().revealSelection('p1', { drawTool: null, placeMode: false });
  expect(usePanelStore.getState()).toMatchObject({ tab: 'input', open: false, collapsed: true });
});
```

「keeps the tab when the selection is cleared」與「drawing tool / place mode」兩個測試改成起始 `tab: 'templates'`，斷言仍是 `'templates'`。

- [ ] **Step 2:** Run `npx vitest run tests/panelTab.test.ts` → FAIL（`'objects'` 仍被接受、切到 `'objects'`）。
- [ ] **Step 3:** 改 `PanelTab`、`PANEL_TABS`、`revealSelection`；移除 NavRail 圖示；`DuplicateNotice` 改 `showTab('input')`。
- [ ] **Step 4:** 在 `ObjectPanel` 刪掉物件 `<section>`，其內容（`.panel-heading`、file input、`fileMsg`、自動儲存說明、`<ObjectList />`）依原順序接在輸入分頁的 `<ConnectForm />` 之後。
- [ ] **Step 5:** `ObjectList.tsx` 空清單副標改為 `在上方輸入 A(1, 2, 3) 後按「新增」，就會畫出點 A。`
- [ ] **Step 6:** `npx vitest run tests/panelTab.test.ts` PASS；`npm run typecheck` 無錯誤。
- [ ] **Step 7:** Commit `Show the object list inside the input tab`。第一次 commit 前，先把既有未提交改動獨立 commit：`Remove example chips and the connect-panel plane button`。

### Task 2: Sticky input area and collapsible connect form

**Files:**
- Modify: `src/ui/QuickInput.tsx`, `src/ui/ObjectPanel.tsx`, `src/ui/ConnectForm.tsx`, `src/styles.css`

**Interfaces:**
- Consumes: Task 1 的合併版面。

- [ ] **Step 1:** `QuickInput` 回傳 fragment：`<div className="quick-sticky" role="group" aria-label="快速輸入">` 內含 `<h2 className="panel-title">向量與坐標輸入</h2>`（自 `ObjectPanel` 移入）、`.quick-form`、`#quick-feedback`；dock portal 與「輸入格式說明」放在它之後。sticky 區塊必須是 `.panel-tab` 的直接子元素，否則捲到清單時不會固定。
- [ ] **Step 2:** CSS：`.quick-sticky { position: sticky; top: <抵銷捲動容器的 padding-top>; z-index: 2; background: var(--surface); }`，桌機容器是 `.panel`（padding-top 18px），堆疊版面是 `.panel-body`（12px），上方不得透出清單。`.panel-tab .obj-row { scroll-margin-top }` 取固定區塊實際高度。刪掉不再使用的 `.quick`。
- [ ] **Step 3:** 堆疊版面（既有的底部面板 media query）：固定區塊內隱藏標題（面板把手已顯示「輸入」）；當焦點在清單內（`.panel-tab:has(.obj-section :focus) .quick-sticky`）時改回 `position: static`。
- [ ] **Step 4:** `ConnectForm` 外層改 `<details className="connect">` + `<summary>連接兩點</summary>`，預設收合；summary 高度 ≥ `var(--tap)`，沿用現有 `summary:focus-visible` 樣式。
- [ ] **Step 5:** `npm run typecheck && npm test && npm run build` 全部通過。
- [ ] **Step 6:** 依 CLAUDE.md 詢問驗證方式（Claude 跑／Antigravity 跑／先不用）。驗證項目：spec「驗收」各項加上 Review Focus 五項。
- [ ] **Step 7:** Commit `Keep the quick input pinned above the object list`（含 spec 與本計畫）。
