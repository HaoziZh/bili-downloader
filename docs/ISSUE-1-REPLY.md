先谢谢，这份排查质量很高 —— 尤其 SIGCHLD 那条，我在 X7（RK3562）上完全碰不到。

## 结论：欢迎提 PR，上游接受 P5 适配

关键原因你说得对：**商店上架的 X7 包和 P5 包是同一个包**。既然只有一份产物要覆盖两代硬件，那
「纯 JS + 缺 fs 就白屏」就不是可接受的取舍了，native 模块这条线得进上游。所以：

**请直接按你的分支发 PR**，native 部分（`libjsapi_penio.so` + build 脚本 + 源码）一起带上，
我在下面几条上做 review，只要不冲突我就合。

## 你提到的四点里，有两点 v1.1.0 已经落地了（今天刚推，`600b8c5`）

- `import 'global'` 三重兜底（`Global` → `default` → 模块本身），`shell.js` 和 `input.js` 都改了；
- ffmpeg 四级降级（`+faststart` → `copy` → `aac_adtstoasc` → 全流 `map`），每级写日志 `[FF] merge level=N`。

你的结论和我独立撞上了，PR 里这两块可以直接以你的实现为准，我按 diff 择优。

## review 时我会重点看这几条（提前说，省得来回）

1. **X7 上必须还能纯 JS 跑**：`.so` 加载失败时不能反而把 X7 弄挂。建议 `penio` 探测式加载，
   失败就回落到现有 `shell.js` 逻辑（X7 的 `fs` 是好用的）。
2. **工具路径运行时探测**：`/usr/bin` vs `/bin` 两者都试，别写死；`ffmpeg/ffprobe/curl/test` 各自探。
3. **`execShell` 容忍 `SIGCHLD=SIG_IGN`**：返回值不可信时以「命令写出的 rc 文件 / 产物文件」为准
   （我们的下载链路本来就是 `echo $? > rc` 落盘，正好不依赖 bool 返回值）。
4. **`fs` 缺失时给明确提示**：即使有了 native，也留一个兜底页「当前固件缺少 fs 模块」——
   白屏是最难排查的形态。
5. **`.so` 要可复现**：zig 版本、交叉编译命令、编译源码都进仓库（`native/` + `scripts/`），
   并且 build 脚本能在这台机器上重跑；README 里写清 ABI（`aarch64-linux-gnu.2.17`？）。
6. **体积**：现在 AMR 121979 B，加 1MB 级别的 `.so` 可以接受，但请在 PR 描述里贴上加完后的包大小，
   我好在 Release 说明里写清楚。

## 其它

- 你的 `docs/P5-RK3566-PORT.md` 如果贴了真实设备路径/序列号，建议像 README 那样打码
  （我们上一版因为 `/userdisk` 根下写文件被 PStore 下架过一次，审核对「设备信息 / 越权路径」敏感）。
- README 的「机型兼容」我会补一行，写明 X7（RK3562）+ P5（RK3566）都支持，并注明 P5 适配来自你的 PR。

等你的 PR。
