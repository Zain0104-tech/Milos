# WacOS 源码交接包（给 Codex 下载优化）

这个分支里存的是 WacOS fork 的源码交接包：上游基线提交 `6b5f8ae` 的工作副本，加上锁屏焦点修复与 LocalSend 原生集成两组改动（`wacos-patch.diff`），以及优化工作文档。

因为包是 22 MB 的 zip，这里以 base64 分片文本存放（`part-00.b64` ~ `part-03.b64`），拼回去解码即得原 zip，字节级一致。

## 下载

任选一种：

- 直接下本分支的 zip：https://github.com/Zain0104-tech/Milos/archive/refs/heads/wacos-handoff.zip
- 或克隆分支：`git clone -b wacos-handoff --depth 1 https://github.com/Zain0104-tech/Milos.git`

## 还原交接包

进入 `wacos-handoff/` 目录后：

Windows PowerShell：

```powershell
$b64 = (Get-ChildItem part-*.b64 | Sort-Object Name | ForEach-Object { Get-Content $_ -Raw }) -join ''
[IO.File]::WriteAllBytes('WacOS-source-codex-handoff-2026-12-14.zip', [Convert]::FromBase64String($b64))
Get-FileHash WacOS-source-codex-handoff-2026-12-14.zip -Algorithm SHA256
```

bash / git-bash：

```bash
cat part-*.b64 | base64 -d > WacOS-source-codex-handoff-2026-12-14.zip
sha256sum WacOS-source-codex-handoff-2026-12-14.zip
```

校验值（必须一致）：

- 文件大小：22,169,282 字节
- SHA256：`ab091b2e9b48c06169603e826de29a0624e8d39e0db202333af167993d3e61bb`

## 解压后先读

1. `00_先读我` —— 基线与改动文件清单
2. `WacOS优化工作文档_Codex交接_2026-12-14.md` —— P0/P1/P2 任务清单、硬约束与验收清单

按工作文档的任务清单优化，验收以文档里的清单为准。
