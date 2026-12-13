# P5 / RK3566 适配记录（有道词典笔 778）

> 目标机实测：`YoudaoDictionaryPen-778`，`rockchip,rk3566-almond-v2`，
> Linux 4.19.161 aarch64，面板逻辑画布 **960×266**（DSI 原生 480×960，weston 转 90°）。
> 本分支基于上游 **v1.1.1**，版本号 `1.1.1.1`（前三位跟上游对齐，第四位是我们自己的补丁号）。
> 上游 bili-downloader 只声明「1 台实机验证」，那台是 X6/X7 Pro 系（RK3562）。
> 本文是搬到 P5 上的全部差异与踩坑，结论均为真机实测，不是推断。

## 一、症状

原版（v1.0.4 官方 amr）装到 P5 上：**一进去就是黑屏**，日志里是

```
fpath(/etc/miniapp/resources/framework/js_modules/fs.js.bin) open failed, errno 2
ReferenceError: could not load module filename 'fs'
```

## 二、与 X6/X7 Pro 的差异（实测）

| 项 | 上游假设（X6/X7 Pro） | P5（RK3566） |
|---|---|---|
| 框架 JS 模块 | 有 `fs` / `global` 全套 | `js_modules/` 只有 **events / qjs-dbus / util** |
| `import 'fs'` | 可用（readFile/stat 返回 Promise） | **模块不存在** → 挂载阶段直接死 |
| `import 'global'` | 导出具名类 `Global` | 模块**在**，但只导出 `default`（`Object.keys → ['default']`） |
| `execShell` | `global.Global().execShell()` 同步阻塞 | 同一入口可用（**但见下面 SIGCHLD 的坑**），返回 true/false |
| curl / ffmpeg / ffprobe / test | `/bin/` | **`/usr/bin/`**；`/bin/test` 根本不存在 |
| busybox 那批（base64/mkdir/rm/mv/sh/chmod/sleep） | `/bin/` | `/bin/`（一致） |
| ffmpeg | 4.4.1 | **4.1.3**（mp4 muxer 在，`-c copy` 可用） |
| `posix_spawn` | 可用 | **一律返回 -1**（Buildroot 的 libc 不支持/被裁）→ 只能 fork+execl |
| `$falcon.jsapi` | 多个模块 | 只有 **http / modal / storage**（CModule 走的是另一套机制，别混） |

因为 P5 没有 `fs`、`execShell` 又拿不到可靠的退出码通路，这里的做法是**随包带一个原生模块**
（`libs/libjsapi_penio.so`），把缺的能力自己补齐 —— 与同机型的 PenCG 用同一套办法。

## 三、penio 原生模块

`native/csrc/penio/penio.c`，纯 C，只依赖 libc：

| 导出 | 说明 |
|---|---|
| `execShell(cmd) -> bool` | `/bin/sh -c` 同步执行，退出码 0 才算 true |
| `execShellRc(cmd) -> number` | 诊断用：返回真实退出码（-1 spawn 失败 / -2 被信号杀） |
| `readFile(path) -> string\|null` | 一次读完 |
| `writeFile(path, data) -> bool` | 直接覆盖写（不再走 base64+shell 分块那条老路） |
| `fileExists(path) -> bool` | |
| `fileSize(path) -> number` | 不存在返回 -1 |
| `listDir(path) -> string[]` | |
| `mkdirp(path) -> bool` | |

模块名 `penio`，JS 侧 `import * as penio from 'penio'`；`shell.js` 是唯一封装层，
`TOOL` 表在运行时探测 `/usr/bin` 与 `/bin`，所以同一份代码在两种固件上都能跑。

### 构建

```powershell
# 需要：zig 0.13.0（ZIG_EXE 可覆盖）+ quickjs-2020-07-05 头文件（设备 QuickJS 就是 20200705）
powershell -NoProfile -ExecutionPolicy Bypass -File native/build-penio.ps1
# 产物：libs/libjsapi_penio.so（打包时自动进 AMR）
```

## 四、四个必须记住的坑

### 1. `fs` 是硬缺，`global` 却不是

