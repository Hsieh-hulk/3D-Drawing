# 3D-Drawing

## 更新紀錄規則
- 直接 push 的小改動：不修改 updates.json。
- 開 PR 時：整理上次發布以來的所有改動（含直接 push 的），寫成一筆發布放進同一個 PR。
- 找上次發布點：git log -1 --format=%H -G'"id"' -- public/updates.json
  再看「該 commit..HEAD」。整理前先把最新的 main 併進 PR 分支。
- 重點更新放 major，改善與修正放 minor。重構、測試、套件升級不寫。
- 用白話寫使用者能做什麼或什麼問題解決了，不寫實作細節與漏洞細節。
- 不修改已發出的 id。
- 開 PR 前先把發布文字給我看。merge 前 main 若有新 push，補進清單再 merge。