第一眼看到 `ReferenceError: could not load module filename 'fs'`，很容易顺口说「P5 没有 global」。
实测 `import('global')` 是 **OK** 的，只是导出形态不同：

```
global   OK  exports=[default]      ← P5
global   OK  exports=[Global,default] ← X6/X7（上游就是这么写的）
```

所以 `new globalModule.Global()` 在 P5 上是 `undefined is not a constructor`，
`input.js` 里做了 `Global → default → 直接当实例` 三重兜底。**输入法本身是可用的**，
搜到的 key 就是有道原生那套（`startTextEdit` / `closeTextEdit` / `textEditFinished`）。

### 2. 宿主把 `SIGCHLD` 设成了 `SIG_IGN`

这是最难查的一个。表现极具欺骗性：

- 下载、`mv` 索引、`ffmpeg` 合并**全都真的执行了**，文件也在盘上；
- 但 `waitpid()` 永远返回 -1/ECHILD → `sh()` 恒为 false → UI 报「写入索引失败」；
- 而 LoliMedia 里那条视频明明就在。

对策：fork 前把 `SIGCHLD` 临时改回 `SIG_DFL`，`waitpid` 拿到状态后再还原。
另外 `writeTextAtomic` 在 mv 返回失败时会**回读目标文件核验**，双重保险。

### 3. `posix_spawn` 在 P5 上一律失败

为了躲「多线程 fork 继承 malloc 锁」的死锁，我一度把 `execShell` 换成 `posix_spawn`，
结果 `execShellRc` 全返回 -1（spawn 本身没起来）—— 这条固件的 libc 不支持。
只能 fork+execl，且子进程里只做 `open/dup2/execl/_exit` 这些 async-signal-safe 的纯系统调用。

### 4. ffmpeg 4.1.3 的合并要留降级链

上游一条 `-map 0:v:0 -map 1:a:0 -c copy -movflags +faststart` 在 P5 上实测会失败
（`Invalid data found when processing input`）。现在按四级降级依次尝试，任一档成功即停：

1. `-c copy -movflags +faststart`
2. `-c copy`
3. `-c copy -bsf:a aac_adtstoasc`
4. `-map 0:0 -map 1:0 -c copy`

失败时**不清理临时文件**，并把大小 + 头 32 字节 hexdump 落盘，方便定位到底下到了什么。

### 5. 偶发 `Invalid data found when processing input`：curl 没跟 302

**上游 v1.0.8 已自行修复同一个 bug**（提交说明写明用户 m07895 报的 `BV1yqWg6cE3S`，
修法是 `curl -L --max-redirs 5` + 魔数校验 + 换 backupUrl 重试）。本分支基于 v1.1.1，
这部分直接用上游实现（v1.1.0 连 ffmpeg 逐级降级的思路也一并做了，我们不再自带）。
下面记录的是我们自己复现出来的证据，供以后排查同类问题参考：

B 站 CDN 会把一部分流地址 **302 到另一个域**（实测
`upos-sz-mirrorhwo1.bilivideo.com` → `zz13.yirujs.com`）。不带 `-L` 时 curl 的退出码是
**0**，但 `-o` 里落下的是那个 302 的 HTML 跳转页：

```
$ curl -s -o body.bin -w '%{http_code} %{size_download}\n' <m4s url>
302 142
$ head -c 40 body.bin
<html>\r\n<head><title>302 Found</title>...
```

于是「下载成功（rc=0）」→ ffmpeg 解析 142 字节的 HTML → 报 `Invalid data found`。
哪台节点跳转、什么时候跳是随机的，所以表现为**偶发**；同一条地址在 PC 上跳、在笔上
直接 200，也是这个原因（跟节点和来源 IP 有关）。

## 五、验收（P5 真机）

| 项 | 结果 |
|---|---|
| 启动 | 正常进首页，推荐流可翻 |
| 搜索 | 弹有道原生输入法（`global.default`），中文候选正常 |
| 下载 | 双轨 curl → 合并 → 24MB mp4 落 `/userdisk/Favorite/bili/<bvid>/` |
| 索引 | 写 LoliMedia 索引成功，LoliMedia 里可见 |
| 断点追踪 | 每个阶段写 `/tmp/bd_step.txt`，卡住可直接定位 |
